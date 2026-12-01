import { getApps, initializeApp, cert, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let lastAdminInitError: string | null = null;
let lastAdminAuthError: string | null = null;

export function getAdminDiagnosticError(): string | null {
  return lastAdminAuthError || lastAdminInitError;
}

let cachedAdminApp: App | null = null;
let cachedAdminAuth: Auth | null = null;
let cachedAdminDb: Firestore | null = null;

function parseServiceAccountFromEnv(): Record<string, any> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (raw && raw.trim().length > 0) {
    try {
      const trimmed = raw.trim();
      if (trimmed.startsWith('{')) {
        return JSON.parse(trimmed);
      }
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
      if (decoded.trim().startsWith('{')) {
        return JSON.parse(decoded);
      }
    } catch (err) {
      console.error('[FirebaseAdmin] Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:', err);
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'notion-f316c'
  ).trim();

  if (clientEmail && privateKeyRaw) {
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
    return {
      type: 'service_account',
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey,
    };
  }

  return null;
}

export function isEmulatorEnvironment(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
}

export function isFirebaseAdminConfigured(): boolean {
  if (typeof window !== 'undefined') return false;
  if (isEmulatorEnvironment()) return true;
  if (parseServiceAccountFromEnv()) return true;
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) return true;
  return false;
}

export function getFirebaseProjectId(): string {
  const sa = parseServiceAccountFromEnv();
  return (
    sa?.project_id ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'notion-f316c'
  ).trim();
}

export function getAdminApp(): App | null {
  if (typeof window !== 'undefined') return null;
  if (cachedAdminApp) return cachedAdminApp;
  if (!isFirebaseAdminConfigured()) return null;

  try {
    // Dynamic require prevents browser/client bundle inclusion
    const adminAppMod = require('firebase-admin/app') as typeof import('firebase-admin/app');
    const existing = adminAppMod.getApps();
    if (existing.length > 0) {
      cachedAdminApp = existing[0];
      return cachedAdminApp;
    }

    const projectId = getFirebaseProjectId();
    const sa = parseServiceAccountFromEnv();

    if (sa) {
      cachedAdminApp = adminAppMod.initializeApp({
        credential: adminAppMod.cert(sa as any),
        projectId,
      });
    } else if (isEmulatorEnvironment()) {
      cachedAdminApp = adminAppMod.initializeApp({ projectId });
    } else {
      cachedAdminApp = adminAppMod.initializeApp({
        credential: adminAppMod.applicationDefault(),
        projectId,
      });
    }

    return cachedAdminApp;
  } catch (err) {
    console.error('[FirebaseAdmin] Initialization failed:', err);
    return null;
  }
}

export function getAdminAuth(): Auth | null {
  if (cachedAdminAuth) return cachedAdminAuth;
  const app = getAdminApp();
  if (!app) return null;
  try {
    cachedAdminAuth = getAuth(app);
    lastAdminAuthError = null;
    return cachedAdminAuth;
  } catch (err: any) {
    try {
      cachedAdminAuth = getAuth();
      lastAdminAuthError = null;
      return cachedAdminAuth;
    } catch (fallbackErr: any) {
      const msg = fallbackErr?.message || err?.message || String(err);
      lastAdminAuthError = msg;
      console.error('[FirebaseAdmin] Failed to initialize Auth:', err, fallbackErr);
      return null;
    }
  }
}

export function getAdminFirestore(): Firestore | null {
  if (cachedAdminDb) return cachedAdminDb;
  const app = getAdminApp();
  if (!app) return null;
  try {
    const adminFsMod = require('firebase-admin/firestore') as typeof import('firebase-admin/firestore');
    cachedAdminDb = adminFsMod.getFirestore(app);
    return cachedAdminDb;
  } catch (err) {
    console.error('[FirebaseAdmin] Failed to initialize Firestore:', err);
    return null;
  }
}
