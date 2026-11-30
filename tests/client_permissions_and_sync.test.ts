import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/client-portal/sync/route';
import {
  ensureRegistryInitialized,
  registerClient,
  registerCompany,
  registerPortalUser,
} from '@/lib/invitationRegistry';
import { Client, Company, Meeting, ClientOperationalMetrics } from '@/types/revrecovery';

describe('RevRecovery OS - Client Dashboard Editing Permissions & Real-Time Sync Suite', () => {
  const adminClientId = 'client-alpha-corp';
  const adminCompanyId = 'comp-alpha-corp';

  const mockCompany: Company = {
    id: adminCompanyId,
    name: 'Alpha Corporation',
    website: 'https://alphacorp.io',
    linkedinUrl: 'https://linkedin.com/company/alphacorp',
    industry: 'Enterprise Software',
    country: 'United States',
    city: 'San Francisco',
    size: '51-200',
    type: 'Client',
    servicesOffered: 'Cloud Data Platforms',
    icpCriteria: 'B2B Tech',
    icpMatchStatus: 'matched',
    researchSource: 'Internal Admin',
    verificationStatus: 'Verified',
    assignedResearcher: 'Account Lead',
    notes: 'Key enterprise account',
    createdAt: Date.now() - 30 * 86400000,
    updatedAt: Date.now(),
  };

  const mockClient: Client = {
    id: adminClientId,
    companyId: adminCompanyId,
    servicesPurchased: ['Outbound Sales Pipeline', 'Executive Meeting Booking'],
    commercialTerms: '$12,500/mo',
    contractStatus: 'Active',
    monthlyValue: 12500,
    startDate: '2026-01-01',
    renewalDate: '2027-01-01',
    accountOwner: 'Sanskar Anand',
    currentObjectives: 'Scale VP Engineering outreach and closed enterprise contracts',
    successMetrics: 'Meetings booked, qualified prospects',
    onboardingChecklist: [],
    discoveryQuestionnaire: {
      targetMarket: 'US B2B SaaS',
      idealCustomerProfile: 'VP Engineering, CTO',
      targetGeographies: 'North America',
      dealSizeAverage: '$50,000',
      currentSalesProcess: 'Inbound referral',
      monthlyMeetingGoal: '20',
      monthlyBudget: '$15,000',
      constraintsAndRequirements: 'SOC2 compliant prospects',
    },
    contactEmail: 'david.alpha@alphacorp.io',
    notes: 'Internal Account Notes: High priority Q4 campaign',
    createdAt: Date.now() - 30 * 86400000,
    updatedAt: Date.now(),
    operationalMetrics: {
      id: `metrics-${adminClientId}`,
      clientId: adminClientId,
      reportingPeriod: 'November 2026',
      campaignStatus: 'Active',
      historicalDate: '2026-11-28',
      targetAccounts: 500,
      contactsReached: 420,
      totalReplies: 78,
      positiveReplies: 32,
      qualifiedProspects: 24,
      meetingsBooked: 14,
      meetingsCompleted: 10,
      meetingsUpcoming: 3,
      meetingsCancelled: 1,
      meetingsRescheduled: 2,
      meetingNoShows: 0,
      dealsClosed: 4,
      dealsLost: 2,
      dealsInProgress: 6,
      revenueGenerated: 200000,
      // Dedicated LinkedIn metrics (8)
      linkedinConnectionRequestsSent: 350,
      linkedinConnectionRequestsAccepted: 175,
      linkedinProspectsMessaged: 220,
      linkedinFollowUpsSent: 110,
      linkedinRepliesReceived: 45,
      linkedinPositiveReplies: 20,
      linkedinInterestedProspects: 16,
      linkedinMeetingsBooked: 9,
      // Dedicated Email metrics (8)
      emailProspectsContacted: 200,
      emailSent: 600,
      emailFollowUpsSent: 400,
      emailRepliesReceived: 33,
      emailPositiveReplies: 12,
      emailInterestedProspects: 8,
      emailBounced: 6,
      emailMeetingsBooked: 5,
      internalNotes: 'Confidential: Internal strategy targeting enterprise accounts',
      updatedBy: 'RevRecovery Account Team',
      updatedAt: Date.now() - 3600000,
      createdAt: Date.now() - 30 * 86400000,
    },
  };

  beforeEach(() => {
    ensureRegistryInitialized();
    registerCompany(mockCompany);
    registerClient(mockClient, mockCompany);
  });

  // =========================================================================
  // 1. Internal Admin Panel Capabilities
  // =========================================================================
  it('1. Internal admin can update LinkedIn & Email outreach, meetings, and sales outcomes via backend sync', async () => {
    const updatedMetrics: Partial<ClientOperationalMetrics> = {
      campaignStatus: 'Active',
      reportingPeriod: 'Q4 2026 Final',
      historicalDate: '2026-11-30',
      linkedinConnectionRequestsSent: 420,
      linkedinConnectionRequestsAccepted: 210,
      linkedinProspectsMessaged: 280,
      linkedinFollowUpsSent: 150,
      linkedinRepliesReceived: 62,
      linkedinPositiveReplies: 28,
      linkedinInterestedProspects: 22,
      linkedinMeetingsBooked: 12,
      emailProspectsContacted: 260,
      emailSent: 780,
      emailFollowUpsSent: 520,
      emailRepliesReceived: 42,
      emailPositiveReplies: 16,
      emailInterestedProspects: 11,
      emailBounced: 8,
      emailMeetingsBooked: 7,
      meetingsUpcoming: 5,
      meetingsCancelled: 2,
      meetingsRescheduled: 3,
      meetingNoShows: 1,
      dealsClosed: 6,
      dealsLost: 3,
      dealsInProgress: 8,
      updatedBy: 'Admin: Sanskar Anand',
    };

    const updateReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'admin',
      },
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: adminClientId,
        client: mockClient,
        company: mockCompany,
        metrics: updatedMetrics,
      }),
    });

    const updateRes = await POST(updateReq);
    expect(updateRes.status).toBe(200);
    const updateData = await updateRes.json();
    expect(updateData.success).toBe(true);
    expect(updateData.client.operationalMetrics.linkedinConnectionRequestsSent).toBe(420);
    expect(updateData.client.operationalMetrics.emailSent).toBe(780);
    expect(updateData.client.operationalMetrics.dealsClosed).toBe(6);

    // Also verify admin can add meetings
    const newMeeting: Meeting = {
      id: 'meet-enterprise-closing',
      title: 'Enterprise Discovery: VP Infra (Alpha Corp)',
      type: 'Sales Discovery',
      date: '2026-12-05',
      time: '15:30',
      durationMinutes: 45,
      attendees: ['Sanskar Anand', 'David Alpha'],
      relatedClientId: adminClientId,
      relatedCompanyId: adminCompanyId,
      agenda: 'Platform evaluation',
      notes: '',
      decisions: '',
      actionItems: [],
      outcome: 'Scheduled',
      status: 'Scheduled',
      prospectName: 'Sarah Jenkins',
      companyName: 'Alpha Corporation',
      emailOrLinkedIn: 'sarah.jenkins@prospect.com',
      timeZone: 'EST',
      meetingLink: 'https://meet.google.com/alpha-meet',
      assignedTeamMember: 'Sanskar Anand',
      rescheduleHistory: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const addMeetReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'admin',
      },
      body: JSON.stringify({
        action: 'saveMeeting',
        clientId: adminClientId,
        meeting: newMeeting,
      }),
    });

    const addMeetRes = await POST(addMeetReq);
    expect(addMeetRes.status).toBe(200);
    const addMeetData = await addMeetRes.json();
    expect(addMeetData.success).toBe(true);
    expect(addMeetData.meeting.id).toBe('meet-enterprise-closing');
  });

  // =========================================================================
  // 2. Strict Backend Authorization: Reject Client Mutations (403 Forbidden)
  // =========================================================================
  it('2. Backend POST rejects mutation requests from client accounts with 403 Forbidden', async () => {
    // Register client user in invitation registry
    const clientUserEmail = 'david.alpha@alphacorp.io';
    registerPortalUser({
      id: 'user-alpha-client',
      email: clientUserEmail,
      name: 'David Alpha',
      clientId: adminClientId,
      clientName: 'Alpha Corporation',
      role: 'client_admin',
      invitedBy: 'Admin',
      invitedAt: Date.now() - 86400000,
      createdAt: Date.now() - 86400000,
      status: 'active',
      portalPasswordHash: 'hashed_password_123',
    });

    // Case A: Client passes userRole: 'client_admin'
    const clientAttemptReqA = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: adminClientId,
        email: clientUserEmail,
        userRole: 'client_admin',
        metrics: { totalReplies: 999 },
      }),
    });

    const resA = await POST(clientAttemptReqA);
    expect(resA.status).toBe(403);
    const dataA = await resA.json();
    expect(dataA.success).toBe(false);
    expect(dataA.error).toContain('Access Denied: Client accounts have strictly read-only access');

    // Case B: Client attempts mutation with isClientUser: true
    const clientAttemptReqB = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'saveMeeting',
        clientId: adminClientId,
        isClientUser: true,
        meeting: { id: 'unauthorized-meet' },
      }),
    });

    const resB = await POST(clientAttemptReqB);
    expect(resB.status).toBe(403);
    const dataB = await resB.json();
    expect(dataB.success).toBe(false);
    expect(dataB.error).toContain('strictly read-only access');

    // Case C: Client attempts mutation via x-client-role header
    const clientAttemptReqC = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-role': 'client_guest',
      },
      body: JSON.stringify({
        action: 'deleteMeeting',
        clientId: adminClientId,
        id: 'meet-to-delete',
      }),
    });

    const resC = await POST(clientAttemptReqC);
    expect(resC.status).toBe(403);
    const dataC = await resC.json();
    expect(dataC.success).toBe(false);
  });

  // =========================================================================
  // 3. Multi-Tenant Cross-Client Isolation (403 Forbidden on Unauthorized Org)
  // =========================================================================
  it('3. GET /api/client-portal/sync prevents cross-tenant access when a client queries another organization', async () => {
    // Client Org Beta
    const betaClientId = 'client-beta-health';
    const betaCompanyId = 'comp-beta-health';
    registerCompany({
      id: betaCompanyId,
      name: 'Beta Health AI',
      website: 'https://betahealth.ai',
      linkedinUrl: 'https://linkedin.com/company/betahealth',
      industry: 'Healthcare Tech',
      country: 'United States',
      city: 'Boston',
      size: '51-200',
      type: 'Client',
      servicesOffered: 'Diagnostics AI',
      icpCriteria: '',
      icpMatchStatus: 'matched',
      researchSource: 'Sales',
      verificationStatus: 'Verified',
      assignedResearcher: 'Researcher',
      notes: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    registerClient(
      {
        id: betaClientId,
        companyId: betaCompanyId,
        servicesPurchased: ['Outbound'],
        commercialTerms: '$8000/mo',
        contractStatus: 'Active',
        monthlyValue: 8000,
        startDate: '2026-02-01',
        renewalDate: '2027-02-01',
        accountOwner: 'Owner',
        currentObjectives: 'Health tech leads',
        successMetrics: 'Meetings',
        onboardingChecklist: [],
        discoveryQuestionnaire: {} as any,
        contactEmail: 'contact@betahealth.ai',
        notes: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      undefined
    );

    registerPortalUser({
      id: 'user-beta-lead',
      email: 'dr.smith@betahealth.ai',
      name: 'Dr. Smith',
      clientId: betaClientId,
      clientName: 'Beta Health AI',
      role: 'client_admin',
      invitedBy: 'Admin',
      invitedAt: Date.now() - 50000,
      createdAt: Date.now() - 50000,
      status: 'active',
      portalPasswordHash: 'hash_beta',
    });

    // Dr. Smith (Beta Health) attempts to query Alpha Corporation's dashboard
    const crossReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${adminClientId}&email=dr.smith@betahealth.ai`
    );

    const crossRes = await GET(crossReq);
    expect(crossRes.status).toBe(403);
    const crossData = await crossRes.json();
    expect(crossData.success).toBe(false);
    expect(crossData.error).toMatch(/not authorized|Access Denied/i);
  });

  // =========================================================================
  // 4. Real-Time Synchronization Without Requiring Re-login
  // =========================================================================
  it('4. Real-time sync reflects admin updates on client dashboard across sessions without re-login', async () => {
    // 1. Admin updates metrics in shared cloud database
    const newMetrics: Partial<ClientOperationalMetrics> = {
      totalReplies: 115,
      positiveReplies: 48,
      meetingsBooked: 22,
      meetingsCompleted: 18,
      dealsClosed: 7,
      linkedinMeetingsBooked: 14,
      emailMeetingsBooked: 8,
      updatedAt: Date.now(),
    };

    const updateReq = new NextRequest('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'admin',
      },
      body: JSON.stringify({
        action: 'saveOperationalMetrics',
        clientId: adminClientId,
        metrics: newMetrics,
      }),
    });
    const updateRes = await POST(updateReq);
    expect(updateRes.status).toBe(200);

    // 2. Client on another device/tab queries sync endpoint with their authorized email
    const clientSyncReq = new NextRequest(
      `http://localhost:3000/api/client-portal/sync?clientId=${adminClientId}&email=david.alpha@alphacorp.io`
    );
    const clientSyncRes = await GET(clientSyncReq);
    expect(clientSyncRes.status).toBe(200);
    const clientSyncData = await clientSyncRes.json();

    expect(clientSyncData.success).toBe(true);
    expect(clientSyncData.metrics.meetingsBooked).toBe(22);
    expect(clientSyncData.metrics.meetingsCompleted).toBe(18);
    expect(clientSyncData.metrics.dealsClosed).toBe(7);
    expect(clientSyncData.metrics.linkedinMeetingsBooked).toBe(14);
    expect(clientSyncData.metrics.emailMeetingsBooked).toBe(8);

    // Confidential notes must be sanitized and hidden from client
    expect(clientSyncData.metrics.internalNotes).toBeUndefined();
    expect(clientSyncData.client.operationalMetrics.internalNotes).toBeUndefined();
  });

  // =========================================================================
  // 5. Last Updated Date and Time Display
  // =========================================================================
  it('5. Last updated timestamp formats both date and time accurately', () => {
    const fixedTimestamp = new Date('2026-11-30T14:45:00Z').getTime();
    const formatted = new Date(fixedTimestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    // Should include month, day, year, and 12-hour time with AM/PM
    expect(formatted).toMatch(/Nov 30, 2026/);
    expect(formatted).toMatch(/(AM|PM)/);
  });
});
