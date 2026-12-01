import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as syncGet, POST as syncPost } from '@/app/api/client-portal/sync/route';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { POST as authPost, GET as authGet } from '@/app/api/client-portal/auth/route';
import {
  clearFirestoreQuotaCircuitBreaker,
  recordFirestoreQuotaExceeded,
  saveClientAuthMappingToCloud,
} from '@/lib/firestoreCloudSync';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { ensureRegistryInitialized } from '@/lib/invitationRegistry';
import { Client } from '@/types/revrecovery';

describe('Portal Security, Quota Handling & Client Isolation Unit Integration', () => {
  const clientAId = 'client-aryan-unit-1';
  const clientBId = 'client-harsh-unit-2';

  const makeClient = (id: string, companyId: string, contacts: number, deals: number): Client => ({
    id,
    companyId,
    servicesPurchased: ['Outbound'],
    commercialTerms: 'Monthly',
    contractStatus: 'Active',
    monthlyValue: 5000,
    startDate: '2026-01-01',
    renewalDate: '2026-12-31',
    accountOwner: 'Founder',
    currentObjectives: 'Scale',
    successMetrics: 'Meetings',
    portalAccessStatus: 'Active',
    portalSettings: {
      enabled: true,
      allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
      allowedTabs: ['overview', 'campaigns', 'meetings'],
      kpiTargets: {},
      sharedDocIds: [],
    },
    operationalMetrics: {
      id: `op-${id}`,
      clientId: id,
      reportingPeriod: 'December 2026',
      campaignStatus: 'Active',
      targetAccounts: 200,
      contactsReached: contacts,
      totalReplies: 20,
      positiveReplies: 10,
      qualifiedProspects: 5,
      meetingsBooked: 4,
      meetingsCompleted: 3,
      dealsClosed: deals,
      revenueGenerated: deals * 5000,
      linkedinConnectionRequestsSent: contacts,
      updatedBy: 'Admin',
      updatedAt: Date.now(),
      createdAt: Date.now(),
    },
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
    notes: 'CONFIDENTIAL_ADMIN_ONLY',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  beforeEach(() => {
    clearFirestoreQuotaCircuitBreaker();
    ensureRegistryInitialized();
    useRevRecoveryStore.getState().clearClientPortalSessionState();
  });

  afterEach(() => {
    clearFirestoreQuotaCircuitBreaker();
  });

  it('1. Authenticated Client A session cannot query Client B or adminCatalog or write via sync POST', async () => {
    const clientA = makeClient(clientAId, 'comp-aryan-u', 300, 3);
    const clientB = makeClient(clientBId, 'comp-harsh-u', 900, 9);

    await createAccessPost(
      new NextRequest('http://localhost:3000/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setPassword',
          clientId: clientAId,
          password: 'AryanUnitPass!1',
          confirmPassword: 'AryanUnitPass!1',
          client: clientA,
          company: { id: 'comp-aryan-u', name: 'Aryan Dynamics' },
        }),
      })
    );

    await createAccessPost(
      new NextRequest('http://localhost:3000/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setPassword',
          clientId: clientBId,
          password: 'HarshUnitPass!1',
          confirmPassword: 'HarshUnitPass!1',
          client: clientB,
          company: { id: 'comp-harsh-u', name: 'Harsh Corp' },
        }),
      })
    );

    const loginRes = await authPost(
      new NextRequest('http://localhost:3000/api/client-portal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clientAId, password: 'AryanUnitPass!1' }),
      })
    );
    expect(loginRes.status).toBe(200);

    const setCookie = loginRes.headers.get('set-cookie') || '';
    const sessionCookie = setCookie
      .split(',')
      .map((s) => s.split(';')[0].trim())
      .filter((s) => s.startsWith('rr_portal_session='))
      .join('; ');
    expect(sessionCookie).toContain('rr_portal_session=');

    // Unauthenticated sync GET strictly returns 401
    const unauthRes = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientAId}`)
    );
    expect(unauthRes.status).toBe(401);

    // Client A requesting Client B -> strictly 403
    const crossRes = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientBId}`, {
        headers: { cookie: sessionCookie },
      })
    );
    expect(crossRes.status).toBe(403);

    // Client A requesting adminCatalog -> strictly 403
    const catalogRes = await syncGet(
      new NextRequest('http://localhost:3000/api/client-portal/sync?mode=adminCatalog', {
        headers: { cookie: sessionCookie },
      })
    );
    expect(catalogRes.status).toBe(403);

    // Client A attempting POST write -> strictly 403
    const writeRes = await syncPost(
      new NextRequest('http://localhost:3000/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: sessionCookie },
        body: JSON.stringify({ clientId: clientAId, metrics: { dealsClosed: 99 } }),
      })
    );
    expect(writeRes.status).toBe(403);

    // Legitimate Client A auth GET -> 200 with Aryan data and stripped internalNotes
    const meRes = await authGet(
      new NextRequest('http://localhost:3000/api/client-portal/auth', {
        headers: { cookie: sessionCookie },
      })
    );
    expect(meRes.status).toBe(200);
    const meData = await meRes.json();
    expect(meData.clientId).toBe(clientAId);
    expect(meData.client.operationalMetrics.internalNotes).toBeUndefined();
  });

  it('2. Mismatched clientAuthMappings rejects access even for authenticated UID', async () => {
    await saveClientAuthMappingToCloud({
      uid: `offline-${clientAId}`,
      email: `${clientAId}@revrecovery.portal`,
      clientId: clientBId, // tampered mapping pointing elsewhere
      role: 'client_admin',
      status: 'active',
    });

    const loginRes = await authPost(
      new NextRequest('http://localhost:3000/api/client-portal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clientAId, password: 'AryanUnitPass!1' }),
      })
    );
    expect(loginRes.status).toBe(403);
  });

  it('3. Quota exceeded returns explicit 429 QUOTA_EXCEEDED distinct from 401/404 and allows intentional 0 metric updates', async () => {
    // Reset Harsh dealsClosed intentionally to 0 while circuit breaker is clear
    const zeroSaveRes = await syncPost(
      new NextRequest('http://localhost:3000/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: clientBId,
          metrics: { dealsClosed: 0, contactsReached: 0, linkedinConnectionRequestsSent: 0 },
        }),
      })
    );
    expect(zeroSaveRes.status).toBe(200);
    const zeroData = await zeroSaveRes.json();
    expect(zeroData.cloudPersisted).toBe(true);
    expect(zeroData.client.operationalMetrics.dealsClosed).toBe(0);
    expect(zeroData.client.operationalMetrics.contactsReached).toBe(0);

    // Sign in Harsh cleanly before quota is exhausted
    const loginHarsh = await authPost(
      new NextRequest('http://localhost:3000/api/client-portal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clientBId, password: 'HarshUnitPass!1' }),
      })
    );
    expect(loginHarsh.status).toBe(200);
    const setCookie = loginHarsh.headers.get('set-cookie') || '';
    const sessionCookie = setCookie
      .split(',')
      .map((s) => s.split(';')[0].trim())
      .filter((s) => s.startsWith('rr_portal_session='))
      .join('; ');

    // Trigger 429 quota circuit breaker
    recordFirestoreQuotaExceeded(429, 'Quota exceeded');

    const quotaSyncRes = await syncGet(
      new NextRequest(`http://localhost:3000/api/client-portal/sync?clientId=${clientBId}`, {
        headers: { cookie: sessionCookie },
      })
    );
    expect(quotaSyncRes.status).toBe(429);
    const quotaJson = await quotaSyncRes.json();
    expect(quotaJson.code).toBe('QUOTA_EXCEEDED');
  });

  it('4. Normalizes partial/legacy Firestore client, meeting, and task records without dropping existing fields', async () => {
    const { normalizeClientRecord, normalizeMeetingRecord, normalizeTaskRecord } = await import('@/lib/normalizers');

    const partialClient = normalizeClientRecord({
      id: 'legacy-client-1',
      portalAccessStatus: 'Active',
      portalSettings: { enabled: true } as any,
      operationalMetrics: { dealsClosed: 7 } as any,
    });

    expect(Array.isArray(partialClient.onboardingChecklist)).toBe(true);
    expect(partialClient.onboardingChecklist.filter((s) => s.completed).length).toBe(0);
    expect(Array.isArray(partialClient.servicesPurchased)).toBe(true);
    expect(Array.isArray(partialClient.portalUserIds)).toBe(true);
    expect(Array.isArray(partialClient.portalSettings?.allowedTabs)).toBe(true);
    expect(partialClient.portalSettings?.allowedTabs.includes('overview')).toBe(true);
    expect(partialClient.discoveryQuestionnaire.targetMarket).toBe('');
    expect(partialClient.operationalMetrics?.dealsClosed).toBe(7);

    const partialMeeting = normalizeMeetingRecord({ id: 'legacy-meeting-1' });
    expect(partialMeeting.actionItems.filter((a) => !a.convertedToTaskId).length).toBe(0);
    expect(Array.isArray(partialMeeting.rescheduleHistory)).toBe(true);

    const partialTask = normalizeTaskRecord({ id: 'legacy-task-1' });
    expect(Array.isArray(partialTask.subtasks)).toBe(true);
    expect(Array.isArray(partialTask.labels)).toBe(true);
  });
});
