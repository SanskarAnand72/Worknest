import { describe, it, expect, beforeEach } from 'vitest';
import { useRevRecoveryStore } from '../src/stores/revrecoveryStore';
import { POST as syncPostHandler, GET as syncGetHandler } from '../src/app/api/client-portal/sync/route';

describe('RevRecovery OS - Redesigned Client Dashboard Suite', () => {
  beforeEach(async () => {
    const store = useRevRecoveryStore.getState();
    await store.init();
  });

  it('1. Calculates primary 6 overview KPI cards without double-counting positive replies and interested prospects', async () => {
    const store = useRevRecoveryStore.getState();

    const company = await store.addCompany({
      name: 'Linear Logistics Inc',
      industry: 'Enterprise Software',
      country: 'United States',
    });

    const client = await store.addClient({
      companyId: company.id,
      monthlyValue: 12000,
      contractStatus: 'Active',
      accountOwner: 'Operations Team',
    });

    // Update operational metrics with dedicated LinkedIn and Email numbers
    await store.updateClientOperationalMetrics(client.id, {
      campaignStatus: 'Active',
      reportingPeriod: 'November 2026',
      historicalDate: '2026-11-30',
      // LinkedIn numbers (8)
      linkedinConnectionRequestsSent: 450,
      linkedinConnectionRequestsAccepted: 180,
      linkedinProspectsMessaged: 150,
      linkedinFollowUpsSent: 90,
      linkedinRepliesReceived: 35,
      linkedinPositiveReplies: 14,
      linkedinInterestedProspects: 14, // overlaps with positive replies
      linkedinMeetingsBooked: 6,
      // Email numbers (8)
      emailProspectsContacted: 800,
      emailSent: 1200,
      emailFollowUpsSent: 400,
      emailRepliesReceived: 65,
      emailPositiveReplies: 22,
      emailInterestedProspects: 20, // overlaps with positive replies
      emailBounced: 15,
      emailMeetingsBooked: 9,
      // Meeting Performance (6)
      meetingsUpcoming: 4,
      meetingsCancelled: 2,
      meetingsRescheduled: 3,
      meetingNoShows: 1,
      // Sales Outcomes
      dealsClosed: 4,
      dealsLost: 3,
      dealsInProgress: 7,
    });

    const updatedClient = useRevRecoveryStore.getState().clients.find((c) => c.id === client.id);
    const op = updatedClient?.operationalMetrics;
    expect(op).toBeDefined();

    // 1. Total Prospects Contacted = LinkedIn Messaged (150) + Email Contacted (800) = 950
    const primaryContacted = (op?.linkedinProspectsMessaged || 0) + (op?.emailProspectsContacted || 0);
    expect(primaryContacted).toBe(950);

    // 2. Total Replies = LinkedIn Replies (35) + Email Replies (65) = 100
    const primaryReplies = (op?.linkedinRepliesReceived || 0) + (op?.emailRepliesReceived || 0);
    expect(primaryReplies).toBe(100);

    // 3. Positive Replies = LinkedIn Positive (14) + Email Positive (22) = 36 (NOT adding interested prospects)
    const primaryPositive = (op?.linkedinPositiveReplies || 0) + (op?.emailPositiveReplies || 0);
    expect(primaryPositive).toBe(36);

    // 4. Meetings Booked = LinkedIn Booked (6) + Email Booked (9) = 15
    const primaryMeetingsBooked = (op?.linkedinMeetingsBooked || 0) + (op?.emailMeetingsBooked || 0);
    expect(primaryMeetingsBooked).toBe(15);

    // 5. Deals Closed = 4
    expect(op?.dealsClosed).toBe(4);
  });

  it('2. Tracks rescheduled meetings separately without creating a new meeting booking', async () => {
    const store = useRevRecoveryStore.getState();

    const company = await store.addCompany({
      name: 'HubSpot Ecosystem Partners',
      industry: 'MarTech',
      country: 'United States',
    });

    const client = await store.addClient({
      companyId: company.id,
      monthlyValue: 9500,
      contractStatus: 'Active',
      accountOwner: 'Account Lead',
    });

    // Book an initial meeting
    const initialMeeting = await store.addMeeting({
      title: 'Discovery: Acme Corp (Alex Vance)',
      prospectName: 'Alex Vance',
      companyName: 'Acme Corp',
      date: '2026-12-01',
      time: '14:00',
      durationMinutes: 30,
      outreachSource: 'LinkedIn',
      status: 'Scheduled',
      outcome: 'Scheduled',
      relatedClientId: client.id,
      meetingLink: 'https://meet.google.com/abc-defg-hij',
    });

    const meetingsBefore = useRevRecoveryStore.getState().meetings.filter((m) => m.relatedClientId === client.id);
    expect(meetingsBefore.length).toBe(1);
    expect(meetingsBefore[0].status).toBe('Scheduled');

    // Reschedule meeting: updates date/time and records reschedule history without adding a new row
    await store.updateMeeting(initialMeeting.id, {
      date: '2026-12-05',
      time: '15:30',
      status: 'Rescheduled',
      outcome: 'Rescheduled',
      rescheduleHistory: [
        {
          previousDate: '2026-12-01',
          previousTime: '14:00',
          newDate: '2026-12-05',
          newTime: '15:30',
          reason: 'Client requested reschedule due to internal conflict',
          rescheduledAt: Date.now(),
        },
      ],
    });

    const meetingsAfter = useRevRecoveryStore.getState().meetings.filter((m) => m.relatedClientId === client.id);
    // Booking count must remain 1 (no double counting)
    expect(meetingsAfter.length).toBe(1);
    expect(meetingsAfter[0].status).toBe('Rescheduled');
    expect(meetingsAfter[0].date).toBe('2026-12-05');
    expect(meetingsAfter[0].time).toBe('15:30');
    expect(meetingsAfter[0].rescheduleHistory?.length).toBe(1);
    expect(meetingsAfter[0].rescheduleHistory?.[0].previousDate).toBe('2026-12-01');
  });

  it('3. Manual unified dashboard update supports past historical dates and saves to database', async () => {
    const store = useRevRecoveryStore.getState();

    const company = await store.addCompany({
      name: 'Stripe SaaS Solutions',
      industry: 'FinTech',
      country: 'United States',
    });

    const client = await store.addClient({
      companyId: company.id,
      monthlyValue: 15000,
      contractStatus: 'Active',
      accountOwner: 'Revenue Leader',
    });

    const pastHistoricalDate = '2026-10-15';

    await store.updateClientOperationalMetrics(client.id, {
      campaignStatus: 'Pacing Well',
      reportingPeriod: 'Q3 Historical Review',
      historicalDate: pastHistoricalDate,
      linkedinProspectsMessaged: 300,
      linkedinRepliesReceived: 60,
      linkedinPositiveReplies: 25,
      linkedinMeetingsBooked: 10,
      emailProspectsContacted: 600,
      emailRepliesReceived: 80,
      emailPositiveReplies: 30,
      emailMeetingsBooked: 15,
      dealsClosed: 8,
      dealsLost: 2,
      dealsInProgress: 5,
      internalNotes: 'Confidential internal account assessment note',
    });

    const savedClient = useRevRecoveryStore.getState().clients.find((c) => c.id === client.id);
    expect(savedClient?.operationalMetrics?.historicalDate).toBe(pastHistoricalDate);
    expect(savedClient?.operationalMetrics?.campaignStatus).toBe('Pacing Well');
    expect(savedClient?.operationalMetrics?.dealsClosed).toBe(8);

    // Verify sanitized data returned to client portal hides internal notes
    const portalData = store.getClientPortalData(client.id);
    expect(portalData?.operationalMetrics?.internalNotes).toBeUndefined();
    expect(portalData?.client?.operationalMetrics?.historicalDate).toBe(pastHistoricalDate);
    expect(portalData?.client?.operationalMetrics?.linkedinProspectsMessaged).toBe(300);
  });

  it('4. Synchronizes redesigned operational metrics via Cloud Sync API across devices', async () => {
    const testClientId = 'client-redesign-sync-test';

    const req = new Request('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'updateMetrics',
        clientId: testClientId,
        metrics: {
          campaignStatus: 'Active',
          reportingPeriod: 'November 2026',
          linkedinConnectionRequestsSent: 500,
          linkedinConnectionRequestsAccepted: 200,
          linkedinProspectsMessaged: 180,
          linkedinFollowUpsSent: 100,
          linkedinRepliesReceived: 45,
          linkedinPositiveReplies: 18,
          linkedinInterestedProspects: 18,
          linkedinMeetingsBooked: 7,
          emailProspectsContacted: 900,
          emailSent: 1400,
          emailFollowUpsSent: 500,
          emailRepliesReceived: 75,
          emailPositiveReplies: 25,
          emailInterestedProspects: 22,
          emailBounced: 12,
          emailMeetingsBooked: 11,
          meetingsUpcoming: 6,
          meetingsCancelled: 1,
          meetingsRescheduled: 2,
          meetingNoShows: 0,
          dealsClosed: 5,
          dealsLost: 1,
          dealsInProgress: 8,
        },
      }),
    });

    const res = await syncPostHandler(req as any);
    const json = await res.json();
    expect(json.success).toBe(true);

    // Verify retrieval via GET sync
    const getReq = new Request(`http://localhost:3000/api/client-portal/sync?clientId=${testClientId}&action=full`, {
      method: 'GET',
    });
    const getRes = await syncGetHandler(getReq as any);
    const getJson = await getRes.json();
    expect(getJson.success).toBe(true);
    expect(getJson.data?.metrics?.linkedinConnectionRequestsSent).toBe(500);
    expect(getJson.data?.metrics?.emailProspectsContacted).toBe(900);
    expect(getJson.data?.metrics?.dealsClosed).toBe(5);
  });
});
