import { Client, Company, LeadDeal, Meeting, LeadActivity, EmailOutreachStatsRecord, ClientPortalUser, ClientDirectAccessLink } from '@/types/revrecovery';
import seedAuthStore from '@/data/client_auth_store.json';

// Safe server-side Node module accessor (prevents webpack browser bundling errors)
function getNodeFs() {
  if (typeof window === 'undefined') {
    try {
      return require('fs');
    } catch {
      return null;
    }
  }
  return null;
}

function getNodePath() {
  if (typeof window === 'undefined') {
    try {
      return require('path');
    } catch {
      return null;
    }
  }
  return null;
}

const FIREBASE_API_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBUd4q19huYhVmL0lKXWIJuLmB0j1TzEGM';
const FIREBASE_PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'notion-f316c';
const SYSTEM_ADMIN_EMAIL = 'system.admin@notion-f316c.internal';
const SYSTEM_ADMIN_PASS = 'WorknestCloudSync2026!';

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

// ============================================================================
// RESILIENT SERVER-SIDE PERSISTENT AUTH STORE
// Ensures clients and authorization mappings survive server restarts, Vercel
// cold starts, and Cloud Firestore quota limits (e.g. 429 RESOURCE_EXHAUSTED).
// ============================================================================
export interface PersistentAuthStore {
  users: Record<string, ClientPortalUser>;
  clients: Record<string, Client>;
  companies: Record<string, Company>;
  mappings: Record<string, ClientAuthMapping>;
  directLinks: Record<string, ClientDirectAccessLink>;
}

let memoryStoreCache: PersistentAuthStore | null = null;

function getPersistentFilePath(): string {
  const p = getNodePath();
  if (p && typeof process !== 'undefined' && process.cwd) {
    return p.join(process.cwd(), 'src', 'data', 'client_auth_store.json');
  }
  return '/tmp/client_auth_store.json';
}

function getTmpFilePath(): string {
  try {
    const osMod = typeof window === 'undefined' ? require('os') : null;
    const p = getNodePath();
    if (osMod && p && osMod.tmpdir) {
      return p.join(osMod.tmpdir(), 'client_auth_store.json');
    }
  } catch (e) { }
  return '/tmp/client_auth_store.json';
}

export function loadPersistentStore(): PersistentAuthStore {
  if (memoryStoreCache) return memoryStoreCache;
  let data: PersistentAuthStore = {
    users: { ...((seedAuthStore as any)?.users || {}) },
    clients: { ...((seedAuthStore as any)?.clients || {}) },
    companies: { ...((seedAuthStore as any)?.companies || {}) },
    mappings: { ...((seedAuthStore as any)?.mappings || {}) },
    directLinks: { ...((seedAuthStore as any)?.directLinks || {}) },
  };

  try {
    const fsMod = getNodeFs();
    if (fsMod) {
      const persistentPath = getPersistentFilePath();
      const tmpPath = getTmpFilePath();

      if (fsMod.existsSync(persistentPath)) {
        try {
          const raw = fsMod.readFileSync(persistentPath, 'utf8');
          const parsed = JSON.parse(raw);
          data = {
            users: { ...data.users, ...(parsed.users || {}) },
            clients: { ...data.clients, ...(parsed.clients || {}) },
            companies: { ...data.companies, ...(parsed.companies || {}) },
            mappings: { ...data.mappings, ...(parsed.mappings || {}) },
            directLinks: { ...data.directLinks, ...(parsed.directLinks || {}) },
          };
        } catch (e) {}
      }

      if (fsMod.existsSync(tmpPath)) {
        try {
          const raw = fsMod.readFileSync(tmpPath, 'utf8');
          const parsed = JSON.parse(raw);
          data = {
            users: { ...data.users, ...(parsed.users || {}) },
            clients: { ...data.clients, ...(parsed.clients || {}) },
            companies: { ...data.companies, ...(parsed.companies || {}) },
            mappings: { ...data.mappings, ...(parsed.mappings || {}) },
            directLinks: { ...data.directLinks, ...(parsed.directLinks || {}) },
          };
        } catch (e) {}
      } else if (fsMod.existsSync('/tmp/client_auth_store.json')) {
        try {
          const raw = fsMod.readFileSync('/tmp/client_auth_store.json', 'utf8');
          const parsed = JSON.parse(raw);
          data = {
            users: { ...data.users, ...(parsed.users || {}) },
            clients: { ...data.clients, ...(parsed.clients || {}) },
            companies: { ...data.companies, ...(parsed.companies || {}) },
            mappings: { ...data.mappings, ...(parsed.mappings || {}) },
            directLinks: { ...data.directLinks, ...(parsed.directLinks || {}) },
          };
        } catch (e) {}
      }
    }
  } catch (err) {
    console.warn('Notice reading persistent auth store:', err);
  }

  memoryStoreCache = data;
  return memoryStoreCache;
}

export function savePersistentStore(store: PersistentAuthStore): void {
  if (!store) return;
  memoryStoreCache = store;

  // In Vitest unit testing, maintain in-memory only to prevent cross-test state pollution
  if (process.env.VITEST) return;

  try {
    const fsMod = getNodeFs();
    const pMod = getNodePath();
    if (fsMod) {
      const json = JSON.stringify(store, null, 2);
      const tmpPath = getTmpFilePath();

      // Write to OS temp dir (writable in Vercel serverless / Linux / Windows)
      try {
        fsMod.writeFileSync(tmpPath, json, 'utf8');
      } catch (tmpErr) { }

      if (tmpPath !== '/tmp/client_auth_store.json') {
        try {
          fsMod.writeFileSync('/tmp/client_auth_store.json', json, 'utf8');
        } catch (e) { }
      }

      // Attempt write to project src/data
      try {
        const persistentPath = getPersistentFilePath();
        const dir = pMod ? pMod.dirname(persistentPath) : persistentPath.substring(0, Math.max(persistentPath.lastIndexOf('/'), persistentPath.lastIndexOf('\\')));
        if (!fsMod.existsSync(dir)) fsMod.mkdirSync(dir, { recursive: true });
        fsMod.writeFileSync(persistentPath, json, 'utf8');
      } catch (fileErr) { }
    }
  } catch (err) {
    console.warn('Notice writing persistent auth store:', err);
  }
}


/**
 * Serializes standard JS value into Firestore REST API Value representation
 */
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

/**
 * Deserializes Firestore REST API Value representation back to standard JS value
 */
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

// Circuit breaker to protect Firebase Firestore quota from infinite retry storms or 429 errors
let firestoreQuotaCircuitBreakerUntil = 0;
let lastFirestoreErrorCode: number | null = null;
let lastFirestoreErrorMessage: string | null = null;

export function isFirestoreQuotaThrottled(): boolean {
  return Date.now() < firestoreQuotaCircuitBreakerUntil;
}

export function recordFirestoreQuotaExceeded(status = 429, message = 'RESOURCE_EXHAUSTED'): void {
  // Back off Firestore REST requests for 60 seconds
  firestoreQuotaCircuitBreakerUntil = Date.now() + 60_000;
  lastFirestoreErrorCode = status;
  lastFirestoreErrorMessage = message;
  console.warn('[Firestore] Quota limit detected. Activating 60-second circuit breaker. Serving from persistent store.');
}

export function getLastFirestoreError(): { code: number | null; message: string | null } {
  return { code: lastFirestoreErrorCode, message: lastFirestoreErrorMessage };
}

/**
 * Gets a valid Firebase Auth ID Token for Cloud Firestore REST requests
 */
export async function getCloudAuthToken(): Promise<string | null> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: SYSTEM_ADMIN_EMAIL,
          password: SYSTEM_ADMIN_PASS,
          returnSecureToken: true,
        }),
      }
    );

    const data = await res.json();
    if (res.ok && data.idToken) {
      cachedToken = data.idToken;
      // Expires in 3600 seconds; refresh after 3000 seconds
      tokenExpiresAt = Date.now() + 3000 * 1000;
      return cachedToken;
    } else {
      console.warn('Failed to obtain cloud admin auth token:', data);
      return null;
    }
  } catch (err) {
    console.error('Error authenticating system admin for cloud sync:', err);
    return null;
  }
}

/**
 * Saves a document to Cloud Firestore
 */
export async function saveDocToFirestore(
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (isFirestoreQuotaThrottled()) {
    return false;
  }

  const idToken = await getCloudAuthToken();
  if (!idToken) return false;

  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/workspaces/${workspaceId}/${collectionName}/${docId}?key=${FIREBASE_API_KEY}`;
  const fields = objToDocumentFields({ ...data, id: docId, updatedAt: Date.now() });

  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });

    if (res.status === 401) {
      cachedToken = null;
      tokenExpiresAt = 0;
      return false;
    }

    if (res.status === 429) {
      recordFirestoreQuotaExceeded(429, 'Firestore write quota exceeded (429 RESOURCE_EXHAUSTED).');
      return false;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (errText.includes('RESOURCE_EXHAUSTED') || errText.includes('Quota exceeded')) {
        recordFirestoreQuotaExceeded(429, errText);
      } else {
        lastFirestoreErrorCode = res.status;
        lastFirestoreErrorMessage = errText;
        console.warn(`Firestore write failed on ${collectionName}/${docId} (${res.status}):`, errText);
      }
      return false;
    }

    lastFirestoreErrorCode = null;
    lastFirestoreErrorMessage = null;
    return true;
  } catch (err: any) {
    console.error(`Network error writing to ${collectionName}/${docId}:`, err);
    lastFirestoreErrorCode = 500;
    lastFirestoreErrorMessage = err?.message || 'Network error writing to Firestore';
    return false;
  }
}

/**
 * Reads a document from Cloud Firestore
 */
export async function getDocFromFirestore(
  collectionName: string,
  docId: string,
  workspaceId: string = 'ws-main'
): Promise<Record<string, any> | null> {
  if (isFirestoreQuotaThrottled()) {
    return null;
  }

  const idToken = await getCloudAuthToken();
  if (!idToken) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/workspaces/${workspaceId}/${collectionName}/${docId}?key=${FIREBASE_API_KEY}`;

  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (res.status === 401) {
      cachedToken = null;
      tokenExpiresAt = 0;
      return null;
    }

    if (res.status === 404) {
      lastFirestoreErrorCode = 404;
      return null;
    }

    if (res.status === 429) {
      recordFirestoreQuotaExceeded(429, 'Firestore read quota exceeded (429 RESOURCE_EXHAUSTED).');
      return null;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (errText.includes('RESOURCE_EXHAUSTED') || errText.includes('Quota exceeded')) {
        recordFirestoreQuotaExceeded(429, errText);
      } else {
        lastFirestoreErrorCode = res.status;
        lastFirestoreErrorMessage = errText;
        console.warn(`Firestore read failed on ${collectionName}/${docId} (${res.status})`);
      }
      return null;
    }

    lastFirestoreErrorCode = null;
    lastFirestoreErrorMessage = null;
    const data = await res.json();
    return documentFieldsToObj(data.fields);
  } catch (err: any) {
    console.error(`Network error reading from ${collectionName}/${docId}:`, err);
    lastFirestoreErrorCode = 500;
    lastFirestoreErrorMessage = err?.message || 'Network error reading from Firestore';
    return null;
  }
}

/**
 * Deletes a document from Cloud Firestore
 */
export async function deleteDocFromFirestore(
  collectionName: string,
  docId: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  const idToken = await getCloudAuthToken();
  if (!idToken) return false;

  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/workspaces/${workspaceId}/${collectionName}/${docId}?key=${FIREBASE_API_KEY}`;

  try {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    return res.ok || res.status === 404;
  } catch (err) {
    console.error(`Network error deleting from ${collectionName}/${docId}:`, err);
    return false;
  }
}

/**
 * Saves a meeting to Cloud Firestore
 */
export async function saveMeetingToCloud(
  meeting: Meeting,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!meeting || !meeting.id) return false;
  return saveDocToFirestore('meetings', meeting.id, meeting, workspaceId);
}

/**
 * Deletes a meeting from Cloud Firestore
 */
export async function deleteMeetingFromCloud(
  meetingId: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!meetingId) return false;
  return deleteDocFromFirestore('meetings', meetingId, workspaceId);
}

/**
 * Saves a lead/deal to Cloud Firestore
 */
export async function saveLeadToCloud(
  lead: LeadDeal,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!lead || !lead.id) return false;
  return saveDocToFirestore('leads', lead.id, lead, workspaceId);
}

/**
 * Deletes a lead/deal from Cloud Firestore
 */
export async function deleteLeadFromCloud(
  leadId: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!leadId) return false;
  return deleteDocFromFirestore('leads', leadId, workspaceId);
}

/**
 * Saves an activity to Cloud Firestore
 */
export async function saveActivityToCloud(
  activity: LeadActivity,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!activity || !activity.id) return false;
  return saveDocToFirestore('activities', activity.id, activity, workspaceId);
}

/**
 * Deletes an activity from Cloud Firestore
 */
export async function deleteActivityFromCloud(
  activityId: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!activityId) return false;
  return deleteDocFromFirestore('activities', activityId, workspaceId);
}

/**
 * Saves an email outreach statistics record to Cloud Firestore
 */
export async function saveEmailRecordToCloud(
  record: EmailOutreachStatsRecord,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!record || !record.id) return false;
  return saveDocToFirestore('emailOutreachRecords', record.id, record, workspaceId);
}

/**
 * Deletes an email outreach statistics record from Cloud Firestore
 */
export async function deleteEmailRecordFromCloud(
  recordId: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!recordId) return false;
  return deleteDocFromFirestore('emailOutreachRecords', recordId, workspaceId);
}

/**
 * Saves a client and associated company to Cloud Firestore and resilient persistent store
 */
export async function saveClientToCloud(
  client: Client,
  company?: Company,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!client || !client.id) return false;

  // 1. Immediately persist to resilient local auth store (survives restarts & 429 quota limits)
  try {
    const store = loadPersistentStore();
    store.clients[client.id] = { ...client, updatedAt: Date.now() };
    if (company && company.id) {
      store.companies[company.id] = { ...company, updatedAt: Date.now() };
    }
    savePersistentStore(store);
  } catch (storeErr) {
    console.warn('Persistent store client write notice:', storeErr);
  }

  // 2. Persist to Cloud Firestore
  const clientSaved = await saveDocToFirestore('clients', client.id, client, workspaceId);

  if (company && company.id) {
    await saveDocToFirestore('companies', company.id, company, workspaceId);
  }

  return clientSaved;
}

const clientFetchTimestamps = new Map<string, number>();
const CLIENT_CLOUD_REFRESH_INTERVAL_MS = 60000;

/**
 * Fetches a client and associated company from Cloud Firestore or resilient persistent store.
 * Optimized with smart in-memory caching to operate within Firebase Spark free tier limits.
 */
export async function getClientFromCloud(
  clientId: string,
  workspaceId: string = 'ws-main',
  forceRefresh: boolean = false
): Promise<{
  client: Client | null;
  company: Company | null;
  quotaExceeded?: boolean;
  errorCode?: number | null;
}> {
  if (!clientId) return { client: null, company: null };

  const store = loadPersistentStore();
  let client: Client | null = store.clients[clientId] || null;
  if (!client) {
    const found = Object.values(store.clients).find(
      (c) => c.id.toLowerCase() === clientId.toLowerCase()
    );
    if (found) client = found;
  }

  let company: Company | null =
    client && client.companyId ? store.companies[client.companyId] || null : null;

  const cacheKey = clientId.toLowerCase().trim();
  const lastFetch = clientFetchTimestamps.get(cacheKey) || 0;
  const isFresh = Date.now() - lastFetch < CLIENT_CLOUD_REFRESH_INTERVAL_MS;

  // 1. Serve immediately from persistent store if fresh or if quota circuit breaker is active (0 Firestore reads)
  if (client && company && !forceRefresh && (isFresh || isFirestoreQuotaThrottled())) {
    return { client, company };
  }

  let clientQuotaExceeded = false;
  let clientErrorCode: number | null = null;

  // 2. Query Cloud Firestore only if not quota throttled
  if (!isFirestoreQuotaThrottled()) {
    try {
      const rawClient = await getDocFromFirestore('clients', clientId, workspaceId);
      clientFetchTimestamps.set(cacheKey, Date.now());
      if (rawClient) {
        client = rawClient as Client;
        store.clients[client.id] = client;
      } else {
        const lastErr = getLastFirestoreError();
        clientErrorCode = lastErr.code;
        if (lastErr.code === 429) {
          clientQuotaExceeded = true;
        }
      }
    } catch (err) {
      console.warn('Notice reading client from Firestore:', err);
    }
  }

  // 3. Fall back to resilient persistent store if Firestore read returned null / 429
  if (!client) {
    if (store.clients[clientId]) {
      client = store.clients[clientId];
    } else {
      const foundClient = Object.values(store.clients).find(
        (c) => c.id.toLowerCase() === clientId.toLowerCase()
      );
      if (foundClient) client = foundClient;
    }
  }

  if (client && client.companyId) {
    if (!company || forceRefresh) {
      if (!isFirestoreQuotaThrottled()) {
        try {
          const rawCompany = await getDocFromFirestore('companies', client.companyId, workspaceId);
          if (rawCompany) {
            company = rawCompany as Company;
            store.companies[company.id] = company;
          }
        } catch (err) {
          console.warn('Notice reading company from Firestore:', err);
        }
      }

      if (!company) {
        company = store.companies[client.companyId] || null;
      }
    }
  }

  return { client, company, quotaExceeded: clientQuotaExceeded, errorCode: clientErrorCode };
}

/**
 * Saves a company to Cloud Firestore and resilient persistent store
 */
export async function saveCompanyToCloud(
  company: Company,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!company || !company.id) return false;

  try {
    const store = loadPersistentStore();
    store.companies[company.id] = { ...company, updatedAt: Date.now() };
    savePersistentStore(store);
  } catch (e) { }

  return saveDocToFirestore('companies', company.id, company, workspaceId);
}

/**
 * Reads a company from Cloud Firestore or resilient persistent store
 */
export async function getCompanyFromCloud(
  companyId: string,
  workspaceId: string = 'ws-main',
  forceRefresh: boolean = false
): Promise<Company | null> {
  if (!companyId) return null;

  const store = loadPersistentStore();
  if (store.companies[companyId] && !forceRefresh) {
    return store.companies[companyId];
  }

  if (!isFirestoreQuotaThrottled()) {
    try {
      const raw = await getDocFromFirestore('companies', companyId, workspaceId);
      if (raw) {
        const comp = raw as Company;
        store.companies[comp.id] = comp;
        return comp;
      }
    } catch (e) { }
  }

  return store.companies[companyId] || null;
}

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

/**
 * Saves a permanent client authorization mapping by Firebase Auth UID and email in Cloud Firestore & persistent store
 */
export async function saveClientAuthMappingToCloud(
  mapping: ClientAuthMapping,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!mapping || !mapping.clientId) return false;
  const effectiveUid = mapping.uid || mapping.firebaseUid;
  const sanitized = {
    ...mapping,
    uid: effectiveUid,
    workspaceId,
    updatedAt: Date.now(),
  };

  // 1. Immediately update persistent local store
  try {
    const store = loadPersistentStore();
    if (effectiveUid) {
      store.mappings[effectiveUid.trim()] = sanitized;
    }
    if (mapping.email) {
      const existingUser = store.users[mapping.email.toLowerCase().trim()];
      if (existingUser) {
        store.users[mapping.email.toLowerCase().trim()] = {
          ...existingUser,
          firebaseUid: effectiveUid,
          clientId: mapping.clientId,
        };
      }
    }
    savePersistentStore(store);
  } catch (storeErr) {
    console.warn('Persistent store mapping notice:', storeErr);
  }

  let saved = true;
  // 2. Save under clientPortalUsers and portalUsers
  if (mapping.email) {
    const emailDocId = 'user_' + mapping.email.toLowerCase().trim().replace(/[^a-zA-Z0-9_]/g, '_');
    saved = (await saveDocToFirestore('clientPortalUsers', emailDocId, sanitized, workspaceId)) && saved;
    saved = (await saveDocToFirestore('portalUsers', emailDocId, sanitized, workspaceId)) && saved;
  }

  // 3. Save under clientPortalUsers/uid_<uid> and clientAuthMappings collection for direct UID lookup
  if (effectiveUid) {
    const uidDocId = 'uid_' + effectiveUid.trim();
    saved = (await saveDocToFirestore('clientPortalUsers', uidDocId, sanitized, workspaceId)) && saved;
    saved = (await saveDocToFirestore('portalUsers', uidDocId, sanitized, workspaceId)) && saved;
    saved = (await saveDocToFirestore('clientAuthMappings', effectiveUid.trim(), sanitized, workspaceId)) && saved;
  }

  return saved;
}

/**
 * Looks up client authorization mapping by Firebase Auth UID from persistent store or Cloud Firestore
 */
export async function getClientAuthMappingByUid(
  uid: string,
  workspaceId: string = 'ws-main',
  forceRefresh: boolean = false
): Promise<ClientAuthMapping | null> {
  if (!uid) return null;
  const trimmedUid = uid.trim();
  const store = loadPersistentStore();

  // 1. Check resilient persistent store first (0 Firestore reads)
  if (!forceRefresh) {
    if (store.mappings[trimmedUid]) {
      return store.mappings[trimmedUid];
    }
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
  }

  if (isFirestoreQuotaThrottled()) {
    return store.mappings[trimmedUid] || null;
  }

  // 2. Check Cloud Firestore clientAuthMappings
  try {
    const rawMapping = await getDocFromFirestore('clientAuthMappings', trimmedUid, workspaceId);
    if (rawMapping) {
      const mapping = rawMapping as ClientAuthMapping;
      store.mappings[trimmedUid] = mapping;
      return mapping;
    }
  } catch (e) { }

  // 3. Check clientPortalUsers/uid_<uid>
  try {
    const rawClientPortalUser = await getDocFromFirestore('clientPortalUsers', 'uid_' + trimmedUid, workspaceId);
    if (rawClientPortalUser) {
      const mapping = rawClientPortalUser as ClientAuthMapping;
      store.mappings[trimmedUid] = mapping;
      return mapping;
    }
  } catch (e) { }

  return store.mappings[trimmedUid] || null;
}

/**
 * Saves a client portal user permanently to Cloud Firestore & resilient persistent store
 * Note: Never stores plaintext passwords; only secure portalPasswordHash
 */
export async function savePortalUserToCloud(
  user: ClientPortalUser,
  workspaceId: string = 'ws-main'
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

  // 1. Immediately persist to resilient local auth store (survives server cold starts & 429 quota)
  try {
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
    savePersistentStore(store);
  } catch (storeErr) {
    console.warn('Persistent store portalUser write notice:', storeErr);
  }

  // 2. Persist to Cloud Firestore: both clientPortalUsers (matching rules) and portalUsers
  let saved = await saveDocToFirestore('clientPortalUsers', docId, sanitizedUser, workspaceId);
  saved = (await saveDocToFirestore('portalUsers', docId, sanitizedUser, workspaceId)) || saved;

  // If user has firebaseUid, also index under uid_<firebaseUid> and clientAuthMappings
  if (user.firebaseUid) {
    const uidTrimmed = user.firebaseUid.trim();
    await saveDocToFirestore('clientPortalUsers', 'uid_' + uidTrimmed, sanitizedUser, workspaceId);
    await saveDocToFirestore('portalUsers', 'uid_' + uidTrimmed, sanitizedUser, workspaceId);
    await saveDocToFirestore('clientAuthMappings', uidTrimmed, sanitizedUser, workspaceId);
  }

  return saved;
}

/**
 * Reads a client portal user permanently from resilient persistent store or Cloud Firestore by email
 */
export async function getPortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main',
  forceRefresh: boolean = false
): Promise<ClientPortalUser | null> {
  if (!email) return null;
  const normalizedEmail = email.toLowerCase().trim();
  const docId = 'user_' + normalizedEmail.replace(/[^a-zA-Z0-9_]/g, '_');

  const store = loadPersistentStore();

  // 1. Check persistent store first (0 Firestore reads)
  if (!forceRefresh) {
    if (store.users[normalizedEmail]) {
      return store.users[normalizedEmail];
    }
    const matching = Object.values(store.users).find((u) => u.email.toLowerCase().trim() === normalizedEmail);
    if (matching) return matching;
  }

  if (isFirestoreQuotaThrottled()) {
    return store.users[normalizedEmail] || null;
  }

  // 2. Check Cloud Firestore clientPortalUsers
  try {
    const rawClientPortalUser = await getDocFromFirestore('clientPortalUsers', docId, workspaceId);
    if (rawClientPortalUser) {
      const user = rawClientPortalUser as ClientPortalUser;
      store.users[normalizedEmail] = user;
      return user;
    }
  } catch (e) { }

  // 3. Check Cloud Firestore portalUsers
  try {
    const raw = await getDocFromFirestore('portalUsers', docId, workspaceId);
    if (raw) {
      const user = raw as ClientPortalUser;
      store.users[normalizedEmail] = user;
      return user;
    }
  } catch (e) { }

  return store.users[normalizedEmail] || null;
}

/**
 * Deletes a client portal user from Cloud Firestore and persistent store
 */
export async function deletePortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!email) return false;
  const normalizedEmail = email.toLowerCase().trim();
  const docId = 'user_' + normalizedEmail.replace(/[^a-zA-Z0-9_]/g, '_');

  try {
    const store = loadPersistentStore();
    delete store.users[normalizedEmail];
    savePersistentStore(store);
  } catch (e) { }

  await deleteDocFromFirestore('clientPortalUsers', docId, workspaceId);
  return deleteDocFromFirestore('portalUsers', docId, workspaceId);
}

/**
 * Saves a direct access link to Cloud Firestore and persistent store
 */
export async function saveDirectLinkToCloud(
  link: ClientDirectAccessLink,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!link || !link.tokenHash || !link.clientId) return false;

  // 1. Immediately persist to resilient local auth store
  try {
    const store = loadPersistentStore();
    if (!store.directLinks) store.directLinks = {};
    store.directLinks[link.tokenHash] = link;
    if (store.clients[link.clientId]) {
      store.clients[link.clientId].directAccessLink = link;
    }
    savePersistentStore(store);
  } catch (storeErr) {
    console.warn('Persistent store directLink notice:', storeErr);
  }

  // 2. Persist to Cloud Firestore under clientDirectLinks/{tokenHash}
  let saved = await saveDocToFirestore('clientDirectLinks', link.tokenHash, link, workspaceId);

  // 3. Update client record with directAccessLink in Firestore
  try {
    const { client } = await getClientFromCloud(link.clientId, workspaceId);
    if (client) {
      client.directAccessLink = link;
      await saveClientToCloud(client, undefined, workspaceId);
    }
  } catch (e) {}

  return saved;
}

/**
 * Reads a direct access link by token hash from Cloud Firestore or persistent store
 */
export async function getDirectLinkFromCloudByHash(
  tokenHash: string,
  workspaceId: string = 'ws-main'
): Promise<ClientDirectAccessLink | null> {
  if (!tokenHash) return null;
  const trimmed = tokenHash.trim();

  // 1. Check resilient persistent store first (0 Firestore reads)
  const store = loadPersistentStore();
  if (store.directLinks && store.directLinks[trimmed]) {
    return store.directLinks[trimmed];
  }

  for (const c of Object.values(store.clients)) {
    if (c.directAccessLink && c.directAccessLink.tokenHash === trimmed) {
      return c.directAccessLink;
    }
  }

  if (isFirestoreQuotaThrottled()) {
    return null;
  }

  // 2. Fall back to Cloud Firestore clientDirectLinks
  try {
    const rawLink = await getDocFromFirestore('clientDirectLinks', trimmed, workspaceId);
    if (rawLink) {
      const link = rawLink as ClientDirectAccessLink;
      if (!store.directLinks) store.directLinks = {};
      store.directLinks[trimmed] = link;
      return link;
    }
  } catch (e) {}

  return null;
}

/**
 * Reads the direct access link for a specific client
 */
export async function getDirectLinkFromCloudByClient(
  clientId: string,
  workspaceId: string = 'ws-main'
): Promise<ClientDirectAccessLink | null> {
  if (!clientId) return null;

  // 1. Check persistent store first (0 Firestore reads)
  const store = loadPersistentStore();
  if (store.clients[clientId]?.directAccessLink) {
    return store.clients[clientId].directAccessLink;
  }

  if (store.directLinks) {
    const found = Object.values(store.directLinks).find((l) => l.clientId === clientId && l.status !== 'revoked');
    if (found) return found;
  }

  // 2. Check client record from cloud (uses cached getClientFromCloud)
  try {
    const { client } = await getClientFromCloud(clientId, workspaceId);
    if (client?.directAccessLink) {
      return client.directAccessLink;
    }
  } catch (e) {}

  return null;
}

/**
 * Revokes a direct access link in Cloud Firestore and persistent store
 */
export async function revokeDirectLinkInCloud(
  clientId: string,
  tokenHash?: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!clientId) return false;

  try {
    const store = loadPersistentStore();
    if (store.clients[clientId]?.directAccessLink) {
      store.clients[clientId].directAccessLink!.status = 'revoked';
      store.clients[clientId].directAccessLink!.revokedAt = Date.now();
    }
    if (store.directLinks) {
      for (const [hash, l] of Object.entries(store.directLinks)) {
        if (l.clientId === clientId || (tokenHash && hash === tokenHash)) {
          l.status = 'revoked';
          l.revokedAt = Date.now();
        }
      }
    }
    savePersistentStore(store);
  } catch (e) {}

  if (tokenHash) {
    await saveDocToFirestore(
      'clientDirectLinks',
      tokenHash,
      {
        status: 'revoked',
        revokedAt: Date.now(),
        clientId,
      },
      workspaceId
    );
  }

  try {
    const { client } = await getClientFromCloud(clientId, workspaceId);
    if (client && client.directAccessLink) {
      client.directAccessLink.status = 'revoked';
      client.directAccessLink.revokedAt = Date.now();
      await saveClientToCloud(client, undefined, workspaceId);
    }
  } catch (e) {}

  return true;
}

/**
 * Updates expiry for a direct access link
 */
export async function updateDirectLinkExpiryInCloud(
  clientId: string,
  expiresAt: number | null,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!clientId) return false;

  try {
    const store = loadPersistentStore();
    if (store.clients[clientId]?.directAccessLink) {
      store.clients[clientId].directAccessLink!.expiresAt = expiresAt;
      store.clients[clientId].directAccessLink!.status =
        expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
    }
    if (store.directLinks) {
      for (const l of Object.values(store.directLinks)) {
        if (l.clientId === clientId && l.status !== 'revoked') {
          l.expiresAt = expiresAt;
          l.status = expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
        }
      }
    }
    savePersistentStore(store);
  } catch (e) {}

  try {
    const { client } = await getClientFromCloud(clientId, workspaceId);
    if (client && client.directAccessLink) {
      client.directAccessLink.expiresAt = expiresAt;
      client.directAccessLink.status = expiresAt && Date.now() > expiresAt ? 'expired' : 'active';
      await saveClientToCloud(client, undefined, workspaceId);
      if (client.directAccessLink.tokenHash) {
        await saveDocToFirestore('clientDirectLinks', client.directAccessLink.tokenHash, client.directAccessLink, workspaceId);
      }
    }
  } catch (e) {}

  return true;
}
