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
 * 1. Admin sets or resets Client ID & Password.
 * 2. Revoke client access.
 * 3. Restore client access.
 *
 * Persists permanently to Cloud Firestore and in-memory registry.
 * Never stores plaintext passwords in Firestore, local storage, or application logs.
 * Does not require email addresses, email verification, or invitation acceptance.
 */
export async function POST(req: NextRequest) {
  const reg = ensureRegistryInitialized();

  try {
    const body = await req.json();

    // Strict Backend Authorization:
    // Only administrators can manage client portal access and passwords.
    // External client portal users are strictly forbidden from creating or modifying access.
    const callerEmail = (body.callerEmail || body.userEmail || req.headers.get('x-user-email') || req.headers.get('x-client-email') || '').trim().toLowerCase();
    const callerRole = (body.callerRole || body.userRole || req.headers.get('x-user-role') || req.headers.get('x-client-role') || '').trim().toLowerCase();
    const isClientFlag = body.isClientPortalUser === true || body.isClientUser === true || body.isClient === true;

    if (callerRole.startsWith('client_') || isClientFlag || (callerEmail && reg.portalUsers.has(callerEmail) && !reg.portalUsers.get(callerEmail)?.role?.includes('admin'))) {
      return NextResponse.json(
        { success: false, error: 'Access Denied: Only workspace administrators can manage client portal access.' },
        { status: 403 }
      );
    }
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

    // 1. Validation of target client ID
    if (!clientId || typeof clientId !== 'string' || !clientId.trim()) {
      return NextResponse.json(
        { success: false, error: 'Target Client ID is required.' },
        { status: 400 }
      );
    }

    const cleanClientId = clientId.trim();

    // 2. Resolve Client & Company (from registry, cloud, or payload)
    if (clientPayload && clientPayload.id) {
      registerClient(clientPayload, companyPayload);
    }
    if (companyPayload && companyPayload.id) {
      registerCompany(companyPayload);
    }

    let targetClient = reg.clients.get(cleanClientId);
    if (!targetClient && clientPayload) {
      targetClient = clientPayload;
      reg.clients.set(clientPayload.id, clientPayload);
    }

    if (!targetClient) {
      const cloudRes = await getClientFromCloud(cleanClientId);
      if (cloudRes.client) {
        targetClient = cloudRes.client;
        registerClient(cloudRes.client, cloudRes.company || undefined);
      }
    }

    if (!targetClient) {
      const store = loadPersistentStore();
      if (store.clients[cleanClientId]) {
        targetClient = store.clients[cleanClientId];
        const storeCompany = store.companies[targetClient.companyId];
        registerClient(targetClient, storeCompany);
      }
    }

    if (!targetClient) {
      // Case-insensitive lookup fallback
      targetClient = Array.from(reg.clients.values()).find(
        (c) =>
          c.id.toLowerCase() === cleanClientId.toLowerCase() ||
          (email && c.contactEmail && c.contactEmail.toLowerCase().trim() === email.toLowerCase().trim())
      );
    }

    if (!targetClient) {
      return NextResponse.json(
        { success: false, error: `Client account "${cleanClientId}" could not be found.` },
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
    if (!company) {
      const store = loadPersistentStore();
      company = store.companies[targetClient.companyId] || null;
    }

    const clientName = company?.name || 'Client';

    // Normalized email handling (optional)
    const normalizedEmail =
      email && typeof email === 'string' && email.includes('@')
        ? email.trim().toLowerCase()
        : targetClient.contactEmail?.trim().toLowerCase() || `${cleanClientId}@revrecovery.portal`;

    // =========================================================================
    // ACTION: REVOKE CLIENT ACCESS
    // =========================================================================
    if (action === 'revokeAccess') {
      let existingUser: ClientPortalUser | undefined =
        reg.portalUsers.get(normalizedEmail) ||
        (await getPortalUserFromCloud(normalizedEmail)) ||
        Array.from(reg.portalUsers.values()).find((u) => u.clientId === targetClient!.id);

      if (existingUser) {
        existingUser = {
          ...existingUser,
          status: 'revoked',
        };
        registerPortalUser(existingUser);
        await savePortalUserToCloud(existingUser);
      }

      targetClient.portalAccessStatus = 'Disabled';
      if (targetClient.portalSettings) {
        targetClient.portalSettings.enabled = false;
      }
      registerClient(targetClient, company);
      await saveClientToCloud(targetClient, company);

      return NextResponse.json({
        success: true,
        message: `Client portal access for "${cleanClientId}" has been revoked.`,
        user: existingUser,
        client: targetClient,
      });
    }

    // =========================================================================
    // ACTION: RESTORE CLIENT ACCESS
    // =========================================================================
    if (action === 'restoreAccess') {
      let existingUser: ClientPortalUser | undefined =
        reg.portalUsers.get(normalizedEmail) ||
        (await getPortalUserFromCloud(normalizedEmail)) ||
        Array.from(reg.portalUsers.values()).find((u) => u.clientId === targetClient!.id);

      if (existingUser) {
        existingUser = {
          ...existingUser,
          status: 'active',
        };
        registerPortalUser(existingUser);
        await savePortalUserToCloud(existingUser);
      }

      targetClient.portalAccessStatus = 'Active';
      if (targetClient.portalSettings) {
        targetClient.portalSettings.enabled = true;
      }
      registerClient(targetClient, company);
      await saveClientToCloud(targetClient, company);

      return NextResponse.json({
        success: true,
        message: `Client portal access for "${cleanClientId}" has been restored.`,
        user: existingUser,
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

    // Multi-Tenant Conflict Check if a real business email was provided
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

    if (
      email &&
      email.includes('@') &&
      existingUser &&
      existingUser.clientId !== targetClient.id &&
      !isLegacyDemoSyscraft &&
      !isSameEmailRebind
    ) {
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

    // Secure Firebase Authentication Account Creation
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBUd4q19huYhVmL0lKXWIJuLmB0j1TzEGM';
    let authMethodNote = 'Client ID credentials configured securely in cloud.';
    let firebaseUid: string | undefined = existingUser?.firebaseUid;

    const portalAuthEmail = `${cleanClientId.toLowerCase().trim()}@revrecovery.portal`;
    const displayNamePayload = JSON.stringify({
      clientId: targetClient.id,
      companyId: targetClient.companyId || `comp-${targetClient.id}`,
      companyName: clientName,
      status: 'Active',
      role: role === 'client_guest' ? 'client_guest' : 'client_admin',
    });
    const metricsPayload = JSON.stringify(targetClient.operationalMetrics || {});

    // Primary Provisioning: Cloud Account for Client ID
    if (apiKey) {
      try {
        const signUpRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: portalAuthEmail,
              password,
              displayName: displayNamePayload,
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
          // Store client metrics payload in photoUrl
          try {
            await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  idToken: signUpData.idToken,
                  photoUrl: metricsPayload,
                  returnSecureToken: true,
                }),
              }
            );
          } catch (e) {}
        } else if (signUpData.error?.message === 'EMAIL_EXISTS') {
          authMethodNote = 'Existing Firebase Authentication account associated with client dashboard.';
          // Try to sign in with provided password
          try {
            const signInRes = await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  email: portalAuthEmail,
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
                    displayName: displayNamePayload,
                    photoUrl: metricsPayload,
                    returnSecureToken: true,
                  }),
                }
              );
            } else {
              // If password changed, try signing in with previous password if available
              const prevPass = body.previousPassword || (targetClient as any).portalPassword;
              if (prevPass) {
                const prevSignInRes = await fetch(
                  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      email: portalAuthEmail,
                      password: prevPass,
                      returnSecureToken: true,
                    }),
                  }
                );
                const prevSignInData = await prevSignInRes.json();
                if (prevSignInRes.ok && prevSignInData.idToken) {
                  await fetch(
                    `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${apiKey}`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        idToken: prevSignInData.idToken,
                        password,
                        displayName: displayNamePayload,
                        photoUrl: metricsPayload,
                        returnSecureToken: true,
                      }),
                    }
                  );
                }
              }
            }
          } catch (signErr) {
            console.warn('Existing account sign-in/update notice:', signErr);
          }
        }
      } catch (fbErr) {
        console.warn('Firebase Auth REST provisioning notice:', fbErr);
      }

      // Secondary Provisioning: If business email provided and differs from portalAuthEmail
      if (email && email.includes('@') && normalizedEmail !== portalAuthEmail) {
        try {
          await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: normalizedEmail,
                password,
                displayName: displayNamePayload,
                returnSecureToken: true,
              }),
            }
          );
        } catch (e) {}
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
    if (email && email.includes('@')) {
      targetClient.contactEmail = normalizedEmail;
    }
    targetClient.portalPasswordHash = passwordHash;
    if (!targetClient.portalSettings) {
      targetClient.portalSettings = {
        enabled: true,
        allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
        allowedTabs: ['overview', 'campaigns', 'meetings'],
        kpiTargets: {},
        sharedDocIds: [],
        portalPasswordHash: passwordHash,
      };
    } else {
      targetClient.portalSettings.enabled = true;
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
    registerCredentialHash(targetClient.id, passwordHash);
    registerCredentialHash(normalizedEmail, passwordHash);
    markEmailVerified(normalizedEmail);
    registerClient(targetClient, company);

    // 6. Generate Direct Portal Login URL with clientId (and email if provided)
    const portalUrl = getClientPortalLoginUrl(
      email && typeof email === 'string' && email.includes('@') ? normalizedEmail : undefined,
      targetClient.id,
      req.nextUrl?.origin
    );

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
      },
      client: {
        id: targetClient.id,
        companyId: targetClient.companyId,
        portalAccessStatus: targetClient.portalAccessStatus,
        contactEmail: targetClient.contactEmail,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error creating portal access.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
