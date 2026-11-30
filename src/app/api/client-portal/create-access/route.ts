import { NextRequest, NextResponse } from 'next/server';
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
  saveClientToCloud,
  savePortalUserToCloud,
  getPortalUserFromCloud,
  getClientFromCloud,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import { ClientPortalUser } from '@/types/revrecovery';
import { getClientPortalLoginUrl } from '@/lib/domainConfig';

/**
 * POST /api/client-portal/create-access
 * Handles:
 * 1. Create client access with email & password securely.
 * 2. Revoke client access.
 * 3. Restore client access.
 *
 * Persists permanently to Firebase Authentication and Cloud Firestore.
 * Never stores plaintext passwords in Firestore, local storage, or application logs.
 */
export async function POST(req: NextRequest) {
  const reg = ensureRegistryInitialized();

  try {
    const body = await req.json();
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

    // 1. Validation of target client
    if (!clientId || typeof clientId !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Target client ID is required.' },
        { status: 400 }
      );
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid client business email address.' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 2. Resolve Client & Company (from registry or cloud)
    if (clientPayload && clientPayload.id) {
      registerClient(clientPayload, companyPayload);
    }
    if (companyPayload && companyPayload.id) {
      registerCompany(companyPayload);
    }

    let targetClient = reg.clients.get(clientId);
    if (!targetClient && clientPayload) {
      targetClient = clientPayload;
      reg.clients.set(clientPayload.id, clientPayload);
    }

    if (!targetClient) {
      const cloudRes = await getClientFromCloud(clientId);
      if (cloudRes.client) {
        targetClient = cloudRes.client;
        registerClient(cloudRes.client, cloudRes.company || undefined);
      }
    }

    if (!targetClient) {
      targetClient = Array.from(reg.clients.values()).find(
        (c) =>
          c.id.toLowerCase() === clientId.toLowerCase() ||
          (c.contactEmail && c.contactEmail.toLowerCase().trim() === normalizedEmail)
      );
    }

    if (!targetClient) {
      return NextResponse.json(
        { success: false, error: `Client account "${clientId}" could not be found.` },
        { status: 404 }
      );
    }

    let company =
      (companyPayload && companyPayload.id ? companyPayload : null) ||
      reg.companies.get(targetClient.companyId);
    if (!company) {
      company = Array.from(reg.companies.values()).find(
        (c) => c.id.toLowerCase() === targetClient!.companyId?.toLowerCase()
      );
    }

    const clientName = company?.name || 'Client';

    // =========================================================================
    // ACTION: REVOKE CLIENT ACCESS
    // =========================================================================
    if (action === 'revokeAccess') {
      let existingUser: ClientPortalUser | undefined =
        reg.portalUsers.get(normalizedEmail) || (await getPortalUserFromCloud(normalizedEmail)) || undefined;

      if (existingUser) {
        existingUser = {
          ...existingUser,
          status: 'revoked',
        };
        registerPortalUser(existingUser);
        await savePortalUserToCloud(existingUser);
      }

      targetClient.portalAccessStatus = 'Disabled';
      registerClient(targetClient, company);
      await saveClientToCloud(targetClient, company);

      return NextResponse.json({
        success: true,
        message: `Client portal access for ${normalizedEmail} has been disabled.`,
        user: existingUser,
        client: targetClient,
      });
    }

    // =========================================================================
    // ACTION: RESTORE CLIENT ACCESS
    // =========================================================================
    if (action === 'restoreAccess') {
      let existingUser: ClientPortalUser | undefined =
        reg.portalUsers.get(normalizedEmail) || (await getPortalUserFromCloud(normalizedEmail)) || undefined;

      if (existingUser) {
        existingUser = {
          ...existingUser,
          status: 'active',
        };
        registerPortalUser(existingUser);
        await savePortalUserToCloud(existingUser);
      }

      targetClient.portalAccessStatus = 'Active';
      registerClient(targetClient, company);
      await saveClientToCloud(targetClient, company);

      return NextResponse.json({
        success: true,
        message: `Client portal access for ${normalizedEmail} has been restored.`,
        user: existingUser,
        client: targetClient,
      });
    }

    // =========================================================================
    // ACTION: CREATE / UPDATE CLIENT ACCESS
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

    // 3. Multi-Tenant Conflict Check: Verify email is not linked to ANOTHER client organization
    let existingUser: ClientPortalUser | undefined =
      reg.portalUsers.get(normalizedEmail) || (await getPortalUserFromCloud(normalizedEmail)) || undefined;
    if (existingUser) {
      registerPortalUser(existingUser);
    }

    const isLegacyDemoSyscraft = existingUser && (existingUser.clientId === 'client-syscraft' || existingUser.id === 'cpu-syscraft-aryan');
    const isSameEmailRebind =
      (targetClient.contactEmail && targetClient.contactEmail.toLowerCase().trim() === normalizedEmail) ||
      (clientPayload?.contactEmail && clientPayload.contactEmail.toLowerCase().trim() === normalizedEmail) ||
      (existingUser ? !reg.clients.has(existingUser.clientId) && !loadPersistentStore().clients[existingUser.clientId] : false);

    if (existingUser && existingUser.clientId !== targetClient.id && !isLegacyDemoSyscraft && !isSameEmailRebind) {
      const otherClient = reg.clients.get(existingUser.clientId);
      const otherCompany = otherClient ? reg.companies.get(otherClient.companyId) : undefined;
      const otherName = existingUser.clientName || otherCompany?.name || existingUser.clientId;

      return NextResponse.json(
        {
          success: false,
          error: `Cross-Tenant Security: Email "${normalizedEmail}" is already linked to client "${otherName}". Each client must use a unique email address.`,
        },
        { status: 400 }
      );
    }

    // 4. Secure Firebase Authentication Account Creation
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    let authMethodNote = 'Account credentials configured successfully.';
    let firebaseUid: string | undefined = existingUser?.firebaseUid;

    if (apiKey) {
      try {
        const signUpRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: normalizedEmail,
              password,
              displayName: targetClient.id,
              returnSecureToken: true,
            }),
          }
        );

        const signUpData = await signUpRes.json();
        if (signUpRes.ok && signUpData.idToken) {
          authMethodNote = 'Firebase Authentication account created securely.';
          if (signUpData.localId) {
            firebaseUid = signUpData.localId;
          }
        } else if (signUpData.error?.message === 'EMAIL_EXISTS') {
          authMethodNote = 'Existing Firebase Authentication account associated with client dashboard.';
          try {
            const signInRes = await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  email: normalizedEmail,
                  password,
                  returnSecureToken: true,
                }),
              }
            );
            const signInData = await signInRes.json();
            if (signInRes.ok && signInData.idToken) {
              if (signInData.localId) {
                firebaseUid = signInData.localId;
              }
              await fetch(
                `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${apiKey}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    idToken: signInData.idToken,
                    displayName: targetClient.id,
                    returnSecureToken: true,
                  }),
                }
              );
            }
          } catch (signErr) {
            console.warn('Existing account sign-in/update notice:', signErr);
          }
        }
      } catch (fbErr) {
        // Fall back gracefully in offline/sandboxed environments
        console.warn('Firebase Auth REST provisioning notice:', fbErr);
      }
    }

    // 5. Store portal credentials hash (NEVER plaintext password)
    const passwordHash = hashPortalPassword(password);
    const portalUser: ClientPortalUser = {
      id: existingUser?.id || `cpu-${targetClient.id}-${Date.now().toString(36)}`,
      clientId: targetClient.id,
      clientName: clientName,
      name: name?.trim() || clientName,
      email: normalizedEmail,
      role: role === 'client_guest' ? 'client_guest' : 'client_admin',
      status: 'active',
      invitedBy: existingUser?.invitedBy || 'admin',
      invitedAt: existingUser?.invitedAt || Date.now(),
      lastLoginAt: existingUser?.lastLoginAt,
      portalPasswordHash: passwordHash,
      firebaseUid,
      workspaceId: 'ws-main',
      createdAt: existingUser?.createdAt || Date.now(),
    };

    // Permanent Cloud Firestore persistence
    await savePortalUserToCloud(portalUser);
    if (firebaseUid) {
      try {
        const { saveClientAuthMappingToCloud } = await import('@/lib/firestoreCloudSync');
        await saveClientAuthMappingToCloud({
          firebaseUid,
          email: normalizedEmail,
          clientId: targetClient.id,
          companyId: targetClient.companyId,
          workspaceId: 'ws-main',
          createdAt: Date.now(),
        });
      } catch (mapErr) {
        console.warn('saveClientAuthMappingToCloud notice:', mapErr);
      }
    }

    // Update target client record
    targetClient.portalAccessStatus = 'Active';
    targetClient.contactEmail = normalizedEmail;
    targetClient.portalPasswordHash = passwordHash;
    if (targetClient.portalSettings) {
      targetClient.portalSettings.portalPasswordHash = passwordHash;
    }
    if (!targetClient.portalUserIds) {
      targetClient.portalUserIds = [];
    }
    if (!targetClient.portalUserIds.includes(portalUser.id)) {
      targetClient.portalUserIds.push(portalUser.id);
    }

    await saveClientToCloud(targetClient, company);

    // Update in-memory registry
    registerPortalUser(portalUser);
    registerCredentialHash(normalizedEmail, passwordHash);
    markEmailVerified(normalizedEmail);
    registerClient(targetClient, company);

    // 6. Generate Direct Portal Login URL using canonical production domain
    const portalUrl = getClientPortalLoginUrl(normalizedEmail, targetClient.id, req.nextUrl?.origin);

    return NextResponse.json({
      success: true,
      message: `Client Portal access successfully created and activated for ${normalizedEmail}.`,
      note: authMethodNote,
      user: {
        id: portalUser.id,
        email: portalUser.email,
        name: portalUser.name,
        role: portalUser.role,
        status: portalUser.status,
        clientId: portalUser.clientId,
        clientName: portalUser.clientName,
      },
      client: {
        id: targetClient.id,
        companyId: targetClient.companyId,
        portalAccessStatus: targetClient.portalAccessStatus,
        contactEmail: targetClient.contactEmail,
      },
      portalUrl,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error creating portal access.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
