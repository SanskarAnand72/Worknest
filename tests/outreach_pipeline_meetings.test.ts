import { describe, it, expect, beforeEach } from 'vitest';
import { useRevRecoveryStore } from '../src/stores/revrecoveryStore';
import { GET as syncGetHandler, POST as syncPostHandler } from '../src/app/api/client-portal/sync/route';

describe('RevRecovery OS - Outreach Performance, Sales Pipeline & Meeting Management Suite', () => {
  beforeEach(async () => {
    const store = useRevRecoveryStore.getState();
    await store.init();
  });

  // =========================================================================
  // 1. OUTREACH PERFORMANCE METRICS & ZERO-SAFE RATE CALCULATIONS
  // =========================================================================
  describe('1. Outreach Performance Metrics & Funnel Rates', () => {
    it('accurately calculates all 7 KPI cards, rates, and handles zero values safely without NaN/Infinity', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Acme Systems Inc.' });
      const client = await store.addClient({ companyId: company.id });

      // Case A: Zero records present - all rates and counts must safely return 0
      const emptyData = store.getClientPortalData(client.id);
      expect(emptyData.metrics.connectionRequestsSent).toBe(0);
      expect(emptyData.metrics.connectionRequestsAccepted).toBe(0);
      expect(emptyData.metrics.messagesSent).toBe(0);
      expect(emptyData.metrics.repliesReceived).toBe(0);
      expect(emptyData.metrics.positiveReplies).toBe(0);
      expect(emptyData.metrics.qualifiedProspects).toBe(0);
      expect(emptyData.metrics.meetingsBooked).toBe(0);
      expect(emptyData.metrics.acceptanceRate).toBe(0);
      expect(emptyData.metrics.replyRate).toBe(0);
      expect(emptyData.metrics.positiveReplyRate).toBe(0);
      expect(Number.isNaN(emptyData.metrics.acceptanceRate)).toBe(false);
      expect(Number.isNaN(emptyData.metrics.replyRate)).toBe(false);
      expect(Number.isNaN(emptyData.metrics.positiveReplyRate)).toBe(false);

      // Case B: Add connection requests and messages
      // 10 connection requests sent, 6 accepted -> 60.0% acceptance rate
      for (let i = 1; i <= 6; i++) {
        await store.logActivity({
          leadId: `lead-c-${i}`,
          companyId: company.id,
          title: `Connection accepted by contact ${i}`,
          type: 'connection_request_accepted',
          recordedBy: 'Sanskar Anand',
          clientId: client.id,
        });
      }
      for (let i = 7; i <= 10; i++) {
        await store.logActivity({
          leadId: `lead-c-${i}`,
          companyId: company.id,
          title: `Connection request sent to contact ${i}`,
          type: 'connection_request_sent',
          recordedBy: 'Sanskar Anand',
          clientId: client.id,
        });
      }

      // 8 messages sent, 4 replies received (of which 2 are positive)
      // -> Reply Rate = (4 / 8) * 100 = 50.0%
      // -> Positive Reply Rate = (2 / 4) * 100 = 50.0%
      for (let i = 1; i <= 8; i++) {
        await store.logActivity({
          leadId: `lead-m-${i}`,
          companyId: company.id,
          title: `Message sequence sent to contact ${i}`,
          type: 'message_sent',
          recordedBy: 'Sanskar Anand',
          clientId: client.id,
        });
      }

      for (let i = 1; i <= 2; i++) {
        await store.logActivity({
          leadId: `lead-m-${i}`,
          companyId: company.id,
          title: `Positive response from contact ${i}`,
          type: 'positive_reply',
          recordedBy: 'Sanskar Anand',
          clientId: client.id,
        });
      }
      for (let i = 3; i <= 4; i++) {
        await store.logActivity({
          leadId: `lead-m-${i}`,
          companyId: company.id,
          title: `Neutral reply from contact ${i}`,
          type: 'reply_received',
          recordedBy: 'Sanskar Anand',
          clientId: client.id,
        });
      }

      // 3 qualified prospects
      for (let i = 1; i <= 3; i++) {
        await store.addLead({
          clientId: client.id,
          title: `Qualified Account Lead ${i}`,
          stage: 'Qualified',
        });
      }

      // 2 meetings booked
      const meeting1 = await store.addMeeting({
        relatedClientId: client.id,
        title: 'Kickoff Discovery with CTO',
        date: '2026-12-01',
        time: '14:00',
        outcome: 'Scheduled',
        status: 'Scheduled',
      });
      const meeting2 = await store.addMeeting({
        relatedClientId: client.id,
        title: 'Executive Solution Demo',
        date: '2026-12-05',
        time: '16:00',
        outcome: 'Scheduled',
        status: 'Scheduled',
      });

      // Recalculate and verify
      const populatedData = store.getClientPortalData(client.id);
      expect(populatedData.metrics.connectionRequestsSent).toBe(10);
      expect(populatedData.metrics.connectionRequestsAccepted).toBe(6);
      expect(populatedData.metrics.acceptanceRate).toBe(60.0);

      expect(populatedData.metrics.messagesSent).toBe(8);
      expect(populatedData.metrics.repliesReceived).toBe(4);
      expect(populatedData.metrics.positiveReplies).toBe(2);
      expect(populatedData.metrics.replyRate).toBe(50.0);
      expect(populatedData.metrics.positiveReplyRate).toBe(50.0);

      expect(populatedData.metrics.qualifiedProspects).toBe(3);
      expect(populatedData.metrics.meetingsBooked).toBe(2);

      // Verify deleting a record immediately recalculates rates
      await store.deleteMeeting(meeting2.id);
      const afterMeetingDelete = store.getClientPortalData(client.id);
      expect(afterMeetingDelete.metrics.meetingsBooked).toBe(1);
    });

    it('supports configuring and pacing against custom monthly / campaign targets', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'ScaleOps Technologies' });
      const client = await store.addClient({ companyId: company.id });

      await store.updateClientPortalSettings(client.id, {
        kpiTargets: {
          connectionRequestsSent: 200,
          connectionRequestsAccepted: 100,
          messagesSent: 150,
          repliesReceived: 30,
          positiveReplies: 15,
          qualifiedProspects: 20,
          meetingsBooked: 10,
        },
      });

      const updated = useRevRecoveryStore.getState().clients.find((c) => c.id === client.id);
      expect(updated?.portalSettings?.kpiTargets.connectionRequestsSent).toBe(200);
      expect(updated?.portalSettings?.kpiTargets.messagesSent).toBe(150);
      expect(updated?.portalSettings?.kpiTargets.positiveReplies).toBe(15);
      expect(updated?.portalSettings?.kpiTargets.meetingsBooked).toBe(10);
    });
  });

  // =========================================================================
  // 2. MEETING MANAGEMENT & RESCHEDULE HISTORY RETENTION
  // =========================================================================
  describe('2. Meeting Management & Lifecycle Tracking', () => {
    it('manages all 6 meeting metrics and tracks full status lifecycle', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Fintech Cloud Corp' });
      const client = await store.addClient({ companyId: company.id });

      // Create meetings with various statuses
      // 1. Scheduled (upcoming)
      const mUpcoming = await store.addMeeting({
        relatedClientId: client.id,
        prospectName: 'Alice Morgan',
        companyName: 'Fintech Cloud Corp',
        date: '2027-01-15',
        time: '10:00',
        timeZone: 'EST',
        status: 'Scheduled',
        outcome: 'Scheduled',
      });

      // 2. Completed
      const mCompleted = await store.addMeeting({
        relatedClientId: client.id,
        prospectName: 'Bob Vance',
        companyName: 'Refrigeration Inc',
        date: '2026-01-10',
        time: '11:00',
        status: 'Completed',
        outcome: 'Completed',
      });

      // 3. Cancelled
      const mCancelled = await store.addMeeting({
        relatedClientId: client.id,
        prospectName: 'Carol Danvers',
        companyName: 'Marvel Avionics',
        date: '2026-02-01',
        time: '15:00',
        status: 'Cancelled',
        outcome: 'Cancelled',
      });

      // 4. Rescheduled
      const mRescheduled = await store.addMeeting({
        relatedClientId: client.id,
        prospectName: 'Dave Batista',
        companyName: 'Drax Guard',
        date: '2027-02-10',
        time: '09:00',
        status: 'Rescheduled',
        outcome: 'Rescheduled',
      });

      // 5. Pending
      const mPending = await store.addMeeting({
        relatedClientId: client.id,
        prospectName: 'Eve Polastri',
        companyName: 'Security Agency',
        date: '2026-03-01',
        time: '16:00',
        status: 'Pending',
        outcome: 'Scheduled',
      });

      const metrics = store.getClientPortalData(client.id).metrics;
      expect(metrics.totalMeetingsBooked).toBe(5);
      expect(metrics.meetingsCompleted).toBe(1);
      expect(metrics.meetingsCancelled).toBe(1);
      expect(metrics.meetingsRescheduled).toBe(1);
      expect(metrics.meetingsPending).toBe(1);
      // Upcoming includes scheduled and rescheduled with future dates
      expect(metrics.meetingsUpcoming).toBeGreaterThanOrEqual(2);
    });

    it('records and retains previous date/time/timezone in rescheduleHistory when a meeting is rescheduled', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Nexus Innovations' });
      const client = await store.addClient({ companyId: company.id });

      // Initial meeting schedule
      const meeting = await store.addMeeting({
        relatedClientId: client.id,
        title: 'Initial Enterprise Demo',
        prospectName: 'Marcus Wright',
        companyName: 'Cyberdyne Systems',
        emailOrLinkedIn: 'marcus@cyberdyne.io',
        date: '2026-12-10',
        time: '11:00 AM',
        timeZone: 'EST',
        meetingType: 'Discovery Call',
        meetingLink: 'https://meet.google.com/abc-defg-hij',
        assignedTeamMember: 'Sanskar Anand',
        status: 'Scheduled',
        outcome: 'Scheduled',
        notes: 'Prospect requested full pipeline overview.',
      });

      expect(meeting.id).toBeDefined();
      expect(meeting.rescheduleHistory).toBeDefined();
      expect(meeting.rescheduleHistory?.length).toBe(0);

      // Reschedule meeting to a new date and time
      await store.updateMeeting(meeting.id, {
        date: '2026-12-18',
        time: '03:00 PM',
        timeZone: 'PST',
        status: 'Rescheduled',
        notes: 'Prospect had a board meeting clash. Rescheduled to Dec 18.',
      });

      const rescheduledMeeting = useRevRecoveryStore.getState().meetings.find((m) => m.id === meeting.id);
      expect(rescheduledMeeting?.date).toBe('2026-12-18');
      expect(rescheduledMeeting?.time).toBe('03:00 PM');
      expect(rescheduledMeeting?.timeZone).toBe('PST');
      expect(rescheduledMeeting?.status).toBe('Rescheduled');

      // Verify previous schedule is preserved in rescheduleHistory
      expect(rescheduledMeeting?.rescheduleHistory?.length).toBe(1);
      const historyEntry = rescheduledMeeting?.rescheduleHistory?.[0];
      expect(historyEntry?.previousDate).toBe('2026-12-10');
      expect(historyEntry?.previousTime).toBe('11:00 AM');
      expect(historyEntry?.previousTimeZone).toBe('EST');
      expect(historyEntry?.rescheduledAt).toBeDefined();

      // Reschedule a second time
      await store.updateMeeting(meeting.id, {
        date: '2026-12-22',
        time: '01:00 PM',
        timeZone: 'PST',
        status: 'Rescheduled',
      });

      const twiceRescheduled = useRevRecoveryStore.getState().meetings.find((m) => m.id === meeting.id);
      expect(twiceRescheduled?.date).toBe('2026-12-22');
      expect(twiceRescheduled?.rescheduleHistory?.length).toBe(2);
      expect(twiceRescheduled?.rescheduleHistory?.[1].previousDate).toBe('2026-12-18');
      expect(twiceRescheduled?.rescheduleHistory?.[1].previousTime).toBe('03:00 PM');
    });

    it('supports deleting meetings with instant store update', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Alpha Logistics' });
      const client = await store.addClient({ companyId: company.id });

      const meeting = await store.addMeeting({
        relatedClientId: client.id,
        title: 'Meeting to be removed',
        date: '2026-12-20',
        time: '10:00',
        status: 'Scheduled',
      });

      expect(useRevRecoveryStore.getState().meetings.some((m) => m.id === meeting.id)).toBe(true);

      await store.deleteMeeting(meeting.id);
      expect(useRevRecoveryStore.getState().meetings.some((m) => m.id === meeting.id)).toBe(false);
    });
  });

  // =========================================================================
  // 3. SALES PIPELINE & DEAL TRACKING (DECOUPLED FROM MEETINGS)
  // =========================================================================
  describe('3. Sales Pipeline & Deal Tracking', () => {
    it('tracks Deals Won, Deals Lost, Deals in Progress, Total Revenue, and Potential Value', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Apex Capital Partners' });
      const client = await store.addClient({ companyId: company.id });

      // Deal 1: Won ($30,000)
      const dealWon = await store.addLead({
        clientId: client.id,
        prospectName: 'John Davis',
        companyName: 'Apex Capital Partners',
        title: 'Apex - Annual Enterprise Contract',
        value: 30000,
        dealStatus: 'Won',
        stage: 'Won',
        closingDate: '2026-11-20',
        assignedTo: 'Sanskar Anand',
      });

      // Deal 2: In Progress ($45,000)
      const dealInProgress = await store.addLead({
        clientId: client.id,
        prospectName: 'Sarah Connor',
        companyName: 'Cyberdyne Systems',
        title: 'Cyberdyne - Pilot Rollout',
        value: 45000,
        dealStatus: 'In Progress',
        stage: 'Proposal Sent',
        closingDate: '2026-12-15',
        assignedTo: 'Sarah Jenkins',
      });

      // Deal 3: Lost ($15,000)
      const dealLost = await store.addLead({
        clientId: client.id,
        prospectName: 'Miles Dyson',
        companyName: 'Skynet Research',
        title: 'Skynet - Expansion License',
        value: 15000,
        dealStatus: 'Lost',
        stage: 'Lost',
        closingDate: '2026-11-01',
        assignedTo: 'Sanskar Anand',
      });

      // Recalculate metrics
      const data = store.getClientPortalData(client.id);
      expect(data.metrics.dealsWon).toBe(1);
      expect(data.metrics.dealsLost).toBe(1);
      expect(data.metrics.dealsInProgress).toBe(1);
      expect(data.metrics.totalRevenueGenerated).toBe(30000);
      expect(data.metrics.potentialDealValue).toBe(45000);
    });

    it('STRICT REQUIREMENT: Does NOT count cancelled meetings as lost deals', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'BioGenix Labs' });
      const client = await store.addClient({ companyId: company.id });

      // Add a deal in progress ($50,000)
      await store.addLead({
        clientId: client.id,
        title: 'BioGenix Expansion Deal',
        value: 50000,
        dealStatus: 'In Progress',
        stage: 'Qualified',
      });

      // Check initial deal metrics
      let metrics = store.getClientPortalData(client.id).metrics;
      expect(metrics.dealsLost).toBe(0);
      expect(metrics.dealsInProgress).toBe(1);

      // Add 3 CANCELLED meetings for this client
      for (let i = 1; i <= 3; i++) {
        await store.addMeeting({
          relatedClientId: client.id,
          title: `Cancelled Discovery Session ${i}`,
          date: '2026-12-01',
          time: '14:00',
          status: 'Cancelled',
          outcome: 'Cancelled',
        });
      }

      // Re-query metrics: Cancelled meetings must NOT affect dealsLost!
      metrics = store.getClientPortalData(client.id).metrics;
      expect(metrics.meetingsCancelled).toBe(3);
      expect(metrics.dealsLost).toBe(0); // MUST REMAIN ZERO
      expect(metrics.dealsInProgress).toBe(1);
    });

    it('updates deal status to Won and automatically increases revenue generated', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Terraform Global' });
      const client = await store.addClient({ companyId: company.id });

      const deal = await store.addLead({
        clientId: client.id,
        title: 'Terraform - Platform Subscription',
        value: 24000,
        dealStatus: 'In Progress',
        stage: 'Proposal Sent',
      });

      let metrics = store.getClientPortalData(client.id).metrics;
      expect(metrics.dealsWon).toBe(0);
      expect(metrics.totalRevenueGenerated).toBe(0);
      expect(metrics.potentialDealValue).toBe(24000);

      // Close deal as Won
      await store.updateLead(deal.id, {
        dealStatus: 'Won',
        stage: 'Won',
        closingDate: '2026-11-21',
      });

      metrics = store.getClientPortalData(client.id).metrics;
      expect(metrics.dealsWon).toBe(1);
      expect(metrics.dealsInProgress).toBe(0);
      expect(metrics.totalRevenueGenerated).toBe(24000);
      expect(metrics.potentialDealValue).toBe(0);
    });
  });

  // =========================================================================
  // 4. MULTI-DEVICE CLOUD SYNC & ISOLATION (/api/client-portal/sync)
  // =========================================================================
  describe('4. Cloud Sync API & Multi-Tenant Data Isolation', () => {
    it('persists and fetches client-isolated meetings, deals, and activities via /api/client-portal/sync', async () => {
      const store = useRevRecoveryStore.getState();

      // Client A
      const compA = await store.addCompany({ name: 'Company Alpha' });
      const clientA = await store.addClient({ companyId: compA.id });

      // Client B
      const compB = await store.addCompany({ name: 'Company Beta' });
      const clientB = await store.addClient({ companyId: compB.id });

      // Save a meeting for Client A
      const meetingA = {
        id: `meeting-sync-a-${Date.now()}`,
        relatedClientId: clientA.id,
        prospectName: 'Samantha Ray',
        companyName: 'Company Alpha',
        date: '2026-12-15',
        time: '14:30',
        status: 'Scheduled',
        notes: 'Client A discovery notes.',
      };

      const postMeetRes = await syncPostHandler(
        new Request('http://localhost:3000/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveMeeting',
            clientId: clientA.id,
            client: clientA,
            company: compA,
            meeting: meetingA,
          }),
        }) as any
      );
      expect(postMeetRes.status).toBe(200);

      // Save a deal for Client A
      const dealA = {
        id: `deal-sync-a-${Date.now()}`,
        clientId: clientA.id,
        title: 'Alpha $50k Contract',
        value: 50000,
        dealStatus: 'Won',
        stage: 'Won',
      };

      const postDealRes = await syncPostHandler(
        new Request('http://localhost:3000/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveDeal',
            clientId: clientA.id,
            client: clientA,
            company: compA,
            deal: dealA,
          }),
        }) as any
      );
      expect(postDealRes.status).toBe(200);

      // Register Client B in cloud sync endpoint
      await syncPostHandler(
        new Request('http://localhost:3000/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveClient',
            clientId: clientB.id,
            client: clientB,
            company: compB,
          }),
        }) as any
      );

      // Query sync endpoint for Client A
      const getResA = await syncGetHandler(
        new Request(`http://localhost:3000/api/client-portal/sync?clientId=${clientA.id}`) as any
      );
      expect(getResA.status).toBe(200);
      const dataA = await getResA.json();
      expect(dataA.success).toBe(true);
      expect(dataA.meetings.some((m: any) => m.id === meetingA.id)).toBe(true);
      expect(dataA.leads.some((l: any) => l.id === dealA.id)).toBe(true);

      // Query sync endpoint for Client B: Strict Isolation! Client B must NOT see Client A records
      const getResB = await syncGetHandler(
        new Request(`http://localhost:3000/api/client-portal/sync?clientId=${clientB.id}`) as any
      );
      expect(getResB.status).toBe(200);
      const dataB = await getResB.json();
      expect(dataB.meetings.some((m: any) => m.id === meetingA.id)).toBe(false);
      expect(dataB.leads.some((l: any) => l.id === dealA.id)).toBe(false);

      // Delete the meeting via sync
      const deleteMeetRes = await syncPostHandler(
        new Request('http://localhost:3000/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'deleteMeeting',
            clientId: clientA.id,
            meetingId: meetingA.id,
          }),
        }) as any
      );
      expect(deleteMeetRes.status).toBe(200);

      // Verify deletion reflected in Client A
      const getAfterDelete = await syncGetHandler(
        new Request(`http://localhost:3000/api/client-portal/sync?clientId=${clientA.id}`) as any
      );
      const dataAfterDelete = await getAfterDelete.json();
      expect(dataAfterDelete.meetings.some((m: any) => m.id === meetingA.id)).toBe(false);
    });

    it('sanitizes internal notes when client representative accesses records', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Private Equity Corp' });
      const client = await store.addClient({
        companyId: company.id,
        contactEmail: 'partner@pecorp.com',
        portalAccessStatus: 'Active',
        operationalMetrics: {
          targetAccounts: 100,
          internalNotes: 'SECRET: Highly fee-sensitive customer. Internal strategy only.',
        },
      });

      // Register client in cloud sync registry
      await syncPostHandler(
        new Request('http://localhost:3000/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveClient',
            clientId: client.id,
            client,
            company,
          }),
        }) as any
      );

      // Internal admin session: internalNotes is visible
      const adminData = store.getClientPortalData(client.id);
      expect(adminData.client?.operationalMetrics?.internalNotes).toContain('SECRET');

      // Sync endpoint queried for client portal: internalNotes must be sanitized
      const syncRes = await syncGetHandler(
        new Request(`http://localhost:3000/api/client-portal/sync?clientId=${client.id}&email=partner@pecorp.com`) as any
      );
      const portalPayload = await syncRes.json();
      expect(portalPayload.client.operationalMetrics?.internalNotes).toBeUndefined();
    });

    it('supports full manual management (add, edit, delete) of outreach activity records with dynamic recalculation', async () => {
      const store = useRevRecoveryStore.getState();

      const company = await store.addCompany({ name: 'Dynamic Velocity Ltd' });
      const client = await store.addClient({ companyId: company.id });

      // Step 1: Add a connection request sent
      const act1 = await store.logActivity({
        companyId: company.id,
        clientId: client.id,
        title: 'Connection invite to VP',
        type: 'connection_request_sent',
        recordedBy: 'Sanskar Anand',
        prospectName: 'Alice VP',
        companyName: 'Dynamic Velocity Ltd',
      });

      let portalData = useRevRecoveryStore.getState().getClientPortalData(client.id);
      expect(portalData.metrics.connectionRequestsSent).toBe(1);
      expect(portalData.metrics.connectionRequestsAccepted).toBe(0);
      expect(portalData.metrics.acceptanceRate).toBe(0);

      // Step 2: Edit the activity to connection_request_accepted
      await store.updateActivity(act1.id, {
        type: 'connection_request_accepted',
        title: 'Connection accepted by Alice VP',
      });

      portalData = useRevRecoveryStore.getState().getClientPortalData(client.id);
      expect(portalData.metrics.connectionRequestsSent).toBe(1);
      expect(portalData.metrics.connectionRequestsAccepted).toBe(1);
      expect(portalData.metrics.acceptanceRate).toBe(100);

      // Step 3: Add message sent and positive reply
      await store.logActivity({
        companyId: company.id,
        clientId: client.id,
        title: 'Outbound pitch sequence',
        type: 'message_sent',
        recordedBy: 'Sanskar Anand',
      });

      const replyAct = await store.logActivity({
        companyId: company.id,
        clientId: client.id,
        title: 'Positive interest in demo',
        type: 'positive_reply',
        recordedBy: 'Sanskar Anand',
      });

      portalData = useRevRecoveryStore.getState().getClientPortalData(client.id);
      expect(portalData.metrics.messagesSent).toBe(1);
      expect(portalData.metrics.repliesReceived).toBe(1);
      expect(portalData.metrics.positiveReplies).toBe(1);
      expect(portalData.metrics.replyRate).toBe(100);
      expect(portalData.metrics.positiveReplyRate).toBe(100);

      // Step 4: Delete the positive reply activity
      await store.deleteActivity(replyAct.id);

      portalData = useRevRecoveryStore.getState().getClientPortalData(client.id);
      expect(portalData.metrics.positiveReplies).toBe(0);
      expect(portalData.metrics.repliesReceived).toBe(0);
      expect(portalData.metrics.positiveReplyRate).toBe(0);
    });
  });
});
