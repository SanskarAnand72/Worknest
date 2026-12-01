import { NextRequest, NextResponse } from 'next/server';
import { Client } from '@/types/revrecovery';
import {
  ensureRegistryInitialized,
  hashPortalPassword,
} from '@/lib/invitationRegistry';
import {
  getClientAuthMappingByUid,
  getClientFromCloud,
  getDirectLinkFromCloudByHash,
  getPortalUserFromCloud,
  isFirestoreQuotaThrottled,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import {
  getAdminAuth,
  getFirebaseProjectId,
  isEmulatorEnvironment,
  isFirebaseAdminConfigured,
} from '@/lib/firebaseAdmin';
import {
  clearPortalSessionCookies,
  getVerifiedPortalSession,
  sanitizeClientForPortal,
  setPortalSessionCookies,
  SESSION_TTL_MS,
  verifyFirebaseIdTokenServer,
} from '@/lib/portalSession';

export const runtime = 'nodejs';

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';

function isOfflineVitestMode(): boolean {
  return Boolean(
    process.env.VITEST &&
    !isEmulatorEnvironment() &&
    process.env.RUN_LIVE_FIREBASE_TESTS !== 'true'
  );
}

function getClientDisplayName(client: Client, company?: any): string {
  return (client as any).contactName || company?.name || client.accountOwner || 'Client';
}

function isClientRevoked(client: Client | null | undefined): boolean {
  if (!client) return false;
  const status = String(client.portalAccessStatus || '').toLowerCase();
  if (status === 'disabled' || status === 'revoked') {
    return true;
  }
  if (client.portalSettings && client.portalSettings.enabled === false) {
    return true;
  }
  return false;
}

async function signInWithFirebasePassword(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  idToken?: string;
  localId?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const apiKey = FIREBASE_API_KEY || (isEmulatorEnvironment() ? 'fake-api-key' : '');
  if (!apiKey) {
    return { ok: false, errorCode: 'MISSING_API_KEY', errorMessage: 'Firebase API key is not configured.' };
  }

  const baseUrl = process.env.FIREBASE_AUTH_EMULATOR_HOST
    ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';

  try {
    const res = await fetch(`${baseUrl}/v1/accounts:signInWithPassword?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.error?.message || 'AUTHENTICATION_FAILED';
      return {
        ok: false,
        errorCode: code,
        errorMessage: data?.error?.message || 'Firebase authentication failed.',
      };
    }

    if (!data?.idToken || !data?.localId) {
      return {
        ok: false,
        errorCode: 'INVALID_FIREBASE_RESPONSE',
        errorMessage: 'Incomplete authentication response from Firebase.',
      };
    }

    return {
      ok: true,
      idToken: data.idToken,
      localId: data.localId,
    };
  } catch (err: any) {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: err?.message || 'Failed to connect to Firebase Authentication.',
    };
  }
}

/**
 * GET /api/client-portal/auth
 * Server-verifies the active HttpOnly portal session cookie / Firebase ID token
 * and returns the authorized client identity + authoritative Firestore data.
 */
export async function GET(req: NextRequest) {
  try {
    const verified = await getVerifiedPortalSession(req);
    if (!verified.authenticated || !verified.session) {
      const res = NextResponse.json(
        {
          authenticated: false,
          revoked: Boolean(verified.revoked),
          error: verified.error || 'Authentication required.',
        },
        { status: verified.revoked ? 403 : 401 }
      );
      clearPortalSessionCookies(res);
      return res;
    }

    const session = verified.session;
    const workspaceId = session.workspaceId || 'ws-main';

    // Direct-link session: verify link is still active & unexpired in Firestore
    if (session.authType === 'direct_link') {
      if (!session.directTokenHash) {
        const res = NextResponse.json(
          { authenticated: false, error: 'Invalid direct access session.' },
          { status: 401 }
        );
        clearPortalSessionCookies(res);
        return res;
      }

      const linkRecord = await getDirectLinkFromCloudByHash(
        session.directTokenHash,
        workspaceId
      );
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          {
            authenticated: false,
            code: 'QUOTA_EXCEEDED',
            error: 'Firebase database quota exceeded. Please try again shortly.',
          },
          { status: 429 }
        );
      }
      if (!linkRecord || linkRecord.status !== 'active') {
        const res = NextResponse.json(
          {
            authenticated: false,
            revoked: true,
            error: 'Access Denied: This private access link has been revoked or deleted.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
      if (linkRecord.expiresAt && Date.now() > linkRecord.expiresAt) {
        const res = NextResponse.json(
          {
            authenticated: false,
            revoked: true,
            error: 'Access Denied: This private access link has expired.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
      if (linkRecord.clientId !== session.clientId) {
        const res = NextResponse.json(
          { authenticated: false, error: 'Direct link client mismatch.' },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
    } else if (!isOfflineVitestMode()) {
      // Password session: verify UID -> Client ID mapping is still active & matches
      const mapping = await getClientAuthMappingByUid(
        session.uid,
        workspaceId,
        false,
        session.firebaseIdToken
      );
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          {
            authenticated: false,
            code: 'QUOTA_EXCEEDED',
            error: 'Firebase database quota exceeded. Please try again shortly.',
          },
          { status: 429 }
        );
      }
      if (!mapping) {
        const res = NextResponse.json(
          {
            authenticated: false,
            revoked: true,
            error: 'Access Denied: Authorization mapping no longer exists.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
      if (mapping.status === 'revoked' || mapping.status === 'disabled') {
        const res = NextResponse.json(
          {
            authenticated: false,
            revoked: true,
            error: 'Access Denied: Portal access has been revoked.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
      if (mapping.clientId.toLowerCase() !== session.clientId.toLowerCase()) {
        const res = NextResponse.json(
          {
            authenticated: false,
            revoked: true,
            error: 'Access Denied: Client authorization mapping mismatch.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
    }

    // Fetch authoritative Client & Company from Cloud Firestore
    const cloudRes = await getClientFromCloud(
      session.clientId,
      workspaceId,
      true,
      session.firebaseIdToken
    );

    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        {
          authenticated: false,
          code: 'QUOTA_EXCEEDED',
          error: 'Firebase database quota exceeded. Please retry shortly.',
        },
        { status: 429 }
      );
    }

    let client = cloudRes.client;
    let company = cloudRes.company;

    if (!client && isOfflineVitestMode()) {
      const store = loadPersistentStore();
      const reg = ensureRegistryInitialized();
      client = store.clients[session.clientId] || reg.clients.get(session.clientId) || null;
      if (client?.companyId) {
        company = store.companies[client.companyId] || reg.companies.get(client.companyId) || null;
      }
    }

    if (!client) {
      const res = NextResponse.json(
        { authenticated: false, error: 'Client account no longer exists.' },
        { status: 404 }
      );
      clearPortalSessionCookies(res);
      return res;
    }

    if (isClientRevoked(client)) {
      const res = NextResponse.json(
        {
          authenticated: false,
          revoked: true,
          error: 'Access Denied: Portal access for this Client ID has been revoked.',
        },
        { status: 403 }
      );
      clearPortalSessionCookies(res);
      return res;
    }

    const sanitizedClient = sanitizeClientForPortal(client);
    const displayName = getClientDisplayName(client, company);

    return NextResponse.json({
      authenticated: true,
      clientId: client.id,
      authType: session.authType,
      user: {
        id: session.uid,
        uid: session.uid,
        clientId: client.id,
        clientName: company?.name || displayName,
        companyId: client.companyId,
        name: displayName,
        email: `${client.id.toLowerCase()}@revrecovery.portal`,
        role: session.role,
        status: 'active',
      },
      client: sanitizedClient,
      company: company || null,
    });
  } catch (err: any) {
    console.error('Error verifying client portal session:', err);
    return NextResponse.json(
      { authenticated: false, error: 'Failed to verify portal session.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/client-portal/auth
 * Authenticates a client strictly by permanent Client ID + Password against Firebase Auth
 * and verifies Client ID isolation via Cloud Firestore mappings before issuing HttpOnly cookies.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    if (body?.action === 'logout') {
      const res = NextResponse.json({ success: true, message: 'Signed out successfully.' });
      clearPortalSessionCookies(res);
      return res;
    }

    if (body?.action === 'setupPassword' || body?.action === 'resetPassword') {
      return NextResponse.json(
        {
          success: false,
          error:
            'Access Denied: Password management is restricted to authorized administrators.',
        },
        { status: 403 }
      );
    }

    const rawClientId = typeof body?.clientId === 'string' ? body.clientId.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!rawClientId || !password) {
      return NextResponse.json(
        { success: false, error: 'Client ID and Password are required.' },
        { status: 400 }
      );
    }

    if (rawClientId.includes('@')) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Please enter your assigned Client ID rather than an email address.',
        },
        { status: 400 }
      );
    }

    const cleanClientId = rawClientId;
    const portalAuthEmail = `${cleanClientId.toLowerCase()}@revrecovery.portal`;
    const workspaceId = 'ws-main';

    // =========================================================================
    // OFFLINE VITEST TEST DOUBLE (isolated from production runtime)
    // =========================================================================
    if (isOfflineVitestMode()) {
      const reg = ensureRegistryInitialized();
      const store = loadPersistentStore();

      const client =
        store.clients[cleanClientId] ||
        reg.clients.get(cleanClientId) ||
        null;

      if (!client) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Client ID "${cleanClientId}" was not found. Please verify your Client ID or contact your administrator.`,
          },
          { status: 404 }
        );
      }

      if (isClientRevoked(client)) {
        return NextResponse.json(
          {
            success: false,
            revoked: true,
            error:
              'Access Revoked: Portal access for this Client ID has been disabled by your administrator.',
          },
          { status: 403 }
        );
      }

      const cloudUser = await getPortalUserFromCloud(portalAuthEmail);
      const portalUser =
        cloudUser ||
        store.users[portalAuthEmail] ||
        reg.portalUsers.get(portalAuthEmail) ||
        Array.from(reg.portalUsers.values()).find((u) => u.clientId === client.id) ||
        null;

      if (!portalUser || portalUser.status === 'revoked') {
        return NextResponse.json(
          {
            success: false,
            revoked: portalUser?.status === 'revoked',
            error:
              portalUser?.status === 'revoked'
                ? 'Access Revoked: Portal access for this Client ID has been disabled.'
                : 'Access Denied: No password has been configured for this Client ID.',
          },
          { status: portalUser?.status === 'revoked' ? 403 : 401 }
        );
      }

      if (portalUser.clientId !== client.id) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Denied: Client ID authorization mapping mismatch.',
          },
          { status: 403 }
        );
      }

      const providedHash = hashPortalPassword(password);
      const expectedHash = portalUser.portalPasswordHash;
      if (!expectedHash || providedHash !== expectedHash) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Denied: Incorrect password for this Client ID.',
          },
          { status: 401 }
        );
      }

      const uid = portalUser.firebaseUid || `offline-${client.id}`;
      const mapping = await getClientAuthMappingByUid(uid, workspaceId);
      if (mapping && mapping.clientId !== client.id) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Denied: Client authorization mapping mismatch.',
          },
          { status: 403 }
        );
      }

      const company = client.companyId
        ? store.companies[client.companyId] || reg.companies.get(client.companyId) || null
        : null;

      const sanitizedClient = sanitizeClientForPortal(client);
      const role = portalUser.role === 'client_guest' ? 'client_guest' : 'client_admin';
      const now = Date.now();
      const res = NextResponse.json({
        success: true,
        clientId: client.id,
        authType: 'password',
        user: {
          id: uid,
          uid,
          clientId: client.id,
          clientName: company?.name || getClientDisplayName(client, company),
          companyId: client.companyId,
          name: portalUser.name || getClientDisplayName(client, company),
          email: portalAuthEmail,
          role,
          status: 'active',
        },
        client: sanitizedClient,
        company,
      });

      setPortalSessionCookies(res, {
        uid,
        clientId: client.id,
        companyId: client.companyId,
        workspaceId,
        role,
        authType: 'password',
        issuedAt: now,
        expiresAt: now + SESSION_TTL_MS,
      });

      return res;
    }

    // =========================================================================
    // PRODUCTION / EMULATOR: Firebase Auth + Cloud Firestore Authority
    // =========================================================================
    const authRes = await signInWithFirebasePassword(portalAuthEmail, password);

    if (!authRes.ok || !authRes.idToken || !authRes.localId) {
      const code = authRes.errorCode || '';

      if (code === 'MISSING_API_KEY') {
        return NextResponse.json(
          {
            success: false,
            code: 'FIREBASE_CONFIG_MISSING',
            error: authRes.errorMessage || 'Firebase configuration is incomplete.',
          },
          { status: 503 }
        );
      }

      if (code === 'USER_DISABLED') {
        return NextResponse.json(
          {
            success: false,
            revoked: true,
            error:
              'Access Denied: Portal access for this Client ID has been revoked by your administrator.',
          },
          { status: 403 }
        );
      }

      if (code === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
        return NextResponse.json(
          {
            success: false,
            code: 'TOO_MANY_ATTEMPTS',
            error: 'Too many failed login attempts. Please wait a moment and try again.',
          },
          { status: 429 }
        );
      }

      // If Admin SDK is configured, inspect Firestore/Auth to give accurate 429 / 404 / 403 / 401 diagnostics
      if (isFirebaseAdminConfigured()) {
        const cloudCheck = await getClientFromCloud(cleanClientId, workspaceId, true);
        if (cloudCheck.quotaExceeded) {
          return NextResponse.json(
            {
              success: false,
              code: 'QUOTA_EXCEEDED',
              error: 'Firebase database quota exceeded. Please try again shortly.',
            },
            { status: 429 }
          );
        }
        if (!cloudCheck.client) {
          return NextResponse.json(
            {
              success: false,
              error: `Access Denied: Client ID "${cleanClientId}" was not found. Please verify your Client ID or contact your administrator.`,
            },
            { status: 404 }
          );
        }
        if (isClientRevoked(cloudCheck.client)) {
          return NextResponse.json(
            {
              success: false,
              revoked: true,
              error:
                'Access Denied: Portal access for this Client ID has been revoked by your administrator.',
            },
            { status: 403 }
          );
        }
        try {
          await getAdminAuth()?.getUserByEmail(portalAuthEmail);
        } catch (adminErr: any) {
          if (adminErr?.code === 'auth/user-not-found') {
            return NextResponse.json(
              {
                success: false,
                error:
                  'Access Denied: No password has been configured for this Client ID. Ask your administrator to set a password.',
              },
              { status: 401 }
            );
          }
        }
      }

      if (code === 'EMAIL_NOT_FOUND') {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Client ID "${cleanClientId}" was not found or has no password configured.`,
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: Invalid Client ID or password.',
        },
        { status: 401 }
      );
    }

    const idToken = authRes.idToken;
    const uid = authRes.localId;

    // Step 1: Verify the returned Firebase ID token signature & claims server-side
    const verifiedToken = await verifyFirebaseIdTokenServer(idToken);
    if (!verifiedToken.valid || verifiedToken.uid !== uid) {
      return NextResponse.json(
        {
          success: false,
          revoked: Boolean(verifiedToken.disabled),
          error: verifiedToken.error || 'Failed to verify Firebase authentication token.',
        },
        { status: verifiedToken.disabled ? 403 : 401 }
      );
    }

    if (
      verifiedToken.clientId &&
      verifiedToken.clientId.toLowerCase() !== cleanClientId.toLowerCase()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: Firebase token claim does not match the requested Client ID.',
        },
        { status: 403 }
      );
    }

    // Step 2: Resolve authoritative UID -> Client ID mapping from Cloud Firestore
    const mapping = await getClientAuthMappingByUid(uid, workspaceId, true, idToken);
    if (isFirestoreQuotaThrottled()) {
      return NextResponse.json(
        {
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: 'Firebase database quota exceeded while verifying permissions. Please try again shortly.',
        },
        { status: 429 }
      );
    }

    if (!mapping) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Access Denied: No active authorization mapping exists in Cloud Firestore for this account.',
        },
        { status: 403 }
      );
    }

    if (mapping.status === 'revoked' || mapping.status === 'disabled') {
      return NextResponse.json(
        {
          success: false,
          revoked: true,
          error: 'Access Denied: Portal access for this Client ID has been revoked.',
        },
        { status: 403 }
      );
    }

    if (!mapping.clientId || mapping.clientId.toLowerCase() !== cleanClientId.toLowerCase()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: Client ID authorization mapping mismatch.',
        },
        { status: 403 }
      );
    }

    const authorizedClientId = mapping.clientId;
    const effectiveWorkspaceId = mapping.workspaceId || workspaceId;

    // Step 3: Load authoritative Client & Company from Cloud Firestore
    const cloudRes = await getClientFromCloud(
      authorizedClientId,
      effectiveWorkspaceId,
      true,
      idToken
    );

    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        {
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: 'Firebase database quota exceeded while loading client dashboard. Please retry shortly.',
        },
        { status: 429 }
      );
    }

    if (!cloudRes.client) {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Client record "${authorizedClientId}" was not found in Cloud Firestore.`,
        },
        { status: 404 }
      );
    }

    if (isClientRevoked(cloudRes.client)) {
      return NextResponse.json(
        {
          success: false,
          revoked: true,
          error:
            'Access Denied: Portal access for this Client ID has been revoked by your administrator.',
        },
        { status: 403 }
      );
    }

    const sanitizedClient = sanitizeClientForPortal(cloudRes.client);
    const company = cloudRes.company || null;
    const role =
      mapping.role === 'client_guest' || verifiedToken.role === 'client_guest'
        ? 'client_guest'
        : 'client_admin';
    const displayName =
      (cloudRes.client as any).contactName ||
      mapping.clientName ||
      company?.name ||
      cloudRes.client.accountOwner ||
      'Client';

    const now = Date.now();
    const res = NextResponse.json({
      success: true,
      projectId: getFirebaseProjectId(),
      clientId: authorizedClientId,
      authType: 'password',
      user: {
        id: uid,
        uid,
        clientId: authorizedClientId,
        clientName: company?.name || displayName,
        companyId: cloudRes.client.companyId,
        name: displayName,
        email: portalAuthEmail,
        role,
        status: 'active',
      },
      client: sanitizedClient,
      company,
    });

    setPortalSessionCookies(
      res,
      {
        uid,
        clientId: authorizedClientId,
        companyId: cloudRes.client.companyId,
        workspaceId: effectiveWorkspaceId,
        role,
        authType: 'password',
        issuedAt: now,
        expiresAt: now + SESSION_TTL_MS,
      },
      idToken
    );

    return res;
  } catch (err: any) {
    console.error('Client Portal auth POST error:', err);
    return NextResponse.json(
      { success: false, error: 'An unexpected authentication error occurred.' },
      { status: 500 }
    );
  }
}
