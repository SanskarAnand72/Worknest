import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ClientDirectAccessLink } from '@/types/revrecovery';
import { getAppOrigin } from '@/lib/domainConfig';
import {
  ensureRegistryInitialized,
  registerClient,
} from '@/lib/invitationRegistry';
import {
  getClientFromCloud,
  getDirectLinkFromCloudByClient,
  isFirestoreQuotaThrottled,
  loadPersistentStore,
  revokeDirectLinkInCloud,
  saveDirectLinkToCloud,
  updateDirectLinkExpiryInCloud,
} from '@/lib/firestoreCloudSync';
import { isEmulatorEnvironment, isFirebaseAdminConfigured } from '@/lib/firebaseAdmin';
import { assertNotClientUserForAdminApi } from '@/lib/portalSession';

export const runtime = 'nodejs';

function isOfflineVitestMode(): boolean {
  return Boolean(
    process.env.VITEST &&
    !isEmulatorEnvironment() &&
    process.env.RUN_LIVE_FIREBASE_TESTS !== 'true'
  );
}

function sanitizeDirectLinkMeta(link: ClientDirectAccessLink | null | undefined) {
  if (!link) return null;
  const { tokenHash: _hidden, ...safeMeta } = link;
  return safeMeta;
}

export async function GET(req: NextRequest) {
  const clientBlock = await assertNotClientUserForAdminApi(req);
  if (clientBlock.blocked) {
    return NextResponse.json(
      { success: false, error: clientBlock.error },
      { status: clientBlock.status || 403 }
    );
  }

  const sp = req.nextUrl?.searchParams || new URL(req.url, 'http://localhost:3000').searchParams;
  const clientId = sp.get('clientId')?.trim();
  if (!clientId) {
    return NextResponse.json(
      { success: false, error: 'Client ID is required.' },
      { status: 400 }
    );
  }

  if (!isOfflineVitestMode() && !isFirebaseAdminConfigured()) {
    return NextResponse.json(
      {
        success: false,
        code: 'ADMIN_SDK_NOT_CONFIGURED',
        error: 'Firebase Admin SDK is not configured on the server.',
      },
      { status: 503 }
    );
  }

  const directLink = await getDirectLinkFromCloudByClient(clientId);
  if (isFirestoreQuotaThrottled()) {
    return NextResponse.json(
      { success: false, code: 'QUOTA_EXCEEDED', error: 'Firebase quota exceeded.' },
      { status: 429 }
    );
  }

  const safeLink = sanitizeDirectLinkMeta(directLink);
  return NextResponse.json({
    success: true,
    directLink: safeLink,
    link: safeLink,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const clientBlock = await assertNotClientUserForAdminApi(req, body);
    if (clientBlock.blocked) {
      return NextResponse.json(
        { success: false, error: clientBlock.error },
        { status: clientBlock.status || 403 }
      );
    }

    if (!isOfflineVitestMode() && !isFirebaseAdminConfigured()) {
      return NextResponse.json(
        {
          success: false,
          code: 'ADMIN_SDK_NOT_CONFIGURED',
          error:
            'Firebase Admin SDK is not configured on the server. Private direct links require Admin SDK persistence.',
        },
        { status: 503 }
      );
    }

    const authHeader = req.headers.get('authorization');
    const adminBearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

    const { action, clientId, expiresAt, expiresInDays } = body;
    if (!clientId || typeof clientId !== 'string' || !clientId.trim()) {
      return NextResponse.json(
        { success: false, error: 'Client ID is required.' },
        { status: 400 }
      );
    }

    const cleanClientId = clientId.trim();
    const workspaceId = 'ws-main';

    if (action === 'revoke') {
      const existing = await getDirectLinkFromCloudByClient(
        cleanClientId,
        workspaceId,
        adminBearerToken
      );
      const revokedOk = await revokeDirectLinkInCloud(
        cleanClientId,
        existing?.tokenHash,
        workspaceId,
        adminBearerToken
      );
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          { success: false, code: 'QUOTA_EXCEEDED', error: 'Firebase quota exceeded.' },
          { status: 429 }
        );
      }
      if (!revokedOk) {
        return NextResponse.json(
          { success: false, error: 'Failed to revoke private link in Cloud Firestore.' },
          { status: 500 }
        );
      }

      if (isOfflineVitestMode()) {
        const reg = ensureRegistryInitialized();
        const c = reg.clients.get(cleanClientId);
        if (c?.directAccessLink) {
          c.directAccessLink.status = 'revoked';
          c.directAccessLink.revokedAt = Date.now();
          registerClient(c);
        }
      }

      return NextResponse.json({
        success: true,
        message: 'Private dashboard access link has been revoked.',
      });
    }

    if (action === 'updateExpiry') {
      const targetExpiry =
        typeof expiresAt === 'number'
          ? expiresAt
          : expiresInDays === null || expiresInDays === 0
            ? null
            : typeof expiresInDays === 'number'
              ? Date.now() + expiresInDays * 24 * 60 * 60 * 1000
              : null;

      const updatedOk = await updateDirectLinkExpiryInCloud(
        cleanClientId,
        targetExpiry,
        workspaceId,
        adminBearerToken
      );
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          { success: false, code: 'QUOTA_EXCEEDED', error: 'Firebase quota exceeded.' },
          { status: 429 }
        );
      }
      if (!updatedOk) {
        return NextResponse.json(
          { success: false, error: 'Failed to update expiry in Cloud Firestore.' },
          { status: 500 }
        );
      }

      const refreshed = await getDirectLinkFromCloudByClient(
        cleanClientId,
        workspaceId,
        adminBearerToken
      );
      const safeRefreshed = sanitizeDirectLinkMeta(refreshed);
      return NextResponse.json({
        success: true,
        expiresAt: targetExpiry,
        directLink: safeRefreshed,
        link: safeRefreshed,
      });
    }

    // Generate or Regenerate private direct link
    const cloudRes = await getClientFromCloud(
      cleanClientId,
      workspaceId,
      true,
      adminBearerToken
    );
    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        { success: false, code: 'QUOTA_EXCEEDED', error: 'Firebase quota exceeded.' },
        { status: 429 }
      );
    }

    let client = cloudRes.client;
    if (!client && isOfflineVitestMode()) {
      const reg = ensureRegistryInitialized();
      const store = loadPersistentStore();
      client = store.clients[cleanClientId] || reg.clients.get(cleanClientId) || null;
    }

    if (!client) {
      return NextResponse.json(
        { success: false, error: `Client "${cleanClientId}" was not found.` },
        { status: 404 }
      );
    }

    // Revoke any existing link before issuing a new one
    if (client.directAccessLink?.tokenHash) {
      await revokeDirectLinkInCloud(
        cleanClientId,
        client.directAccessLink.tokenHash,
        workspaceId,
        adminBearerToken
      );
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const calculatedExpiry =
      typeof expiresAt === 'number'
        ? expiresAt
        : typeof expiresInDays === 'number' && expiresInDays > 0
          ? Date.now() + expiresInDays * 24 * 60 * 60 * 1000
          : null;

    let requestOrigin = req.nextUrl?.origin;
    if (!requestOrigin && req.url) {
      try {
        requestOrigin = new URL(req.url).origin;
      } catch { }
    }
    const origin = getAppOrigin(requestOrigin);
    // Point directly to /client-portal/access?token=... so direct links stay isolated from /client-portal/dashboard
    const directUrl = `${origin}/client-portal/access?token=${rawToken}`;

    const linkRecord: ClientDirectAccessLink = {
      id: `dl-${crypto.randomBytes(6).toString('hex')}`,
      clientId: cleanClientId,
      companyId: client.companyId || `comp-${cleanClientId}`,
      tokenHash,
      tokenPrefix: `${rawToken.slice(0, 8)}...`,
      url: directUrl,
      status: 'active',
      createdAt: Date.now(),
      expiresAt: calculatedExpiry,
    };

    const saved = await saveDirectLinkToCloud(linkRecord, workspaceId, adminBearerToken);
    if (isFirestoreQuotaThrottled()) {
      return NextResponse.json(
        { success: false, code: 'QUOTA_EXCEEDED', error: 'Firebase quota exceeded.' },
        { status: 429 }
      );
    }
    if (!saved) {
      return NextResponse.json(
        { success: false, error: 'Failed to store direct access link in Cloud Firestore.' },
        { status: 500 }
      );
    }

    if (isOfflineVitestMode()) {
      const reg = ensureRegistryInitialized();
      client.directAccessLink = linkRecord;
      registerClient(client);
    }

    const safeMeta = sanitizeDirectLinkMeta(linkRecord);
    return NextResponse.json({
      success: true,
      url: directUrl,
      directLink: safeMeta,
      link: safeMeta ? { ...safeMeta, rawToken } : null,
    });
  } catch (err: any) {
    console.error('Error in POST /api/client-portal/direct-link:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to manage private access link.' },
      { status: 500 }
    );
  }
}
