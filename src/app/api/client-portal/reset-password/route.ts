import { NextRequest, NextResponse } from 'next/server';
import { getAppOrigin } from '@/lib/domainConfig';
import {
  ensureRegistryInitialized,
  hashPortalPassword,
  registerCredentialHash,
  registerClient,
} from '@/lib/invitationRegistry';
import {
  saveClientToCloudDetailed,
  saveClientAuthMappingToCloud,
  getClientFromCloud,
  getPortalUserFromCloud,
  savePortalUserToCloud,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import { getAdminAuth, getAdminDiagnosticError, isEmulatorEnvironment, isFirebaseAdminConfigured } from '@/lib/firebaseAdmin';
import { assertNotClientUserForAdminApi } from '@/lib/portalSession';

export const runtime = 'nodejs';

function isOfflineVitestMode(): boolean {
  return Boolean(process.env.VITEST && !isEmulatorEnvironment() && process.env.RUN_LIVE_FIREBASE_TESTS !== 'true');
}

/**
 * POST /api/client-portal/reset-password
 * Admin direct password reset for a client account via Firebase Admin SDK & Cloud Firestore.
 */
export async function POST(req: NextRequest) {
  const reg = ensureRegistryInitialized();

  try {
    const body = await req.json();
    const { action, clientId, newPassword, confirmPassword } = body;

    const clientBlock = await assertNotClientUserForAdminApi(req, body);
    if (clientBlock.blocked) {
      return NextResponse.json(
        { success: false, error: clientBlock.error },
        { status: clientBlock.status || 403 }
      );
    }

    if (!clientId || typeof clientId !== 'string' || !clientId.trim()) {
      return NextResponse.json(
        { success: false, error: 'Target Client ID is required.' },
        { status: 400 }
      );
    }

    if (action !== 'adminReset' && !newPassword) {
      return NextResponse.json(
        { success: false, error: 'Invalid password reset action.' },
        { status: 400 }
      );
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: 'New password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (confirmPassword && typeof confirmPassword === 'string' && newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'Password and Confirm Password do not match.' },
        { status: 400 }
      );
    }

    const cleanClientId = clientId.trim();
    const cloudRes = await getClientFromCloud(cleanClientId, 'ws-main', true);
    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        { success: false, error: 'Firebase quota exceeded. Try again shortly.', code: 'QUOTA_EXCEEDED' },
        { status: 429 }
      );
    }

    let targetClient = cloudRes.client;
    if (!targetClient && isOfflineVitestMode()) {
      targetClient = reg.clients.get(cleanClientId) || null;
    }

    if (!targetClient) {
      return NextResponse.json(
        { success: false, error: `Client account "${cleanClientId}" could not be found.` },
        { status: 404 }
      );
    }

    const portalAuthEmail = `${cleanClientId.toLowerCase()}@revrecovery.portal`;
    let firebaseUid: string | undefined;

    if (!isOfflineVitestMode()) {
      if (!isFirebaseAdminConfigured()) {
        return NextResponse.json(
          {
            success: false,
            code: 'ADMIN_SDK_NOT_CONFIGURED',
            error: 'Firebase Admin SDK is not configured on this server.',
          },
          { status: 503 }
        );
      }

      const adminAuth = getAdminAuth();
      if (!adminAuth) {
        return NextResponse.json(
          {
            success: false,
            code: 'ADMIN_SDK_NOT_CONFIGURED',
            error: 'Firebase Admin Auth unavailable.',
            diagnostic: getAdminDiagnosticError() || undefined,
          },
          { status: 503 }
        );
      }

      try {
        const existingAuth = await adminAuth.getUserByEmail(portalAuthEmail);
        await adminAuth.updateUser(existingAuth.uid, {
          password: newPassword,
          disabled: false,
        });
        firebaseUid = existingAuth.uid;
      } catch (err: any) {
        if (err?.code === 'auth/user-not-found') {
          const created = await adminAuth.createUser({
            email: portalAuthEmail,
            password: newPassword,
            emailVerified: true,
            disabled: false,
          });
          firebaseUid = created.uid;
        } else {
          return NextResponse.json(
            { success: false, error: err?.message || 'Failed to update password in Firebase Authentication.' },
            { status: 500 }
          );
        }
      }

      await adminAuth.setCustomUserClaims(firebaseUid, {
        clientId: targetClient.id,
        companyId: targetClient.companyId,
        workspaceId: 'ws-main',
        role: 'client_admin',
      });

      await saveClientAuthMappingToCloud({
        uid: firebaseUid,
        email: portalAuthEmail,
        clientId: targetClient.id,
        companyId: targetClient.companyId,
        workspaceId: 'ws-main',
        role: 'client_admin',
        status: 'active',
      });
    } else {
      const offlineHash = hashPortalPassword(newPassword);
      targetClient.portalPasswordHash = offlineHash;
      if (targetClient.portalSettings) {
        targetClient.portalSettings.portalPasswordHash = offlineHash;
      }
      registerCredentialHash(targetClient.id, offlineHash);
      registerCredentialHash(portalAuthEmail, offlineHash);

      const store = loadPersistentStore();
      const existingPortalUser =
        (await getPortalUserFromCloud(portalAuthEmail)) ||
        store.users[portalAuthEmail] ||
        reg.portalUsers.get(portalAuthEmail) ||
        Array.from(reg.portalUsers.values()).find((u) => u.clientId === targetClient!.id);

      if (existingPortalUser) {
        const updatedUser = {
          ...existingPortalUser,
          status: 'active' as const,
          portalPasswordHash: offlineHash,
        };
        await savePortalUserToCloud(updatedUser);
      }
    }

    targetClient.portalAccessStatus = 'Active';
    if (targetClient.portalSettings) {
      targetClient.portalSettings.enabled = true;
    }
    targetClient.updatedAt = Date.now();

    const saveRes = await saveClientToCloudDetailed(targetClient);
    if (!saveRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error: saveRes.error || 'Failed to persist client status to Cloud Firestore.',
        },
        { status: saveRes.statusCode || 500 }
      );
    }

    if (isOfflineVitestMode()) {
      registerClient(targetClient);
    }

    let requestOrigin = req.nextUrl?.origin;
    if (!requestOrigin && req.url) {
      try {
        requestOrigin = new URL(req.url).origin;
      } catch {}
    }
    const origin = getAppOrigin(requestOrigin);
    return NextResponse.json({
      success: true,
      message: `Password for Client ID "${cleanClientId}" has been permanently updated.`,
      portalUrl: `${origin}/client-portal/login?clientId=${encodeURIComponent(cleanClientId)}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to process password reset.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
