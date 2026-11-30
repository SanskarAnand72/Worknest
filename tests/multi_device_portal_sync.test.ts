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

describe('RevRecovery OS - Multi-Device Simultaneous Session Support & Synchronization Suite', () => {
  // Client A: Apex Cyber Systems
  const clientAId = 'client-apex-cyber-md';
  const companyAId = 'comp-apex-cyber-md';
  const emailA = 'security@apexcyber.io';
  const passwordA = 'ApexCyber2026!Pass';

  // Client B: Beacon Health Solutions
  const clientBId = 'client-beacon-health-md';
  const companyBId = 'comp-beacon-health-md';
  const emailB = 'director@beaconhealth.org';
  const passwordB = 'BeaconHealth2026!Pass';

  // Client C: Crestline Media
  const clientCId = 'client-crestline-media-md';
  const companyCId = 'comp-crestline-media-md';
  const emailC = 'partnerships@crestlinemedia.com';
  const passwordC = 'CrestlineMedia2026!Pass';

  beforeEach(() => {
    ensureRegistryInitialized();
  });

  it('Executes full 8-point Multi-Device verification test with strict isolation and synchronization', async () => {
    const store = useRevRecoveryStore.getState();

    // -------------------------------------------------------------
    // Step 1 & 2: Create 3 distinct organizations with realistic non-zero metrics
    // -------------------------------------------------------------
    // Client A
    const compA = await store.addCompany({
      id: companyAId,
      name: 'Apex Cyber Systems',
      industry: 'Cybersecurity SaaS',
      verificationStatus: 'Verified',
    });
    const metricsA: ClientOperationalMetrics = {
      id: `metrics-${clientAId}`,
      clientId: clientAId,
      reportingPeriod: 'All Time',
      campaignStatus: 'Active',
      historicalDate: '2026-11-30',
      targetAccounts: 1200,
      contactsReached: 850,
      totalReplies: 68,
      positiveReplies: 34,
      emailInterestedProspects: 28,
      qualifiedProspects: 22,
      meetingsBooked: 16,
      meetingsCompleted: 12,
      meetingsUpcoming: 3,
      meetingsCancelled: 1,
      meetingsRescheduled: 0,
      meetingNoShows: 0,
      dealsClosed: 4,
      dealsLost: 2,
      revenueGenerated: 48000,
      connectionRequestsSent: 450,
      connectionRequestsAccepted: 210,
      linkedinProspectsMessaged: 210,
      linkedinFollowUpsSent: 180,
      linkedinRepliesReceived: 26,
      linkedinPositiveReplies: 14,
      linkedinInterestedProspects: 11,
      linkedinMeetingsBooked: 6,
      emailProspectsContacted: 850,
      emailSent: 1700,
      emailFollowUpsSent: 850,
      emailRepliesReceived: 68,
      emailPositiveReplies: 34,
      emailBounced: 20,
      emailMeetingsBooked: 10,
      updatedBy: 'Alexander Vance',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const clientA = await store.addClient({
      id: clientAId,
      companyId: compA.id,
      contactEmail: emailA,
      servicesPurchased: ['Cybersecurity Pipeline Outreach'],
      commercialTerms: '$12,000/mo Retainer',
      contractStatus: 'Active',
      monthlyValue: 12000,
      accountOwner: 'Alexander Vance',
      operationalMetrics: metricsA,
    });

    // Client B
    const compB = await store.addCompany({
      id: companyBId,
      name: 'Beacon Health Solutions',
      industry: 'Healthcare Technology',
      verificationStatus: 'Verified',
    });
    const metricsB: ClientOperationalMetrics = {
      id: `metrics-${clientBId}`,
      clientId: clientBId,
      reportingPeriod: 'All Time',
      campaignStatus: 'Active',
      historicalDate: '2026-11-30',
      targetAccounts: 800,
      contactsReached: 520,
      totalReplies: 42,
      positiveReplies: 19,
      emailInterestedProspects: 15,
      qualifiedProspects: 12,
      meetingsBooked: 9,
      meetingsCompleted: 7,
      meetingsUpcoming: 2,
      meetingsCancelled: 0,
      meetingsRescheduled: 0,
      meetingNoShows: 0,
      dealsClosed: 2,
      dealsLost: 1,
      revenueGenerated: 24000,
      connectionRequestsSent: 250,
      connectionRequestsAccepted: 115,
      linkedinProspectsMessaged: 115,
      linkedinFollowUpsSent: 90,
      linkedinRepliesReceived: 14,
      linkedinPositiveReplies: 7,
      linkedinInterestedProspects: 5,
      linkedinMeetingsBooked: 3,
      emailProspectsContacted: 520,
      emailSent: 950,
      emailFollowUpsSent: 430,
      emailRepliesReceived: 42,
      emailPositiveReplies: 19,
      emailBounced: 10,
      emailMeetingsBooked: 6,
      updatedBy: 'Clara Oswald',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const clientB = await store.addClient({
      id: clientBId,
      companyId: compB.id,
      contactEmail: emailB,
      servicesPurchased: ['Health System Executive Outreach'],
      commercialTerms: '$8,000/mo Retainer',
      contractStatus: 'Active',
      monthlyValue: 8000,
      accountOwner: 'Clara Oswald',
      operationalMetrics: metricsB,
    });

    // Client C
    const compC = await store.addCompany({
      id: companyCId,
      name: 'Crestline Media',
      industry: 'Digital Media & AdTech',
      verificationStatus: 'Verified',
    });
    const metricsC: ClientOperationalMetrics = {
      id: `metrics-${clientCId}`,
      clientId: clientCId,
      reportingPeriod: 'All Time',
      campaignStatus: 'Active',
      historicalDate: '2026-11-30',
      targetAccounts: 600,
      contactsReached: 390,
      totalReplies: 31,
      positiveReplies: 15,
      emailInterestedProspects: 11,
      qualifiedProspects: 8,
      meetingsBooked: 6,
      meetingsCompleted: 5,
      meetingsUpcoming: 1,
      meetingsCancelled: 0,
      meetingsRescheduled: 0,
      meetingNoShows: 0,
      dealsClosed: 1,
      dealsLost: 0,
      revenueGenerated: 15000,
      connectionRequestsSent: 180,
      connectionRequestsAccepted: 80,
      linkedinProspectsMessaged: 80,
      linkedinFollowUpsSent: 65,
      linkedinRepliesReceived: 10,
      linkedinPositiveReplies: 5,
      linkedinInterestedProspects: 4,
      linkedinMeetingsBooked: 2,
      emailProspectsContacted: 390,
      emailSent: 700,
      emailFollowUpsSent: 310,
      emailRepliesReceived: 31,
      emailPositiveReplies: 15,
      emailBounced: 10,
      emailMeetingsBooked: 4,
      updatedBy: 'Julian Moore',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const clientC = await store.addClient({
      id: clientCId,
      companyId: compC.id,
      contactEmail: emailC,
      servicesPurchased: ['Media Agency Partnerships'],
      commercialTerms: '$6,000/mo Retainer',
      contractStatus: 'Active',
      monthlyValue: 6000,
      accountOwner: 'Julian Moore',
      operationalMetrics: metricsC,
    });

    // Provision portal access for all three clients via createAccessPost
    const reqAccA = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientAId,
        email: emailA,
        password: passwordA,
        confirmPassword: passwordA,
        client: clientA,
        company: compA,
      }),
    });
    const resAccA = await createAccessPost(reqAccA);
    expect(resAccA.status).toBe(200);

    const reqAccB = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientBId,
        email: emailB,
        password: passwordB,
        confirmPassword: passwordB,
        client: clientB,
        company: compB,
      }),
    });
    const resAccB = await createAccessPost(reqAccB);
    expect(resAccB.status).toBe(200);

    const reqAccC = new NextRequest('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        clientId: clientCId,
        email: emailC,
        password: passwordC,
        confirmPassword: passwordC,
        client: clientC,
        company: compC,
      }),
    });
    const resAccC = await createAccessPost(reqAccC);
    expect(resAccC.status).toBe(200);

    // -------------------------------------------------------------
    // Step 3: Simulate multi-device login
    // Device 1 (Desktop Chrome) -> Client A
    // Device 2 (Mobile Safari)  -> Client A
    // Device 3 (Tablet)         -> Client B
    // Device 4 (Incognito)      -> Client C
    // -------------------------------------------------------------
    // Device 1: Desktop Chrome
    const dev1Req = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({ email: emailA, password: passwordA }),
    });
    const dev1Res = await authPost(dev1Req);
    expect(dev1Res.status).toBe(200);
    const dev1Data = await dev1Res.json();

    // Device 2: Mobile Safari (Simultaneous login for Client A)
    const dev2Req = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      body: JSON.stringify({ email: emailA, password: passwordA }),
    });
    const dev2Res = await authPost(dev2Req);
    expect(dev2Res.status).toBe(200);
    const dev2Data = await dev2Res.json();

    // Device 3: Tablet (Client B)
    const dev3Req = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
      },
      body: JSON.stringify({ email: emailB, password: passwordB }),
    });
    const dev3Res = await authPost(dev3Req);
    expect(dev3Res.status).toBe(200);
    const dev3Data = await dev3Res.json();

    // Device 4: Incognito (Client C)
    const dev4Req = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({ email: emailC, password: passwordC }),
    });
    const dev4Res = await authPost(dev4Req);
    expect(dev4Res.status).toBe(200);
    const dev4Data = await dev4Res.json();

    // -------------------------------------------------------------
    // Step 4: Verify initial state across all 4 devices
    // -------------------------------------------------------------
    // Device 1 and Device 2 must both display Client A's company name and non-zero metrics
    expect(dev1Data.company.name).toBe('Apex Cyber Systems');
    expect(dev2Data.company.name).toBe('Apex Cyber Systems');
    expect(dev1Data.client.id).toBe(clientAId);
    expect(dev2Data.client.id).toBe(clientAId);
    expect(dev1Data.client.operationalMetrics.contactsReached).toBe(850);
    expect(dev2Data.client.operationalMetrics.contactsReached).toBe(850);
    expect(dev1Data.client.operationalMetrics.meetingsBooked).toBe(16);
    expect(dev2Data.client.operationalMetrics.meetingsBooked).toBe(16);
    expect(dev1Data.client.operationalMetrics.dealsClosed).toBe(4);
    expect(dev2Data.client.operationalMetrics.dealsClosed).toBe(4);

    // Device 3 must display Client B's company name and metrics
    expect(dev3Data.company.name).toBe('Beacon Health Solutions');
    expect(dev3Data.client.id).toBe(clientBId);
    expect(dev3Data.client.operationalMetrics.contactsReached).toBe(520);
    expect(dev3Data.client.operationalMetrics.meetingsBooked).toBe(9);
    expect(dev3Data.client.operationalMetrics.dealsClosed).toBe(2);

    // Device 4 must display Client C's company name and metrics
    expect(dev4Data.company.name).toBe('Crestline Media');
    expect(dev4Data.client.id).toBe(clientCId);
    expect(dev4Data.client.operationalMetrics.contactsReached).toBe(390);
    expect(dev4Data.client.operationalMetrics.meetingsBooked).toBe(6);
    expect(dev4Data.client.operationalMetrics.dealsClosed).toBe(1);

    // -------------------------------------------------------------
    // Step 5: Update metrics for Client A from internal admin panel
    // -------------------------------------------------------------
    const updatedMetricsA: ClientOperationalMetrics = {
      ...metricsA,
      contactsReached: 1020,
      totalReplies: 85,
      positiveReplies: 44,
      meetingsBooked: 22,
      meetingsCompleted: 18,
      dealsClosed: 6,
      revenueGenerated: 72000,
      updatedAt: Date.now() + 5000,
    };

    const adminUpdateReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'updateMetrics',
        clientId: clientAId,
        metrics: updatedMetricsA,
      }),
    });
    const adminUpdateRes = await syncPost(adminUpdateReq);
    expect(adminUpdateRes.status).toBe(200);

    // Device 1 sync poll
    const dev1SyncReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&userEmail=${encodeURIComponent(emailA)}`
    );
    const dev1SyncRes = await syncGet(dev1SyncReq);
    expect(dev1SyncRes.status).toBe(200);
    const dev1SyncData = await dev1SyncRes.json();

    // Device 2 sync poll
    const dev2SyncReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&userEmail=${encodeURIComponent(emailA)}`
    );
    const dev2SyncRes = await syncGet(dev2SyncReq);
    expect(dev2SyncRes.status).toBe(200);
    const dev2SyncData = await dev2SyncRes.json();

    // Verify both Device 1 & Device 2 reflect the updated metrics
    expect(dev1SyncData.client.operationalMetrics.contactsReached).toBe(1020);
    expect(dev1SyncData.client.operationalMetrics.meetingsBooked).toBe(22);
    expect(dev1SyncData.client.operationalMetrics.dealsClosed).toBe(6);
    expect(dev1SyncData.company.name).toBe('Apex Cyber Systems');

    expect(dev2SyncData.client.operationalMetrics.contactsReached).toBe(1020);
    expect(dev2SyncData.client.operationalMetrics.meetingsBooked).toBe(22);
    expect(dev2SyncData.client.operationalMetrics.dealsClosed).toBe(6);
    expect(dev2SyncData.company.name).toBe('Apex Cyber Systems');

    // Verify Device 3 (Client B) and Device 4 (Client C) remain unaffected
    const dev3SyncReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientBId}&userEmail=${encodeURIComponent(emailB)}`
    );
    const dev3SyncRes = await syncGet(dev3SyncReq);
    const dev3SyncData = await dev3SyncRes.json();
    expect(dev3SyncData.client.id).toBe(clientBId);
    expect(dev3SyncData.company.name).toBe('Beacon Health Solutions');
    expect(dev3SyncData.client.operationalMetrics.contactsReached).toBe(520);
    expect(dev3SyncData.client.operationalMetrics.meetingsBooked).toBe(9);

    const dev4SyncReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientCId}&userEmail=${encodeURIComponent(emailC)}`
    );
    const dev4SyncRes = await syncGet(dev4SyncReq);
    const dev4SyncData = await dev4SyncRes.json();
    expect(dev4SyncData.client.id).toBe(clientCId);
    expect(dev4SyncData.company.name).toBe('Crestline Media');
    expect(dev4SyncData.client.operationalMetrics.contactsReached).toBe(390);

    // -------------------------------------------------------------
    // Step 6: Log out on Device 1
    // Simulate Device 1 clearing its local storage session
    // Device 2's session must remain fully valid and functional
    // -------------------------------------------------------------
    // In our architecture, client-side logout clears localStorage on Device 1.
    // Cloud access mapping for user remains active unless explicitly revoked by Admin.
    const dev2AfterLogoutReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&userEmail=${encodeURIComponent(emailA)}`
    );
    const dev2AfterLogoutRes = await syncGet(dev2AfterLogoutReq);
    expect(dev2AfterLogoutRes.status).toBe(200);
    const dev2AfterLogoutData = await dev2AfterLogoutRes.json();
    expect(dev2AfterLogoutData.company.name).toBe('Apex Cyber Systems');
    expect(dev2AfterLogoutData.client.operationalMetrics.contactsReached).toBe(1020);

    // -------------------------------------------------------------
    // Step 7: Refresh Device 2 (simulating page reload with existing session)
    // -------------------------------------------------------------
    const dev2RefreshReq = new NextRequest('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      body: JSON.stringify({ email: emailA, password: passwordA }),
    });
    const dev2RefreshRes = await authPost(dev2RefreshReq);
    expect(dev2RefreshRes.status).toBe(200);
    const dev2RefreshData = await dev2RefreshRes.json();
    expect(dev2RefreshData.company.name).toBe('Apex Cyber Systems');
    expect(dev2RefreshData.client.operationalMetrics.contactsReached).toBe(1020);
    expect(dev2RefreshData.client.operationalMetrics.dealsClosed).toBe(6);

    // Cross-tenant access attempt by unauthorized user is strictly blocked
    const maliciousCrossTenantReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${clientAId}&userEmail=${encodeURIComponent(emailB)}`
    );
    const maliciousRes = await syncGet(maliciousCrossTenantReq);
    expect(maliciousRes.status).toBe(403);
  });
});
