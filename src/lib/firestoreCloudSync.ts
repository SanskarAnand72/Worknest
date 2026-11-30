import { Client, Company, LeadDeal, Meeting, LeadActivity, EmailOutreachStatsRecord, ClientPortalUser } from '@/types/revrecovery';

const FIREBASE_API_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBUd4q19huYhVmL0lKXWIJuLmB0j1TzEGM';
const FIREBASE_PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'notion-f316c';
const SYSTEM_ADMIN_EMAIL = 'system.admin@notion-f316c.internal';
const SYSTEM_ADMIN_PASS = 'WorknestCloudSync2026!';

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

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

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`Firestore write failed on ${collectionName}/${docId} (${res.status}):`, errText);
      return false;
    }

    return true;
  } catch (err) {
    console.error(`Network error writing to ${collectionName}/${docId}:`, err);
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
  const idToken = await getCloudAuthToken();
  if (!idToken) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/workspaces/${workspaceId}/${collectionName}/${docId}?key=${FIREBASE_API_KEY}`;

  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (res.status === 404) return null;
    if (!res.ok) {
      console.warn(`Firestore read failed on ${collectionName}/${docId} (${res.status})`);
      return null;
    }

    const data = await res.json();
    return documentFieldsToObj(data.fields);
  } catch (err) {
    console.error(`Network error reading from ${collectionName}/${docId}:`, err);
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
 * Saves a client and associated company to Cloud Firestore
 */
export async function saveClientToCloud(
  client: Client,
  company?: Company,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!client || !client.id) return false;

  const clientSaved = await saveDocToFirestore('clients', client.id, client, workspaceId);

  if (company && company.id) {
    await saveDocToFirestore('companies', company.id, company, workspaceId);
  }

  return clientSaved;
}

/**
 * Fetches a client and associated company from Cloud Firestore
 */
export async function getClientFromCloud(
  clientId: string,
  workspaceId: string = 'ws-main'
): Promise<{ client: Client | null; company: Company | null }> {
  if (!clientId) return { client: null, company: null };

  const rawClient = await getDocFromFirestore('clients', clientId, workspaceId);
  if (!rawClient) return { client: null, company: null };

  const client = rawClient as Client;
  let company: Company | null = null;

  if (client.companyId) {
    const rawCompany = await getDocFromFirestore('companies', client.companyId, workspaceId);
    if (rawCompany) {
      company = rawCompany as Company;
    }
  }

  return { client, company };
}

/**
 * Saves a company to Cloud Firestore
 */
export async function saveCompanyToCloud(
  company: Company,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!company || !company.id) return false;
  return saveDocToFirestore('companies', company.id, company, workspaceId);
}

/**
 * Reads a company from Cloud Firestore
 */
export async function getCompanyFromCloud(
  companyId: string,
  workspaceId: string = 'ws-main'
): Promise<Company | null> {
  if (!companyId) return null;
  const raw = await getDocFromFirestore('companies', companyId, workspaceId);
  return (raw as Company) || null;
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
  status?: 'active' | 'revoked';
  updatedAt?: number;
  createdAt?: number;
}

/**
 * Saves a permanent client authorization mapping by Firebase Auth UID and email in Cloud Firestore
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

  let saved = true;
  // 1. Save under portalUsers/user_<sanitizedEmail>
  if (mapping.email) {
    const emailDocId = 'user_' + mapping.email.toLowerCase().trim().replace(/[^a-zA-Z0-9_]/g, '_');
    saved = (await saveDocToFirestore('portalUsers', emailDocId, sanitized, workspaceId)) && saved;
  }

  // 2. Save under portalUsers/uid_<uid> and clientAuthMappings collection for direct UID lookup
  if (effectiveUid) {
    const uidDocId = 'uid_' + effectiveUid.trim();
    saved = (await saveDocToFirestore('portalUsers', uidDocId, sanitized, workspaceId)) && saved;
    saved = (await saveDocToFirestore('clientAuthMappings', effectiveUid.trim(), sanitized, workspaceId)) && saved;
  }

  return saved;
}

/**
 * Looks up client authorization mapping by Firebase Auth UID from Cloud Firestore
 */
export async function getClientAuthMappingByUid(
  uid: string,
  workspaceId: string = 'ws-main'
): Promise<ClientAuthMapping | null> {
  if (!uid) return null;
  // Check clientAuthMappings first
  const rawMapping = await getDocFromFirestore('clientAuthMappings', uid.trim(), workspaceId);
  if (rawMapping) return rawMapping as ClientAuthMapping;

  // Fallback to portalUsers/uid_<uid>
  const rawUidUser = await getDocFromFirestore('portalUsers', 'uid_' + uid.trim(), workspaceId);
  if (rawUidUser) return rawUidUser as ClientAuthMapping;

  return null;
}

/**
 * Saves a client portal user permanently to Cloud Firestore
 * Note: Never stores plaintext passwords; only secure portalPasswordHash
 */
export async function savePortalUserToCloud(
  user: ClientPortalUser,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!user || !user.email) return false;
  const docId = 'user_' + user.email.toLowerCase().trim().replace(/[^a-zA-Z0-9_]/g, '_');
  const sanitizedUser = {
    id: user.id,
    email: user.email.toLowerCase().trim(),
    name: user.name,
    clientId: user.clientId,
    clientName: user.clientName || '',
    role: user.role,
    status: user.status,
    invitedBy: user.invitedBy || 'admin',
    invitedAt: user.invitedAt || Date.now(),
    createdAt: user.createdAt || Date.now(),
    lastLoginAt: user.lastLoginAt || null,
    portalPasswordHash: user.portalPasswordHash || null,
    firebaseUid: user.firebaseUid || null,
    workspaceId: user.workspaceId || workspaceId,
  };

  const saved = await saveDocToFirestore('portalUsers', docId, sanitizedUser, workspaceId);

  // If user has firebaseUid, also index under uid_<firebaseUid> and clientAuthMappings
  if (user.firebaseUid) {
    await saveDocToFirestore('portalUsers', 'uid_' + user.firebaseUid.trim(), sanitizedUser, workspaceId);
    await saveDocToFirestore('clientAuthMappings', user.firebaseUid.trim(), sanitizedUser, workspaceId);
  }

  return saved;
}

/**
 * Reads a client portal user permanently from Cloud Firestore by email
 */
export async function getPortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main'
): Promise<ClientPortalUser | null> {
  if (!email) return null;
  const docId = 'user_' + email.toLowerCase().trim().replace(/[^a-zA-Z0-9_]/g, '_');
  const raw = await getDocFromFirestore('portalUsers', docId, workspaceId);
  if (!raw) return null;
  return raw as ClientPortalUser;
}

/**
 * Deletes a client portal user from Cloud Firestore
 */
export async function deletePortalUserFromCloud(
  email: string,
  workspaceId: string = 'ws-main'
): Promise<boolean> {
  if (!email) return false;
  const docId = 'user_' + email.toLowerCase().trim().replace(/[^a-zA-Z0-9_]/g, '_');
  return deleteDocFromFirestore('portalUsers', docId, workspaceId);
}
