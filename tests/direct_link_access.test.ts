import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as directLinkPost, GET as directLinkGet } from '@/app/api/client-portal/direct-link/route';
import { POST as directAccessPost, GET as directAccessGet } from '@/app/api/client-portal/direct-access/route';
import { POST as authPost } from '@/app/api/client-portal/auth/route';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { GET as syncGet, POST as syncPost } from '@/app/api/client-portal/sync/route';
import {
  ensureRegistryInitialized,
  getRegistry,
  registerClient,
  registerCompany,
} from '@/lib/invitationRegistry';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { Client, Company, ClientOperationalMetrics } from '@/types/revrecovery';

describe('RevRecovery OS - Secure Direct-Link Client Portal Access Suite', () => {
  // Client A: Nexus Analytics
  const clientAId = 'client-nexus-direct-link';
  const companyAId = 'comp-nexus-direct-link';
  const emailA = 'director@nexusanalytics.io';
  const passwordA = 'NexusSecure2026!Pass';

  // Client B: Horizon AI Health
  const clientBId = 'client-horizon-direct-link';
  const companyBId = 'comp-horizon-direct-link';
  const emailB = 'contact@horizonaihealth.com';
  const passwordB = 'HorizonHealth2026!Pass';

  beforeEach(() => {
    ensureRegistryInitialized();
  });

  it('1. Admin generates unique, unguessable private direct link with SHA-256 token hash', async () => {
    const store = useRevRecoveryStore.getState();

    // 1. Setup Client A
    const compA = await store.addCompany({
      id: companyAId,
      name: 'Nexus Analytics',
      industry: 'Enterprise SaaS',
      verificationStatus: 'Verified',
    });

    const metricsA: ClientOperationalMetrics = {
      id: `metrics-${clientAId}`,
      clientId: clientAId,
      reportingPeriod: 'All Time',
      campaignStatus: 'Active',
      targetAccounts: 1000,
      contactsReached: 720,
      totalReplies: 54,
      positiveReplies: 28,
      qualifiedProspects: 18,
      meetingsBooked: 14,
      meetingsCompleted: 10,
      dealsClosed: 3,
      revenueGenerated: 36000,
      emailProspectsContacted: 720,
      emailSent: 1440,
      emailRepliesReceived: 54,
      emailPositiveReplies: 28,
      emailMeetingsBooked: 9,
      linkedinConnectionRequestsSent: 350,
      linkedinConnectionRequestsAccepted: 175,
      linkedinProspectsMessaged: 175,
      linkedinFollowUpsSent: 140,
      linkedinRepliesReceived: 21,
      linkedinPositiveReplies: 11,
      linkedinMeetingsBooked: 5,
      updatedBy: 'Internal Admin',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const clientA = await store.addClient({
      id: clientAId,
      companyId: compA.id,
      contactEmail: emailA,
      servicesPurchased: ['Outbound Pipeline & Discovery Booking'],
      commercialTerms: '$9,000/mo Retainer',
      contractStatus: 'Active',
      monthlyValue: 9000,
      accountOwner: 'Internal Admin',
      operationalMetrics: metricsA,
    });

    registerCompany(compA);
    registerClient(clientA, compA);

    // 2. Admin calls direct-link generation API with 30 days expiry
    const genReq = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        clientId: clientAId,
        expiryDays: 30,
      }),
    });

    const genRes = await directLinkPost(genReq);
    expect(genRes.status).toBe(200);
    const genData = await genRes.json();

    expect(genData.success).toBe(true);
    expect(genData.link).toBeDefined();
    expect(genData.link.clientId).toBe(clientAId);
    expect(genData.link.status).toBe('active');
    expect(genData.link.tokenHash).toBeDefined();
    expect(genData.link.tokenHash.length).toBe(64); // SHA-256 is 64 hex characters
    expect(genData.link.rawToken).toBeDefined();
    expect(genData.link.rawToken.startsWith('rev_sec_')).toBe(true);
    expect(genData.link.url).toContain('/client-portal/dashboard?token=');
    expect(genData.link.expiresAt).toBeGreaterThan(Date.now());
  });

  it('2. Client accesses read-only dashboard directly via private token without email or password', async () => {
    // Generate link for Client A
    const genReq = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        clientId: clientAId,
        expiryDays: 30,
      }),
    });
    const genRes = await directLinkPost(genReq);
    const { link } = await genRes.json();
    const rawToken = link.rawToken;

    // Client validates token via direct-access API
    const accessReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: rawToken }),
    });

    const accessRes = await directAccessPost(accessReq);
    expect(accessRes.status).toBe(200);
    const accessData = await accessRes.json();

    expect(accessData.success).toBe(true);
    expect(accessData.clientId).toBe(clientAId);
    expect(accessData.company.name).toBe('Nexus Analytics');
    expect(accessData.client.id).toBe(clientAId);
    expect(accessData.client.operationalMetrics.contactsReached).toBe(720);
    expect(accessData.client.operationalMetrics.meetingsBooked).toBe(14);
    expect(accessData.client.operationalMetrics.dealsClosed).toBe(3);
    expect(accessData.user.role).toBe('client_guest');
    expect(accessData.user.accessType).toBe('direct_link');
    expect(accessData.user.directLinkTokenHash).toBe(link.tokenHash);

    // Also supports GET parameter
    const getReq = new NextRequest(`http://localhost:3000/api/client-portal/direct-access?token=${rawToken}`);
    const getRes = await directAccessGet(getReq);
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.success).toBe(true);
    expect(getData.company.name).toBe('Nexus Analytics');
  });

  it('3. Invalid, forged, or uninvited tokens are strictly rejected with 403 Access Denied', async () => {
    const fakeToken = 'rev_sec_0000000000000000000000000000000000000000000000000000000000000000';
    const fakeReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: fakeToken }),
    });

    const fakeRes = await directAccessPost(fakeReq);
    expect(fakeRes.status).toBe(403);
    const fakeData = await fakeRes.json();
    expect(fakeData.success).toBe(false);
    expect(fakeData.error).toContain('Access Denied');
  });

  it('4. Admin can configure expiry (e.g. 7 days, 90 days, or Never) and expired links return 403', async () => {
    // 1. Configure to Never (null)
    const confReqNever = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'configureExpiry',
        clientId: clientAId,
        expiryDays: null,
      }),
    });
    const confResNever = await directLinkPost(confReqNever);
    expect(confResNever.status).toBe(200);
    const confDataNever = await confResNever.json();
    expect(confDataNever.expiresAt).toBeNull();

    // 2. Configure to an expired timestamp in the past
    const expiredTimestamp = Date.now() - 10000;
    const confReqExpired = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'configureExpiry',
        clientId: clientAId,
        expiresAt: expiredTimestamp,
      }),
    });
    const confResExpired = await directLinkPost(confReqExpired);
    expect(confResExpired.status).toBe(200);

    // Get active link
    const queryReq = new NextRequest(`http://localhost:3000/api/client-portal/direct-link?clientId=${clientAId}`);
    const queryRes = await directLinkGet(queryReq);
    const queryData = await queryRes.json();
    const rawToken = queryData.link.rawToken;

    // Client attempts to access with expired token
    const testExpiredReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: rawToken }),
    });
    const testExpiredRes = await directAccessPost(testExpiredReq);
    expect(testExpiredRes.status).toBe(403);
    const testExpiredData = await testExpiredRes.json();
    expect(testExpiredData.error).toContain('Access Expired');
  });

  it('5. Admin can revoke access: revoked links return 403 and cannot be used', async () => {
    // Re-generate fresh link
    const genReq = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        clientId: clientAId,
        expiryDays: 30,
      }),
    });
    const genRes = await directLinkPost(genReq);
    const { link } = await genRes.json();

    // Admin clicks Revoke
    const revokeReq = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'revoke',
        clientId: clientAId,
      }),
    });
    const revokeRes = await directLinkPost(revokeReq);
    expect(revokeRes.status).toBe(200);

    // Client attempts to access revoked link
    const accessReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: link.rawToken }),
    });
    const accessRes = await directAccessPost(accessReq);
    expect(accessRes.status).toBe(403);
    const accessData = await accessRes.json();
    expect(accessData.error).toContain('Access Revoked');
  });

  it('6. Regenerate immediately revokes old token and activates new token', async () => {
    // 1. Generate Link 1
    const genReq1 = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        clientId: clientAId,
        expiryDays: 30,
      }),
    });
    const genRes1 = await directLinkPost(genReq1);
    const { link: link1 } = await genRes1.json();

    // 2. Regenerate Link 2
    const regenReq = new NextRequest('http://localhost:3000/api/client-portal/direct-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'regenerate',
        clientId: clientAId,
        expiryDays: 30,
      }),
    });
    const regenRes = await directLinkPost(regenReq);
    expect(regenRes.status).toBe(200);
    const { link: link2 } = await regenRes.json();

    expect(link2.tokenHash).not.toBe(link1.tokenHash);
    expect(link2.rawToken).not.toBe(link1.rawToken);

    // 3. Old Link 1 must now be rejected
    const oldLinkReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: link1.rawToken }),
    });
    const oldLinkRes = await directAccessPost(oldLinkReq);
    expect(oldLinkRes.status).toBe(403);

    // 4. New Link 2 must be accepted
    const newLinkReq = new NextRequest('http://localhost:3000/api/client-portal/direct-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: link2.rawToken }),
    });
    const newLinkRes = await directAccessPost(newLinkReq);
    expect(newLinkRes.status).toBe(200);
    const newLinkData = await newLinkRes.json();
    expect(newLinkData.company.name).toBe('Nexus Analytics');
  });

  it('7. Multi-Device Real-Time Sync: Admin updates metrics and direct-link sessions receive updates', async () => {
    // Active Link 2 is valid for Client A
    const queryReq = new NextRequest(`http://localhost:3000/api/client-portal/direct-link?clientId=${clientAId}`);
    const queryRes = await directLinkGet(queryReq);
    const { link } = await queryRes.json();

    // 1. Admin updates metrics in cloud
    const updatedMetricsA: ClientOperationalMetrics = {
      id: `metrics-${clientAId}`,
      clientId: clientAId,
      reportingPeriod: 'All Time',
      campaignStatus: 'Active',
      targetAccounts: 1200,
      contactsReached: 950,
      totalReplies: 78,
      positiveReplies: 42,
      qualifiedProspects: 25,
      meetingsBooked: 20,
      meetingsCompleted: 15,
      dealsClosed: 5,
      revenueGenerated: 55000,
      updatedBy: 'Admin Realtime',
      createdAt: Date.now(),
      updatedAt: Date.now() + 1000,
    };

    const updateReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'updateMetrics',
        clientId: clientAId,
        metrics: updatedMetricsA,
      }),
    });
    const updateRes = await syncPost(updateReq);
    expect(updateRes.status).toBe(200);

    // 2. Direct-link session on Device 1 polls sync API with tokenHash
    const syncReqDev1 = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&tokenHash=${link.tokenHash}`
    );
    const syncResDev1 = await syncGet(syncReqDev1);
    expect(syncResDev1.status).toBe(200);
    const syncDataDev1 = await syncResDev1.json();

    expect(syncDataDev1.client.operationalMetrics.contactsReached).toBe(950);
    expect(syncDataDev1.client.operationalMetrics.meetingsBooked).toBe(20);
    expect(syncDataDev1.client.operationalMetrics.dealsClosed).toBe(5);
    expect(syncDataDev1.company.name).toBe('Nexus Analytics');

    // 3. Direct-link session on Device 2 (Mobile) polls sync API with raw token
    const syncReqDev2 = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&token=${link.rawToken}`
    );
    const syncResDev2 = await syncGet(syncReqDev2);
    expect(syncResDev2.status).toBe(200);
    const syncDataDev2 = await syncResDev2.json();

    expect(syncDataDev2.client.operationalMetrics.contactsReached).toBe(950);
    expect(syncDataDev2.client.operationalMetrics.meetingsBooked).toBe(20);
  });

  it('8. Strict multi-tenant isolation: Client A token cannot query Client B dashboard', async () => {
    const store = useRevRecoveryStore.getState();

    // Setup Client B
    const compB = await store.addCompany({
      id: companyBId,
      name: 'Horizon AI Health',
      industry: 'Healthcare AI',
      verificationStatus: 'Verified',
    });
    const clientB = await store.addClient({
      id: clientBId,
      companyId: compB.id,
      contactEmail: emailB,
      servicesPurchased: ['Health AI Pipeline'],
      commercialTerms: '$12,000/mo Retainer',
      contractStatus: 'Active',
      monthlyValue: 12000,
      accountOwner: 'Internal Admin',
    });
    registerCompany(compB);
    registerClient(clientB, compB);

    // Get Client A's link
    const queryA = new NextRequest(`http://localhost:3000/api/client-portal/direct-link?clientId=${clientAId}`);
    const resA = await directLinkGet(queryA);
    const { link: linkA } = await resA.json();

    // Attempt to access Client B using Client A's token
    const crossTenantSync = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientBId}&tokenHash=${linkA.tokenHash}`
    );
    const crossRes = await syncGet(crossTenantSync);
    expect(crossRes.status).toBe(403);
    const crossData = await crossRes.json();
    expect(crossData.error).toContain('Access Denied');
  });

  it('9. Email and password login remains fully functional as an alternative access method', async () => {
    const store = useRevRecoveryStore.getState();
    const clientA = store.clients.find((c) => c.id === clientAId)!;
    const companyA = store.companies.find((c) => c.id === companyAId)!;

    // Create password access for Client A
    const createReq = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        clientId: clientAId,
        email: emailA,
        password: passwordA,
        confirmPassword: passwordA,
        client: clientA,
        company: companyA,
      }),
    });
    const createRes = await createAccessPost(createReq);
    expect(createRes.status).toBe(200);

    // Standard client login with email & password works
    const loginReq = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: emailA,
        password: passwordA,
        clientId: clientAId,
      }),
    });
    const loginRes = await authPost(loginReq);
    expect(loginRes.status).toBe(200);
    const loginData = await loginRes.json();
    expect(loginData.success).toBe(true);
    expect(loginData.company.name).toBe('Nexus Analytics');
    expect(loginData.user.email).toBe(emailA);
  });
});
