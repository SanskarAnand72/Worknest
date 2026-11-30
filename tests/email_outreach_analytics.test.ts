import { describe, it, expect, beforeEach } from 'vitest';
import { useRevRecoveryStore } from '../src/stores/revrecoveryStore';
import { GET as syncGetHandler, POST as syncPostHandler } from '../src/app/api/client-portal/sync/route';
import { registerEmailRecord, getClientEmailRecords } from '../src/lib/invitationRegistry';

describe('RevRecovery OS - Email Outreach Analytics Suite', () => {
  beforeEach(async () => {
    const store = useRevRecoveryStore.getState();
    await store.init();
  });

  // =========================================================================
  // 1. AUTOMATIC PERFORMANCE CALCULATIONS & ZERO-SAFE RATES
  // =========================================================================
  describe('1. Automatic Performance Rate Calculations', () => {
    it('accurately computes all 8 performance rates and handles zero values safely without NaN or Infinity', async () => {
      const store = useRevRecoveryStore.getState();
      const testClientId = 'client-zero-safe-test';

      // Case A: When zero records exist, all 8 rates must return 0 without NaN
      const emptySummary = store.getEmailOutreachSummary(testClientId, 'all');
      expect(emptySummary.totalEmailsSent).toBe(0);
      expect(emptySummary.emailsDelivered).toBe(0);
      expect(emptySummary.emailsOpened).toBe(0);
      expect(emptySummary.totalRepliesReceived).toBe(0);
      expect(emptySummary.positiveReplies).toBe(0);
      expect(emptySummary.meetingsBooked).toBe(0);
      expect(emptySummary.meetingsCompleted).toBe(0);
      expect(emptySummary.dealsClosedWon).toBe(0);

      // Rates
      expect(emptySummary.emailDeliveryRate).toBe(0);
      expect(emptySummary.emailOpenRate).toBe(0);
      expect(emptySummary.replyRate).toBe(0);
      expect(emptySummary.positiveReplyRate).toBe(0);
      expect(emptySummary.bounceRate).toBe(0);
      expect(emptySummary.meetingBookingRate).toBe(0);
      expect(emptySummary.meetingCompletionRate).toBe(0);
      expect(emptySummary.dealClosingRate).toBe(0);

      expect(Number.isNaN(emptySummary.emailDeliveryRate)).toBe(false);
      expect(Number.isNaN(emptySummary.emailOpenRate)).toBe(false);
      expect(Number.isNaN(emptySummary.replyRate)).toBe(false);
      expect(Number.isNaN(emptySummary.positiveReplyRate)).toBe(false);
      expect(Number.isNaN(emptySummary.bounceRate)).toBe(false);
      expect(Number.isNaN(emptySummary.meetingBookingRate)).toBe(false);
      expect(Number.isNaN(emptySummary.meetingCompletionRate)).toBe(false);
      expect(Number.isNaN(emptySummary.dealClosingRate)).toBe(false);

      // Case B: Add record with valid numbers
      // 1000 Sent, 950 Delivered, 475 Opened (50% Open Rate), 50 Bounced (5% Bounce Rate)
      // 95 Replies (10% Reply Rate on Delivered), 38 Positive (40% Positive Reply Rate)
      // 19 Meetings Booked (20% Booking Rate on Prospects Contacted / Positive), 15 Completed (78.9% Completion Rate)
      // 6 Deals Won, 2 Deals Lost (75% Closing Rate: 6 / (6 + 2))
      await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: '2026-11-20',
        campaign: 'Enterprise Outbound Q4',
        totalProspectsContacted: 500,
        newProspectsContacted: 250,
        totalEmailsSent: 1000,
        emailsDelivered: 950,
        emailsOpened: 475,
        followUpEmailsSent: 300,
        emailsBounced: 50,
        emailsUnsubscribed: 10,
        totalRepliesReceived: 95,
        noResponse: 855,
        positiveReplies: 38,
        negativeReplies: 38,
        neutralReplies: 19,
        qualifiedProspects: 30,
        prospectsAwaitingFollowUp: 15,
        meetingsBooked: 19,
        interestedNotBooked: 19,
        meetingsAwaitingConfirmation: 2,
        upcomingMeetings: 4,
        meetingsCompleted: 15,
        meetingsCancelled: 2,
        meetingsRescheduled: 1,
        meetingNoShows: 1,
        dealsInProgress: 5,
        dealsClosedWon: 6,
        dealsLost: 2,
        revenueGenerated: 60000,
        potentialRevenue: 45000,
      });

      const summary = store.getEmailOutreachSummary(testClientId, 'all');

      // Check all 15 email metrics
      expect(summary.totalProspectsContacted).toBe(500);
      expect(summary.newProspectsContacted).toBe(250);
      expect(summary.totalEmailsSent).toBe(1000);
      expect(summary.emailsDelivered).toBe(950);
      expect(summary.emailsOpened).toBe(475);
      expect(summary.followUpEmailsSent).toBe(300);
      expect(summary.emailsBounced).toBe(50);
      expect(summary.emailsUnsubscribed).toBe(10);
      expect(summary.totalRepliesReceived).toBe(95);
      expect(summary.noResponse).toBe(855);
      expect(summary.positiveReplies).toBe(38);
      expect(summary.negativeReplies).toBe(38);
      expect(summary.neutralReplies).toBe(19);
      expect(summary.qualifiedProspects).toBe(30);
      expect(summary.prospectsAwaitingFollowUp).toBe(15);

      // Check 8 meeting conversion metrics
      expect(summary.meetingsBooked).toBe(19);
      expect(summary.interestedNotBooked).toBe(19);
      expect(summary.meetingsAwaitingConfirmation).toBe(2);
      expect(summary.upcomingMeetings).toBe(4);
      expect(summary.meetingsCompleted).toBe(15);
      expect(summary.meetingsCancelled).toBe(2);
      expect(summary.meetingsRescheduled).toBe(1);
      expect(summary.meetingNoShows).toBe(1);

      // Check 5 sales conversion metrics
      expect(summary.dealsInProgress).toBe(5);
      expect(summary.dealsClosedWon).toBe(6);
      expect(summary.dealsLost).toBe(2);
      expect(summary.revenueGenerated).toBe(60000);
      expect(summary.potentialRevenue).toBe(45000);

      // Check all 8 calculated rates
      // Delivery Rate: 950 / 1000 = 95.0%
      expect(summary.emailDeliveryRate).toBe(95.0);

      // Open Rate: 475 / 950 = 50.0%
      expect(summary.emailOpenRate).toBe(50.0);

      // Reply Rate: 95 / 950 = 10.0%
      expect(summary.replyRate).toBe(10.0);

      // Positive Reply Rate: 38 / 95 = 40.0%
      expect(summary.positiveReplyRate).toBe(40.0);

      // Bounce Rate: 50 / 1000 = 5.0%
      expect(summary.bounceRate).toBe(5.0);

      // Meeting Booking Rate: 19 / 500 = 3.8%
      expect(summary.meetingBookingRate).toBe(3.8);

      // Meeting Completion Rate: 15 / 19 = 78.9%
      expect(summary.meetingCompletionRate).toBe(78.9);

      // Deal Closing Rate: 6 / (6 + 2) = 75.0%
      expect(summary.dealClosingRate).toBe(75.0);
    });
  });

  // =========================================================================
  // 2. MANUAL MANAGEMENT (CRUD) WITH HISTORICAL DATES
  // =========================================================================
  describe('2. Manual Management & Historical Records (CRUD)', () => {
    it('supports adding, updating, and deleting email outreach statistics records for any historical date', async () => {
      const store = useRevRecoveryStore.getState();
      const testClientId = 'client-manual-mgmt-test';

      // 1. Add historical record for last month
      const added = await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: '2026-10-15',
        campaign: 'Autumn Tech Founders Inbound',
        recordedBy: 'Growth Lead Marcus',
        notes: 'Initial cold outbound test',
        totalProspectsContacted: 100,
        newProspectsContacted: 100,
        totalEmailsSent: 200,
        emailsDelivered: 190,
        emailsOpened: 80,
        followUpEmailsSent: 100,
        emailsBounced: 10,
        emailsUnsubscribed: 2,
        totalRepliesReceived: 20,
        noResponse: 170,
        positiveReplies: 8,
        negativeReplies: 8,
        neutralReplies: 4,
        qualifiedProspects: 6,
        prospectsAwaitingFollowUp: 2,
        meetingsBooked: 5,
        interestedNotBooked: 3,
        meetingsAwaitingConfirmation: 1,
        upcomingMeetings: 0,
        meetingsCompleted: 4,
        meetingsCancelled: 1,
        meetingsRescheduled: 0,
        meetingNoShows: 0,
        dealsInProgress: 2,
        dealsClosedWon: 2,
        dealsLost: 0,
        revenueGenerated: 18000,
        potentialRevenue: 12000,
      });

      expect(added.id).toBeDefined();
      expect(added.date).toBe('2026-10-15');
      expect(added.totalEmailsSent).toBe(200);

      // Verify present in store
      const recordsAfterAdd = useRevRecoveryStore.getState().emailOutreachRecords.filter((r) => r.clientId === testClientId);
      expect(recordsAfterAdd.length).toBe(1);

      // 2. Update record (e.g., more emails delivered and a deal won)
      const updated = await store.updateEmailOutreachRecord(added.id, {
        emailsDelivered: 195,
        dealsClosedWon: 3,
        revenueGenerated: 27000,
        notes: 'Recalibrated bounce and added closed deal',
      });

      expect(updated).toBeDefined();
      expect(updated?.emailsDelivered).toBe(195);
      expect(updated?.dealsClosedWon).toBe(3);
      expect(updated?.revenueGenerated).toBe(27000);
      expect(updated?.notes).toContain('Recalibrated');

      // 3. Delete record with confirmation
      await store.deleteEmailOutreachRecord(added.id);

      const recordsAfterDelete = useRevRecoveryStore.getState().emailOutreachRecords.filter((r) => r.clientId === testClientId);
      expect(recordsAfterDelete.length).toBe(0);

      const summaryAfterDelete = store.getEmailOutreachSummary(testClientId, 'all');
      expect(summaryAfterDelete.totalEmailsSent).toBe(0);
      expect(summaryAfterDelete.revenueGenerated).toBe(0);
    });
  });

  // =========================================================================
  // 3. DATE FILTERING (Today, Yesterday, Week, Month, Custom Range)
  // =========================================================================
  describe('3. Dynamic Date Range Filtering', () => {
    it('accurately filters statistics by today, yesterday, week, month, and custom range', async () => {
      const store = useRevRecoveryStore.getState();
      const testClientId = 'client-date-filter-test';

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yesterdayStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;

      const sixDaysAgo = new Date(Date.now() - 5 * 86400000);
      const sixDaysAgoStr = `${sixDaysAgo.getFullYear()}-${String(sixDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sixDaysAgo.getDate()).padStart(2, '0')}`;

      const twoMonthsAgoStr = '2026-08-15';

      // Record for Today
      await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: todayStr,
        totalEmailsSent: 100,
        emailsDelivered: 95,
        totalRepliesReceived: 10,
        positiveReplies: 5,
        meetingsBooked: 2,
        revenueGenerated: 1000,
      });

      // Record for Yesterday
      await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: yesterdayStr,
        totalEmailsSent: 150,
        emailsDelivered: 140,
        totalRepliesReceived: 15,
        positiveReplies: 8,
        meetingsBooked: 3,
        revenueGenerated: 2000,
      });

      // Record for 5 days ago (This Week)
      await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: sixDaysAgoStr,
        totalEmailsSent: 200,
        emailsDelivered: 190,
        totalRepliesReceived: 20,
        positiveReplies: 10,
        meetingsBooked: 4,
        revenueGenerated: 3000,
      });

      // Record from 2 months ago (Historical)
      await store.addEmailOutreachRecord({
        clientId: testClientId,
        date: twoMonthsAgoStr,
        totalEmailsSent: 500,
        emailsDelivered: 480,
        totalRepliesReceived: 50,
        positiveReplies: 25,
        meetingsBooked: 10,
        revenueGenerated: 10000,
      });

      // Filter: Today
      const todaySummary = store.getEmailOutreachSummary(testClientId, 'today');
      expect(todaySummary.totalEmailsSent).toBe(100);
      expect(todaySummary.revenueGenerated).toBe(1000);

      // Filter: Yesterday
      const yesterdaySummary = store.getEmailOutreachSummary(testClientId, 'yesterday');
      expect(yesterdaySummary.totalEmailsSent).toBe(150);
      expect(yesterdaySummary.revenueGenerated).toBe(2000);

      // Filter: Week (Today + Yesterday + 5 days ago = 100 + 150 + 200 = 450)
      const weekSummary = store.getEmailOutreachSummary(testClientId, 'week');
      expect(weekSummary.totalEmailsSent).toBe(450);
      expect(weekSummary.revenueGenerated).toBe(6000);

      // Filter: All Time (100 + 150 + 200 + 500 = 950)
      const allSummary = store.getEmailOutreachSummary(testClientId, 'all');
      expect(allSummary.totalEmailsSent).toBe(950);
      expect(allSummary.revenueGenerated).toBe(16000);

      // Filter: Custom Range (Only twoMonthsAgoStr)
      const customSummary = store.getEmailOutreachSummary(testClientId, 'custom', {
        start: '2026-08-01',
        end: '2026-08-31',
      });
      expect(customSummary.totalEmailsSent).toBe(500);
      expect(customSummary.revenueGenerated).toBe(10000);
    });
  });

  // =========================================================================
  // 4. MULTI-TENANT CLIENT ISOLATION & CLOUD SYNC API
  // =========================================================================
  describe('4. Multi-Tenant Data Isolation and Cloud Sync', () => {
    it('strictly isolates email records between clients and synchronizes via /api/client-portal/sync', async () => {
      const store = useRevRecoveryStore.getState();

      const clientA = 'client-org-alpha';
      const clientB = 'client-org-beta';

      // Add record for Client A
      const recA = await store.addEmailOutreachRecord({
        clientId: clientA,
        date: '2026-11-25',
        campaign: 'Client A Campaign',
        totalEmailsSent: 500,
        emailsDelivered: 480,
        positiveReplies: 20,
        meetingsBooked: 5,
        dealsClosedWon: 2,
        revenueGenerated: 15000,
      });

      // Add record for Client B
      const recB = await store.addEmailOutreachRecord({
        clientId: clientB,
        date: '2026-11-26',
        campaign: 'Client B Campaign',
        totalEmailsSent: 250,
        emailsDelivered: 240,
        positiveReplies: 10,
        meetingsBooked: 2,
        dealsClosedWon: 1,
        revenueGenerated: 8000,
      });

      // Client A's summary must ONLY reflect Client A's data
      const summaryA = store.getEmailOutreachSummary(clientA, 'all');
      expect(summaryA.totalEmailsSent).toBe(500);
      expect(summaryA.revenueGenerated).toBe(15000);
      expect(summaryA.meetingsBooked).toBe(5);

      // Client B's summary must ONLY reflect Client B's data
      const summaryB = store.getEmailOutreachSummary(clientB, 'all');
      expect(summaryB.totalEmailsSent).toBe(250);
      expect(summaryB.revenueGenerated).toBe(8000);
      expect(summaryB.meetingsBooked).toBe(2);

      // Verify Cloud Sync POST saveEmailRecord
      const saveReq = new Request('http://localhost:3000/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveEmailRecord',
          clientId: clientA,
          emailRecord: {
            id: 'email-rec-cloud-1',
            clientId: clientA,
            date: '2026-11-28',
            campaign: 'Cloud Synced Sequence',
            totalProspectsContacted: 200,
            newProspectsContacted: 100,
            totalEmailsSent: 300,
            emailsDelivered: 290,
            emailsOpened: 150,
            followUpEmailsSent: 100,
            emailsBounced: 10,
            emailsUnsubscribed: 2,
            totalRepliesReceived: 30,
            noResponse: 260,
            positiveReplies: 12,
            negativeReplies: 10,
            neutralReplies: 8,
            qualifiedProspects: 10,
            prospectsAwaitingFollowUp: 5,
            meetingsBooked: 4,
            interestedNotBooked: 8,
            meetingsAwaitingConfirmation: 1,
            upcomingMeetings: 2,
            meetingsCompleted: 3,
            meetingsCancelled: 1,
            meetingsRescheduled: 0,
            meetingNoShows: 0,
            dealsInProgress: 2,
            dealsClosedWon: 1,
            dealsLost: 0,
            revenueGenerated: 12000,
            potentialRevenue: 8000,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        }),
      });

      const saveRes = await syncPostHandler(saveReq as any);
      const saveJson = await saveRes.json();
      expect(saveJson.success).toBe(true);

      // Verify registry stores it
      const clientARecords = getClientEmailRecords(clientA);
      expect(clientARecords.some((r) => r.id === 'email-rec-cloud-1')).toBe(true);

      // Verify Cloud Sync POST deleteEmailRecord
      const deleteReq = new Request('http://localhost:3000/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deleteEmailRecord',
          clientId: clientA,
          recordId: 'email-rec-cloud-1',
        }),
      });

      const delRes = await syncPostHandler(deleteReq as any);
      const delJson = await delRes.json();
      expect(delJson.success).toBe(true);

      const clientARecordsAfterDelete = getClientEmailRecords(clientA);
      expect(clientARecordsAfterDelete.some((r) => r.id === 'email-rec-cloud-1')).toBe(false);
    });
  });
});
