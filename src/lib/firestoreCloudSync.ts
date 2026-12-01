import {
  Client,
  Company,
  LeadDeal,
  Meeting,
  LeadActivity,
  EmailOutreachStatsRecord,
  ClientPortalUser,
  ClientDirectAccessLink,
} from '@/types/revrecovery';
import {
  getAdminFirestore,
  isEmulatorEnvironment,
  isFirebaseAdminConfigured,
  getFirebaseProjectId,
} from './firebaseAdmin';
import {
  normalizeActivityRecord,
  normalizeClientRecord,
  normalizeCompanyRecord,
  normalizeLeadRecord,
  normalizeMeetingRecord,
} from './normalizers';

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';

function getFirestoreRestBase(): string {
  const projectId = getFirebaseProjectId();
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents`;
  }
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

// ============================================================================
// IN-MEMORY VITEST DOUBLE (ONLY active in offline unit tests, NEVER in prod)
// ============================================================================
export interface PersistentAuthStore {
  users: Record<string, ClientPortalUser>;
  clients: Record<string, Client>;
  companies: Record<string, Company>;
  mappings: Record<string, ClientAuthMapping>;
  directLinks: Record<string, ClientDirectAccessLink>;
}

let vitestOnlyMemoryStore: PersistentAuthStore | null = null;

function isOfflineVitestMode(): boolean {
  return Boolean(process.env.VITEST && !isEmulatorEnvironment() && process.env.RUN_LIVE_FIREBASE_TESTS !== 'true');
}

export function loadPersistentStore(): PersistentAuthStore {
  // Production NEVER reads local JSON files or server memory as a database.
  if (!process.env.VITEST) {
    return { users: {}, clients: {}, companies: {}, mappings: {}, directLinks: {} };
  }
  if (!vitestOnlyMemoryStore) {
    vitestOnlyMemoryStore = { users: {}, clients: {}, companies: {}, mappings: {}, directLinks: {} };
  }
  return vitestOnlyMemoryStore;
}

export function savePersistentStore(store: PersistentAuthStore): void {
  if (!process.env.VITEST || !store) return;
  vitestOnlyMemoryStore = store;
}

// ============================================================================
// FIRESTORE VALUE SERIALIZERS (for authenticated REST fallback)
// ============================================================================
export function valToFirestore(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(valToFirestore) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = valToFirestore(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function firestoreToVal(field: any): any {
  if (!field) return null;
  if ('stringValue' in field) return field.stringValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return field.doubleValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('nullValue' in field) return null;
  if ('arrayValue' in field) return (field.arrayValue.values || []).map(firestoreToVal);
  if ('mapValue' in field) {
    const res: Record<string, any> = {};
    for (const [k, v] of Object.entries(field.mapValue.fields || {})) {
      res[k] = firestoreToVal(v);
    }
    return res;
  }
  return null;
}

export function documentFieldsToObj(fields: Record<string, any> | undefined): Record<string, any> {
  if (!fields) return {};
  const res: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    res[k] = firestoreToVal(v);
  }
  return res;
}

export function objToDocumentFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = valToFirestore(v);
    }
  }
  return fields;
}

function stripUndefinedDeep<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return obj;
}

// ============================================================================
// CIRCUIT BREAKER & ERROR CLASSIFICATION (NO GLOBAL RACE)
// ============================================================================
let firestoreQuotaCircuitBreakerUntil = 0;

export function isFirestoreQuotaThrottled(): boolean {
  return Date.now() < firestoreQuotaCircuitBreakerUntil;
}

export function recordFirestoreQuotaExceeded(status = 429, message = 'RESOURCE_EXHAUSTED'): void {
  firestoreQuotaCircuitBreakerUntil = Date.now() + 60_000;
  console.warn(`[Firestore] Quota limit detected (${status}): ${message}. Backing off for 60s.`);
}

export function clearFirestoreQuotaCircuitBreaker(): void {
  firestoreQuotaCircuitBreakerUntil = 0;
}

export interface FirestoreOpResult<T = any> {
  ok: boolean;
  data?: T | null;
  statusCode: number;
  quotaExceeded?: boolean;
  permissionDenied?: boolean;
  notConfigured?: boolean;
  error?: string;
}

function classifyFirestoreError(err: any): {
  statusCode: number;
  quotaExceeded: boolean;
  permissionDenied: boolean;
  message: string;
} {
  const msg = String(err?.message || err?.details || err || 'Unknown Firestore error');
  const code = err?.code;

  if (
    code === 8 ||
    code === 'resource-exhausted' ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota exceeded') ||
    msg.includes('429')
  ) {
    recordFirestoreQuotaExceeded(429, msg);
    return {
      statusCode: 429,
      quotaExceeded: true,
      permissionDenied: false,
      message: 'Firebase Firestore quota exceeded (429 RESOURCE_EXHAUSTED).',
    };
  }

  if (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('403')
  ) {
    return {
      statusCode: 403,
      quotaExceeded: false,
      permissionDenied: true,
      message: 'Firestore permission denied (403 PERMISSION_DENIED).',
    };
  }

  return {
    statusCode: 500,
    quotaExceeded: false,
    permissionDenied: false,
    message: msg,
  };
}

// Short-lived per-workspace, per-client response cache (strictly scoped by `${workspaceId}:${clientId}`)
const clientDocCache = new Map<string, { client: Client; company: Company | null; cachedAt: number }>();
const CLIENT_CACHE_TTL_MS = 30_000;

export function invalidateClientCloudCache(clientId?: string, workspaceId: string = 'ws-main'): void {
  if (clientId) {
    clientDocCache.delete(`${workspaceId}:${clientId.toLowerCase().trim()}`);
  } else {
    clientDocCache.clear();
  }
}

// ============================================================================
// CORE DOCUMENT OPERATIONS (Firebase Admin SDK primary, Bearer REST fallback)
// ============================================================================
export async function saveDocToFirestoreDetailed(
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<FirestoreOpResult<boolean>> {
  if (isFirestoreQuotaThrottled()) {
    return {
      ok: false,
      statusCode: 429,
      quotaExceeded: true,
      error: 'Firestore quota circuit breaker active.',
    };
  }

  const payload = stripUndefinedDeep({
    ...data,
    id: docId,
    workspaceId,
    updatedAt: data.updatedAt || Date.now(),
  });

  if (isOfflineVitestMode()) {
    return { ok: true, data: true, statusCode: 200 };
  }

  // 1. Primary: Official Firebase Admin SDK (server-side Service Account authorization)
  if (isFirebaseAdminConfigured()) {
    const db = getAdminFirestore();
    if (db) {
      try {
        await db
          .collection('workspaces')
          .doc(workspaceId)
          .collection(collectionName)
          .doc(docId)
          .set(payload, { merge: true });
        return { ok: true, data: true, statusCode: 200 };
      } catch (err: any) {
        const classified = classifyFirestoreError(err);
        return {
          ok: false,
          statusCode: classified.statusCode,
          quotaExceeded: classified.quotaExceeded,
          permissionDenied: classified.permissionDenied,
          error: classified.message,
        };
      }
    }
  }

  // 2. Authenticated Caller REST Fallback (ONLY when caller supplied a genuine Firebase ID token)
  if (bearerIdToken) {
    const keyQuery = FIREBASE_API_KEY && !process.env.FIRESTORE_EMULATOR_HOST ? `?key=${FIREBASE_API_KEY}` : '';
    const url = `${getFirestoreRestBase()}/workspaces/${workspaceId}/${collectionName}/${docId}${keyQuery}`;
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${bearerIdToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields: objToDocumentFields(payload) }),
      });

      if (res.status === 429) {
        recordFirestoreQuotaExceeded(429, 'Firestore write quota exceeded (429 RESOURCE_EXHAUSTED).');
        return { ok: false, statusCode: 429, quotaExceeded: true, error: 'Firestore quota exceeded.' };
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const classified = classifyFirestoreError({ message: `${res.status} ${errText}` });
        return {
          ok: false,
          statusCode: res.status === 403 ? 403 : classified.statusCode,
          quotaExceeded: classified.quotaExceeded,
          permissionDenied: res.status === 403 || classified.permissionDenied,
          error: errText || classified.message,
        };
      }
      return { ok: true, data: true, statusCode: 200 };
    } catch (err: any) {
      return { ok: false, statusCode: 500, error: err?.message || 'Network error writing to Firestore.' };
    }
  }

  return {
    ok: false,
    statusCode: 503,
    notConfigured: true,
    error:
      'Firebase Admin SDK is not configured. Set FIREBASE_SERVICE_ACCOUNT_KEY (or FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY) in environment variables.',
  };
}

export async function saveDocToFirestore(
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  const res = await saveDocToFirestoreDetailed(collectionName, docId, data, workspaceId, bearerIdToken);
  return res.ok;
}

export async function getDocFromFirestoreDetailed<T = Record<string, any>>(
  collectionName: string,
  docId: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<FirestoreOpResult<T>> {
  if (isFirestoreQuotaThrottled()) {
    return {
      ok: false,
      data: null,
      statusCode: 429,
      quotaExceeded: true,
      error: 'Firestore quota circuit breaker active.',
    };
  }

  // 1. Primary: Official Firebase Admin SDK
  if (isFirebaseAdminConfigured()) {
    const db = getAdminFirestore();
    if (db) {
      try {
        const snap = await db
          .collection('workspaces')
          .doc(workspaceId)
          .collection(collectionName)
          .doc(docId)
          .get();

        if (!snap.exists) {
          return { ok: true, data: null, statusCode: 404 };
        }
        return { ok: true, data: snap.data() as T, statusCode: 200 };
      } catch (err: any) {
        const classified = classifyFirestoreError(err);
        return {
          ok: false,
          data: null,
          statusCode: classified.statusCode,
          quotaExceeded: classified.quotaExceeded,
          permissionDenied: classified.permissionDenied,
          error: classified.message,
        };
      }
    }
  }

  // 2. Authenticated Caller REST Fallback (using caller's own verified Firebase ID Token)
  if (bearerIdToken) {
    const keyQuery = FIREBASE_API_KEY && !process.env.FIRESTORE_EMULATOR_HOST ? `?key=${FIREBASE_API_KEY}` : '';
    const url = `${getFirestoreRestBase()}/workspaces/${workspaceId}/${collectionName}/${docId}${keyQuery}`;
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${bearerIdToken}` },
      });

      if (res.status === 404) {
        return { ok: true, data: null, statusCode: 404 };
      }
      if (res.status === 429) {
        recordFirestoreQuotaExceeded(429, 'Firestore read quota exceeded (429 RESOURCE_EXHAUSTED).');
        return { ok: false, data: null, statusCode: 429, quotaExceeded: true, error: 'Firestore quota exceeded.' };
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const classified = classifyFirestoreError({ message: `${res.status} ${errText}` });
        return {
          ok: false,
          data: null,
          statusCode: res.status === 403 ? 403 : classified.statusCode,
          quotaExceeded: classified.quotaExceeded,
          permissionDenied: res.status === 403 || classified.permissionDenied,
          error: errText || classified.message,
        };
      }
      const docJson = await res.json();
      return { ok: true, data: documentFieldsToObj(docJson.fields) as T, statusCode: 200 };
    } catch (err: any) {
      return {
        ok: false,
        data: null,
        statusCode: 500,
        error: err?.message || 'Network error reading from Firestore.',
      };
    }
  }

  return {
    ok: false,
    data: null,
    statusCode: 503,
    notConfigured: true,
    error: 'Firebase Admin SDK is not configured on this server.',
  };
}

export async function getDocFromFirestore(
  collectionName: string,
  docId: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<Record<string, any> | null> {
  const res = await getDocFromFirestoreDetailed(collectionName, docId, workspaceId, bearerIdToken);
  return res.data || null;
}

export async function deleteDocFromFirestore(
  collectionName: string,
  docId: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (isFirestoreQuotaThrottled()) return false;

  if (isOfflineVitestMode()) {
    return true;
  }

  if (isFirebaseAdminConfigured()) {
    const db = getAdminFirestore();
    if (db) {
      try {
        await db
          .collection('workspaces')
          .doc(workspaceId)
          .collection(collectionName)
          .doc(docId)
          .delete();
        return true;
      } catch (err: any) {
        classifyFirestoreError(err);
        return false;
      }
    }
  }

  if (bearerIdToken) {
    const keyQuery = FIREBASE_API_KEY && !process.env.FIRESTORE_EMULATOR_HOST ? `?key=${FIREBASE_API_KEY}` : '';
    const url = `${getFirestoreRestBase()}/workspaces/${workspaceId}/${collectionName}/${docId}${keyQuery}`;
    try {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearerIdToken}` },
      });
      return res.ok || res.status === 404;
    } catch {
      return false;
    }
  }

  return false;
}

// ============================================================================
// CLIENT-SCOPED COLLECTION QUERIES
// ============================================================================
export async function queryClientSubcollectionFromCloud<T = Record<string, any>>(
  collectionName: string,
  clientId: string,
  fieldName: string = 'clientId',
  workspaceId: string = 'ws-main'
): Promise<T[]> {
  if (!clientId || isFirestoreQuotaThrottled()) return [];
  if (!isFirebaseAdminConfigured()) return [];

  const db = getAdminFirestore();
  if (!db) return [];

  try {
    const snap = await db
      .collection('workspaces')
      .doc(workspaceId)
      .collection(collectionName)
      .where(fieldName, '==', clientId)
      .get();

    return snap.docs.map((d) => d.data() as T);
  } catch (err: any) {
    classifyFirestoreError(err);
    return [];
  }
}

export async function listWorkspaceCollectionFromCloud<T = Record<string, any>>(
  collectionName: string,
  workspaceId: string = 'ws-main'
): Promise<FirestoreOpResult<T[]>> {
  if (isFirestoreQuotaThrottled()) {
    return { ok: false, data: [], statusCode: 429, quotaExceeded: true, error: 'Quota throttled.' };
  }
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      data: [],
      statusCode: 503,
      notConfigured: true,
      error: 'Firebase Admin SDK is not configured.',
    };
  }

  const db = getAdminFirestore();
  if (!db) {
    return { ok: false, data: [], statusCode: 503, notConfigured: true, error: 'Admin Firestore unavailable.' };
  }

  try {
    const snap = await db.collection('workspaces').doc(workspaceId).collection(collectionName).get();
    const docs = snap.docs.map((d) => {
      const raw = { id: d.id, ...(d.data() as Record<string, any>) };
      if (collectionName === 'clients') return normalizeClientRecord(raw as any);
      if (collectionName === 'companies') return normalizeCompanyRecord(raw as any);
      if (collectionName === 'meetings') return normalizeMeetingRecord(raw as any);
      if (collectionName === 'leads') return normalizeLeadRecord(raw as any);
      if (collectionName === 'activities') return normalizeActivityRecord(raw as any);
      return raw;
    });
    return {
      ok: true,
      data: docs as T[],
      statusCode: 200,
    };
  } catch (err: any) {
    const classified = classifyFirestoreError(err);
    return {
      ok: false,
      data: [],
      statusCode: classified.statusCode,
      quotaExceeded: classified.quotaExceeded,
      permissionDenied: classified.permissionDenied,
      error: classified.message,
    };
  }
}

// ============================================================================
// DOMAIN RECORD HELPERS (Meetings, Leads, Activities, Email Records)
// ============================================================================
export async function saveMeetingToCloud(meeting: Meeting, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!meeting || !meeting.id) return false;
  const targetClientId = meeting.relatedClientId || (meeting as any).clientId;
  if (targetClientId) invalidateClientCloudCache(targetClientId, workspaceId);
  return saveDocToFirestore('meetings', meeting.id, meeting, workspaceId, bearerIdToken);
}

export async function deleteMeetingFromCloud(meetingId: string, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!meetingId) return false;
  return deleteDocFromFirestore('meetings', meetingId, workspaceId, bearerIdToken);
}

export async function saveLeadToCloud(lead: LeadDeal, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!lead || !lead.id) return false;
  if (lead.clientId) invalidateClientCloudCache(lead.clientId, workspaceId);
  return saveDocToFirestore('leads', lead.id, lead, workspaceId, bearerIdToken);
}

export async function deleteLeadFromCloud(leadId: string, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!leadId) return false;
  return deleteDocFromFirestore('leads', leadId, workspaceId, bearerIdToken);
}

export async function saveActivityToCloud(activity: LeadActivity, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!activity || !activity.id) return false;
  if (activity.clientId) invalidateClientCloudCache(activity.clientId, workspaceId);
  return saveDocToFirestore('activities', activity.id, activity, workspaceId, bearerIdToken);
}

export async function deleteActivityFromCloud(activityId: string, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!activityId) return false;
  return deleteDocFromFirestore('activities', activityId, workspaceId, bearerIdToken);
}

export async function saveEmailRecordToCloud(
  record: EmailOutreachStatsRecord,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!record || !record.id) return false;
  if (record.clientId) invalidateClientCloudCache(record.clientId, workspaceId);
  return saveDocToFirestore('emailOutreachRecords', record.id, record, workspaceId, bearerIdToken);
}

export async function deleteEmailRecordFromCloud(recordId: string, workspaceId: string = 'ws-main', bearerIdToken?: string): Promise<boolean> {
  if (!recordId) return false;
  return deleteDocFromFirestore('emailOutreachRecords', recordId, workspaceId, bearerIdToken);
}

// ============================================================================
// CLIENT & COMPANY AUTHORITATIVE PERSISTENCE
// ============================================================================
export async function saveClientToCloudDetailed(
  client: Client,
  company?: Company,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<FirestoreOpResult<boolean>> {
  if (!client || !client.id) {
    return { ok: false, statusCode: 400, error: 'Invalid client payload.' };
  }

  const now = Date.now();
  const clientPayload: Client = { ...client, updatedAt: client.updatedAt || now };

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    store.clients[client.id] = clientPayload;
    if (company && company.id) {
      store.companies[company.id] = { ...company, updatedAt: company.updatedAt || now };
    }
    invalidateClientCloudCache(client.id, workspaceId);
    return { ok: true, data: true, statusCode: 200 };
  }

  const clientRes = await saveDocToFirestoreDetailed('clients', client.id, clientPayload, workspaceId, bearerIdToken);
  if (!clientRes.ok) {
    return clientRes;
  }

  if (company && company.id) {
    const companyRes = await saveDocToFirestoreDetailed(
      'companies',
      company.id,
      { ...company, updatedAt: company.updatedAt || now },
      workspaceId,
      bearerIdToken
    );
    if (!companyRes.ok) {
      return companyRes;
    }
  }

  invalidateClientCloudCache(client.id, workspaceId);
  return { ok: true, data: true, statusCode: 200 };
}

export async function saveClientToCloud(
  client: Client,
  company?: Company,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  const res = await saveClientToCloudDetailed(client, company, workspaceId, bearerIdToken);
  return res.ok;
}

export async function getClientFromCloud(
  clientId: string,
  workspaceId: string = 'ws-main',
  forceRefresh: boolean = false,
  bearerIdToken?: string
): Promise<{
  client: Client | null;
  company: Company | null;
  quotaExceeded?: boolean;
  permissionDenied?: boolean;
  notConfigured?: boolean;
  errorCode?: number | null;
  errorMessage?: string;
}> {
  if (!clientId) return { client: null, company: null };
  const cleanId = clientId.trim();

  if (isFirestoreQuotaThrottled()) {
    return {
      client: null,
      company: null,
      quotaExceeded: true,
      errorCode: 429,
      errorMessage: 'Firestore quota circuit breaker active.',
    };
  }

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    const client =
      store.clients[cleanId] ||
      Object.values(store.clients).find((c) => c.id.toLowerCase() === cleanId.toLowerCase()) ||
      null;
    const company = client?.companyId ? store.companies[client.companyId] || null : null;
    return { client, company };
  }

  const cacheKey = `${workspaceId}:${cleanId.toLowerCase()}`;
  if (!forceRefresh) {
    const cached = clientDocCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CLIENT_CACHE_TTL_MS) {
      return { client: cached.client, company: cached.company };
    }
  }

  const clientRes = await getDocFromFirestoreDetailed<Client>('clients', cleanId, workspaceId, bearerIdToken);

  if (!clientRes.ok) {
    return {
      client: null,
      company: null,
      quotaExceeded: clientRes.quotaExceeded,
      permissionDenied: clientRes.permissionDenied,
      notConfigured: clientRes.notConfigured,
      errorCode: clientRes.statusCode,
      errorMessage: clientRes.error,
    };
  }

  const rawClient = clientRes.data || null;
  if (!rawClient) {
    return { client: null, company: null, errorCode: 404 };
  }
  const client = normalizeClientRecord({ ...rawClient, id: rawClient.id || cleanId });

  let company: Company | null = null;
  if (client.companyId) {
    const compRes = await getDocFromFirestoreDetailed<Company>(
      'companies',
      client.companyId,
      workspaceId,
      bearerIdToken
    );
    if (compRes.ok && compRes.data) {
      company = normalizeCompanyRecord({ ...compRes.data, id: compRes.data.id || client.companyId });
    }
  }

  clientDocCache.set(cacheKey, { client, company, cachedAt: Date.now() });
  return { client, company, errorCode: 200 };
}

export async function saveCompanyToCloud(
  company: Company,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!company || !company.id) return false;
  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    store.companies[company.id] = { ...company, updatedAt: Date.now() };
    return true;
  }
  return saveDocToFirestore('companies', company.id, company, workspaceId, bearerIdToken);
}

export async function getCompanyFromCloud(
  companyId: string,
  workspaceId: string = 'ws-main',
  _forceRefresh: boolean = false,
  bearerIdToken?: string
): Promise<Company | null> {
  if (!companyId) return null;
  if (isOfflineVitestMode()) {
    return loadPersistentStore().companies[companyId] || null;
  }
  const res = await getDocFromFirestoreDetailed<Company>('companies', companyId, workspaceId, bearerIdToken);
  return res.data || null;
}

// ============================================================================
// CLIENT AUTH MAPPINGS (Permanent UID <-> Client ID authorization)
// ============================================================================
export interface ClientAuthMapping {
  uid?: string;
  firebaseUid?: string;
  email: string;
  clientId: string;
  workspaceId?: string;
  clientName?: string;
  companyId?: string;
  role?: string;
  status?: 'active' | 'invited' | 'pending' | 'revoked' | string;
  updatedAt?: number;
  createdAt?: number;
}

export async function saveClientAuthMappingToCloud(
  mapping: ClientAuthMapping,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!mapping || !mapping.clientId) return false;
  const effectiveUid = (mapping.uid || mapping.firebaseUid || '').trim();
  if (!effectiveUid) return false;

  const sanitized: ClientAuthMapping = {
    ...mapping,
    uid: effectiveUid,
    firebaseUid: effectiveUid,
    workspaceId,
    updatedAt: Date.now(),
  };

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    store.mappings[effectiveUid] = sanitized;
    return true;
  }

  // Consolidated single-document write to clientAuthMappings/{uid} (saves Spark quota)
  const savedMapping = await saveDocToFirestore('clientAuthMappings', effectiveUid, sanitized, workspaceId, bearerIdToken);

  // Also ensure Firestore workspace member doc exists for security rule enforcement
  const role = mapping.role === 'client_guest' ? 'client_guest' : 'client_admin';
  const memberPayload = {
    id: effectiveUid,
    uid: effectiveUid,
    email: mapping.email,
    clientId: mapping.clientId,
    role,
    status: mapping.status || 'active',
    workspaceId,
    updatedAt: Date.now(),
  };
  await saveDocToFirestore('members', effectiveUid, memberPayload, workspaceId, bearerIdToken);

  return savedMapping;
}

export async function getClientAuthMappingByUid(
  uid: string,
  workspaceId: string = 'ws-main',
  _forceRefresh: boolean = false,
  bearerIdToken?: string
): Promise<ClientAuthMapping | null> {
  if (!uid) return null;
  const trimmedUid = uid.trim();

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    if (store.mappings[trimmedUid]) return store.mappings[trimmedUid];
    const matchingUser = Object.values(store.users).find((u) => u.firebaseUid === trimmedUid);
    if (matchingUser) {
      return {
        uid: trimmedUid,
        firebaseUid: trimmedUid,
        email: matchingUser.email,
        clientId: matchingUser.clientId,
        clientName: matchingUser.clientName,
        role: matchingUser.role,
        status: matchingUser.status,
      };
    }
    return null;
  }

  const mappingRes = await getDocFromFirestoreDetailed<ClientAuthMapping>(
    'clientAuthMappings',
    trimmedUid,
    workspaceId,
    bearerIdToken
  );
  if (mappingRes.ok && mappingRes.data) {
    return mappingRes.data;
  }

  return null;
}

// ============================================================================
// CLIENT PORTAL USER / INVITATION RECORDS
// ============================================================================
export async function savePortalUserToCloud(
  user: ClientPortalUser,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!user || !user.email) return false;
  const normalizedEmail = user.email.toLowerCase().trim();
  const docId = 'user_' + normalizedEmail.replace(/[^a-zA-Z0-9_]/g, '_');
  const sanitizedUser: ClientPortalUser = {
    id: user.id,
    email: normalizedEmail,
    name: user.name,
    clientId: user.clientId,
    clientName: user.clientName || '',
    role: user.role,
    status: user.status,
    invitedBy: user.invitedBy || 'admin',
    invitedAt: user.invitedAt || Date.now(),
    createdAt: user.createdAt || Date.now(),
    lastLoginAt: user.lastLoginAt || undefined,
    portalPasswordHash: user.portalPasswordHash || undefined,
    firebaseUid: user.firebaseUid || undefined,
    workspaceId: user.workspaceId || workspaceId,
  };

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    store.users[normalizedEmail] = sanitizedUser;
    if (user.firebaseUid) {
      store.mappings[user.firebaseUid.trim()] = {
        uid: user.firebaseUid.trim(),
        firebaseUid: user.firebaseUid.trim(),
        email: normalizedEmail,
        clientId: user.clientId,
        clientName: user.clientName || '',
        role: user.role,
        status: user.status,
        updatedAt: Date.now(),
      };
    }
    return true;
  }

  // Write to clientPortalUsers only (single write instead of 5 redundant writes)
  const saved = await saveDocToFirestore('clientPortalUsers', docId, sanitizedUser, workspaceId, bearerIdToken);
  if (user.firebaseUid) {
    await saveClientAuthMappingToCloud(
      {
        uid: user.firebaseUid,
        email: normalizedEmail,
        clientId: user.clientId,
        clientName: user.clientName,
        role: user.role,
        status: user.status,
      },
      workspaceId,
      bearerIdToken
    );
  }
  return saved;
}

export async function getPortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main',
  _forceRefresh: boolean = false,
  bearerIdToken?: string
): Promise<ClientPortalUser | null> {
  if (!email) return null;
  const normalizedEmail = email.toLowerCase().trim();
  const docId = 'user_' + normalizedEmail.replace(/[^a-zA-Z0-9_]/g, '_');

  if (isOfflineVitestMode()) {
    return loadPersistentStore().users[normalizedEmail] || null;
  }

  const res = await getDocFromFirestoreDetailed<ClientPortalUser>('clientPortalUsers', docId, workspaceId, bearerIdToken);
  if (res.ok && res.data) return res.data;

  const legacyRes = await getDocFromFirestoreDetailed<ClientPortalUser>('portalUsers', docId, workspaceId, bearerIdToken);
  return legacyRes.data || null;
}

export async function deletePortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!email) return false;
  const normalizedEmail = email.toLowerCase().trim();
  const docId = 'user_' + normalizedEmail.replace(/[^a-zA-Z0-9_]/g, '_');

  if (isOfflineVitestMode()) {
    delete loadPersistentStore().users[normalizedEmail];
    return true;
  }

  return deleteDocFromFirestore('clientPortalUsers', docId, workspaceId, bearerIdToken);
}

// ============================================================================
// DIRECT ACCESS LINKS
// ============================================================================
export async function saveDirectLinkToCloud(
  link: ClientDirectAccessLink,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!link || !link.tokenHash || !link.clientId) return false;

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    store.directLinks[link.tokenHash] = link;
    if (store.clients[link.clientId]) {
      store.clients[link.clientId].directAccessLink = link;
    }
    return true;
  }

  const saved = await saveDocToFirestore('clientDirectLinks', link.tokenHash, link, workspaceId, bearerIdToken);
  if (saved) {
    const { client } = await getClientFromCloud(link.clientId, workspaceId, true, bearerIdToken);
    if (client) {
      client.directAccessLink = link;
      await saveClientToCloud(client, undefined, workspaceId, bearerIdToken);
    }
  }
  return saved;
}

export async function getDirectLinkFromCloudByHash(
  tokenHash: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<ClientDirectAccessLink | null> {
  if (!tokenHash) return null;
  const trimmed = tokenHash.trim();

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    if (store.directLinks[trimmed]) return store.directLinks[trimmed];
    for (const c of Object.values(store.clients)) {
      if (c.directAccessLink && c.directAccessLink.tokenHash === trimmed) {
        return c.directAccessLink;
      }
    }
    return null;
  }

  const res = await getDocFromFirestoreDetailed<ClientDirectAccessLink>(
    'clientDirectLinks',
    trimmed,
    workspaceId,
    bearerIdToken
  );
  return res.data || null;
}

export async function getDirectLinkFromCloudByClient(
  clientId: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<ClientDirectAccessLink | null> {
  if (!clientId) return null;

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    if (store.clients[clientId]?.directAccessLink) return store.clients[clientId].directAccessLink;
    return Object.values(store.directLinks).find((l) => l.clientId === clientId && l.status !== 'revoked') || null;
  }

  const { client } = await getClientFromCloud(clientId, workspaceId, true, bearerIdToken);
  return client?.directAccessLink || null;
}

export async function revokeDirectLinkInCloud(
  clientId: string,
  tokenHash?: string,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!clientId) return false;

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    if (store.clients[clientId]?.directAccessLink) {
      store.clients[clientId].directAccessLink!.status = 'revoked';
      store.clients[clientId].directAccessLink!.revokedAt = Date.now();
    }
    for (const [hash, l] of Object.entries(store.directLinks)) {
      if (l.clientId === clientId || (tokenHash && hash === tokenHash)) {
        l.status = 'revoked';
        l.revokedAt = Date.now();
      }
    }
    return true;
  }

  if (tokenHash) {
    await saveDocToFirestore(
      'clientDirectLinks',
      tokenHash,
      { status: 'revoked', revokedAt: Date.now(), clientId },
      workspaceId,
      bearerIdToken
    );
  }

  const { client } = await getClientFromCloud(clientId, workspaceId, true, bearerIdToken);
  if (client && client.directAccessLink) {
    client.directAccessLink.status = 'revoked';
    client.directAccessLink.revokedAt = Date.now();
    if (client.directAccessLink.tokenHash) {
      await saveDocToFirestore(
        'clientDirectLinks',
        client.directAccessLink.tokenHash,
        client.directAccessLink,
        workspaceId,
        bearerIdToken
      );
    }
    await saveClientToCloud(client, undefined, workspaceId, bearerIdToken);
  }

  return true;
}

export async function updateDirectLinkExpiryInCloud(
  clientId: string,
  expiresAt: number | null,
  workspaceId: string = 'ws-main',
  bearerIdToken?: string
): Promise<boolean> {
  if (!clientId) return false;

  if (isOfflineVitestMode()) {
    const store = loadPersistentStore();
    if (store.clients[clientId]?.directAccessLink) {
      store.clients[clientId].directAccessLink!.expiresAt = expiresAt;
      store.clients[clientId].directAccessLink!.status =
        expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
    }
    for (const l of Object.values(store.directLinks)) {
      if (l.clientId === clientId && l.status !== 'revoked') {
        l.expiresAt = expiresAt;
        l.status = expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
      }
    }
    return true;
  }

  const { client } = await getClientFromCloud(clientId, workspaceId, true, bearerIdToken);
  if (client && client.directAccessLink) {
    client.directAccessLink.expiresAt = expiresAt;
    client.directAccessLink.status = expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
    await saveClientToCloud(client, undefined, workspaceId, bearerIdToken);
    if (client.directAccessLink.tokenHash) {
      await saveDocToFirestore(
        'clientDirectLinks',
        client.directAccessLink.tokenHash,
        client.directAccessLink,
        workspaceId,
        bearerIdToken
      );
    }
  }

  return true;
}
