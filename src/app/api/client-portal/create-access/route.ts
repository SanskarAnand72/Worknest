import { NextRequest, NextResponse } from 'next/server';
import { ClientPortalUser } from '@/types/revrecovery';
import { getClientPortalLoginUrl } from '@/lib/domainConfig';
import {
  ensureRegistryInitialized,
  hashPortalPassword,
  markEmailVerified,
  registerClient,
  registerCompany,
  registerCredentialHash,
  registerPortalUser,
} from '@/lib/invitationRegistry';
import {
  getClientFromCloud,
  getPortalUserFromCloud,
  saveClientToCloudDetailed,
  savePortalUserToCloud,
  saveClientAuthMappingToCloud,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import { getAdminAuth, getAdminDiagnosticError, isEmulatorEnvironment, isFirebaseAdminConfigured } from '@/lib/firebaseAdmin';
import { assertNotClientUserForAdminApi } from '@/lib/portalSession';

export const runtime = 'nodejs';

function isOfflineVitestMode(): boolean {
  return Boolean(process.env.VITEST && !isEmulatorEnvironment() && process.env.RUN_LIVE_FIREBASE_TESTS !== 'true');
}

/**
 * POST /api/client-portal/create-access
 * Handles:
 * 1. Admin sets or resets Client ID & Password via Firebase Auth + Cloud Firestore.
 * 2. Revoke client access.
 * 3. Restore client access.
 */
export async function POST(req: NextRequest) {
  const reg = ensureRegistryInitialized();

  try {
    const body = await req.json();

    // Strict Backend Authorization: Client accounts cannot perform admin operations
    const clientBlock = await assertNotClientUserForAdminApi(req, body);
    if (clientBlock.blocked) {
      return NextResponse.json(
        { success: false, error: clientBlock.error },
        { status: clientBlock.status || 403 }
      );
    }

    const authHeader = req.headers.get('authorization');
    const adminBearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

    const {
      action,
      clientId,
      email,
      password,
      confirmPassword,
      name,
      role,
      client: clientPayload,
      company: companyPayload,
    } = body;

    if (!clientId || typeof clientId !== 'string' || !clientId.trim()) {
      return NextResponse.json(
        { success: false, error: 'Target Client ID is required.' },
        { status: 400 }
      );
    }

    const cleanClientId = clientId.trim();
    const portalAuthEmail = `${cleanClientId.toLowerCase()}@revrecovery.portal`;

    // Resolve client & company: Cloud Firestore first, then incoming payload / offline test registry
    const cloudRes = await getClientFromCloud(cleanClientId, 'ws-main', true, adminBearerToken);
    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        {
          success: false,
          error: 'Firebase database quota exceeded. Please try again shortly.',
          code: 'QUOTA_EXCEEDED',
        },
        { status: 429 }
      );
    }

    let targetClient = cloudRes.client;
    let company = cloudRes.company;

    if (!targetClient && clientPayload && clientPayload.id === cleanClientId) {
      targetClient = clientPayload;
    }
    if (!company && companyPayload && companyPayload.id) {
      company = companyPayload;
    }

    if (isOfflineVitestMode()) {
      if (!targetClient) {
        targetClient = reg.clients.get(cleanClientId) || loadPersistentStore().clients[cleanClientId] || null;
      }
      if (!company && targetClient?.companyId) {
        company = reg.companies.get(targetClient.companyId) || loadPersistentStore().companies[targetClient.companyId] || null;
      }
    }

    if (!targetClient) {
      return NextResponse.json(
        { success: false, error: `Client account "${cleanClientId}" could not be found.` },
        { status: 404 }
      );
    }

    const clientName = company?.name || 'Client';
    const normalizedEmail =
      email && typeof email === 'string' && email.includes('@')
        ? email.trim().toLowerCase()
        : targetClient.contactEmail?.trim().toLowerCase() || portalAuthEmail;

    // Require Firebase Admin SDK in real server environments (no fake persistence)
    if (!isOfflineVitestMode() && !isFirebaseAdminConfigured()) {
      return NextResponse.json(
        {
          success: false,
          code: 'ADMIN_SDK_NOT_CONFIGURED',
          error:
            'Firebase Admin SDK is not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_KEY (or FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY) in Vercel Environment Variables to manage client credentials in Firebase.',
        },
        { status: 503 }
      );
    }

    // =========================================================================
    // ACTION: REVOKE CLIENT ACCESS
    // =========================================================================
    if (action === 'revokeAccess') {
      const adminAuth = getAdminAuth();
      let uidToRevoke: string | undefined;

      if (!isOfflineVitestMode() && adminAuth) {
        try {
          const authUser = await adminAuth.getUserByEmail(portalAuthEmail);
          uidToRevoke = authUser.uid;
          await adminAuth.updateUser(authUser.uid, { disabled: true });
          await adminAuth.revokeRefreshTokens(authUser.uid);
        } catch (err: any) {
          if (err?.code !== 'auth/user-not-found') {
            console.warn('Notice disabling Firebase Auth user on revoke:', err?.message);
          }
        }
      }

      targetClient.portalAccessStatus = 'Disabled';
      targetClient.portalSettings = {
        ...(targetClient.portalSettings || {
          enabled: false,
          allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
          allowedTabs: ['overview', 'campaigns', 'meetings'],
          kpiTargets: {},
          sharedDocIds: [],
        }),
        enabled: false,
      };
      targetClient.updatedAt = Date.now();

      const savedClient = await saveClientToCloudDetailed(targetClient, company || undefined, 'ws-main', adminBearerToken);
      if (!savedClient.ok) {
        return NextResponse.json(
          {
            success: false,
            error: savedClient.error || 'Failed to persist revocation in Firebase Firestore.',
            code: savedClient.quotaExceeded ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
          },
          { status: savedClient.statusCode || 500 }
        );
      }

      if (uidToRevoke) {
        await saveClientAuthMappingToCloud({
          uid: uidToRevoke,
          email: portalAuthEmail,
          clientId: targetClient.id,
          companyId: targetClient.companyId,
          clientName,
          role: 'client_admin',
          status: 'revoked',
        });
      }

      if (isOfflineVitestMode()) {
        const store = loadPersistentStore();
        let existingUser =
          store.users[portalAuthEmail] ||
          reg.portalUsers.get(portalAuthEmail) ||
          reg.portalUsers.get(normalizedEmail) ||
          (await getPortalUserFromCloud(portalAuthEmail)) ||
          Array.from(reg.portalUsers.values()).find((u) => u.clientId === targetClient!.id);
        if (existingUser) {
          existingUser = { ...existingUser, status: 'revoked' };
          registerPortalUser(existingUser);
          await savePortalUserToCloud(existingUser);
        }
        registerClient(targetClient, company || undefined);
      }

      return NextResponse.json({
        success: true,
        message: `Client portal access for "${cleanClientId}" has been permanently revoked.`,
        client: targetClient,
      });
    }

    // =========================================================================
    // ACTION: RESTORE CLIENT ACCESS
    // =========================================================================
    if (action === 'restoreAccess') {
      const adminAuth = getAdminAuth();
      let uidToRestore: string | undefined;

      if (!isOfflineVitestMode() && adminAuth) {
        try {
          const authUser = await adminAuth.getUserByEmail(portalAuthEmail);
          uidToRestore = authUser.uid;
          await adminAuth.updateUser(authUser.uid, { disabled: false });
        } catch (err: any) {
          if (err?.code !== 'auth/user-not-found') {
            console.warn('Notice re-enabling Firebase Auth user on restore:', err?.message);
          }
        }
      }

      targetClient.portalAccessStatus = 'Active';
      targetClient.portalSettings = {
        ...(targetClient.portalSettings || {
          enabled: true,
          allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
          allowedTabs: ['overview', 'campaigns', 'meetings'],
          kpiTargets: {},
          sharedDocIds: [],
        }),
        enabled: true,
      };
      targetClient.updatedAt = Date.now();

      const savedClient = await saveClientToCloudDetailed(targetClient, company || undefined, 'ws-main', adminBearerToken);
      if (!savedClient.ok) {
        return NextResponse.json(
          {
            success: false,
            error: savedClient.error || 'Failed to restore access in Firebase Firestore.',
            code: savedClient.quotaExceeded ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
          },
          { status: savedClient.statusCode || 500 }
        );
      }

      if (uidToRestore) {
        await saveClientAuthMappingToCloud({
          uid: uidToRestore,
          email: portalAuthEmail,
          clientId: targetClient.id,
          companyId: targetClient.companyId,
          clientName,
          role: 'client_admin',
          status: 'active',
        });
      }

      if (isOfflineVitestMode()) {
        const store = loadPersistentStore();
        let existingUser =
          store.users[portalAuthEmail] ||
          reg.portalUsers.get(portalAuthEmail) ||
          reg.portalUsers.get(normalizedEmail) ||
          (await getPortalUserFromCloud(portalAuthEmail)) ||
          Array.from(reg.portalUsers.values()).find((u) => u.clientId === targetClient!.id);
        if (existingUser) {
          existingUser = { ...existingUser, status: 'active' };
          registerPortalUser(existingUser);
          await savePortalUserToCloud(existingUser);
        }
        registerClient(targetClient, company || undefined);
      }

      return NextResponse.json({
        success: true,
        message: `Client portal access for "${cleanClientId}" has been restored.`,
        client: targetClient,
      });
    }

    // =========================================================================
    // ACTION: SET PASSWORD / CREATE ACCESS
    // =========================================================================
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (confirmPassword && typeof confirmPassword === 'string' && password !== confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'Password and Confirm Password do not match.' },
        { status: 400 }
      );
    }

    const effectiveRole = role === 'client_guest' ? 'client_guest' : 'client_admin';
    let firebaseUid: string | undefined;
    let authMethodNote = 'Client ID credentials configured in Firebase Authentication.';

    if (!isOfflineVitestMode()) {
      const adminAuth = getAdminAuth();
      if (!adminAuth) {
        return NextResponse.json(
          {
            success: false,
            code: 'ADMIN_SDK_NOT_CONFIGURED',
            error: 'Firebase Admin Auth could not be initialized.',
            diagnostic: getAdminDiagnosticError() || undefined,
          },
          { status: 503 }
        );
      }

      try {
        try {
          const existingAuthUser = await adminAuth.getUserByEmail(portalAuthEmail);
          await adminAuth.updateUser(existingAuthUser.uid, {
            password,
            disabled: false,
            displayName: clientName,
          });
          firebaseUid = existingAuthUser.uid;
          authMethodNote = 'Existing Firebase Authentication account updated with new password.';
        } catch (lookupErr: any) {
          if (lookupErr?.code === 'auth/user-not-found') {
            const createdUser = await adminAuth.createUser({
              email: portalAuthEmail,
              password,
              displayName: clientName,
              emailVerified: true,
              disabled: false,
            });
            firebaseUid = createdUser.uid;
            authMethodNote = 'New Firebase Authentication account created securely.';
          } else {
            throw lookupErr;
          }
        }

        // Bind verified custom claims directly onto the Firebase Auth user
        await adminAuth.setCustomUserClaims(firebaseUid, {
          clientId: targetClient.id,
          companyId: targetClient.companyId || `comp-${targetClient.id}`,
          workspaceId: 'ws-main',
          role: effectiveRole,
        });
      } catch (fbAuthErr: any) {
        console.error('[CreateAccess] Firebase Admin Auth error:', fbAuthErr);
        return NextResponse.json(
          {
            success: false,
            error: fbAuthErr?.message || 'Failed to provision credentials in Firebase Authentication.',
            code: 'FIREBASE_AUTH_ERROR',
          },
          { status: 500 }
        );
      }
    }

    // Update target client record cleanly (NEVER store plaintext password; only keep hash in offline test double)
    targetClient.portalAccessStatus = 'Active';
    if (email && email.includes('@')) {
      targetClient.contactEmail = normalizedEmail;
    }

    const offlineHash = isOfflineVitestMode() ? hashPortalPassword(password) : undefined;
    if (offlineHash) {
      targetClient.portalPasswordHash = offlineHash;
    } else {
      delete (targetClient as any).portalPasswordHash;
    }

    targetClient.portalSettings = {
      ...(targetClient.portalSettings || {
        enabled: true,
        allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
        allowedTabs: ['overview', 'campaigns', 'meetings'],
        kpiTargets: {},
        sharedDocIds: [],
      }),
      enabled: true,
      ...(offlineHash ? { portalPasswordHash: offlineHash } : {}),
    };
    if (!offlineHash && targetClient.portalSettings) {
      delete (targetClient.portalSettings as any).portalPasswordHash;
    }
    targetClient.updatedAt = Date.now();

    const portalUser: ClientPortalUser = {
      id: `cpu-${targetClient.id}`,
      clientId: targetClient.id,
      clientName,
      name: name?.trim() || clientName,
      email: portalAuthEmail,
      role: effectiveRole,
      status: 'active',
      invitedBy: 'admin',
      invitedAt: Date.now(),
      firebaseUid,
      workspaceId: 'ws-main',
      createdAt: targetClient.createdAt || Date.now(),
      ...(offlineHash ? { portalPasswordHash: offlineHash } : {}),
    };

    if (!targetClient.portalUserIds) {
      targetClient.portalUserIds = [];
    }
    if (!targetClient.portalUserIds.includes(portalUser.id)) {
      targetClient.portalUserIds.push(portalUser.id);
    }

    // Confirm authoritative Cloud Firestore persistence BEFORE returning success
    const clientSaveRes = await saveClientToCloudDetailed(
      targetClient,
      company || undefined,
      'ws-main',
      adminBearerToken
    );
    if (!clientSaveRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error: clientSaveRes.error || 'Failed to save client record in Cloud Firestore.',
          code: clientSaveRes.quotaExceeded ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
        },
        { status: clientSaveRes.statusCode || 500 }
      );
    }

    if (firebaseUid) {
      const mappingSaved = await saveClientAuthMappingToCloud(
        {
          uid: firebaseUid,
          email: portalAuthEmail,
          clientId: targetClient.id,
          companyId: targetClient.companyId,
          clientName,
          workspaceId: 'ws-main',
          role: effectiveRole,
          status: 'active',
          createdAt: Date.now(),
        },
        'ws-main',
        adminBearerToken
      );

      if (!mappingSaved && !isOfflineVitestMode()) {
        return NextResponse.json(
          {
            success: false,
            error: 'Failed to save permanent UID-to-Client-ID mapping in Cloud Firestore.',
            code: 'CLOUD_MAPPING_FAILED',
          },
          { status: 500 }
        );
      }

      // Also save clientPortalUsers/{firebaseUid} so security rule hasValidActiveInvitation passes on direct Firestore reads
      await savePortalUserToCloud(portalUser, 'ws-main', adminBearerToken);
    }

    if (isOfflineVitestMode()) {
      registerPortalUser(portalUser);
      if (offlineHash) {
        registerCredentialHash(targetClient.id, offlineHash);
        registerCredentialHash(portalAuthEmail, offlineHash);
        if (email && email.includes('@')) {
          registerCredentialHash(normalizedEmail, offlineHash);
          markEmailVerified(normalizedEmail);
        }
      }
      registerClient(targetClient, company || undefined);
      await savePortalUserToCloud(portalUser);
    }

    const portalUrl = getClientPortalLoginUrl(undefined, targetClient.id, req.nextUrl?.origin);

    return NextResponse.json({
      success: true,
      message: `Client Portal access successfully created and activated for Client ID: ${targetClient.id}.`,
      note: authMethodNote,
      clientId: targetClient.id,
      portalUrl,
      user: {
        id: portalUser.id,
        email: portalUser.email,
        name: portalUser.name,
        role: portalUser.role,
        status: portalUser.status,
        clientId: portalUser.clientId,
        clientName: portalUser.clientName,
        firebaseUid,
      },
      client: targetClient,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to configure client access';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
