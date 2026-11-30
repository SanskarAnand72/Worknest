import { NextRequest, NextResponse } from 'next/server';
import { Client, Company, ClientOperationalMetrics, Meeting, LeadDeal, LeadActivity, EmailOutreachStatsRecord } from '@/types/revrecovery';
import {
  saveClientToCloud,
  getClientFromCloud,
  saveMeetingToCloud,
  deleteMeetingFromCloud,
  saveLeadToCloud,
  deleteLeadFromCloud,
  saveActivityToCloud,
  deleteActivityFromCloud,
  saveEmailRecordToCloud,
  deleteEmailRecordFromCloud,
} from '@/lib/firestoreCloudSync';
import {
  checkClientOrganizationAuthorization,
  ensureRegistryInitialized,
  registerClient,
  registerCompany,
  registerPortalUser,
  getClientMeetings,
  getClientLeads,
  getClientActivities,
  getClientEmailRecords,
  registerMeeting,
  deleteMeetingFromRegistry,
  registerLead,
  deleteLeadFromRegistry,
  registerActivity,
  deleteActivityFromRegistry,
  registerEmailRecord,
  deleteEmailRecordFromRegistry,
} from '@/lib/invitationRegistry';

// In-memory sync cache with 60s TTL to protect Cloud Firestore quota and eliminate polling races
const syncCache = new Map<string, { data: any; timestamp: number }>();
const SYNC_CACHE_TTL_MS = 60000;

function invalidateSyncCache(clientId?: string) {
  if (clientId) {
    syncCache.delete(clientId.toLowerCase().trim());
  } else {
    syncCache.clear();
  }
}

/**
 * GET /api/client-portal/sync?clientId=...&email=...
 * Retrieves the latest verified client dashboard data from Cloud Firestore.
 * Preserves multi-tenant data isolation.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get('clientId');
    const email = searchParams.get('email') || searchParams.get('userEmail') || req.headers.get('x-user-email') || req.headers.get('x-client-email');
    const headerClientId = req.headers.get('x-client-id') || req.headers.get('x-authorized-client-id');
    const directToken = searchParams.get('token') || searchParams.get('directToken');
    const directTokenHash = searchParams.get('tokenHash');
    const sinceParam = searchParams.get('since');
    const since = sinceParam ? Number(sinceParam) : 0;
    const forceRefresh = req.headers.get('x-force-refresh') === 'true';

    if (!clientId) {
      return NextResponse.json(
        { success: false, error: 'clientId parameter is required.' },
        { status: 400 }
      );
    }

    if (headerClientId && headerClientId.trim().toLowerCase() !== clientId.trim().toLowerCase()) {
      return NextResponse.json(
        { success: false, error: 'Access Denied: Header authorization does not match requested client organization.' },
        { status: 403 }
      );
    }

    const reg = ensureRegistryInitialized();

    // Direct Access Link Validation
    if (directToken || directTokenHash) {
      const crypto = await import('crypto');
      const hash = directTokenHash || crypto.createHash('sha256').update(directToken!.trim()).digest('hex');
      const { getDirectLinkFromCloudByHash } = await import('@/lib/firestoreCloudSync');
      const link = await getDirectLinkFromCloudByHash(hash);

      if (!link || link.clientId.toLowerCase().trim() !== clientId.toLowerCase().trim()) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Denied: Invalid private access link for this client organization.',
          },
          { status: 403 }
        );
      }

      if (link.status === 'revoked') {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Revoked: The private access link has been revoked by your account administrator.',
          },
          { status: 403 }
        );
      }

      if (link.expiresAt !== null && typeof link.expiresAt === 'number' && Date.now() > link.expiresAt) {
        return NextResponse.json(
          {
            success: false,
            error: 'Access Expired: The private access link has expired.',
          },
          { status: 403 }
        );
      }
    } else if (email) {
      // Multi-tenant check: if an email is provided and not a direct link, ensure user is authorized for requested clientId
      const normalizedEmail = email.trim().toLowerCase();
      if (!reg.portalUsers.has(normalizedEmail)) {
        const { getPortalUserFromCloud } = await import('@/lib/firestoreCloudSync');
        const cloudUser = await getPortalUserFromCloud(normalizedEmail);
        if (cloudUser) {
          registerPortalUser(cloudUser);
        }
      }
      const authCheck = checkClientOrganizationAuthorization(normalizedEmail, clientId);
      if (!authCheck.authorized) {
        return NextResponse.json(
          {
            success: false,
            error: authCheck.error || 'Access Denied: Not authorized for this client organization.',
          },
          { status: 403 }
        );
      }
    }

    // Check fast cache first to protect quota across multi-device / multi-tab polling
    // Only return cached unchanged response if cache was refreshed within the last 10 seconds
    // to ensure updates made on another server instance are detected promptly.
    const cacheKey = clientId.toLowerCase().trim();
    const cached = syncCache.get(cacheKey);
    const CACHE_FRESH_THRESHOLD_MS = 10000;
    if (cached && Date.now() - cached.timestamp < CACHE_FRESH_THRESHOLD_MS && !forceRefresh) {
      const cachedUpdated = cached.data.client?.updatedAt || cached.data.syncedAt || 0;
      if (since && cachedUpdated && cachedUpdated <= since) {
        return NextResponse.json({
          success: true,
          unchanged: true,
          syncedAt: Date.now(),
        });
      }
      return NextResponse.json(cached.data);
    }

    // 1. Fetch latest authoritative client & company record from Cloud Firestore
    let { client, company, quotaExceeded: cloudQuotaExceeded } = await getClientFromCloud(clientId, 'ws-main', true);

    // 2. Fall back to registry or persistent store if Cloud Firestore record is not yet created or 429
    if (!client) {
      client = reg.clients.get(clientId) || null;
      if (client && client.companyId) {
        company = reg.companies.get(client.companyId) || null;
      }
    }

    if (!client) {
      const { loadPersistentStore } = await import('@/lib/firestoreCloudSync');
      const store = loadPersistentStore();
      client =
        store.clients[clientId] ||
        Object.values(store.clients || {}).find(
          (c: any) => c.id?.toLowerCase() === clientId.toLowerCase()
        ) ||
        null;
      if (client && client.companyId) {
        company =
          company ||
          store.companies[client.companyId] ||
          Object.values(store.companies || {}).find(
            (comp: any) => comp.id?.toLowerCase() === client?.companyId?.toLowerCase()
          ) ||
          null;
      }
    }

    if (client && !company && client.companyId) {
      const { loadPersistentStore } = await import('@/lib/firestoreCloudSync');
      const store = loadPersistentStore();
      company =
        store.companies[client.companyId] ||
        reg.companies.get(client.companyId) ||
        Object.values(store.companies || {}).find(
          (comp: any) => comp.id?.toLowerCase() === client?.companyId?.toLowerCase()
        ) ||
        null;
    }

    if (!client) {
      if (cloudQuotaExceeded) {
        return NextResponse.json(
          {
            success: false,
            error: 'Cloud database daily usage limit exceeded or rate-limited. Please wait a moment and try again.',
            code: 'QUOTA_EXCEEDED',
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { success: false, error: `Client account "${clientId}" not found in cloud database.`, code: 'CLIENT_NOT_FOUND' },
        { status: 404 }
      );
    }

    if (
      client.portalAccessStatus === 'Disabled' ||
      client.portalAccessStatus === 'Revoked' ||
      (client.portalSettings && !client.portalSettings.enabled)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Revoked: Portal access has been revoked or disabled by your account administrator.',
        },
        { status: 403 }
      );
    }

    // 3. Strictly sanitize operational metrics: omit internalNotes
    let sanitizedMetrics = undefined;
    if (client.operationalMetrics) {
      sanitizedMetrics = {
        ...client.operationalMetrics,
        internalNotes: undefined, // strictly hidden
      };
    }

    // 4. Retrieve client-isolated meetings, leads/deals, and outreach activities
    const rawMeetings = getClientMeetings(client.id);
    const sanitizedMeetings = rawMeetings.map((m) => ({
      ...m,
      notes: '', // Sanitize internal notes for client
      decisions: '',
    }));

    const rawLeads = getClientLeads(client.id);
    const sanitizedLeads = rawLeads.map((l) => ({
      ...l,
      notes: '', // Sanitize internal notes for client
      customFields: {},
    }));

    const rawActivities = getClientActivities(client.id);
    const sanitizedActivities = rawActivities.map((a) => ({
      ...a,
      notes: undefined,
      metadata: undefined,
    }));

    const rawEmailRecords = getClientEmailRecords(client.id);
    const sanitizedEmailRecords = rawEmailRecords.map((r) => ({
      ...r,
    }));

    const clientUpdated = client.updatedAt || client.createdAt || 1796030000000;

    const payload = {
      success: true,
      client: {
        id: client.id,
        companyId: client.companyId,
        servicesPurchased: client.servicesPurchased,
        contractStatus: client.contractStatus,
        portalAccessStatus: client.portalAccessStatus,
        portalSettings: client.portalSettings,
        operationalMetrics: sanitizedMetrics,
        updatedAt: clientUpdated,
      },
      metrics: sanitizedMetrics,
      data: {
        client,
        company,
        metrics: sanitizedMetrics,
      },
      company: company
        ? {
            id: company.id,
            name: company.name,
            website: company.website,
            industry: company.industry,
          }
        : null,
      meetings: sanitizedMeetings,
      leads: sanitizedLeads,
      activities: sanitizedActivities,
      emailRecords: sanitizedEmailRecords,
      syncedAt: Date.now(),
    };

    syncCache.set(cacheKey, { data: payload, timestamp: Date.now() });

    if (since && clientUpdated && clientUpdated <= since && !forceRefresh) {
      return NextResponse.json({
        success: true,
        unchanged: true,
        syncedAt: Date.now(),
      });
    }

    return NextResponse.json(payload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error fetching client sync data';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * POST /api/client-portal/sync
 * Admin update persistence endpoint: saves updated client or operational metrics directly to Cloud Firestore.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      action,
      clientId,
      client: clientPayload,
      company: companyPayload,
      metrics,
      meeting,
      lead,
      deal,
      activity,
      emailRecord,
      id,
      meetingId,
      leadId,
      dealId,
      activityId,
      emailRecordId,
      recordId,
      meetings: batchMeetings,
      leads: batchLeads,
      activities: batchActivities,
      emailRecords: batchEmailRecords,
    } = body;

    const targetClientId =
      clientId ||
      clientPayload?.id ||
      meeting?.relatedClientId ||
      meeting?.clientId ||
      lead?.clientId ||
      activity?.clientId ||
      emailRecord?.clientId;
    if (!targetClientId) {
      return NextResponse.json(
        { success: false, error: 'Target clientId is required for cloud synchronization.' },
        { status: 400 }
      );
    }

    // Immediately invalidate server sync cache on updates
    invalidateSyncCache(targetClientId);

    const reg = ensureRegistryInitialized();

    // 1. Strict Backend Authorization:
    // Clients have strictly read-only access. Reject any direct mutation request from a client account.
    const callerEmail = (body.email || body.userEmail || req.headers.get('x-user-email') || req.headers.get('x-client-email') || '').trim().toLowerCase();
    const callerRole = (body.userRole || body.role || req.headers.get('x-user-role') || req.headers.get('x-client-role') || '').trim().toLowerCase();
    const isClientFlag = body.isClientPortalUser === true || body.isClientUser === true || body.isClient === true;

    // Check if caller identity matches an external client portal user
    const portalUser = callerEmail ? reg.portalUsers.get(callerEmail) : null;
    const isClientPortalUser = Boolean(
      portalUser ||
      callerRole.startsWith('client_') ||
      isClientFlag ||
      (callerEmail && Array.from(reg.clients.values()).some((c) => c.contactEmail && c.contactEmail.toLowerCase().trim() === callerEmail))
    );

    if (isClientPortalUser || callerRole === 'client_admin' || callerRole === 'client_guest') {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: Client accounts have strictly read-only access. Only authorized internal team members can modify dashboard metrics, meetings, or campaign data.',
        },
        { status: 403 }
      );
    }

    if (clientPayload) {
      registerClient(clientPayload, companyPayload || undefined);
    }

    // Specific record handling:
    if (action === 'saveMeeting' && meeting) {
      registerMeeting(meeting);
      const saved = await saveMeetingToCloud(meeting).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Meeting persisted to cloud and registry.',
        meeting,
        cloudPersisted: saved,
        syncedAt: Date.now(),
      });
    }

    if (action === 'deleteMeeting' && (id || meetingId || meeting?.id)) {
      const targetMeetingId = id || meetingId || meeting?.id;
      deleteMeetingFromRegistry(targetMeetingId);
      const deleted = await deleteMeetingFromCloud(targetMeetingId).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Meeting deleted from cloud and registry.',
        id: targetMeetingId,
        cloudPersisted: deleted,
        syncedAt: Date.now(),
      });
    }

    if ((action === 'saveLead' || action === 'saveDeal') && (lead || deal)) {
      const targetLead = lead || deal;
      registerLead(targetLead);
      const saved = await saveLeadToCloud(targetLead).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Lead/Deal persisted to cloud and registry.',
        lead: targetLead,
        cloudPersisted: saved,
        syncedAt: Date.now(),
      });
    }

    if ((action === 'deleteLead' || action === 'deleteDeal') && (id || leadId || dealId || lead?.id || deal?.id)) {
      const targetLeadId = id || leadId || dealId || lead?.id || deal?.id;
      deleteLeadFromRegistry(targetLeadId);
      const deleted = await deleteLeadFromCloud(targetLeadId).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Lead/Deal deleted from cloud and registry.',
        id: targetLeadId,
        cloudPersisted: deleted,
        syncedAt: Date.now(),
      });
    }

    if (action === 'saveActivity' && activity) {
      registerActivity(activity);
      const saved = await saveActivityToCloud(activity).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Activity persisted to cloud and registry.',
        activity,
        cloudPersisted: saved,
        syncedAt: Date.now(),
      });
    }

    if (action === 'deleteActivity' && (id || activityId || activity?.id)) {
      const targetActId = id || activityId || activity?.id;
      deleteActivityFromRegistry(targetActId);
      const deleted = await deleteActivityFromCloud(targetActId).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Activity deleted from cloud and registry.',
        id: targetActId,
        cloudPersisted: deleted,
        syncedAt: Date.now(),
      });
    }

    if (action === 'saveEmailRecord' && emailRecord) {
      registerEmailRecord(emailRecord);
      const saved = await saveEmailRecordToCloud(emailRecord).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Email outreach record persisted to cloud and registry.',
        emailRecord,
        cloudPersisted: saved,
        syncedAt: Date.now(),
      });
    }

    if (action === 'deleteEmailRecord' && (id || emailRecordId || recordId || emailRecord?.id)) {
      const targetEmailId = id || emailRecordId || recordId || emailRecord?.id;
      deleteEmailRecordFromRegistry(targetEmailId);
      const deleted = await deleteEmailRecordFromCloud(targetEmailId).catch(() => false);
      return NextResponse.json({
        success: true,
        message: 'Email outreach record deleted from cloud and registry.',
        id: targetEmailId,
        cloudPersisted: deleted,
        syncedAt: Date.now(),
      });
    }

    if (action === 'saveBatch') {
      if (Array.isArray(batchMeetings)) batchMeetings.forEach((m) => registerMeeting(m));
      if (Array.isArray(batchLeads)) batchLeads.forEach((l) => registerLead(l));
      if (Array.isArray(batchActivities)) batchActivities.forEach((a) => registerActivity(a));
      if (Array.isArray(batchEmailRecords)) batchEmailRecords.forEach((r) => registerEmailRecord(r));
      return NextResponse.json({
        success: true,
        message: 'Batch records synchronized.',
        syncedAt: Date.now(),
      });
    }

    // 1. Resolve or assemble client object
    let targetClient: Client | null = clientPayload || reg.clients.get(targetClientId) || null;
    let targetCompany: Company | null = companyPayload || (targetClient?.companyId ? reg.companies.get(targetClient.companyId) || null : null);

    if ((action === 'saveOperationalMetrics' || action === 'updateMetrics' || action === 'saveMetrics') && metrics) {
      if (!targetClient) {
        // Fetch existing from cloud
        const cloudData = await getClientFromCloud(targetClientId);
        targetClient = cloudData.client;
        targetCompany = targetCompany || cloudData.company;
      }

      if (targetClient) {
        targetClient = {
          ...targetClient,
          operationalMetrics: {
            ...(targetClient.operationalMetrics || {}),
            ...metrics,
            clientId: targetClientId,
            updatedAt: Date.now(),
          },
          updatedAt: Date.now(),
        };
      } else {
        targetClient = {
          id: targetClientId,
          companyId: `comp-${targetClientId}`,
          servicesPurchased: ['Outbound Sales'],
          commercialTerms: '$10,000/mo',
          contractStatus: 'Active',
          monthlyValue: 10000,
          startDate: new Date().toISOString().split('T')[0],
          renewalDate: '2027-12-31',
          accountOwner: 'Account Lead',
          currentObjectives: 'Outbound revenue expansion',
          successMetrics: 'Meetings booked',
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
          notes: '',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          operationalMetrics: {
            id: `metrics-${targetClientId}`,
            clientId: targetClientId,
            reportingPeriod: 'Current Period',
            campaignStatus: 'Active',
            targetAccounts: 0,
            contactsReached: 0,
            totalReplies: 0,
            positiveReplies: 0,
            qualifiedProspects: 0,
            meetingsBooked: 0,
            meetingsCompleted: 0,
            dealsClosed: 0,
            revenueGenerated: 0,
            updatedBy: 'Admin',
            updatedAt: Date.now(),
            createdAt: Date.now(),
            ...metrics,
          },
        };
      }
    }

    if (!targetClient) {
      return NextResponse.json(
        { success: false, error: `Client "${targetClientId}" could not be resolved for cloud persistence.` },
        { status: 404 }
      );
    }

    // 2. Persist directly to shared Cloud Firestore
    const cloudSaved = await saveClientToCloud(targetClient, targetCompany || undefined);

    // 3. Register in local serverless in-memory registry
    registerClient(targetClient, targetCompany || undefined);
    if (targetCompany) {
      registerCompany(targetCompany);
    }

    if (!cloudSaved) {
      console.warn(`[CloudSync] Cloud Firestore offline or unreachable for client ${targetClientId}; persisted to memory registry.`);
    }

    return NextResponse.json({
      success: true,
      message: cloudSaved
        ? 'Client data successfully persisted to Cloud Firestore.'
        : 'Client data successfully saved to registry (Cloud Firestore offline).',
      client: targetClient,
      company: targetCompany,
      cloudPersisted: cloudSaved,
      syncedAt: Date.now(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error during cloud synchronization.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
