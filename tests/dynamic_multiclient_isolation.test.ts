import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as authPost } from '@/app/api/client-portal/auth/route';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { GET as syncGet, POST as syncPost } from '@/app/api/client-portal/sync/route';
import {
  ensureRegistryInitialized,
  getRegistry,
  registerClient,
  registerCompany,
  registerPortalUser,
} from '@/lib/invitationRegistry';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { Client, Company, ClientOperationalMetrics } from '@/types/revrecovery';

describe('RevRecovery OS - Dynamic Multi-Client Dashboard Access & Data Isolation Suite', () => {
  // Client A: Alpha Tech Solutions
  const clientAId = 'client-alpha-tech-2026';
  const companyAId = 'comp-alpha-tech-2026';
  const emailA = 'sarah@alphatechsolutions.com';
  const passwordA = 'AlphaSecurePass2026!';

  // Client B: Beta Health AI
  const clientBId = 'client-beta-health-2026';
  const companyBId = 'comp-beta-health-2026';
  const emailB = 'marcus@betahealthai.com';
  const passwordB = 'BetaHealthSecret2026!';

  // Client C: Gamma Cloud Logistics
  const clientCId = 'client-gamma-logistics-2026';
  const companyCId = 'comp-gamma-logistics-2026';
  const emailC = 'elena@gammacloudlogistics.io';
  const passwordC = 'GammaLogisticsPass2026!';

  beforeEach(() => {
    ensureRegistryInitialized();
  });

  it('1. Root cause eliminated: seeded demo data and Syscraft hardcoding are completely removed', () => {
    const store = useRevRecoveryStore.getState();
    const reg = getRegistry();

    // Verify hardcoded demo IDs do not exist in default state
    expect(store.clients.find((c) => c.id === 'client-syscraft')).toBeUndefined();
    expect(store.companies.find((c) => c.id === 'comp-syscraft')).toBeUndefined();
    expect(store.clientPortalUsers.find((u) => u.id === 'cpu-syscraft-aryan')).toBeUndefined();

    // Verify no hardcoded 760 prospects or syscraft in registry
    expect(reg.clients.get('client-syscraft')).toBeUndefined();
    expect(reg.portalUsers.get('aryansans03@gmail.com')?.clientId).not.toBe('client-syscraft');
  });

  it('2. Dynamic Client Creation: Admin creates 3 independent client organizations with zero initial metrics', async () => {
    const store = useRevRecoveryStore.getState();

    // 1. Create Client A: Alpha Tech Solutions
    const companyA = await store.addCompany({
      id: companyAId,
      name: 'Alpha Tech Solutions',
      industry: 'B2B SaaS',
      website: 'https://alphatechsolutions.com',
      verificationStatus: 'Verified',
    });
    const clientA = await store.addClient({
      id: clientAId,
      companyId: companyA.id,
      contactEmail: emailA,
      servicesPurchased: ['Outbound Outreach', 'Executive Discovery Booking'],
      commercialTerms: '$7,500/mo retainer',
      contractStatus: 'Active',
      monthlyValue: 7500,
      accountOwner: 'Sarah Jenkins',
    });

    // 2. Create Client B: Beta Health AI
    const companyB = await store.addCompany({
      id: companyBId,
      name: 'Beta Health AI',
      industry: 'HealthTech & MedAI',
      website: 'https://betahealthai.com',
      verificationStatus: 'Verified',
    });
    const clientB = await store.addClient({
      id: clientBId,
      companyId: companyB.id,
      contactEmail: emailB,
      servicesPurchased: ['Health Enterprise Lead Research', 'Provider Outreach'],
      commercialTerms: '$10,000/mo retainer',
      contractStatus: 'Active',
      monthlyValue: 10000,
      accountOwner: 'Marcus Brody',
    });

    // 3. Create Client C: Gamma Cloud Logistics
    const companyC = await store.addCompany({
      id: companyCId,
      name: 'Gamma Cloud Logistics',
      industry: 'Supply Chain & Freight Tech',
      website: 'https://gammacloudlogistics.io',
      verificationStatus: 'Verified',
    });
    const clientC = await store.addClient({
      id: clientCId,
      companyId: companyC.id,
      contactEmail: emailC,
      servicesPurchased: ['Logistics Broker Pipeline'],
      commercialTerms: '$5,000/mo retainer',
      contractStatus: 'Active',
      monthlyValue: 5000,
      accountOwner: 'Elena Rostova',
    });

    // Verify all 3 clients are stored independently
    const currentStore = useRevRecoveryStore.getState();
    const storedA = currentStore.clients.find((c) => c.id === clientA.id);
    const storedB = currentStore.clients.find((c) => c.id === clientB.id);
    const storedC = currentStore.clients.find((c) => c.id === clientC.id);

    expect(storedA).toBeDefined();
    expect(storedB).toBeDefined();
    expect(storedC).toBeDefined();

    // Verify initial metrics for each client start strictly at 0
    const portalDataA = currentStore.getClientPortalData(clientA.id);
    const portalDataB = currentStore.getClientPortalData(clientB.id);
    const portalDataC = currentStore.getClientPortalData(clientC.id);

    expect(portalDataA.metrics.outreachSent).toBe(0);
    expect(portalDataA.metrics.repliesReceived).toBe(0);
    expect(portalDataA.metrics.positiveReplies).toBe(0);
    expect(portalDataA.metrics.meetingsBooked).toBe(0);
    expect(portalDataA.metrics.meetingsCompleted).toBe(0);
    expect(portalDataA.metrics.dealsClosed).toBe(0);

    expect(portalDataB.metrics.outreachSent).toBe(0);
    expect(portalDataB.metrics.repliesReceived).toBe(0);
    expect(portalDataB.metrics.positiveReplies).toBe(0);
    expect(portalDataB.metrics.meetingsBooked).toBe(0);

    expect(portalDataC.metrics.outreachSent).toBe(0);
    expect(portalDataC.metrics.repliesReceived).toBe(0);
    expect(portalDataC.metrics.positiveReplies).toBe(0);
    expect(portalDataC.metrics.meetingsBooked).toBe(0);

    // Verify no client has hardcoded demo numbers (like 760 contacts, 42 replies, 24 positive, 12 meetings)
    expect(portalDataA.metrics.contactsReached).not.toBe(760);
    expect(portalDataB.metrics.contactsReached).not.toBe(760);
    expect(portalDataC.metrics.contactsReached).not.toBe(760);
  });

  it('3. Admin provision portal access for each client with secure password mapping', async () => {
    const store = useRevRecoveryStore.getState();
    const clientA = store.clients.find((c) => c.id === clientAId)!;
    const companyA = store.companies.find((c) => c.id === companyAId)!;
    const clientB = store.clients.find((c) => c.id === clientBId)!;
    const companyB = store.companies.find((c) => c.id === companyBId)!;
    const clientC = store.clients.find((c) => c.id === clientCId)!;
    const companyC = store.companies.find((c) => c.id === companyCId)!;

    // 1. Create Access for Client A
    const reqA = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientA.id,
        email: emailA,
        password: passwordA,
        confirmPassword: passwordA,
        client: clientA,
        company: companyA,
      }),
    });
    const resA = await createAccessPost(reqA);
    const dataA = await resA.json();
    expect(resA.status).toBe(200);
    expect(dataA.success).toBe(true);
    expect(dataA.user.email).toBe(emailA);
    expect(dataA.user.clientId).toBe(clientA.id);
    expect(dataA.portalUrl).toContain(encodeURIComponent(clientA.id));

    // 2. Create Access for Client B
    const reqB = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientB.id,
        email: emailB,
        password: passwordB,
        confirmPassword: passwordB,
        client: clientB,
        company: companyB,
      }),
    });
    const resB = await createAccessPost(reqB);
    const dataB = await resB.json();
    expect(resB.status).toBe(200);
    expect(dataB.success).toBe(true);
    expect(dataB.user.email).toBe(emailB);
    expect(dataB.user.clientId).toBe(clientB.id);

    // 3. Create Access for Client C
    const reqC = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientC.id,
        email: emailC,
        password: passwordC,
        confirmPassword: passwordC,
        client: clientC,
        company: companyC,
      }),
    });
    const resC = await createAccessPost(reqC);
    const dataC = await resC.json();
    expect(resC.status).toBe(200);
    expect(dataC.success).toBe(true);
    expect(dataC.user.email).toBe(emailC);
    expect(dataC.user.clientId).toBe(clientC.id);
  });

  it('4. Independent Client Login: Each representative logs into their OWN company dashboard with 0 initial metrics', async () => {
    // 1. Client A logs in
    const loginReqA = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({
        email: emailA,
        password: passwordA,
        clientId: clientAId,
      }),
    });
    const loginResA = await authPost(loginReqA);
    const loginDataA = await loginResA.json();

    expect(loginResA.status).toBe(200);
    expect(loginDataA.success).toBe(true);
    expect(loginDataA.client.id).toBe(clientAId);
    expect(loginDataA.company.name).toBe('Alpha Tech Solutions');
    expect(loginDataA.company.name).not.toBe('syscraft');
    expect(loginDataA.client.operationalMetrics?.contactsReached ?? 0).toBe(0);
    expect(loginDataA.client.operationalMetrics?.totalReplies ?? 0).toBe(0);
    expect(loginDataA.client.operationalMetrics?.positiveReplies ?? 0).toBe(0);
    expect(loginDataA.client.operationalMetrics?.meetingsBooked ?? 0).toBe(0);

    // 2. Client B logs in
    const loginReqB = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({
        email: emailB,
        password: passwordB,
        clientId: clientBId,
      }),
    });
    const loginResB = await authPost(loginReqB);
    const loginDataB = await loginResB.json();

    expect(loginResB.status).toBe(200);
    expect(loginDataB.success).toBe(true);
    expect(loginDataB.client.id).toBe(clientBId);
    expect(loginDataB.company.name).toBe('Beta Health AI');
    expect(loginDataB.company.name).not.toBe('Alpha Tech Solutions');
    expect(loginDataB.client.operationalMetrics?.contactsReached ?? 0).toBe(0);
    expect(loginDataB.client.operationalMetrics?.totalReplies ?? 0).toBe(0);

    // 3. Client C logs in
    const loginReqC = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({
        email: emailC,
        password: passwordC,
        clientId: clientCId,
      }),
    });
    const loginResC = await authPost(loginReqC);
    const loginDataC = await loginResC.json();

    expect(loginResC.status).toBe(200);
    expect(loginDataC.success).toBe(true);
    expect(loginDataC.client.id).toBe(clientCId);
    expect(loginDataC.company.name).toBe('Gamma Cloud Logistics');
    expect(loginDataC.company.name).not.toBe('Beta Health AI');
    expect(loginDataC.client.operationalMetrics?.contactsReached ?? 0).toBe(0);
  });

  it('5. Cross-Client Access Prevention: Strict tenant isolation denies access when Client A attempts to query Client B', async () => {
    // Client A (sarah@alphatechsolutions.com) attempts to log in into Client B (client-beta-health-2026)
    const crossReq = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({
        email: emailA,
        password: passwordA,
        clientId: clientBId, // Cross-client target!
      }),
    });
    const crossRes = await authPost(crossReq);
    const crossData = await crossRes.json();

    expect(crossRes.status).toBe(403);
    expect(crossData.success).toBe(false);
    expect(crossData.diagnostic?.code).toBe('CLIENT_ORG_MISMATCH');
    expect(crossData.diagnostic?.authorizedOrganization).toBe('Alpha Tech Solutions');
    expect(crossData.diagnostic?.requestedClientId).toBe(clientBId);

    // Also verify across sync API: Client A email cannot sync Client B data
    const syncCrossReq = new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientBId}&email=${encodeURIComponent(emailA)}`);
    const syncCrossRes = await syncGet(syncCrossReq);
    const syncCrossData = await syncCrossRes.json();

    expect(syncCrossRes.status).toBe(403);
    expect(syncCrossData.success).toBe(false);
  });

  it('6. Admin updates to Client A only synchronize with Client A and leave Client B & C at zero', async () => {
    const store = useRevRecoveryStore.getState();
    const clientA = store.clients.find((c) => c.id === clientAId)!;
    const companyA = store.companies.find((c) => c.id === companyAId)!;

    // Admin updates Client A metrics
    const updatedMetricsA: Partial<ClientOperationalMetrics> = {
      contactsReached: 350,
      totalReplies: 28,
      positiveReplies: 14,
      qualifiedProspects: 9,
      meetingsBooked: 6,
      meetingsCompleted: 4,
      dealsClosed: 2,
      revenueGenerated: 15000,
      updatedAt: Date.now(),
    };

    const updateReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: clientAId,
        client: clientA,
        company: companyA,
        metrics: updatedMetricsA,
      }),
    });
    const updateRes = await syncPost(updateReq);
    expect(updateRes.status).toBe(200);

    // Fetch Client A dashboard via sync API
    const syncResA = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&email=${encodeURIComponent(emailA)}`)
    );
    const syncDataA = await syncResA.json();
    expect(syncResA.status).toBe(200);
    expect(syncDataA.success).toBe(true);
    expect(syncDataA.metrics.contactsReached).toBe(350);
    expect(syncDataA.metrics.totalReplies).toBe(28);
    expect(syncDataA.metrics.positiveReplies).toBe(14);
    expect(syncDataA.metrics.meetingsBooked).toBe(6);

    // Fetch Client B dashboard via sync API: must remain untouched at 0
    const syncResB = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientBId}&email=${encodeURIComponent(emailB)}`)
    );
    const syncDataB = await syncResB.json();
    expect(syncResB.status).toBe(200);
    expect(syncDataB.success).toBe(true);
    expect(syncDataB.metrics.contactsReached).toBe(0);
    expect(syncDataB.metrics.totalReplies).toBe(0);
    expect(syncDataB.metrics.positiveReplies).toBe(0);
    expect(syncDataB.metrics.meetingsBooked).toBe(0);

    // Fetch Client C dashboard via sync API: must remain untouched at 0
    const syncResC = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientCId}&email=${encodeURIComponent(emailC)}`)
    );
    const syncDataC = await syncResC.json();
    expect(syncResC.status).toBe(200);
    expect(syncDataC.success).toBe(true);
    expect(syncDataC.metrics.contactsReached).toBe(0);
    expect(syncDataC.metrics.totalReplies).toBe(0);
  });

  it('7. Invalid or missing client associations return an explicit error and NEVER fall back to another client', async () => {
    // 1. Completely unknown email
    const unknownReq = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({
        email: 'unknown_intruder@random.com',
        password: 'RandomPassword123!',
      }),
    });
    const unknownRes = await authPost(unknownReq);
    expect(unknownRes.status).toBe(404);
    const unknownData = await unknownRes.json();
    expect(unknownData.success).toBe(false);
    expect(unknownData.error).toContain('Access Denied');

    // 2. Querying a non-existent client ID via sync API returns 403 (unauthorized email) or 404 (non-existent client)
    const notFoundSyncReq = new NextRequest('http://localhost:3000/api/client-portal/sync?clientId=non-existent-client-999&email=test@none.com');
    const notFoundSyncRes = await syncGet(notFoundSyncReq);
    expect([403, 404]).toContain(notFoundSyncRes.status);

    const noEmailSyncReq = new NextRequest('http://localhost:3000/api/client-portal/sync?clientId=non-existent-client-999');
    const noEmailSyncRes = await syncGet(noEmailSyncReq);
    expect(noEmailSyncRes.status).toBe(404);

    // 3. In Zustand store, getClientPortalData with unknown clientId returns null client and 0 metrics (never falls back)
    const store = useRevRecoveryStore.getState();
    const fallbackTest = store.getClientPortalData('completely-unknown-id-12345');
    expect(fallbackTest.client).toBeNull();
    expect(fallbackTest.company).toBeNull();
    expect(fallbackTest.metrics.contactsReached).toBe(0);
    expect(fallbackTest.metrics.outreachSent).toBe(0);
  });
});
