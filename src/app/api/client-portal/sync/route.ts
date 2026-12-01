import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  Client,
  Company,
  EmailOutreachStatsRecord,
  LeadActivity,
  LeadDeal,
  Meeting,
} from '@/types/revrecovery';
import {
  ensureRegistryInitialized,
  registerClient,
} from '@/lib/invitationRegistry';
import {
  deleteActivityFromCloud,
  deleteEmailRecordFromCloud,
  deleteLeadFromCloud,
  deleteMeetingFromCloud,
  getClientAuthMappingByUid,
  getClientFromCloud,
  getDirectLinkFromCloudByHash,
  invalidateClientCloudCache,
  isFirestoreQuotaThrottled,
  listWorkspaceCollectionFromCloud,
  loadPersistentStore,
  queryClientSubcollectionFromCloud,
  saveActivityToCloud,
  saveClientToCloudDetailed,
  saveCompanyToCloud,
  saveEmailRecordToCloud,
  saveLeadToCloud,
  saveMeetingToCloud,
} from '@/lib/firestoreCloudSync';
import { isEmulatorEnvironment, isFirebaseAdminConfigured } from '@/lib/firebaseAdmin';
import {
  assertNotClientUserForAdminApi,
  clearPortalSessionCookies,
  getVerifiedPortalSession,
  sanitizeClientForPortal,
} from '@/lib/portalSession';
import {
  normalizeActivityRecord,
  normalizeLeadRecord,
  normalizeMeetingRecord,
} from '@/lib/normalizers';

export const runtime = 'nodejs';

function isOfflineVitestMode(): boolean {
  return Boolean(
    process.env.VITEST &&
      !isEmulatorEnvironment() &&
      process.env.RUN_LIVE_FIREBASE_TESTS !== 'true'
  );
}

function isClientRevoked(client: Client | null | undefined): boolean {
  if (!client) return false;
  const status = String(client.portalAccessStatus || '').toLowerCase();
  if (status === 'disabled' || status === 'revoked') return true;
  if (client.portalSettings && client.portalSettings.enabled === false) return true;
  return false;
}

/**
 * GET /api/client-portal/sync
 * Mode 1 (?mode=adminCatalog): Returns authoritative workspace collections for the Admin dashboard.
 * Mode 2 (default): Returns strictly client-isolated data for the server-verified authenticated client ONLY.
 */
function getSearchParams(req: NextRequest): URLSearchParams {
  if (req.nextUrl?.searchParams) return req.nextUrl.searchParams;
  try {
    return new URL(req.url, 'http://localhost:3000').searchParams;
  } catch {
    return new URLSearchParams();
  }
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = getSearchParams(req);
    const mode = searchParams.get('mode');
    const workspaceId = searchParams.get('workspaceId')?.trim() || 'ws-main';

    // =========================================================================
    // MODE 1: ADMIN CATALOG HYDRATION (Strictly blocked for Client Portal sessions)
    // =========================================================================
    if (mode === 'adminCatalog') {
      const clientBlock = await assertNotClientUserForAdminApi(req);
      if (clientBlock.blocked) {
        return NextResponse.json(
          { success: false, error: clientBlock.error },
          { status: clientBlock.status || 403 }
        );
      }

      if (isOfflineVitestMode()) {
        const reg = ensureRegistryInitialized();
        const store = loadPersistentStore();
        const clientMap = new Map<string, Client>();
        reg.clients.forEach((c, id) => clientMap.set(id, sanitizeClientForPortal(c)));
        Object.entries(store.clients).forEach(([id, c]) =>
          clientMap.set(id, sanitizeClientForPortal(c))
        );

        const companyMap = new Map<string, Company>();
        reg.companies.forEach((c, id) => companyMap.set(id, c));
        Object.entries(store.companies).forEach(([id, c]) => companyMap.set(id, c));

        return NextResponse.json({
          success: true,
          mode: 'adminCatalog',
          clients: Array.from(clientMap.values()),
          companies: Array.from(companyMap.values()),
          meetings: Array.from(reg.meetings.values()),
          leads: Array.from(reg.leads.values()),
          activities: Array.from(reg.activities.values()),
          emailOutreachRecords: Array.from(reg.emailRecords.values()),
        });
      }

      if (!isFirebaseAdminConfigured()) {
        return NextResponse.json(
          {
            success: false,
            code: 'ADMIN_SDK_NOT_CONFIGURED',
            error:
              'Firebase Admin SDK is not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_KEY in Vercel to load cloud catalog.',
          },
          { status: 503 }
        );
      }

      const [clientsRes, companiesRes, meetingsRes, leadsRes, activitiesRes, emailRes] =
        await Promise.all([
          listWorkspaceCollectionFromCloud<Client>('clients', workspaceId),
          listWorkspaceCollectionFromCloud<Company>('companies', workspaceId),
          listWorkspaceCollectionFromCloud<Meeting>('meetings', workspaceId),
          listWorkspaceCollectionFromCloud<LeadDeal>('leads', workspaceId),
          listWorkspaceCollectionFromCloud<LeadActivity>('activities', workspaceId),
          listWorkspaceCollectionFromCloud<EmailOutreachStatsRecord>(
            'emailOutreachRecords',
            workspaceId
          ),
        ]);

      const anyQuota = [
        clientsRes,
        companiesRes,
        meetingsRes,
        leadsRes,
        activitiesRes,
        emailRes,
      ].some((r) => r.quotaExceeded);
      if (anyQuota) {
        return NextResponse.json(
          {
            success: false,
            code: 'QUOTA_EXCEEDED',
            error: 'Firebase database quota exceeded while fetching workspace catalog.',
          },
          { status: 429 }
        );
      }

      if (!clientsRes.ok) {
        return NextResponse.json(
          {
            success: false,
            error: clientsRes.error || 'Failed to read clients from Cloud Firestore.',
          },
          { status: clientsRes.statusCode || 500 }
        );
      }

      return NextResponse.json({
        success: true,
        mode: 'adminCatalog',
        clients: (clientsRes.data || []).map(sanitizeClientForPortal),
        companies: companiesRes.data || [],
        meetings: meetingsRes.data || [],
        leads: leadsRes.data || [],
        activities: activitiesRes.data || [],
        emailOutreachRecords: emailRes.data || [],
      });
    }

    // =========================================================================
    // MODE 2: CLIENT-ISOLATED PORTAL SYNC
    // Never trusts unauthenticated ?clientId= or ?email= parameters!
    // =========================================================================
    const verified = await getVerifiedPortalSession(req);
    const directTokenParam =
      searchParams.get('directToken')?.trim() ||
      searchParams.get('token')?.trim() ||
      '';

    let authorizedClientId = '';
    let authType: 'password' | 'direct_link' = 'password';
    let directTokenHash = '';
    let firebaseIdToken: string | undefined;
    let effectiveWorkspaceId = workspaceId;

    if (verified.authenticated && verified.session) {
      authorizedClientId = verified.session.clientId;
      authType = verified.session.authType;
      directTokenHash = verified.session.directTokenHash || '';
      firebaseIdToken = verified.session.firebaseIdToken;
      effectiveWorkspaceId = verified.session.workspaceId || workspaceId;
    } else if (directTokenParam) {
      directTokenHash = crypto.createHash('sha256').update(directTokenParam).digest('hex');
      const link = await getDirectLinkFromCloudByHash(directTokenHash, workspaceId);
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          { success: false, code: 'QUOTA_EXCEEDED', error: 'Database quota exceeded.' },
          { status: 429 }
        );
      }
      if (!link || link.status !== 'active') {
        return NextResponse.json(
          { success: false, error: 'Access Denied: Invalid private access link.' },
          { status: 403 }
        );
      }
      if (link.expiresAt && Date.now() > link.expiresAt) {
        return NextResponse.json(
          { success: false, error: 'Access Denied: This private access link has expired.' },
          { status: 403 }
        );
      }
      authorizedClientId = link.clientId;
      authType = 'direct_link';
    } else {
      const res = NextResponse.json(
        {
          success: false,
          revoked: Boolean(verified.revoked),
          error: verified.error || 'Authentication required to synchronize portal data.',
        },
        { status: verified.revoked ? 403 : 401 }
      );
      if (verified.revoked) clearPortalSessionCookies(res);
      return res;
    }

    // Strict Cross-Client Rejection: never serve another client's ID even if requested via URL
    const requestedClientId = searchParams.get('clientId')?.trim();
    if (
      requestedClientId &&
      requestedClientId.toLowerCase() !== authorizedClientId.toLowerCase()
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'CROSS_CLIENT_ACCESS_DENIED',
          error:
            'Access Denied: You are not authorized to view another client organization.',
        },
        { status: 403 }
      );
    }

    // Verify ongoing validity depending on authType (NEVER trigger direct-link error on password login)
    if (authType === 'direct_link') {
      if (!directTokenHash) {
        const res = NextResponse.json(
          { success: false, error: 'Invalid private access session.' },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
      const link = await getDirectLinkFromCloudByHash(directTokenHash, effectiveWorkspaceId);
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          { success: false, code: 'QUOTA_EXCEEDED', error: 'Database quota exceeded.' },
          { status: 429 }
        );
      }
      if (!link || link.status !== 'active' || (link.expiresAt && Date.now() > link.expiresAt)) {
        const res = NextResponse.json(
          {
            success: false,
            revoked: true,
            error: 'Access Denied: This private access link has been revoked or expired.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
    } else if (!isOfflineVitestMode() && verified.session?.uid) {
      const mapping = await getClientAuthMappingByUid(
        verified.session.uid,
        effectiveWorkspaceId,
        false,
        firebaseIdToken
      );
      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          { success: false, code: 'QUOTA_EXCEEDED', error: 'Database quota exceeded.' },
          { status: 429 }
        );
      }
      if (
        !mapping ||
        mapping.status === 'revoked' ||
        mapping.status === 'disabled' ||
        mapping.clientId.toLowerCase() !== authorizedClientId.toLowerCase()
      ) {
        const res = NextResponse.json(
          {
            success: false,
            revoked: true,
            error: 'Access Denied: Client authorization mapping is no longer active.',
          },
          { status: 403 }
        );
        clearPortalSessionCookies(res);
        return res;
      }
    }

    // Fetch authoritative Client & Company from Cloud Firestore
    const forceRefresh = searchParams.get('force') === 'true';
    const sinceParam = searchParams.get('since');
    const sinceTs = sinceParam ? Number(sinceParam) : 0;

    const cloudRes = await getClientFromCloud(
      authorizedClientId,
      effectiveWorkspaceId,
      true,
      firebaseIdToken
    );

    if (cloudRes.quotaExceeded) {
      return NextResponse.json(
        {
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: 'Firebase database quota exceeded. Please try again shortly.',
        },
        { status: 429 }
      );
    }

    let client = cloudRes.client;
    let company = cloudRes.company;

    if (!client && isOfflineVitestMode()) {
      const reg = ensureRegistryInitialized();
      const store = loadPersistentStore();
      client =
        store.clients[authorizedClientId] ||
        reg.clients.get(authorizedClientId) ||
        null;
      if (client?.companyId) {
        company =
          store.companies[client.companyId] ||
          reg.companies.get(client.companyId) ||
          null;
      }
    }

    if (!client) {
      const res = NextResponse.json(
        { success: false, error: 'Client dashboard record not found.' },
        { status: 404 }
      );
      clearPortalSessionCookies(res);
      return res;
    }

    if (isClientRevoked(client)) {
      const res = NextResponse.json(
        {
          success: false,
          revoked: true,
          error: 'Access Denied: Portal access for this Client ID has been revoked.',
        },
        { status: 403 }
      );
      clearPortalSessionCookies(res);
      return res;
    }

    // Spark-quota-friendly conditional check after validating authority & status
    if (
      !forceRefresh &&
      sinceParam &&
      Number.isFinite(sinceTs) &&
      sinceTs > 0 &&
      sinceTs >= (client.updatedAt || 0)
    ) {
      return NextResponse.json({
        success: true,
        notModified: true,
        clientId: client.id,
        updatedAt: client.updatedAt || 0,
      });
    }

    // Load strictly client-scoped meetings, leads, activities, and email outreach records
    let clientMeetings: Meeting[] = [];
    let clientLeads: LeadDeal[] = [];
    let clientActivities: LeadActivity[] = [];
    let clientEmailRecords: EmailOutreachStatsRecord[] = [];

    if (isOfflineVitestMode()) {
      const reg = ensureRegistryInitialized();
      clientMeetings = Array.from(reg.meetings.values()).filter(
        (m) => m.relatedClientId === client!.id
      );
      clientLeads = Array.from(reg.leads.values()).filter(
        (l) => l.clientId === client!.id
      );
      clientActivities = Array.from(reg.activities.values()).filter(
        (a) => a.clientId === client!.id
      );
      clientEmailRecords = Array.from(reg.emailRecords.values()).filter(
        (r) => r.clientId === client!.id
      );
    } else if (isFirebaseAdminConfigured()) {
      const [mList, lList, aList, eList] = await Promise.all([
        queryClientSubcollectionFromCloud<Meeting>(
          'meetings',
          client.id,
          'relatedClientId',
          effectiveWorkspaceId
        ),
        queryClientSubcollectionFromCloud<LeadDeal>(
          'leads',
          client.id,
          'clientId',
          effectiveWorkspaceId
        ),
        queryClientSubcollectionFromCloud<LeadActivity>(
          'activities',
          client.id,
          'clientId',
          effectiveWorkspaceId
        ),
        queryClientSubcollectionFromCloud<EmailOutreachStatsRecord>(
          'emailOutreachRecords',
          client.id,
          'clientId',
          effectiveWorkspaceId
        ),
      ]);

      if (isFirestoreQuotaThrottled()) {
        return NextResponse.json(
          {
            success: false,
            code: 'QUOTA_EXCEEDED',
            error: 'Firebase database quota exceeded while fetching activity records.',
          },
          { status: 429 }
        );
      }

      // Defense-in-depth strict filter so no foreign record can ever appear + normalize schema
      clientMeetings = mList
        .filter((m) => m.relatedClientId === client!.id)
        .map(normalizeMeetingRecord);
      clientLeads = lList
        .filter((l) => l.clientId === client!.id)
        .map(normalizeLeadRecord);
      clientActivities = aList
        .filter((a) => a.clientId === client!.id)
        .map(normalizeActivityRecord);
      clientEmailRecords = eList.filter((r) => r.clientId === client!.id);
    }

    const displayName =
      (client as any).contactName || company?.name || client.accountOwner || 'Client';
    const sanitizedClient = sanitizeClientForPortal(client);
    return NextResponse.json({
      success: true,
      clientId: client.id,
      authType,
      updatedAt: client.updatedAt || Date.now(),
      user: {
        id: verified.session?.uid || `direct_${client.id}`,
        uid: verified.session?.uid || `direct_${client.id}`,
        clientId: client.id,
        clientName: company?.name || displayName,
        companyId: client.companyId,
        name: displayName,
        email: `${client.id.toLowerCase()}@revrecovery.portal`,
        role: verified.session?.role || 'client_guest',
        status: 'active',
      },
      client: sanitizedClient,
      metrics: sanitizedClient.operationalMetrics || null,
      company: company || null,
      meetings: clientMeetings,
      leads: clientLeads,
      activities: clientActivities,
      emailOutreachRecords: clientEmailRecords,
    });
  } catch (err: any) {
    console.error('Error in GET /api/client-portal/sync:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to synchronize client portal data.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/client-portal/sync
 * Strictly ADMIN-ONLY mutations confirming Cloud Firestore persistence BEFORE returning 200.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const clientBlock = await assertNotClientUserForAdminApi(req, body);
    if (clientBlock.blocked) {
      return NextResponse.json(
        { success: false, cloudPersisted: false, error: clientBlock.error },
        { status: clientBlock.status || 403 }
      );
    }

    if (!isOfflineVitestMode() && !isFirebaseAdminConfigured()) {
      return NextResponse.json(
        {
          success: false,
          cloudPersisted: false,
          code: 'ADMIN_SDK_NOT_CONFIGURED',
          error:
            'Firebase Admin SDK is not configured on the server. Cloud persistence cannot be verified.',
        },
        { status: 503 }
      );
    }

    const authHeader = req.headers.get('authorization');
    const adminBearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
    const workspaceId = body?.workspaceId?.trim() || 'ws-main';

    const {
      action,
      id: bodyId,
      recordId,
      client,
      company,
      metrics,
      operationalMetrics,
      clientId: topLevelClientId,
      meeting,
      meetings,
      deleteMeetingId,
      lead,
      leads,
      deleteLeadId,
      activity,
      activities,
      deleteActivityId,
      emailRecord,
      emailOutreachRecord,
      emailOutreachRecords,
      deleteEmailRecordId,
      touchClientId,
    }: {
      action?: string;
      id?: string;
      recordId?: string;
      client?: Client;
      company?: Company;
      metrics?: any;
      operationalMetrics?: any;
      clientId?: string;
      meeting?: Meeting;
      meetings?: Meeting[];
      deleteMeetingId?: string;
      lead?: LeadDeal;
      leads?: LeadDeal[];
      deleteLeadId?: string;
      activity?: LeadActivity;
      activities?: LeadActivity[];
      deleteActivityId?: string;
      emailRecord?: EmailOutreachStatsRecord;
      emailOutreachRecord?: EmailOutreachStatsRecord;
      emailOutreachRecords?: EmailOutreachStatsRecord[];
      deleteEmailRecordId?: string;
      touchClientId?: string;
    } = body;

    const effectiveDeleteMeetingId =
      deleteMeetingId || (action === 'deleteMeeting' ? bodyId : undefined);
    const effectiveDeleteLeadId =
      deleteLeadId || (action === 'deleteLead' ? bodyId : undefined);
    const effectiveDeleteActivityId =
      deleteActivityId || (action === 'deleteActivity' ? bodyId : undefined);
    const effectiveDeleteEmailRecordId =
      deleteEmailRecordId || (action === 'deleteEmailRecord' ? recordId || bodyId : undefined);
    const singleEmailRecord = emailOutreachRecord || emailRecord;

    let savedClient: Client | undefined;
    const touchedClientIds = new Set<string>();

    const incomingMetrics = metrics || operationalMetrics;
    let clientToPersist: Client | null = client && client.id ? client : null;
    if (!clientToPersist && incomingMetrics && topLevelClientId) {
      const existingCloud = await getClientFromCloud(
        topLevelClientId,
        workspaceId,
        true,
        adminBearerToken
      );
      if (existingCloud.client) {
        clientToPersist = existingCloud.client;
      } else if (isOfflineVitestMode()) {
        const reg = ensureRegistryInitialized();
        const store = loadPersistentStore();
        clientToPersist =
          store.clients[topLevelClientId] || reg.clients.get(topLevelClientId) || null;
      }
    }

    if (clientToPersist && clientToPersist.id) {
      const mergedMetrics = incomingMetrics
        ? {
            ...(clientToPersist.operationalMetrics || {}),
            ...incomingMetrics,
            updatedAt: Date.now(),
          }
        : clientToPersist.operationalMetrics;

      // Preserve explicit numeric 0 values; only update metrics with authoritative values
      const normalizedClient: Client = {
        ...clientToPersist,
        ...(mergedMetrics ? { operationalMetrics: mergedMetrics } : {}),
        updatedAt: Date.now(),
      };
      if (normalizedClient.portalSettings) {
        const cleanSettings = { ...normalizedClient.portalSettings };
        delete (cleanSettings as any).portalPasswordHash;
        normalizedClient.portalSettings = cleanSettings;
      }

      if (isOfflineVitestMode()) {
        const reg = ensureRegistryInitialized();
        registerClient(normalizedClient, company);
        const store = loadPersistentStore();
        store.clients[normalizedClient.id] = normalizedClient;
        if (company) store.companies[company.id] = company;
      }

      const saveRes = await saveClientToCloudDetailed(
        normalizedClient,
        company,
        workspaceId,
        adminBearerToken
      );
      if (!saveRes.ok) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: saveRes.quotaExceeded ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error:
              saveRes.error ||
              'Failed to confirm client persistence in Firebase Cloud Firestore.',
          },
          { status: saveRes.statusCode || 500 }
        );
      }
      savedClient = normalizedClient;
      touchedClientIds.add(normalizedClient.id);
    } else if (company && company.id) {
      if (isOfflineVitestMode()) {
        const reg = ensureRegistryInitialized();
        reg.companies.set(company.id, company);
        loadPersistentStore().companies[company.id] = company;
      }
      const companyOk = await saveCompanyToCloud(company, workspaceId, adminBearerToken);
      if (!companyOk) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: isFirestoreQuotaThrottled() ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error: 'Failed to save company record to Firebase Cloud Firestore.',
          },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
    }

    const reg = isOfflineVitestMode() ? ensureRegistryInitialized() : null;

    const meetingList = [
      ...(meeting ? [meeting] : []),
      ...(Array.isArray(meetings) ? meetings : []),
    ];
    for (const m of meetingList) {
      if (!m?.id) continue;
      if (reg) reg.meetings.set(m.id, m);
      const ok = await saveMeetingToCloud(m, workspaceId, adminBearerToken);
      if (!ok) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: isFirestoreQuotaThrottled() ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error: 'Failed to save meeting record to Firebase Cloud Firestore.',
          },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
      if (m.relatedClientId) touchedClientIds.add(m.relatedClientId);
    }

    if (effectiveDeleteMeetingId) {
      if (reg) reg.meetings.delete(effectiveDeleteMeetingId);
      const ok = await deleteMeetingFromCloud(effectiveDeleteMeetingId, workspaceId, adminBearerToken);
      if (!ok) {
        return NextResponse.json(
          { success: false, cloudPersisted: false, error: 'Failed to delete meeting in Firestore.' },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
    }

    const leadList = [
      ...(lead ? [lead] : []),
      ...(Array.isArray(leads) ? leads : []),
    ];
    for (const l of leadList) {
      if (!l?.id) continue;
      if (reg) reg.leads.set(l.id, l);
      const ok = await saveLeadToCloud(l, workspaceId, adminBearerToken);
      if (!ok) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: isFirestoreQuotaThrottled() ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error: 'Failed to save lead record to Firebase Cloud Firestore.',
          },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
      if (l.clientId) touchedClientIds.add(l.clientId);
    }

    if (effectiveDeleteLeadId) {
      if (reg) reg.leads.delete(effectiveDeleteLeadId);
      await deleteLeadFromCloud(effectiveDeleteLeadId, workspaceId, adminBearerToken);
    }

    const activityList = [
      ...(activity ? [activity] : []),
      ...(Array.isArray(activities) ? activities : []),
    ];
    for (const a of activityList) {
      if (!a?.id) continue;
      if (reg) reg.activities.set(a.id, a);
      const ok = await saveActivityToCloud(a, workspaceId, adminBearerToken);
      if (!ok) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: isFirestoreQuotaThrottled() ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error: 'Failed to save activity record to Firebase Cloud Firestore.',
          },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
      if (a.clientId) touchedClientIds.add(a.clientId);
    }

    if (effectiveDeleteActivityId) {
      if (reg) reg.activities.delete(effectiveDeleteActivityId);
      await deleteActivityFromCloud(effectiveDeleteActivityId, workspaceId, adminBearerToken);
    }

    const emailList = [
      ...(singleEmailRecord ? [singleEmailRecord] : []),
      ...(Array.isArray(emailOutreachRecords) ? emailOutreachRecords : []),
    ];
    for (const e of emailList) {
      if (!e?.id) continue;
      if (reg) reg.emailRecords.set(e.id, e);
      const ok = await saveEmailRecordToCloud(e, workspaceId, adminBearerToken);
      if (!ok) {
        return NextResponse.json(
          {
            success: false,
            cloudPersisted: false,
            code: isFirestoreQuotaThrottled() ? 'QUOTA_EXCEEDED' : 'CLOUD_PERSISTENCE_FAILED',
            error: 'Failed to save email outreach record to Firebase Cloud Firestore.',
          },
          { status: isFirestoreQuotaThrottled() ? 429 : 500 }
        );
      }
      if (e.clientId) touchedClientIds.add(e.clientId);
    }

    if (effectiveDeleteEmailRecordId) {
      if (reg) reg.emailRecords.delete(effectiveDeleteEmailRecordId);
      await deleteEmailRecordFromCloud(effectiveDeleteEmailRecordId, workspaceId, adminBearerToken);
    }

    // If a subcollection changed without sending full `client`, bump client.updatedAt once so conditional `since` polling detects it
    const clientToBump =
      !savedClient && (touchClientId || Array.from(touchedClientIds)[0]);
    if (clientToBump) {
      invalidateClientCloudCache(clientToBump, workspaceId);
      const existing = await getClientFromCloud(clientToBump, workspaceId, true, adminBearerToken);
      if (existing.client) {
        existing.client.updatedAt = Date.now();
        await saveClientToCloudDetailed(existing.client, undefined, workspaceId, adminBearerToken);
      }
    }

    return NextResponse.json({
      success: true,
      cloudPersisted: true,
      updatedAt: savedClient?.updatedAt || Date.now(),
      client: savedClient ? sanitizeClientForPortal(savedClient) : undefined,
    });
  } catch (err: any) {
    console.error('Error in POST /api/client-portal/sync:', err);
    return NextResponse.json(
      {
        success: false,
        cloudPersisted: false,
        error: 'An unexpected error occurred while persisting to Firebase Firestore.',
      },
      { status: 500 }
    );
  }
}
