import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as authPost } from '@/app/api/client-portal/auth/route';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { GET as syncGet, POST as syncPost } from '@/app/api/client-portal/sync/route';
import { ensureRegistryInitialized, getRegistry } from '@/lib/invitationRegistry';
import { loadPersistentStore } from '@/lib/firestoreCloudSync';

describe('Production Cold-Start & Multi-Device Login Stability Suite', () => {
  const targetClientId = '8e3d6d6c-eb82-42ff-8b11-a44bbcb49e0e';
  const testPassword = 'AryanClientPass2026!';

  beforeEach(() => {
    ensureRegistryInitialized();
  });

  it('1. Verifies Client ID from screenshot is permanently resolvable on cold starts', () => {
    const store = loadPersistentStore();
    expect(store.clients[targetClientId]).toBeDefined();
    expect(store.clients[targetClientId].id).toBe(targetClientId);
    expect(store.companies['comp-aryan-8e3d6d6c']?.name).toBe('aryan');
  });

  it('2. Admin sets password for Client ID 8e3d6d6c-eb82-42ff-8b11-a44bbcb49e0e', async () => {
    const createReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'setPassword',
        clientId: targetClientId,
        password: testPassword,
        confirmPassword: testPassword,
        name: 'aryan',
      }),
    });

    const createRes = await createAccessPost(createReq);
    expect(createRes.status).toBe(200);

    const createData = await createRes.json();
    expect(createData.success).toBe(true);
    expect(createData.clientId).toBe(targetClientId);
  });

  it('3. First device signs in using Client ID and Password', async () => {
    const loginReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: targetClientId,
        password: testPassword,
      }),
    });

    const loginRes = await authPost(loginReq);
    expect(loginRes.status).toBe(200);

    const loginData = await loginRes.json();
    expect(loginData.success).toBe(true);
    expect(loginData.clientId).toBe(targetClientId);
    expect(loginData.company.name).toBe('aryan');
    expect(loginData.client.portalAccessStatus).toBe('Active');
  });

  it('4. Second device (simulating cold start & new device session) signs in successfully without session conflict', async () => {
    // Clear in-memory active registry caches to simulate cold start on Container 2
    const reg = getRegistry();
    reg.portalUsers.clear();

    const secondDeviceReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      },
      body: JSON.stringify({
        clientId: targetClientId,
        password: testPassword,
      }),
    });

    const secondDeviceRes = await authPost(secondDeviceReq);
    expect(secondDeviceRes.status).toBe(200);

    const secondDeviceData = await secondDeviceRes.json();
    expect(secondDeviceData.success).toBe(true);
    expect(secondDeviceData.clientId).toBe(targetClientId);
    expect(secondDeviceData.company.name).toBe('aryan');
  });

  it('5. Admin updates metrics, reflecting immediately on client dashboard across all devices', async () => {
    const updatedMetrics = {
      prospectsContacted: 1150,
      totalReplies: 85,
      positiveReplies: 44,
      meetingsBooked: 22,
      meetingsCompleted: 17,
      dealsClosed: 6,
      revenueGenerated: 60000,
      linkedinProspectsMessaged: 650,
      linkedinRepliesReceived: 55,
      linkedinPositiveReplies: 30,
      linkedinMeetingsBooked: 14,
      emailProspectsContacted: 500,
      emailSent: 1000,
      emailRepliesReceived: 30,
      emailPositiveReplies: 14,
      emailMeetingsBooked: 8,
    };

    // Admin updates via sync POST
    const adminUpdateReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'admin',
      },
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: targetClientId,
        metrics: updatedMetrics,
      }),
    });

    const updateRes = await syncPost(adminUpdateReq);
    expect(updateRes.status).toBe(200);

    // Device 1 polls sync endpoint
    const device1SyncReq = new NextRequest(`https://revrecovery-dashboard.vercel.app/api/client-portal/sync?clientId=${targetClientId}`, {
      headers: { 'x-force-refresh': 'true' },
    });
    const device1SyncRes = await syncGet(device1SyncReq);
    expect(device1SyncRes.status).toBe(200);
    const device1Data = await device1SyncRes.json();
    expect(device1Data.success).toBe(true);
    expect(device1Data.client.operationalMetrics.prospectsContacted).toBe(1150);
    expect(device1Data.client.operationalMetrics.meetingsBooked).toBe(22);
    expect(device1Data.company.name).toBe('aryan');

    // Device 2 polls sync endpoint
    const device2SyncReq = new NextRequest(`https://revrecovery-dashboard.vercel.app/api/client-portal/sync?clientId=${targetClientId}`, {
      headers: { 'x-force-refresh': 'true' },
    });
    const device2SyncRes = await syncGet(device2SyncReq);
    expect(device2SyncRes.status).toBe(200);
    const device2Data = await device2SyncRes.json();
    expect(device2Data.success).toBe(true);
    expect(device2Data.client.operationalMetrics.prospectsContacted).toBe(1150);
    expect(device2Data.client.operationalMetrics.meetingsBooked).toBe(22);
  });

  it('6. Client portal remains strictly read-only: client-initiated mutations are strictly rejected with 403', async () => {
    const clientMutationReq = new NextRequest('https://revrecovery-dashboard.vercel.app/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'client_admin',
      },
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: targetClientId,
        isClientPortalUser: true,
        metrics: { prospectsContacted: 9999 },
      }),
    });

    const mutationRes = await syncPost(clientMutationReq);
    expect(mutationRes.status).toBe(403);
    const data = await mutationRes.json();
    expect(data.error).toContain('strictly read-only');
  });
});
