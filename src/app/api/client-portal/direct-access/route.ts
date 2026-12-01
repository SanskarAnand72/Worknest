import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ensureRegistryInitialized } from '@/lib/invitationRegistry';
import {
  getClientFromCloud,
  getDirectLinkFromCloudByHash,
  isFirestoreQuotaThrottled,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import { isEmulatorEnvironment } from '@/lib/firebaseAdmin';
import {
  sanitizeClientForPortal,
  setPortalSessionCookies,
  SESSION_TTL_MS,
} from '@/lib/portalSession';

export const runtime = 'nodejs';

function isOfflineVitestMode(): boolean {
  return Boolean(
    process.env.VITEST &&
    !isEmulatorEnvironment() &&
    process.env.RUN_LIVE_FIREBASE_TESTS !== 'true'
  );
}

async function resolveDirectLinkToken(rawToken: string, workspaceId: string = 'ws-main') {
  if (!rawToken || rawToken.trim().length < 16) {
    return NextResponse.json(
      { success: false, error: 'Access Denied: Invalid private access link.' },
      { status: 400 }
    );
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
  let linkRecord = await getDirectLinkFromCloudByHash(tokenHash, workspaceId);

  if (isFirestoreQuotaThrottled()) {
    return NextResponse.json(
      {
        success: false,
        code: 'QUOTA_EXCEEDED',
        error: 'Firebase database quota exceeded. Please try again shortly.',
      },
      { status: 429 }
    );
  }

  if (!linkRecord && isOfflineVitestMode()) {
    const store = loadPersistentStore();
    linkRecord = store.directLinks[tokenHash] || null;
    if (!linkRecord) {
      const reg = ensureRegistryInitialized();
      for (const c of reg.clients.values()) {
        if (c.directAccessLink && c.directAccessLink.tokenHash === tokenHash) {
          linkRecord = c.directAccessLink;
          break;
        }
      }
    }
  }

  if (!linkRecord) {
    return NextResponse.json(
      { success: false, error: 'Access Denied: Invalid private access link.' },
      { status: 403 }
    );
  }

  if (linkRecord.status === 'revoked') {
    return NextResponse.json(
      {
        success: false,
        revoked: true,
        error: 'Access Denied: This private access link has been revoked by your administrator.',
      },
      { status: 403 }
    );
  }

  if (linkRecord.expiresAt && Date.now() > linkRecord.expiresAt) {
    return NextResponse.json(
      {
        success: false,
        expired: true,
        error: 'Access Denied: This private access link has expired.',
      },
      { status: 403 }
    );
  }

  const cloudRes = await getClientFromCloud(linkRecord.clientId, workspaceId, true);
  if (cloudRes.quotaExceeded) {
    return NextResponse.json(
      {
        success: false,
        code: 'QUOTA_EXCEEDED',
        error: 'Firebase database quota exceeded. Please try again shortly.',
      },
      { status: 429 }
    );
  }

  let client = cloudRes.client;
  let company = cloudRes.company;

  if (!client && isOfflineVitestMode()) {
    const store = loadPersistentStore();
    const reg = ensureRegistryInitialized();
    client = store.clients[linkRecord.clientId] || reg.clients.get(linkRecord.clientId) || null;
    if (client?.companyId) {
      company = store.companies[client.companyId] || reg.companies.get(client.companyId) || null;
    }
  }

  if (!client) {
    return NextResponse.json(
      { success: false, error: 'Client dashboard record could not be found.' },
      { status: 404 }
    );
  }

  const status = String(client.portalAccessStatus || '').toLowerCase();
  if (
    status === 'disabled' ||
    status === 'revoked' ||
    (client.portalSettings && client.portalSettings.enabled === false)
  ) {
    return NextResponse.json(
      {
        success: false,
        revoked: true,
        error: 'Access Denied: Portal access for this client has been disabled.',
      },
      { status: 403 }
    );
  }

  const uid = `direct_${client.id}`;
  const now = Date.now();
  const expiresAt = linkRecord.expiresAt
    ? Math.min(linkRecord.expiresAt, now + SESSION_TTL_MS)
    : now + SESSION_TTL_MS;

  const displayName =
    (client as any).contactName || company?.name || client.accountOwner || 'Client';
  const res = NextResponse.json({
    success: true,
    clientId: client.id,
    authType: 'direct_link',
    user: {
      id: uid,
      uid,
      clientId: client.id,
      clientName: company?.name || displayName,
      companyId: client.companyId,
      name: displayName,
      email: `${client.id.toLowerCase()}@revrecovery.portal`,
      role: 'client_guest',
      status: 'active',
    },
    client: sanitizeClientForPortal(client),
    company: company || null,
  });

  setPortalSessionCookies(res, {
    uid,
    clientId: client.id,
    companyId: client.companyId,
    workspaceId,
    role: 'client_guest',
    authType: 'direct_link',
    directTokenHash: tokenHash,
    issuedAt: now,
    expiresAt,
  });

  return res;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl?.searchParams || new URL(req.url, 'http://localhost:3000').searchParams;
  const token = sp.get('token') || '';
  return resolveDirectLinkToken(token);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';
    return resolveDirectLinkToken(token);
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid direct access request.' },
      { status: 400 }
    );
  }
}
