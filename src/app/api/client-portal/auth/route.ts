import { NextRequest, NextResponse } from 'next/server';
import { Client, ClientPortalUser, Company } from '@/types/revrecovery';
import {
  checkClientOrganizationAuthorization,
  ensureRegistryInitialized,
  getRegistry,
  hashPortalPassword,
  hasRegisteredCredentialHash,
  isEmailMarkedUnverified,
  registerClient,
  registerCompany,
  registerCredentialHash,
  registerPortalUser,
  verifyCredentialHash,
} from '@/lib/invitationRegistry';
import {
  getClientFromCloud,
  getPortalUserFromCloud,
  savePortalUserToCloud,
  saveClientToCloud,
  getClientAuthMappingByUid,
  saveClientAuthMappingToCloud,
} from '@/lib/firestoreCloudSync';

/**
 * Helper to authenticate returning user via portal password hash or Firebase Auth Identity Toolkit REST API
 */
async function authenticateWithFirebase(
  email: string,
  pass: string,
  client?: Client | null,
  user?: ClientPortalUser | null,
  portalPasswordHash?: string | null
): Promise<{
  success: boolean;
  error?: string;
  notFound?: boolean;
  canResetPassword?: boolean;
  idToken?: string;
  localId?: string;
  displayName?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const inputHash = hashPortalPassword(pass);

  // 1. Check against explicitly registered or client-bound portal password hash
  const expectedHash =
    portalPasswordHash ||
    client?.portalPasswordHash ||
    client?.portalSettings?.portalPasswordHash ||
    user?.portalPasswordHash;

  if (expectedHash && expectedHash === inputHash) {
    return { success: true, displayName: client?.id };
  }

  if (hasRegisteredCredentialHash(normalizedEmail)) {
    const matches = verifyCredentialHash(normalizedEmail, inputHash);
    if (matches) {
      return { success: true, displayName: client?.id };
    }
  }

  // 2. Check Firebase Authentication
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

  if (apiKey) {
    try {
      // Attempt Sign-In
      const signInRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail, password: pass, returnSecureToken: true }),
        }
      );

      const signInData = await signInRes.json();
      if (signInRes.ok && signInData.idToken) {
        let resolvedDisplayName = signInData.displayName;
        try {
          const lookupRes = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: signInData.idToken }),
            }
          );
          const lookupData = await lookupRes.json();
          const userObj = lookupData.users?.[0];
          if (userObj?.displayName) {
            resolvedDisplayName = userObj.displayName;
          }
        } catch (lookupErr) {
          console.warn('accounts:lookup displayName check notice:', lookupErr);
        }

        return { success: true, idToken: signInData.idToken, localId: signInData.localId, displayName: resolvedDisplayName };
      }

      const errorMsg = signInData.error?.message || '';

      if (errorMsg === 'EMAIL_NOT_FOUND') {
        return {
          success: false,
          notFound: true,
          error: 'Access Denied: This email address has not been invited to any RevRecovery client portal. Please contact your account manager.',
        };
      }

      if (errorMsg.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        return {
          success: false,
          error: 'Too many unsuccessful attempts. Access temporarily disabled. Please try again later.',
          canResetPassword: true,
        };
      }
    } catch (err) {
      console.warn('Firebase Auth REST check fallback notice:', err);
    }
  }

  if (!apiKey && !expectedHash && !hasRegisteredCredentialHash(normalizedEmail)) {
    return { success: true };
  }

  return {
    success: false,
    error: 'Incorrect password for this account.',
    canResetPassword: true,
  };
}

/**
 * POST /api/client-portal/auth
 * Authenticates an authorized client with strict organization binding & data sanitization.
 * Directly logs the client in to their read-only dashboard without onboarding or invitation loops.
 */
export async function POST(req: NextRequest) {
  const reg = ensureRegistryInitialized();

  try {
    const body = await req.json();
    const {
      action,
      oobCode,
      newPassword,
      email,
      password,
      clientId,
      username,
      id,
      client: clientPayload,
      company: companyPayload,
      portalPasswordHash: portalPasswordHashPayload,
    } = body;

    // Handle First-Time Password Setup
    if (action === 'setupPassword') {
      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return NextResponse.json(
          { success: false, error: 'Please enter a valid business email address.' },
          { status: 400 }
        );
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password must be at least 6 characters.' },
          { status: 400 }
        );
      }
      const normalizedEmail = email.trim().toLowerCase();
      const authCheck = checkClientOrganizationAuthorization(
        normalizedEmail,
        clientId,
        clientPayload,
        companyPayload
      );
      if (!authCheck.authorized || !authCheck.user || !authCheck.client) {
        return NextResponse.json(
          {
            success: false,
            error: authCheck.error || 'Access Denied: Not authorized for this client organization.',
          },
          { status: authCheck.statusCode || 403 }
        );
      }
      const { user: invitedUser, client, company } = authCheck;
      const passwordHash = hashPortalPassword(password);
      const updatedUser: ClientPortalUser = {
        ...invitedUser,
        status: 'active',
        portalPasswordHash: passwordHash,
        lastLoginAt: Date.now(),
      };
      registerPortalUser(updatedUser);
      registerCredentialHash(normalizedEmail, passwordHash);
      savePortalUserToCloud(updatedUser).catch(() => {});
      if (client.portalAccessStatus === 'Invitation Pending' || client.portalAccessStatus === 'Not Invited') {
        client.portalAccessStatus = 'Active';
        registerClient(client, company);
        saveClientToCloud(client, company).catch(() => {});
      }
      let sanitizedMetrics = undefined;
      if (client.operationalMetrics) {
        sanitizedMetrics = {
          ...client.operationalMetrics,
          internalNotes: undefined,
        };
      }
      return NextResponse.json({
        success: true,
        message: 'Password set successfully. Welcome to your Client Portal!',
        user: updatedUser,
        client: {
          ...client,
          operationalMetrics: sanitizedMetrics,
        },
        company: company || null,
      });
    }

    // Handle OOB Password Reset Completion (if client clicked reset link)
    if (action === 'resetPassword') {
      if (!oobCode || typeof oobCode !== 'string') {
        return NextResponse.json(
          { success: false, error: 'Password reset code is required.' },
          { status: 400 }
        );
      }

      if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password must be at least 6 characters.' },
          { status: 400 }
        );
      }

      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
      let resetEmail = email ? email.trim().toLowerCase() : '';

      if (apiKey) {
        const resetRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oobCode, newPassword }),
          }
        );

        const resetData = await resetRes.json();
        if (!resetRes.ok) {
          const errMsg = resetData.error?.message || 'Invalid or expired password reset link.';
          return NextResponse.json({ success: false, error: errMsg }, { status: 400 });
        }

        if (resetData.email) {
          resetEmail = resetData.email.trim().toLowerCase();
        }
      }

      if (!resetEmail) {
        return NextResponse.json(
          { success: false, error: 'Unable to identify representative email for password reset.' },
          { status: 400 }
        );
      }

      const authCheck = checkClientOrganizationAuthorization(
        resetEmail,
        clientId,
        clientPayload,
        companyPayload
      );
      if (!authCheck.authorized || !authCheck.user || !authCheck.client) {
        return NextResponse.json(
          {
            success: false,
            error: authCheck.error || 'Access Denied: Not authorized for this client organization.',
          },
          { status: authCheck.statusCode || 403 }
        );
      }

      const { user: invitedUser, client, company } = authCheck;
      const passwordHash = hashPortalPassword(newPassword);
      const updatedUser: ClientPortalUser = {
        ...invitedUser,
        status: 'active',
        portalPasswordHash: passwordHash,
        lastLoginAt: Date.now(),
      };
      registerPortalUser(updatedUser);
      registerCredentialHash(resetEmail, passwordHash);

      client.portalPasswordHash = passwordHash;
      if (client.portalSettings) {
        client.portalSettings.portalPasswordHash = passwordHash;
      }
      client.portalAccessStatus = 'Active';
      registerClient(client, company);

      return NextResponse.json({
        success: true,
        message: 'Password successfully updated.',
        user: updatedUser,
        client,
        company: company || null,
      });
    }

    // =========================================================================
    // CLIENT ID & PASSWORD AUTHENTICATION
    // (Used when client signs in with Client ID and Password without an email)
    // =========================================================================
    const hasEmailAddress = typeof email === 'string' && email.includes('@');
    const targetClientId = (
      clientId ||
      username ||
      id ||
      (!hasEmailAddress && email ? email : undefined) ||
      ''
    ).trim();

    if (targetClientId && !hasEmailAddress) {
      if (!password || typeof password !== 'string' || password.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password must be at least 6 characters long.' },
          { status: 400 }
        );
      }

      if (clientPayload && clientPayload.id) {
        registerClient(clientPayload, companyPayload);
      }
      if (companyPayload && companyPayload.id) {
        registerCompany(companyPayload);
      }

      // 0. Primary Cloud Auth Verification via Firebase Authentication (Identity Toolkit)
      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBUd4q19huYhVmL0lKXWIJuLmB0j1TzEGM';
      const portalAuthEmail = `${targetClientId.toLowerCase().trim()}@revrecovery.portal`;
      let firebaseAuthSuccess = false;
      let firebaseAuthUserData: any = null;

      if (apiKey) {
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
          if (signInRes.status === 429 || signInData.error?.message === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
            return NextResponse.json(
              {
                success: false,
                error: 'Too many authentication attempts or Firebase Auth rate limit reached. Please wait a moment before trying again.',
                code: 'QUOTA_EXCEEDED',
              },
              { status: 429 }
            );
          }
          if (signInRes.ok && signInData.idToken) {
            firebaseAuthSuccess = true;
            firebaseAuthUserData = signInData;
          }
        } catch (e) {
          console.warn('Firebase Auth REST check notice:', e);
        }
      }

      // 1. Resolve client record from cloud database, memory, or bundled store
      const { getClientFromCloud } = await import('@/lib/firestoreCloudSync');
      let client = reg.clients.get(targetClientId);
      let cloudQuotaExceeded = false;
      if (!client) {
        const cloudData = await getClientFromCloud(targetClientId, 'ws-main', true);
        if (cloudData.client) {
          client = cloudData.client;
          registerClient(cloudData.client, cloudData.company || undefined);
        } else if (cloudData.quotaExceeded) {
          cloudQuotaExceeded = true;
        }
      }

      if (!client) {
        const { loadPersistentStore } = await import('@/lib/firestoreCloudSync');
        const store = loadPersistentStore();
        if (store.clients[targetClientId]) {
          client = store.clients[targetClientId];
          const storeCompany = store.companies[client.companyId];
          registerClient(client, storeCompany);
        }
      }

      if (!client) {
        // Case-insensitive lookup in registry
        client = Array.from(reg.clients.values()).find(
          (c) => c.id.toLowerCase() === targetClientId.toLowerCase()
        );
      }

      if (!client) {
        // Case-insensitive lookup in persistent store
        const { loadPersistentStore } = await import('@/lib/firestoreCloudSync');
        const store = loadPersistentStore();
        client = Object.values(store.clients || {}).find(
          (c: any) => c.id?.toLowerCase() === targetClientId.toLowerCase()
        ) as Client | undefined;
      }

      // If client record was not in local cache but Firebase Auth validated credentials, restore client from cloud profile
      let resolvedCompanyFromAuth: Company | null = null;
      if (!client && firebaseAuthSuccess && firebaseAuthUserData) {
        try {
          const meta = JSON.parse(firebaseAuthUserData.displayName || '{}');
          if (meta.clientId) {
            let parsedMetrics = undefined;
            if (firebaseAuthUserData.profilePicture || firebaseAuthUserData.photoUrl) {
              try {
                parsedMetrics = JSON.parse(firebaseAuthUserData.profilePicture || firebaseAuthUserData.photoUrl);
              } catch (e) {}
            }
            client = {
              id: meta.clientId,
              companyId: meta.companyId || `comp-${meta.clientId}`,
              portalAccessStatus: meta.status || 'Active',
              servicesPurchased: ['Lead Research & Verification', 'Outbound Outreach', 'Discovery Call Booking'],
              commercialTerms: '$5,000/mo',
              contractStatus: 'Active',
              monthlyValue: 5000,
              startDate: '2026-11-30',
              renewalDate: '2027-02-28',
              accountOwner: 'Sanskar Anand',
              currentObjectives: 'Outbound revenue expansion',
              successMetrics: 'Meetings booked',
              onboardingChecklist: [],
              discoveryQuestionnaire: {
                targetMarket: '',
                idealCustomerProfile: '',
                targetGeographies: '',
                dealSizeAverage: '',
                currentSalesProcess: '',
                monthlyMeetingGoal: '',
                monthlyBudget: '',
                constraintsAndRequirements: '',
              },
              notes: '',
              portalSettings: {
                enabled: meta.status !== 'Disabled' && meta.status !== 'Revoked',
                allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
                allowedTabs: ['overview', 'campaigns', 'meetings'],
                kpiTargets: {},
                sharedDocIds: [],
              },
              operationalMetrics: parsedMetrics,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
            resolvedCompanyFromAuth = {
              id: meta.companyId || `comp-${meta.clientId}`,
              name: meta.companyName || 'Client Organization',
              website: '',
              linkedinUrl: '',
              industry: 'B2B SaaS',
              country: '',
              city: '',
              size: '11-50',
              type: 'Client',
              servicesOffered: '',
              icpCriteria: '',
              icpMatchStatus: 'matched',
              researchSource: 'Direct',
              verificationStatus: 'Verified',
              assignedResearcher: 'Sanskar Anand',
              notes: '',
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
            registerClient(client, resolvedCompanyFromAuth);
          }
        } catch (parseErr) {
          console.warn('Notice parsing Firebase Auth user profile:', parseErr);
        }
      }

      if (!client) {
        if (cloudQuotaExceeded) {
          return NextResponse.json(
            {
              success: false,
              error: 'Firebase database daily quota or rate limit exceeded. Please try again shortly or contact support.',
              code: 'QUOTA_EXCEEDED',
            },
            { status: 429 }
          );
        }

        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Client ID "${targetClientId}" was not found. Please verify your Client ID or contact your account administrator.`,
            code: 'CLIENT_NOT_FOUND',
          },
          { status: 404 }
        );
      }

      // 2. Check client access status
      if (
        client.portalAccessStatus === 'Disabled' ||
        client.portalAccessStatus === 'Revoked' ||
        (client.portalSettings && !client.portalSettings.enabled)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Revoked: Portal access for Client ID "${client.id}" has been revoked or disabled by your account administrator.`,
          },
          { status: 403 }
        );
      }

      // 3. Verify password
      const inputHash = hashPortalPassword(password);
      const expectedHash =
        portalPasswordHashPayload ||
        client.portalPasswordHash ||
        client.portalSettings?.portalPasswordHash ||
        reg.credentialHashes.get(client.id.toLowerCase().trim()) ||
        reg.credentialHashes.get(targetClientId.toLowerCase().trim()) ||
        (client.contactEmail ? reg.credentialHashes.get(client.contactEmail.toLowerCase().trim()) : undefined);

      const isPasswordHashValid = expectedHash ? inputHash === expectedHash : false;

      // If an expected hash is configured for this client and does not match the entered password, reject with 401
      if (expectedHash && !isPasswordHashValid) {
        return NextResponse.json(
          {
            success: false,
            error: `Incorrect password for Client ID "${targetClientId}".`,
          },
          { status: 401 }
        );
      }

      // If no expected hash is configured and Firebase Auth did not authenticate
      if (!expectedHash && !firebaseAuthSuccess) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Denied: No password has been configured for this Client ID. Please contact your account administrator.',
          },
          { status: 401 }
        );
      }

      // 4. Resolve company profile
      let company =
        companyPayload ||
        resolvedCompanyFromAuth ||
        reg.companies.get(client.companyId) ||
        (await getClientFromCloud(client.id)).company;

      if (!company) {
        const { loadPersistentStore } = await import('@/lib/firestoreCloudSync');
        const store = loadPersistentStore();
        company = store.companies[client.companyId] || null;
      }

      if (!company) {
        company = Array.from(reg.companies.values()).find(
          (comp) => comp.id.toLowerCase() === client!.companyId?.toLowerCase()
        ) || null;
      }

      // 5. Construct / update portal session user
      const clientEmail = client.contactEmail || `${client.id}@revrecovery.portal`;
      let user: ClientPortalUser =
        reg.portalUsers.get(clientEmail.toLowerCase()) ||
        Array.from(reg.portalUsers.values()).find((u) => u.clientId === client!.id) || {
          id: `cpu-${client.id}`,
          clientId: client.id,
          clientName: company?.name || 'Client',
          name: company?.name || 'Client Representative',
          email: clientEmail,
          role: 'client_admin',
          status: 'active',
          invitedBy: 'admin',
          invitedAt: client.createdAt || Date.now(),
          lastLoginAt: Date.now(),
          portalPasswordHash: expectedHash,
          accessType: 'password',
          createdAt: client.createdAt || Date.now(),
        };

      user = {
        ...user,
        clientId: client.id,
        clientName: company?.name || user.clientName || 'Client',
        status: 'active',
        lastLoginAt: Date.now(),
        accessType: 'password',
      };

      registerPortalUser(user);
      savePortalUserToCloud(user).catch(() => {});
      registerClient(client, company || undefined);

      // 6. Sanitize operational metrics
      let sanitizedMetrics = undefined;
      if (client.operationalMetrics) {
        sanitizedMetrics = {
          ...client.operationalMetrics,
          internalNotes: undefined,
        };
      }

      return NextResponse.json({
        success: true,
        message: 'Authentication successful. Welcome to your Client Portal!',
        clientId: client.id,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          clientId: user.clientId,
          clientName: user.clientName,
          role: user.role,
          status: user.status,
          lastLoginAt: user.lastLoginAt,
          accessType: 'password',
        },
        client: {
          id: client.id,
          companyId: client.companyId,
          servicesPurchased: client.servicesPurchased,
          contractStatus: client.contractStatus,
          portalAccessStatus: client.portalAccessStatus,
          portalSettings: client.portalSettings,
          operationalMetrics: sanitizedMetrics,
        },
        company: company
          ? {
              id: company.id,
              name: company.name,
              website: company.website,
              industry: company.industry,
            }
          : null,
      });
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid business email address.' },
        { status: 400 }
      );
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 1. Ensure user and client are loaded from Cloud Firestore or persistent local store
    const existingRegUser = reg.portalUsers.get(normalizedEmail);
    let cloudUser = await getPortalUserFromCloud(normalizedEmail);
    if (existingRegUser && existingRegUser.status === 'revoked') {
      if (cloudUser) cloudUser.status = 'revoked';
    }
    if (cloudUser) {
      if (existingRegUser?.status === 'revoked') {
        cloudUser.status = 'revoked';
      }
      registerPortalUser(cloudUser);
      if (cloudUser.portalPasswordHash) {
        registerCredentialHash(normalizedEmail, cloudUser.portalPasswordHash);
      }
      if (cloudUser.clientId) {
        const cloudClientData = await getClientFromCloud(cloudUser.clientId);
        if (cloudClientData.client) {
          registerClient(cloudClientData.client, cloudClientData.company || undefined);
        }
      }
    }

    if (clientPayload && clientPayload.id) {
      registerClient(clientPayload, companyPayload);
    }

    // 2. Authenticate credentials via portal password hash or Firebase Auth Identity Toolkit
    const candidateClient =
      (clientId ? reg.clients.get(clientId) : undefined) ||
      (cloudUser?.clientId ? reg.clients.get(cloudUser.clientId) : undefined);
    const authResult = await authenticateWithFirebase(
      normalizedEmail,
      password,
      candidateClient || null,
      cloudUser || null,
      portalPasswordHashPayload
    );

    const isKnownUser = !!(
      cloudUser ||
      reg.portalUsers.get(normalizedEmail) ||
      (typeof window === 'undefined' && require('@/lib/firestoreCloudSync').loadPersistentStore().users[normalizedEmail])
    );

    // If user is not known in any persistent store and Firebase Auth did not authenticate them
    if (!isKnownUser && !authResult.localId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: This email address has not been invited to any RevRecovery client portal. Please contact your account manager.',
        },
        { status: 404 }
      );
    }

    if (!authResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: authResult.error || 'Incorrect password for this account.',
          canResetPassword: authResult.canResetPassword ?? true,
          email: normalizedEmail,
        },
        { status: 401 }
      );
    }

    // 3. User authenticated! Resolve authorized client organization dynamically
    let resolvedClientId =
      cloudUser?.clientId ||
      (authResult.displayName && authResult.displayName.trim().length > 0 ? authResult.displayName.trim() : '') ||
      clientId ||
      '';

    if (!resolvedClientId) {
      const emailMatch = Array.from(reg.clients.values()).find(
        (c) => c.contactEmail && c.contactEmail.toLowerCase().trim() === normalizedEmail
      );
      if (emailMatch) {
        resolvedClientId = emailMatch.id;
      }
    }

    if (!resolvedClientId && authResult.localId) {
      const mapping = await getClientAuthMappingByUid(authResult.localId);
      if (mapping?.clientId) {
        resolvedClientId = mapping.clientId;
      }
    }

    if (!resolvedClientId) {
      const store = (typeof window === 'undefined' && require('@/lib/firestoreCloudSync').loadPersistentStore());
      if (store) {
        const userFromStore = store.users[normalizedEmail];
        if (userFromStore?.clientId) {
          resolvedClientId = userFromStore.clientId;
        } else {
          const clientMatch = Object.values(store.clients || {}).find(
            (c: any) => c.contactEmail && c.contactEmail.toLowerCase().trim() === normalizedEmail
          ) as Client | undefined;
          if (clientMatch) {
            resolvedClientId = clientMatch.id;
          }
        }
      }
    }

    if (!resolvedClientId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: This account is not associated with any active client organization. Please contact your account manager.',
        },
        { status: 403 }
      );
    }

    // Ensure client record and company are loaded from Cloud Firestore, registry, or persistent store
    let { client: resolvedClient, company: resolvedCompany } = await getClientFromCloud(resolvedClientId);
    if (!resolvedClient) {
      resolvedClient = reg.clients.get(resolvedClientId) || null;
      if (resolvedClient && resolvedClient.companyId) {
        resolvedCompany = reg.companies.get(resolvedClient.companyId) || null;
      }
    }

    if (!resolvedClient) {
      const store = (typeof window === 'undefined' && require('@/lib/firestoreCloudSync').loadPersistentStore());
      if (store && store.clients[resolvedClientId]) {
        resolvedClient = store.clients[resolvedClientId];
        if (resolvedClient && resolvedClient.companyId) {
          resolvedCompany = store.companies[resolvedClient.companyId] || null;
        }
      }
    }

    if (!resolvedClient) {
      return NextResponse.json(
        {
          success: false,
          error: 'Client organization record could not be retrieved from the database. Please contact your account manager.',
        },
        { status: 404 }
      );
    }

    if (!resolvedCompany && resolvedClient.companyId) {
      const store = (typeof window === 'undefined' && require('@/lib/firestoreCloudSync').loadPersistentStore());
      resolvedCompany = (store?.companies[resolvedClient.companyId]) || reg.companies.get(resolvedClient.companyId) || null;
    }

    if (!resolvedCompany) {
      const store = (typeof window === 'undefined' && require('@/lib/firestoreCloudSync').loadPersistentStore());
      const allCompanies: Company[] = [
        ...((Object.values(store?.companies || {})) as Company[]),
        ...Array.from(reg.companies.values()),
      ];
      resolvedCompany = allCompanies.find((c) => c.id === resolvedClient!.companyId) || null;
    }

    if (!resolvedCompany) {
      return NextResponse.json(
        {
          success: false,
          error: 'Client company profile could not be retrieved. Please contact your account manager.',
        },
        { status: 404 }
      );
    }

    registerCompany(resolvedCompany);
    registerClient(resolvedClient, resolvedCompany);

    // Ensure invitedUser record exists in memory and persistent storage
    let invitedUser: ClientPortalUser = cloudUser || reg.portalUsers.get(normalizedEmail) || {
      id: `cpu-${resolvedClientId}-${Date.now().toString(36)}`,
      email: normalizedEmail,
      clientId: resolvedClientId,
      clientName: resolvedCompany?.name || 'Client',
      name: resolvedCompany?.name || 'Client Representative',
      role: 'client_admin',
      status: 'active',
      invitedBy: 'admin',
      invitedAt: Date.now(),
      createdAt: Date.now(),
      firebaseUid: authResult.localId,
      workspaceId: 'ws-main',
    };

    const isRevoked =
      invitedUser.status === 'revoked' ||
      resolvedClient.portalAccessStatus === 'Disabled' ||
      resolvedClient.portalAccessStatus === 'Revoked';

    invitedUser = {
      ...invitedUser,
      clientId: resolvedClientId,
      clientName: resolvedCompany?.name || invitedUser.clientName || 'Client',
      firebaseUid: authResult.localId || invitedUser.firebaseUid,
      status: isRevoked ? 'revoked' : 'active',
      lastLoginAt: Date.now(),
    };

    registerPortalUser(invitedUser);
    savePortalUserToCloud(invitedUser).catch(() => {});

    if (authResult.localId) {
      saveClientAuthMappingToCloud({
        firebaseUid: authResult.localId,
        email: normalizedEmail,
        clientId: resolvedClientId,
        companyId: resolvedClient.companyId,
        workspaceId: 'ws-main',
        createdAt: Date.now(),
      }).catch(() => {});
    }

    // If Firebase Auth displayName does not yet store clientId, update it permanently
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (apiKey && authResult.idToken && authResult.displayName !== resolvedClientId) {
      fetch(`https://identitytoolkit.googleapis.com/v1/accounts:update?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: authResult.idToken,
          displayName: resolvedClientId,
          returnSecureToken: true,
        }),
      }).catch(() => {});
    }

    // 4. Perform strict organization binding and invitation check (ensures multi-tenant security)
    const authCheck = checkClientOrganizationAuthorization(
      normalizedEmail,
      clientId,
      resolvedClient,
      resolvedCompany || undefined
    );
    if (!authCheck.authorized || !authCheck.user || !authCheck.client) {
      return NextResponse.json(
        {
          success: false,
          error: authCheck.error || 'Access Denied: Not authorized for this client organization.',
          diagnostic: authCheck.diagnostic,
        },
        { status: authCheck.statusCode || 403 }
      );
    }

    const { client, company } = authCheck;

    // 5. Verify user is not revoked
    if (invitedUser.status === 'revoked' || client.portalAccessStatus === 'Disabled' || client.portalAccessStatus === 'Revoked') {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Revoked: Portal access for this account has been revoked or disabled by your account administrator.',
        },
        { status: 403 }
      );
    }

    // 5.5. If explicitly marked unverified, require verification
    if (isEmailMarkedUnverified(normalizedEmail)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Email verification is required before signing into the Client Portal. Please verify your email or request a new verification link.',
          requiresVerification: true,
          canResendVerification: true,
          email: normalizedEmail,
        },
        { status: 403 }
      );
    }

    // 6. Update user status to 'active' on successful authentication
    const updatedUser: ClientPortalUser = {
      ...invitedUser,
      firebaseUid: authResult.localId || invitedUser.firebaseUid,
      workspaceId: 'ws-main',
      status: 'active',
      lastLoginAt: Date.now(),
    };
    registerPortalUser(updatedUser);

    let effectiveClient = client;
    let effectiveCompany = company;
    try {
      const cloudData = await getClientFromCloud(client.id);
      if (cloudData.client) {
        effectiveClient = {
          ...effectiveClient,
          ...cloudData.client,
          operationalMetrics: cloudData.client.operationalMetrics || effectiveClient.operationalMetrics,
          portalSettings: cloudData.client.portalSettings || effectiveClient.portalSettings,
        };
      }
      if (cloudData.company) {
        effectiveCompany = { ...(effectiveCompany || {}), ...cloudData.company } as any;
      }
    } catch (cloudErr) {
      console.warn('Cloud sync read notice on login:', cloudErr);
    }

    if (effectiveClient.portalAccessStatus === 'Invitation Pending' || effectiveClient.portalAccessStatus === 'Not Invited') {
      effectiveClient.portalAccessStatus = 'Active';
      registerClient(effectiveClient, effectiveCompany);
    }

    // 7. Strictly sanitize operational metrics: omit internalNotes
    let sanitizedMetrics = undefined;
    if (effectiveClient.operationalMetrics) {
      sanitizedMetrics = {
        ...effectiveClient.operationalMetrics,
        internalNotes: undefined, // strictly hidden from client
      };
    }

    return NextResponse.json({
      success: true,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        clientId: updatedUser.clientId,
        clientName: updatedUser.clientName || effectiveCompany?.name || 'Client',
        role: updatedUser.role,
        status: updatedUser.status,
        lastLoginAt: updatedUser.lastLoginAt,
      },
      client: {
        id: effectiveClient.id,
        companyId: effectiveClient.companyId,
        servicesPurchased: effectiveClient.servicesPurchased,
        contractStatus: effectiveClient.contractStatus,
        portalAccessStatus: effectiveClient.portalAccessStatus,
        portalSettings: effectiveClient.portalSettings,
        operationalMetrics: sanitizedMetrics,
      },
      company: effectiveCompany
        ? {
            id: effectiveCompany.id,
            name: effectiveCompany.name,
            website: effectiveCompany.website,
            industry: effectiveCompany.industry,
          }
        : null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
