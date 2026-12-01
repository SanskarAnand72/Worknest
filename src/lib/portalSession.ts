import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Client } from '@/types/revrecovery';
import { getAdminAuth, isEmulatorEnvironment, isFirebaseAdminConfigured } from './firebaseAdmin';
import { normalizeClientRecord } from './normalizers';

/**
 * Normalizes and strips sensitive fields before returning a Client object to the portal UI.
 */
export function sanitizeClientForPortal(client: Client): Client {
  const cloned: any = normalizeClientRecord(client);

  if (cloned.portalSettings && typeof cloned.portalSettings === 'object') {
    const cleanSettings = { ...cloned.portalSettings };
    delete cleanSettings.portalPasswordHash;
    cloned.portalSettings = cleanSettings;
  }

  if (cloned.directAccessLink && typeof cloned.directAccessLink === 'object') {
    const { tokenHash: _hiddenHash, rawToken: _hiddenRaw, ...safeDirect } = cloned.directAccessLink;
    cloned.directAccessLink = safeDirect;
  }

  if (cloned.operationalMetrics && typeof cloned.operationalMetrics === 'object') {
    const cleanMetrics = { ...cloned.operationalMetrics };
    delete cleanMetrics.internalNotes;
    cloned.operationalMetrics = cleanMetrics;
  }

  if (
    typeof cloned.photoUrl === 'string' &&
    (cloned.photoUrl.startsWith('__METRICS__') || cloned.photoUrl.trim().startsWith('{'))
  ) {
    delete cloned.photoUrl;
  }

  return cloned as Client;
}

function getRequestCookie(req: NextRequest, name: string): string | undefined {
  const fromNext = (req as any)?.cookies?.get?.(name)?.value;
  if (typeof fromNext === 'string') return fromNext;
  const cookieHeader = (req as any)?.headers?.get?.('cookie');
  if (typeof cookieHeader !== 'string' || !cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}

function getRequestHeader(req: NextRequest, name: string): string | undefined {
  const val = (req as any)?.headers?.get?.(name);
  return typeof val === 'string' ? val : undefined;
}

export const PORTAL_SESSION_COOKIE = 'rr_portal_session';
export const PORTAL_FB_TOKEN_COOKIE = 'rr_fb_token';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface PortalSessionPayload {
  uid: string;
  clientId: string;
  companyId?: string;
  workspaceId: string;
  role: 'client_admin' | 'client_guest';
  authType: 'password' | 'direct_link';
  directTokenHash?: string;
  issuedAt: number;
  expiresAt: number;
}

export interface VerifiedClientSession {
  uid: string;
  clientId: string;
  companyId?: string;
  workspaceId: string;
  role: 'client_admin' | 'client_guest';
  authType: 'password' | 'direct_link';
  directTokenHash?: string;
  firebaseIdToken?: string;
}

function getSigningSecret(): string | null {
  if (process.env.PORTAL_SESSION_SECRET?.trim()) {
    return process.env.PORTAL_SESSION_SECRET.trim();
  }
  if (process.env.FIREBASE_PRIVATE_KEY?.trim()) {
    return crypto.createHash('sha256').update(process.env.FIREBASE_PRIVATE_KEY.trim()).digest('hex');
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim()) {
    return crypto.createHash('sha256').update(process.env.FIREBASE_SERVICE_ACCOUNT_KEY.trim()).digest('hex');
  }
  if (isEmulatorEnvironment() || process.env.VITEST) {
    return 'emulator-and-vitest-session-signing-secret-v1';
  }
  return null;
}

export function canSignPortalSession(): boolean {
  return getSigningSecret() !== null;
}

export function signPortalSessionToken(payload: PortalSessionPayload): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedPortalSessionToken(token: string | undefined | null): PortalSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const secret = getSigningSecret();
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  try {
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PortalSessionPayload;
    if (!parsed || !parsed.clientId || !parsed.uid || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    if (Date.now() > parsed.expiresAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdTokenServer(idToken: string): Promise<{
  valid: boolean;
  uid?: string;
  email?: string;
  clientId?: string;
  role?: string;
  admin?: boolean;
  disabled?: boolean;
  error?: string;
}> {
  if (!idToken || typeof idToken !== 'string') {
    return { valid: false, error: 'Missing token' };
  }

  // 1. Prefer official Firebase Admin SDK verification (validates signature, expiry & revocation)
  if (isFirebaseAdminConfigured()) {
    const adminAuth = getAdminAuth();
    if (adminAuth) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken, true);
        let clientId = typeof decoded.clientId === 'string' ? decoded.clientId : undefined;
        if (!clientId && decoded.email && decoded.email.endsWith('@revrecovery.portal')) {
          clientId = decoded.email.replace(/@revrecovery\.portal$/i, '');
        }
        return {
          valid: true,
          uid: decoded.uid,
          email: decoded.email,
          clientId,
          role: typeof decoded.role === 'string' ? decoded.role : undefined,
          admin: decoded.admin === true,
        };
      } catch (err: any) {
        if (err?.code === 'auth/id-token-revoked' || err?.code === 'auth/user-disabled') {
          return { valid: false, disabled: true, error: 'Session revoked or disabled' };
        }
        return { valid: false, error: err?.message || 'Invalid Firebase ID token' };
      }
    }
  }

  // 2. Fallback: Verify genuine Google-signed JWT via Identity Toolkit accounts:lookup
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    return { valid: false, error: 'Firebase API key unavailable' };
  }

  const baseUrl = process.env.FIREBASE_AUTH_EMULATOR_HOST
    ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';

  try {
    const res = await fetch(`${baseUrl}/v1/accounts:lookup?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) {
      return { valid: false, error: 'Firebase Auth token verification failed' };
    }
    const data = await res.json();
    const user = data?.users?.[0];
    if (!user || !user.localId) {
      return { valid: false, error: 'Firebase user not found' };
    }
    if (user.disabled) {
      return { valid: false, disabled: true, error: 'Account disabled' };
    }

    let clientId: string | undefined;
    let role: string | undefined;
    if (user.customAttributes) {
      try {
        const attrs = JSON.parse(user.customAttributes);
        if (attrs.clientId) clientId = attrs.clientId;
        if (attrs.role) role = attrs.role;
      } catch {}
    }
    if (!clientId && user.displayName && user.displayName.startsWith('{')) {
      try {
        const meta = JSON.parse(user.displayName);
        if (meta.clientId) clientId = meta.clientId;
        if (meta.role) role = meta.role;
      } catch {}
    }
    if (!clientId && user.email && user.email.endsWith('@revrecovery.portal')) {
      clientId = user.email.replace(/@revrecovery\.portal$/i, '');
    }

    return {
      valid: true,
      uid: user.localId,
      email: user.email,
      clientId,
      role,
    };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Token verification error' };
  }
}

export function setPortalSessionCookies(
  res: NextResponse,
  session: PortalSessionPayload,
  firebaseIdToken?: string
): void {
  const isProd = process.env.NODE_ENV === 'production' && !isEmulatorEnvironment();
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);

  const signed = signPortalSessionToken(session);
  if (signed) {
    res.cookies.set(PORTAL_SESSION_COOKIE, signed, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeSeconds,
    });
  }

  if (firebaseIdToken) {
    res.cookies.set(PORTAL_FB_TOKEN_COOKIE, firebaseIdToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 3600,
    });
  }
}

export function clearPortalSessionCookies(res: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production' && !isEmulatorEnvironment();
  res.cookies.set(PORTAL_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(PORTAL_FB_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

/**
 * Extracts and verifies the authenticated Client Portal session from request cookies or Bearer token.
 * NEVER trusts unverified URL parameters, body fields, or headers for Client ID authorization.
 */
export async function getVerifiedPortalSession(req: NextRequest): Promise<{
  authenticated: boolean;
  session?: VerifiedClientSession;
  revoked?: boolean;
  error?: string;
}> {
  const signedCookie = getRequestCookie(req, PORTAL_SESSION_COOKIE);
  const fbCookieToken = getRequestCookie(req, PORTAL_FB_TOKEN_COOKIE);
  const authHeader = getRequestHeader(req, 'authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  const fbTokenToCheck = bearerToken || fbCookieToken;
  const cookieSession = verifySignedPortalSessionToken(signedCookie);

  // Case 1: Both signed session cookie and Firebase ID token are present -> enforce strict binding
  if (cookieSession && fbTokenToCheck) {
    const verifiedFb = await verifyFirebaseIdTokenServer(fbTokenToCheck);
    if (!verifiedFb.valid) {
      if (verifiedFb.disabled) {
        return { authenticated: false, revoked: true, error: 'Access Revoked: Account disabled or session revoked.' };
      }
      // If fbCookieToken expired (>1hr) but signed cookie is valid & not direct_link revoked, check Admin Auth revocation if available
      if (!bearerToken && cookieSession.uid && isFirebaseAdminConfigured() && cookieSession.authType === 'password') {
        try {
          const userRec = await getAdminAuth()?.getUser(cookieSession.uid);
          if (userRec?.disabled) {
            return { authenticated: false, revoked: true, error: 'Access Revoked: Account has been disabled.' };
          }
          if (userRec?.tokensValidAfterTime) {
            const validAfterMs = new Date(userRec.tokensValidAfterTime).getTime();
            if (cookieSession.issuedAt < validAfterMs) {
              return { authenticated: false, revoked: true, error: 'Session revoked. Please sign in again.' };
            }
          }
          return {
            authenticated: true,
            session: {
              uid: cookieSession.uid,
              clientId: cookieSession.clientId,
              companyId: cookieSession.companyId,
              workspaceId: cookieSession.workspaceId || 'ws-main',
              role: cookieSession.role,
              authType: cookieSession.authType,
              directTokenHash: cookieSession.directTokenHash,
            },
          };
        } catch {
          // If Firebase user was deleted
          return { authenticated: false, revoked: true, error: 'Authentication account no longer active.' };
        }
      }
      return { authenticated: false, error: verifiedFb.error || 'Invalid authentication token.' };
    }

    if (verifiedFb.uid && verifiedFb.uid !== cookieSession.uid) {
      return { authenticated: false, error: 'Session identity mismatch.' };
    }
    if (
      verifiedFb.clientId &&
      verifiedFb.clientId.toLowerCase() !== cookieSession.clientId.toLowerCase()
    ) {
      return { authenticated: false, error: 'Session client organization mismatch.' };
    }

    return {
      authenticated: true,
      session: {
        uid: cookieSession.uid,
        clientId: cookieSession.clientId,
        companyId: cookieSession.companyId,
        workspaceId: cookieSession.workspaceId || 'ws-main',
        role: cookieSession.role,
        authType: cookieSession.authType,
        directTokenHash: cookieSession.directTokenHash,
        firebaseIdToken: fbTokenToCheck,
      },
    };
  }

  // Case 2: Valid signed session cookie alone
  if (cookieSession) {
    if (cookieSession.authType === 'password' && isFirebaseAdminConfigured()) {
      try {
        const userRec = await getAdminAuth()?.getUser(cookieSession.uid);
        if (userRec?.disabled) {
          return { authenticated: false, revoked: true, error: 'Access Revoked: Account disabled.' };
        }
        if (userRec?.tokensValidAfterTime) {
          const validAfterMs = new Date(userRec.tokensValidAfterTime).getTime();
          if (cookieSession.issuedAt < validAfterMs) {
            return { authenticated: false, revoked: true, error: 'Session revoked. Please sign in again.' };
          }
        }
      } catch {
        // Ignore if uid is a direct link or synthetic test uid in Vitest
        if (!process.env.VITEST) {
          return { authenticated: false, revoked: true, error: 'Account no longer active.' };
        }
      }
    }

    return {
      authenticated: true,
      session: {
        uid: cookieSession.uid,
        clientId: cookieSession.clientId,
        companyId: cookieSession.companyId,
        workspaceId: cookieSession.workspaceId || 'ws-main',
        role: cookieSession.role,
        authType: cookieSession.authType,
        directTokenHash: cookieSession.directTokenHash,
      },
    };
  }

  // Case 3: Genuine Firebase ID Token alone (e.g. Bearer header or rr_fb_token cookie)
  if (fbTokenToCheck) {
    const verifiedFb = await verifyFirebaseIdTokenServer(fbTokenToCheck);
    if (!verifiedFb.valid) {
      return {
        authenticated: false,
        revoked: verifiedFb.disabled,
        error: verifiedFb.error || 'Invalid Firebase ID token.',
      };
    }

    if (verifiedFb.clientId && verifiedFb.uid) {
      return {
        authenticated: true,
        session: {
          uid: verifiedFb.uid,
          clientId: verifiedFb.clientId,
          workspaceId: 'ws-main',
          role: verifiedFb.role === 'client_guest' ? 'client_guest' : 'client_admin',
          authType: 'password',
          firebaseIdToken: fbTokenToCheck,
        },
      };
    }
  }

  return { authenticated: false, error: 'Authentication required.' };
}

/**
 * Checks whether the request is an authenticated Client Portal user (must NEVER be allowed to invoke Admin APIs).
 */
export async function assertNotClientUserForAdminApi(
  req: NextRequest,
  body?: any
): Promise<{ blocked: boolean; error?: string; status?: number }> {
  // 1. Check verified client portal cookies
  const signedCookie = getRequestCookie(req, PORTAL_SESSION_COOKIE);
  const cookieSession = verifySignedPortalSessionToken(signedCookie);
  if (cookieSession && (cookieSession.role === 'client_admin' || cookieSession.role === 'client_guest')) {
    return {
      blocked: true,
      status: 403,
      error: 'Access Denied: Client accounts have strictly read-only access and cannot perform administrative operations.',
    };
  }

  // 2. Check verified Firebase ID token if provided in Bearer or cookie
  const authHeader = getRequestHeader(req, 'authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const fbCookie = getRequestCookie(req, PORTAL_FB_TOKEN_COOKIE);
  const tokenToCheck = bearerToken || fbCookie;
  if (tokenToCheck) {
    const verified = await verifyFirebaseIdTokenServer(tokenToCheck);
    if (
      verified.valid &&
      !verified.admin &&
      (verified.role === 'client_admin' ||
        verified.role === 'client_guest' ||
        verified.email?.endsWith('@revrecovery.portal') ||
        Boolean(verified.clientId))
    ) {
      return {
        blocked: true,
        status: 403,
        error: 'Access Denied: Client accounts cannot perform administrative operations.',
      };
    }
  }

  // 3. Reject explicit client caller indicators
  const callerRole = (
    body?.callerRole ||
    body?.userRole ||
    body?.role ||
    getRequestHeader(req, 'x-user-role') ||
    getRequestHeader(req, 'x-client-role') ||
    ''
  )
    .trim()
    .toLowerCase();
  const isClientFlag = body?.isClientPortalUser === true || body?.isClientUser === true || body?.isClient === true;
  if (callerRole.startsWith('client_') || isClientFlag) {
    return {
      blocked: true,
      status: 403,
      error: 'Access Denied: Client accounts have strictly read-only access. Only authorized administrators can modify metrics or portal access.',
    };
  }

  return { blocked: false };
}
