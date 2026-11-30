import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as authPost } from '@/app/api/client-portal/auth/route';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { GET as syncGet } from '@/app/api/client-portal/sync/route';
import {
  ensureRegistryInitialized,
  getRegistry,
  registerClient,
  registerCompany,
  registerPortalUser,
} from '@/lib/invitationRegistry';
import {
  saveClientToCloud,
  savePortalUserToCloud,
  getClientFromCloud,
  getPortalUserFromCloud,
  loadPersistentStore,
  savePersistentStore,
} from '@/lib/firestoreCloudSync';
import { Client, Company, ClientPortalUser } from '@/types/revrecovery';

describe('Client Portal Login Resilience & Multi-Tenant Isolation Suite', () => {
  beforeEach(() => {
    ensureRegistryInitialized();
  });

  it('1. Persistent store saves and restores client accounts and portal users across restarts', async () => {
    const testClientId = 'client-resilience-alpha-2026';
    const testCompanyId = 'comp-resilience-alpha-2026';
    const testEmail = 'sarah.exec@alphacorp.io';

    const client: Client = {
      id: testClientId,
      companyId: testCompanyId,
      contactEmail: testEmail,
      portalAccessStatus: 'Active',
      servicesPurchased: ['Outreach Automation'],
      monthlyValue: 7500,
      contractStatus: 'Active',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      operationalMetrics: {
        id: `metrics-${testClientId}`,
        clientId: testClientId,
        reportingPeriod: 'All Time',
        campaignStatus: 'Active',
        historicalDate: '2026-11-30',
        targetAccounts: 300,
        contactsReached: 250,
        totalReplies: 45,
        positiveReplies: 20,
        qualifiedProspects: 15,
        meetingsBooked: 10,
        meetingsCompleted: 7,
        meetingsUpcoming: 2,
        meetingsCancelled: 1,
        meetingsRescheduled: 0,
        meetingNoShows: 0,
        dealsClosed: 3,
        updatedAt: Date.now(),
      },
    } as any;

    const company: Company = {
      id: testCompanyId,
      name: 'Alpha Resilience Corp',
      industry: 'B2B SaaS',
      status: 'Customer',
      verificationStatus: 'Verified',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    } as any;

    const portalUser: ClientPortalUser = {
      id: `cpu-${testClientId}-user1`,
      email: testEmail,
      clientId: testClientId,
      clientName: 'Alpha Resilience Corp',
      name: 'Sarah Executive',
      role: 'client_admin',
      status: 'active',
      invitedBy: 'admin',
      invitedAt: Date.now(),
      createdAt: Date.now(),
      firebaseUid: 'uid-sarah-alpha-12345',
      workspaceId: 'ws-main',
    };

    // Save to persistent storage and cloud
    await saveClientToCloud(client, company);
    await savePortalUserToCloud(portalUser);

    // Verify stored in persistent store
    const store = loadPersistentStore();
    expect(store.clients[testClientId]).toBeDefined();
    expect(store.companies[testCompanyId]).toBeDefined();
    expect(store.users[testEmail]).toBeDefined();
    expect(store.users[testEmail].clientId).toBe(testClientId);

    // Verify retrieval works even if Firestore is bypassed or returns null
    const retrievedUser = await getPortalUserFromCloud(testEmail);
    expect(retrievedUser).toBeDefined();
    expect(retrievedUser?.email).toBe(testEmail);
    expect(retrievedUser?.clientId).toBe(testClientId);

    const retrievedClientData = await getClientFromCloud(testClientId);
    expect(retrievedClientData.client).toBeDefined();
    expect(retrievedClientData.client?.id).toBe(testClientId);
    expect(retrievedClientData.company?.name).toBe('Alpha Resilience Corp');
  });

  it('2. Authenticated client logs in successfully without "Access Denied: Not invited" error', async () => {
    const clientId = 'client-dynamics-beta';
    const email = 'alex.beta@dynamicsbeta.com';
    const pass = 'BetaSecure2026!';

    // Admin creates client access via POST /api/client-portal/create-access
    const createReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId,
        email,
        password: pass,
        confirmPassword: pass,
        client: {
          id: clientId,
          companyId: 'comp-dynamics-beta',
          contactEmail: email,
          portalAccessStatus: 'Active',
          monthlyValue: 6000,
        },
        company: {
          id: 'comp-dynamics-beta',
          name: 'Dynamics Beta Inc',
          industry: 'FinTech',
        },
      }),
    });

    const createRes = await createAccessPost(createReq);
    const createData = await createRes.json();
    expect(createRes.status).toBe(200);
    expect(createData.success).toBe(true);
    expect(createData.portalUrl).toContain('https://revrecovery-dashboard.vercel.app/client-portal/login');

    // Client logs in via POST /api/client-portal/auth
    const loginReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: pass,
      }),
    });

    const loginRes = await authPost(loginReq);
    const loginData = await loginRes.json();

    expect(loginRes.status).toBe(200);
    expect(loginData.success).toBe(true);
    expect(loginData.user).toBeDefined();
    expect(loginData.user.email).toBe(email);
    expect(loginData.user.clientId).toBe(clientId);
    expect(loginData.client).toBeDefined();
    expect(loginData.client.id).toBe(clientId);
  });

  it('3. Strict multi-tenant isolation: Client cannot access another client organization', async () => {
    const emailA = 'user@organization-a.com';
    const passA = 'OrgAPassword2026!';
    const clientAId = 'client-org-a-unique';

    const clientBId = 'client-org-b-unique';

    // Register user for Org A
    const createReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: clientAId,
        email: emailA,
        password: passA,
        client: { id: clientAId, companyId: 'comp-org-a', contactEmail: emailA, portalAccessStatus: 'Active' },
        company: { id: 'comp-org-a', name: 'Organization A' },
      }),
    });
    await createAccessPost(createReq);

    // Cross-tenant attack: user@organization-a.com attempts to log into client-org-b-unique
    const crossLoginReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailA,
        password: passA,
        clientId: clientBId, // Intentionally forged clientId
      }),
    });

    const crossRes = await authPost(crossLoginReq);
    const crossData = await crossRes.json();

    expect(crossRes.status).toBe(403);
    expect(crossData.success).toBe(false);
    expect(crossData.error).toMatch(/Access Denied|Security Error|not authorized/i);
  });

  it('4. Real-time sync retrieves client metrics for authorized user and rejects cross-tenant sync queries', async () => {
    const clientSyncId = 'client-sync-metrics-test';
    const emailSync = 'director@synctest.io';

    await createAccessPost(new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: clientSyncId,
        email: emailSync,
        password: 'SyncPassword2026!',
        client: {
          id: clientSyncId,
          companyId: 'comp-sync-test',
          contactEmail: emailSync,
          portalAccessStatus: 'Active',
          operationalMetrics: {
            id: `metrics-${clientSyncId}`,
            clientId: clientSyncId,
            contactsReached: 550,
            totalReplies: 60,
            positiveReplies: 28,
            meetingsBooked: 12,
            meetingsCompleted: 9,
            dealsClosed: 4,
          },
        },
        company: { id: 'comp-sync-test', name: 'Sync Test Inc' },
      }),
    }));

    // Authorized sync request
    const syncReq = new NextRequest(`https://revrecovery-dashboard.vercel.app/api/client-portal/sync?clientId=${clientSyncId}&email=${encodeURIComponent(emailSync)}`);
    const syncRes = await syncGet(syncReq);
    const syncData = await syncRes.json();

    expect(syncRes.status).toBe(200);
    expect(syncData.success).toBe(true);
    expect(syncData.client.id).toBe(clientSyncId);
    expect(syncData.metrics.contactsReached).toBe(550);

    // Cross-tenant sync request: foreign email attempts to query clientSyncId
    const foreignSyncReq = new NextRequest(`https://revrecovery-dashboard.vercel.app/api/client-portal/sync?clientId=${clientSyncId}&email=unauthorized@foreigndomain.com`);
    const foreignSyncRes = await syncGet(foreignSyncReq);
    const foreignData = await foreignSyncRes.json();

    expect(foreignSyncRes.status).toBe(403);
    expect(foreignData.success).toBe(false);
  });
});
