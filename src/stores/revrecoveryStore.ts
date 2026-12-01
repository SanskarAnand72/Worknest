import { create } from 'zustand';
import {
  Company,
  Contact,
  LeadDeal,
  Client,
  Project,
  RevTask,
  Meeting,
  MeetingOutcome,
  Proposal,
  ContentItem,
  IntegrationConfig,
  AutomationRule,
  TeamMember,
  TeamRole,
  KPITargets,
  RevRecoveryModule,
  LeadStage,
  VerificationStatus,
  IntegrationProvider,
  IntegrationStatus,
  ClientDiscoveryQuestionnaire,
  LeadActivity,
  OutreachSourceConfig,
  CustomModule,
  CustomRecord,
  ClientPortalSettings,
  ClientRole,
  ClientPortalUser,
  normalizeRole,
  ClientOperationalMetrics,
  PortalAccessStatus,
  EmailOutreachStatsRecord,
  EmailOutreachMetricsSummary,
  ClientDirectAccessLink,
} from '@/types/revrecovery';
import {
  fetchRevRecoveryData,
  saveEntityToRevDB,
  deleteEntityFromRevDB,
} from '@/lib/revrecoveryStorage';
import { generateId } from '@/lib/utils';
import { getClientPortalLoginUrl, getAppOrigin } from '@/lib/domainConfig';
import {
  normalizeActivityRecord,
  normalizeClientRecord,
  normalizeCompanyRecord,
  normalizeLeadRecord,
  normalizeMeetingRecord,
  normalizeProjectRecord,
  normalizeTaskRecord,
} from '@/lib/normalizers';

interface RevRecoveryState {
  isInitialized: boolean;
  activeModule: RevRecoveryModule;
  saveStatus: 'saved' | 'saving' | 'error';

  // Selected Entities for Center Peek / Drawer
  selectedCompanyId: string | null;
  selectedLeadId: string | null;
  selectedClientId: string | null;
  selectedProjectId: string | null;
  selectedTaskId: string | null;
  selectedMeetingId: string | null;

  // Collections
  companies: Company[];
  contacts: Contact[];
  leads: LeadDeal[];
  clients: Client[];
  clientPortalUsers: ClientPortalUser[];
  projects: Project[];
  tasks: RevTask[];
  meetings: Meeting[];
  proposals: Proposal[];
  contentItems: ContentItem[];
  integrations: IntegrationConfig[];
  automationRules: AutomationRule[];
  teamMembers: TeamMember[];
  kpiTargets: KPITargets;
  activities: LeadActivity[];
  outreachSources: OutreachSourceConfig[];
  customModules: CustomModule[];
  customRecords: CustomRecord[];
  selectedCustomModuleId: string | null;
  selectedCustomRecordId: string | null;

  // Email Outreach Records
  emailOutreachRecords: EmailOutreachStatsRecord[];

  // Client Portal & Isolated Experience State
  portalClientId: string | null;
  portalClientUser: ClientPortalUser | null;
  isClientPortalMode: boolean;
  portalDateFilter: 'today' | 'week' | 'month' | 'quarter' | 'all';

  // UI Filters
  selectedTeamMemberFilter: string; // 'all' or teamMember name
  dateRangeFilter: 'today' | 'week' | 'month' | 'quarter' | 'all';

  // Navigation Actions
  init: () => Promise<void>;
  setActiveModule: (module: RevRecoveryModule) => void;
  setSelectedCompanyId: (id: string | null) => void;
  setSelectedLeadId: (id: string | null) => void;
  setSelectedClientId: (id: string | null) => void;
  setSelectedProjectId: (id: string | null) => void;
  setSelectedTaskId: (id: string | null) => void;
  setSelectedMeetingId: (id: string | null) => void;
  setTeamMemberFilter: (filter: string) => void;
  setDateRangeFilter: (range: 'today' | 'week' | 'month' | 'quarter' | 'all') => void;

  // Company Actions
  addCompany: (data: Partial<Company>) => Promise<Company>;
  updateCompany: (id: string, updates: Partial<Company>) => Promise<void>;
  deleteCompany: (id: string) => Promise<void>;
  verifyCompany: (
    id: string,
    status: VerificationStatus,
    evidenceUrl: string,
    reason: string,
    reviewer: string
  ) => Promise<void>;

  // Contact Actions
  addContact: (data: Partial<Contact>) => Promise<Contact>;
  updateContact: (id: string, updates: Partial<Contact>) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;

  // Lead Actions
  addLead: (data: Partial<LeadDeal>) => Promise<LeadDeal>;
  updateLead: (id: string, updates: Partial<LeadDeal>) => Promise<void>;
  deleteLead: (id: string) => Promise<void>;
  changeLeadStage: (id: string, stage: LeadStage) => Promise<void>;
  convertLeadToClient: (leadId: string) => Promise<Client | null>;

  // Client Actions
  addClient: (data: Partial<Client>) => Promise<Client>;
  updateClient: (id: string, updates: Partial<Client>, skipCloudSync?: boolean) => Promise<void>;
  updateClientOperationalMetrics: (clientId: string, metrics: Partial<ClientOperationalMetrics>) => Promise<void>;
  archiveClient: (id: string) => Promise<void>;
  restoreClient: (id: string) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  toggleOnboardingItem: (clientId: string, itemId: string) => Promise<void>;
  updateDiscoveryQuestionnaire: (
    clientId: string,
    questionnaire: Partial<ClientDiscoveryQuestionnaire>
  ) => Promise<void>;

  // Client Portal & Isolated Experience Actions
  setPortalClientId: (clientId: string | null) => void;
  setPortalClientUser: (user: ClientPortalUser | null) => void;
  setIsClientPortalMode: (mode: boolean) => void;
  setPortalDateFilter: (filter: 'today' | 'week' | 'month' | 'quarter' | 'all') => void;
  clearClientPortalSessionState: () => void;
  hydrateClientPortalSession: (session: {
    clientId?: string;
    user?: ClientPortalUser | null;
    client?: Client | null;
    company?: Company | null;
    isolated?: boolean;
  }) => void;
  fetchClientPortalDataFromCloud: (
    clientId: string,
    options?: { force?: boolean }
  ) => Promise<any>;
  inviteClientPortalUser: (clientId: string, data: { email: string; name: string; role?: ClientRole }) => Promise<{ user: ClientPortalUser; inviteLink: string }>;
  resendClientPortalInvitation: (id: string) => Promise<{ inviteLink: string }>;
  updateClientPortalUserRole: (id: string, role: ClientRole) => Promise<void>;
  updateClientPortalUser: (id: string, updates: Partial<ClientPortalUser>) => Promise<void>;
  revokeClientPortalUser: (id: string) => Promise<void>;
  restoreClientPortalUser: (id: string) => Promise<void>;
  deleteClientPortalUser: (id: string) => Promise<void>;
  updateClientPortalSettings: (clientId: string, settings: Partial<ClientPortalSettings>) => Promise<void>;
  generateClientDirectLink: (clientId: string, expiryDays?: number | null) => Promise<ClientDirectAccessLink>;
  regenerateClientDirectLink: (clientId: string, expiryDays?: number | null) => Promise<ClientDirectAccessLink>;
  revokeClientDirectLink: (clientId: string) => Promise<void>;
  configureClientDirectLinkExpiry: (clientId: string, expiryDays: number | null) => Promise<number | null>;
  getClientPortalData: (clientId: string, dateFilter?: 'today' | 'week' | 'month' | 'quarter' | 'all') => {
    client: Client | null;
    company: Company | null;
    settings: ClientPortalSettings;
    campaignStatus?: string;
    reportingPeriod?: string;
    operationalMetrics?: Partial<ClientOperationalMetrics>;
    metrics: {
      leadsGenerated: number;
      outreachSent: number;
      repliesReceived: number;
      positiveReplies?: number;
      qualifiedProspects: number;
      meetingsBooked: number;
      meetingsCompleted: number;
      conversions: number;
      conversionRate: number;
      dealsClosed?: number;
      revenueGenerated?: number;
      targetAccounts?: number;
      contactsReached?: number;
      connectionRequestsSent?: number;
      connectionRequestsAccepted?: number;
      messagesSent?: number;
      acceptanceRate?: number;
      replyRate?: number;
      positiveReplyRate?: number;
      totalMeetingsBooked?: number;
      meetingsUpcoming?: number;
      meetingsCancelled?: number;
      meetingsRescheduled?: number;
      meetingsPending?: number;
      dealsWon?: number;
      dealsLost?: number;
      dealsInProgress?: number;
      totalRevenueGenerated?: number;
      potentialDealValue?: number;
    };
    leads: LeadDeal[];
    meetings: Meeting[];
    projects: Project[];
    activities: LeadActivity[];
    sharedDocuments: Array<{ id: string; title: string; type: string; url?: string; updatedAt: number }>;
  };

  // Project Actions
  addProject: (data: Partial<Project>) => Promise<Project>;
  updateProject: (id: string, updates: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  toggleMilestone: (projectId: string, milestoneId: string) => Promise<void>;

  // Task Actions
  addTask: (data: Partial<RevTask>) => Promise<RevTask>;
  updateTask: (id: string, updates: Partial<RevTask>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;

  // Meeting Actions
  addMeeting: (data: Partial<Meeting>) => Promise<Meeting>;
  updateMeeting: (id: string, updates: Partial<Meeting>) => Promise<void>;
  deleteMeeting: (id: string) => Promise<void>;
  convertActionItemToTask: (meetingId: string, actionItemId: string) => Promise<RevTask | null>;

  // Proposal Actions
  addProposal: (data: Partial<Proposal>) => Promise<Proposal>;
  updateProposal: (id: string, updates: Partial<Proposal>) => Promise<void>;
  deleteProposal: (id: string) => Promise<void>;

  // Content Actions
  addContentItem: (data: Partial<ContentItem>) => Promise<ContentItem>;
  updateContentItem: (id: string, updates: Partial<ContentItem>) => Promise<void>;
  deleteContentItem: (id: string) => Promise<void>;

  // Integration Actions
  updateIntegration: (
    provider: IntegrationProvider,
    status: IntegrationStatus,
    config?: Record<string, string>,
    errorMessage?: string
  ) => Promise<void>;

  // Automation Actions
  toggleAutomation: (id: string) => Promise<void>;

  // Team Member Management Actions
  inviteTeamMember: (data: { email: string; role: TeamRole; name?: string; title?: string }) => Promise<{ member: TeamMember; inviteLink: string }>;
  updateTeamMemberRole: (id: string, role: TeamRole) => Promise<void>;
  removeTeamMember: (id: string) => Promise<void>;
  resendInvitation: (id: string) => Promise<{ inviteLink: string }>;
  cancelInvitation: (id: string) => Promise<void>;
  updateProfile: (updates: Partial<TeamMember>) => Promise<TeamMember | undefined>;

  // Activity Tracking Actions
  logActivity: (activity: Omit<LeadActivity, 'id' | 'createdAt'>) => Promise<LeadActivity>;
  updateActivity: (id: string, updates: Partial<LeadActivity>) => Promise<LeadActivity | undefined>;
  deleteActivity: (id: string) => Promise<void>;

  // Outreach Sources Management Actions
  addOutreachSource: (data: Omit<OutreachSourceConfig, 'id'>) => Promise<OutreachSourceConfig>;
  updateOutreachSource: (id: string, updates: Partial<OutreachSourceConfig>) => Promise<void>;
  deleteOutreachSource: (id: string) => Promise<void>;

  // Custom Operating Modules Actions
  setSelectedCustomModuleId: (id: string | null) => void;
  setSelectedCustomRecordId: (id: string | null) => void;
  addCustomModule: (data: Omit<CustomModule, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CustomModule>;
  updateCustomModule: (id: string, updates: Partial<CustomModule>) => Promise<void>;
  deleteCustomModule: (id: string) => Promise<void>;
  duplicateCustomModule: (id: string) => Promise<CustomModule>;
  addCustomRecord: (data: Omit<CustomRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CustomRecord>;
  updateCustomRecord: (id: string, updates: Partial<CustomRecord>) => Promise<void>;
  deleteCustomRecord: (id: string) => Promise<void>;
  archiveCustomRecord: (id: string) => Promise<void>;

  // Email Outreach Analytics Actions
  addEmailOutreachRecord: (data: Partial<EmailOutreachStatsRecord> & { clientId: string }) => Promise<EmailOutreachStatsRecord>;
  updateEmailOutreachRecord: (id: string, updates: Partial<EmailOutreachStatsRecord>) => Promise<EmailOutreachStatsRecord | undefined>;
  deleteEmailOutreachRecord: (id: string) => Promise<void>;
  getEmailOutreachSummary: (
    clientId?: string,
    dateFilter?: 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom',
    customRange?: { start: string; end: string }
  ) => EmailOutreachMetricsSummary;

  // CSV Import / Export
  importLeadsFromCSV: (csvText: string) => { imported: number; duplicates: number; errors: string[] };
  exportLeadsToCSV: () => string;
}

let activePortalFetchController: AbortController | null = null;
let currentPortalEpoch = 0;

export const useRevRecoveryStore = create<RevRecoveryState>((set, get) => ({
  isInitialized: false,
  activeModule: 'hq',
  saveStatus: 'saved',

  selectedCompanyId: null,
  selectedLeadId: null,
  selectedClientId: null,
  selectedProjectId: null,
  selectedTaskId: null,
  selectedMeetingId: null,

  companies: [],
  contacts: [],
  leads: [],
  clients: [],
  clientPortalUsers: [],
  projects: [],
  tasks: [],
  meetings: [],
  proposals: [],
  contentItems: [],
  integrations: [],
  automationRules: [],
  teamMembers: [],
  kpiTargets: {
    period: 'Q4 2026',
    targetCompaniesResearched: 0,
    targetLeadsVerified: 0,
    targetOutreachSent: 0,
    targetMeetingsBooked: 0,
    targetDealsWon: 0,
    targetRevenue: 0,
  },
  activities: [],
  outreachSources: [],
  customModules: [],
  customRecords: [],
  selectedCustomModuleId: null,
  selectedCustomRecordId: null,
  emailOutreachRecords: [],

  // Client Portal & Isolated Experience State
  portalClientId: null,
  portalClientUser: null,
  isClientPortalMode: false,
  portalDateFilter: 'all',

  selectedTeamMemberFilter: 'all',
  dateRangeFilter: 'all',

  init: async () => {
    if (get().isInitialized) return;

    const isClientPortalRoute =
      typeof window !== 'undefined' &&
      window.location?.pathname?.startsWith('/client-portal');

    // SECURITY & ISOLATION: Client Portal routes MUST NEVER preload all clients/leads/meetings
    // from shared IndexedDB into Zustand state. Client portal data comes exclusively from
    // authenticated server APIs scoped to the verified Client ID.
    if (isClientPortalRoute) {
      set({
        isInitialized: true,
        isClientPortalMode: true,
      });
      return;
    }

    try {
      const data = await fetchRevRecoveryData();

      const currentClients = get().clients;
      const mergedClients = [...data.clients];
      for (const c of currentClients) {
        if (!mergedClients.some((mc) => mc.id === c.id)) {
          mergedClients.push(c);
        }
      }

      const currentCompanies = get().companies;
      const mergedCompanies = [...data.companies];
      for (const comp of currentCompanies) {
        if (!mergedCompanies.some((mc) => mc.id === comp.id)) {
          mergedCompanies.push(comp);
        }
      }

      // Filter out any legacy hardcoded syscraft references
      const filteredCompanies = mergedCompanies.filter(
        (c) => c.id !== 'comp-syscraft' && c.name?.toLowerCase() !== 'syscraft'
      );
      const filteredClients = mergedClients.filter((c) => c.id !== 'client-syscraft');
      const filteredPortalUsers = (data.clientPortalUsers || []).filter(
        (u: ClientPortalUser) =>
          u.id !== 'cpu-syscraft-aryan' && u.clientId !== 'client-syscraft'
      );

      set({
        isInitialized: true,
        companies: filteredCompanies.map(normalizeCompanyRecord),
        contacts: data.contacts,
        leads: (data.leads || []).map(normalizeLeadRecord),
        clients: filteredClients.map(normalizeClientRecord),
        clientPortalUsers: filteredPortalUsers,
        projects: (data.projects || []).map(normalizeProjectRecord),
        tasks: (data.tasks || []).map(normalizeTaskRecord),
        meetings: (data.meetings || []).map(normalizeMeetingRecord),
        proposals: data.proposals,
        contentItems: data.contentItems,
        integrations: data.integrations,
        automationRules: data.automationRules,
        teamMembers: (data.teamMembers || []).map((m) =>
          m.name === 'Sanskar Anand' || m.id === 'team-sanskar'
            ? { ...m, avatarUrl: '/avatars/sanskar-anand.jpg' }
            : m
        ),
        kpiTargets: data.kpiTargets,
        activities: (data.activities || []).map(normalizeActivityRecord),
        outreachSources: data.outreachSources || [],
        customModules: data.customModules || [],
        customRecords: data.customRecords || [],
        emailOutreachRecords: data.emailOutreachRecords || [],
      });

      // Hydrate authoritative workspace catalog from Cloud Firestore for Admin devices
      const isBrowser =
        typeof window !== 'undefined' &&
        typeof window.document !== 'undefined' &&
        !(typeof process !== 'undefined' && process.env.VITEST);
      if (isBrowser) {
        fetch('/api/client-portal/sync?mode=adminCatalog', { cache: 'no-store' })
          .then(async (res) => {
            if (!res.ok) return null;
            return res.json();
          })
          .then((cloud) => {
            if (!cloud?.success || get().isClientPortalMode) return;
            const mergeById = <T extends { id: string; updatedAt?: number }>(
              localArr: T[],
              cloudArr: T[] | undefined,
              normalizer?: (item: T) => T
            ): T[] => {
              if (!Array.isArray(cloudArr)) return localArr;
              const map = new Map<string, T>();
              localArr.forEach((item) => map.set(item.id, normalizer ? normalizer(item) : item));
              cloudArr.forEach((rawItem) => {
                if (!rawItem || !rawItem.id) return;
                const cloudItem = normalizer ? normalizer(rawItem) : rawItem;
                const existing = map.get(cloudItem.id);
                if (!existing || (cloudItem.updatedAt || 0) >= (existing.updatedAt || 0)) {
                  map.set(cloudItem.id, cloudItem);
                }
              });
              return Array.from(map.values());
            };
            set((state) => ({
              clients: mergeById(state.clients, cloud.clients, normalizeClientRecord),
              companies: mergeById(state.companies, cloud.companies, normalizeCompanyRecord),
              meetings: mergeById(state.meetings, cloud.meetings, normalizeMeetingRecord),
              leads: mergeById(state.leads, cloud.leads, normalizeLeadRecord),
              activities: mergeById(state.activities, cloud.activities, normalizeActivityRecord),
              emailOutreachRecords: mergeById(
                state.emailOutreachRecords,
                cloud.emailOutreachRecords
              ),
            }));
          })
          .catch(() => {
            // Non-blocking catalog refresh
          });
      }
    } catch (err) {
      console.error('Failed to init RevRecovery store', err);
      set({ isInitialized: true, saveStatus: 'error' });
    }
  },

  setActiveModule: (module) => set({ activeModule: module }),
  setSelectedCompanyId: (id) => set({ selectedCompanyId: id }),
  setSelectedLeadId: (id) => set({ selectedLeadId: id }),
  setSelectedClientId: (id) => set({ selectedClientId: id }),
  setSelectedProjectId: (id) => set({ selectedProjectId: id }),
  setSelectedTaskId: (id) => set({ selectedTaskId: id }),
  setSelectedMeetingId: (id) => set({ selectedMeetingId: id }),
  setTeamMemberFilter: (filter) => set({ selectedTeamMemberFilter: filter }),
  setDateRangeFilter: (range) => set({ dateRangeFilter: range }),
  setPortalClientId: (clientId) => set({ portalClientId: clientId }),
  setPortalClientUser: (user) =>
    set({
      portalClientUser: user,
      isClientPortalMode: !!user,
      portalClientId: user ? user.clientId : get().portalClientId,
    }),
  setIsClientPortalMode: (mode) => set({ isClientPortalMode: mode }),
  setPortalDateFilter: (filter) => set({ portalDateFilter: filter }),
  clearClientPortalSessionState: () => {
    currentPortalEpoch += 1;
    if (activePortalFetchController) {
      activePortalFetchController.abort();
      activePortalFetchController = null;
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('revrecovery_portal_session');
      } catch { }
    }
    const isPortalRoute =
      typeof window !== 'undefined' &&
      window.location?.pathname?.startsWith('/client-portal');

    set({
      portalClientId: null,
      portalClientUser: null,
      isClientPortalMode: false,
      ...(isPortalRoute
        ? {
          clients: [],
          companies: [],
          meetings: [],
          leads: [],
          activities: [],
          emailOutreachRecords: [],
        }
        : {}),
    });
  },
  hydrateClientPortalSession: (session) => {
    const { clientId, user, client, company, isolated = true } = session;
    const current = get();
    const activeId = clientId || user?.clientId || client?.id || current.portalClientId || null;
    const resolvedUser = user !== undefined ? user : current.portalClientUser;

    if (client && activeId && client.id !== activeId) {
      return;
    }

    const switchingClient = Boolean(
      current.portalClientId && activeId && current.portalClientId !== activeId
    );
    if (switchingClient) {
      currentPortalEpoch += 1;
      if (activePortalFetchController) {
        activePortalFetchController.abort();
        activePortalFetchController = null;
      }
    }

    const shouldIsolateArrays =
      isolated ||
      switchingClient ||
      (typeof window !== 'undefined' &&
        window.location?.pathname?.startsWith('/client-portal'));

    set((state) => {
      const normalizedClient = client ? normalizeClientRecord(client) : null;
      const normalizedCompany = company ? normalizeCompanyRecord(company) : null;

      let nextClients = state.clients;
      if (normalizedClient) {
        if (shouldIsolateArrays) {
          nextClients = [normalizedClient];
        } else {
          const idx = state.clients.findIndex((c) => c.id === normalizedClient.id);
          if (idx >= 0) {
            nextClients = [...state.clients];
            nextClients[idx] = normalizeClientRecord({
              ...state.clients[idx],
              ...normalizedClient,
            });
          } else {
            nextClients = [...state.clients, normalizedClient];
          }
        }
      } else if (switchingClient && shouldIsolateArrays) {
        nextClients = [];
      }

      let nextCompanies = state.companies;
      if (normalizedCompany) {
        if (shouldIsolateArrays) {
          nextCompanies = [normalizedCompany];
        } else {
          const idx = state.companies.findIndex((c) => c.id === normalizedCompany.id);
          if (idx >= 0) {
            nextCompanies = [...state.companies];
            nextCompanies[idx] = normalizeCompanyRecord({
              ...state.companies[idx],
              ...normalizedCompany,
            });
          } else {
            nextCompanies = [...state.companies, normalizedCompany];
          }
        }
      } else if (switchingClient && shouldIsolateArrays) {
        nextCompanies = [];
      }

      return {
        portalClientId: activeId,
        portalClientUser: resolvedUser,
        isClientPortalMode: true,
        clients: nextClients,
        companies: nextCompanies,
        ...(switchingClient && shouldIsolateArrays
          ? {
            meetings: [],
            leads: [],
            activities: [],
            emailOutreachRecords: [],
          }
          : {}),
      };
    });
  },

  fetchClientPortalDataFromCloud: async (
    clientId: string,
    options?: { force?: boolean }
  ) => {
    const isBrowser =
      typeof window !== 'undefined' && typeof window.document !== 'undefined';
    if (!isBrowser && !(typeof process !== 'undefined' && process.env.VITEST)) {
      return null;
    }

    if (activePortalFetchController) {
      activePortalFetchController.abort();
    }
    const controller = new AbortController();
    activePortalFetchController = controller;
    const requestEpoch = currentPortalEpoch;

    try {
      const baseUrl =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : 'http://localhost:3000';

      const params = new URLSearchParams();
      if (clientId) {
        params.set('clientId', clientId);
      }
      if (options?.force) {
        params.set('force', 'true');
      } else {
        const currentClient = get().clients.find((c) => c.id === clientId);
        if (currentClient?.updatedAt) {
          params.set('since', String(currentClient.updatedAt));
        }
      }

      const res = await fetch(`${baseUrl}/api/client-portal/sync?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });

      if (requestEpoch !== currentPortalEpoch || controller.signal.aborted) {
        return null;
      }

      if (res.status === 401 || res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        return {
          revoked: Boolean(errData?.revoked || res.status === 403),
          unauthorized: res.status === 401,
          status: res.status,
          error: errData?.error || 'Portal session is invalid or has been revoked.',
        };
      }

      if (res.status === 429) {
        const errData = await res.json().catch(() => ({}));
        return {
          quotaExceeded: true,
          status: 429,
          error: errData?.error || 'Firebase quota exceeded.',
        };
      }

      if (res.ok) {
        const data = await res.json();
        if (requestEpoch !== currentPortalEpoch || controller.signal.aborted) {
          return null;
        }

        if (data.notModified || data.unchanged) {
          return data;
        }

        if (data.success && data.client) {
          const authorizedId = data.clientId || data.client.id;
          if (clientId && authorizedId !== clientId) {
            return {
              unauthorized: true,
              error: 'Session Client ID mismatch detected.',
            };
          }
          const storeClientId = get().portalClientId;
          if (storeClientId && authorizedId !== storeClientId) {
            return null;
          }

          const clientToHydrate: Client = {
            ...data.client,
            operationalMetrics: data.metrics || data.client.operationalMetrics,
          };
          const currentUser = get().portalClientUser || undefined;
          get().hydrateClientPortalSession({
            clientId: authorizedId,
            user: currentUser,
            client: clientToHydrate,
            company: data.company,
            isolated: true,
          });

          const incomingMeetings = Array.isArray(data.meetings)
            ? data.meetings.filter((m: Meeting) => m.relatedClientId === authorizedId)
            : [];
          const incomingLeads = Array.isArray(data.leads)
            ? data.leads.filter((l: LeadDeal) => l.clientId === authorizedId)
            : [];
          const incomingActivities = Array.isArray(data.activities)
            ? data.activities.filter((a: LeadActivity) => a.clientId === authorizedId)
            : [];
          const rawEmailRecords = data.emailOutreachRecords || data.emailRecords;
          const incomingEmailRecords = Array.isArray(rawEmailRecords)
            ? rawEmailRecords.filter(
              (er: EmailOutreachStatsRecord) => er.clientId === authorizedId
            )
            : [];

          set({
            meetings: incomingMeetings,
            leads: incomingLeads,
            activities: incomingActivities,
            emailOutreachRecords: incomingEmailRecords,
          });

          return data;
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      console.warn('[CloudSync] Notice checking cloud updates:', err);
    } finally {
      if (activePortalFetchController === controller) {
        activePortalFetchController = null;
      }
    }
    return null;
  },

  // Company Actions
  addCompany: async (data) => {
    const newCompany: Company = {
      id: data.id || generateId(),
      name: data.name || 'Untitled Company',
      website: data.website || '',
      linkedinUrl: data.linkedinUrl || '',
      industry: data.industry || 'B2B Tech',
      country: data.country || 'United States',
      city: data.city || '',
      size: data.size || '11-50',
      type: data.type || 'B2B SaaS',
      servicesOffered: data.servicesOffered || '',
      icpCriteria: data.icpCriteria || '',
      icpMatchStatus: data.icpMatchStatus || 'unreviewed',
      researchSource: data.researchSource || 'Manual Research',
      verificationStatus: data.verificationStatus || 'Pending',
      assignedResearcher: data.assignedResearcher || 'Elena Rostova',
      notes: data.notes || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newCompany, ...get().companies];
    set({ companies: updated });
    await saveEntityToRevDB('companies', newCompany);

    const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined' && !(typeof process !== 'undefined' && process.env.VITEST);
    if (isBrowser) {
      try {
        await fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveCompany',
            company: newCompany,
          }),
        });
      } catch (syncErr) {
        console.warn('[CloudSync] saveCompany notice in addCompany:', syncErr);
      }
    }
    return newCompany;
  },

  updateCompany: async (id, updates) => {
    const updated = get().companies.map((c) =>
      c.id === id ? { ...c, ...updates, updatedAt: Date.now() } : c
    );
    set({ companies: updated });
    const target = updated.find((c) => c.id === id);
    if (target) {
      await saveEntityToRevDB('companies', target);
      const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined' && !(typeof process !== 'undefined' && process.env.VITEST);
      if (isBrowser) {
        try {
          await fetch('/api/client-portal/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'saveCompany',
              company: target,
            }),
          });
        } catch (syncErr) {
          console.warn('[CloudSync] saveCompany notice in updateCompany:', syncErr);
        }
      }
    }
  },

  deleteCompany: async (id) => {
    const updated = get().companies.filter((c) => c.id !== id);
    set({ companies: updated });
    await deleteEntityFromRevDB('companies', id);
  },

  verifyCompany: async (id, status, evidenceUrl, reason, reviewer) => {
    const target = get().companies.find((c) => c.id === id);
    if (!target) return;

    const updates: Partial<Company> = {
      verificationStatus: status,
      verificationEvidenceUrl: evidenceUrl,
      verificationReason: reason,
      verifiedBy: reviewer,
      icpMatchStatus: status === 'Verified' ? 'matched' : status === 'Rejected' ? 'unmatched' : 'partial',
    };

    await get().updateCompany(id, updates);

    // If verified, automatically update corresponding lead stage to 'Verified' if it was in verification stage
    if (status === 'Verified') {
      const relatedLead = get().leads.find((l) => l.companyId === id);
      if (relatedLead && (relatedLead.stage === 'Awaiting Verification' || relatedLead.stage === 'Researching' || relatedLead.stage === 'New')) {
        await get().changeLeadStage(relatedLead.id, 'Verified');
      }
    }
  },

  // Contact Actions
  addContact: async (data) => {
    const newContact: Contact = {
      id: generateId(),
      companyId: data.companyId || '',
      name: data.name || 'Untitled Contact',
      title: data.title || 'Decision Maker',
      email: data.email || '',
      linkedinUrl: data.linkedinUrl || '',
      phone: data.phone || '',
      source: data.source || 'LinkedIn',
      verificationStatus: data.verificationStatus || 'Pending',
      assignedOwner: data.assignedOwner || 'Marcus Vance',
      notes: data.notes || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newContact, ...get().contacts];
    set({ contacts: updated });
    await saveEntityToRevDB('contacts', newContact);
    return newContact;
  },

  updateContact: async (id, updates) => {
    const updated = get().contacts.map((c) =>
      c.id === id ? { ...c, ...updates, updatedAt: Date.now() } : c
    );
    set({ contacts: updated });
    const target = updated.find((c) => c.id === id);
    if (target) await saveEntityToRevDB('contacts', target);
  },

  deleteContact: async (id) => {
    const updated = get().contacts.filter((c) => c.id !== id);
    set({ contacts: updated });
    await deleteEntityFromRevDB('contacts', id);
  },

  // Lead Actions
  addLead: async (data) => {
    const stageVal = data.stage || 'New';
    const resolvedDealStatus = data.dealStatus ||
      (stageVal === 'Won' ? 'Won' : stageVal === 'Lost' || stageVal === 'Disqualified' ? 'Lost' : 'In Progress');

    const newLead: LeadDeal = {
      id: (data as any).id || generateId(),
      companyId: data.companyId || '',
      clientId: data.clientId,
      primaryContactId: data.primaryContactId,
      title: data.title || (data.prospectName ? `${data.prospectName} Opportunity` : 'New Outbound Opportunity'),
      stage: stageVal,
      value: data.value ?? 5000,
      currency: data.currency || 'USD',
      assignedTo: data.assignedTo || 'Sanskar Anand',
      nextFollowUpDate: data.nextFollowUpDate || new Date().toISOString().split('T')[0],
      outreachChannel: data.outreachChannel || 'Email',
      outreachSource: data.outreachSource || 'LinkedIn',
      campaignName: data.campaignName || 'Q4 Outbound Campaign',
      connectionStatus: data.connectionStatus || 'Not Sent',
      messageStatus: data.messageStatus || 'Not Contacted',
      expectedValue: data.expectedValue || (data.value ? data.value * 0.3 : 1500),
      notes: data.notes || '',
      customFields: data.customFields || {},
      dealStatus: resolvedDealStatus,
      closingDate: data.closingDate,
      prospectName: data.prospectName || '',
      companyName: data.companyName || '',
      createdAt: (data as any).createdAt || Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newLead, ...get().leads];
    set({ leads: updated });
    await saveEntityToRevDB('leads', newLead);

    if (typeof window !== 'undefined' && newLead.clientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'saveLead', lead: newLead, clientId: newLead.clientId }),
      }).catch(() => { });
    }

    return newLead;
  },

  updateLead: async (id, updates) => {
    let resolvedStatus = updates.dealStatus;
    if (!resolvedStatus && updates.stage) {
      if (updates.stage === 'Won') resolvedStatus = 'Won';
      else if (updates.stage === 'Lost' || updates.stage === 'Disqualified') resolvedStatus = 'Lost';
    }

    const updated = get().leads.map((l) =>
      l.id === id
        ? {
          ...l,
          ...updates,
          dealStatus: resolvedStatus || l.dealStatus || 'In Progress',
          updatedAt: Date.now(),
        }
        : l
    );
    set({ leads: updated });
    const target = updated.find((l) => l.id === id);
    if (target) {
      await saveEntityToRevDB('leads', target);
      if (typeof window !== 'undefined' && target.clientId) {
        fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'saveLead', lead: target, clientId: target.clientId }),
        }).catch(() => { });
      }
    }
  },

  deleteLead: async (id) => {
    const existing = get().leads.find((l) => l.id === id);
    const updated = get().leads.filter((l) => l.id !== id);
    set({ leads: updated });
    await deleteEntityFromRevDB('leads', id);

    if (typeof window !== 'undefined' && existing?.clientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteLead', id, clientId: existing.clientId }),
      }).catch(() => { });
    }
  },

  changeLeadStage: async (id, stage) => {
    const lead = get().leads.find((l) => l.id === id);
    if (!lead) return;

    await get().updateLead(id, { stage });

    // Automation rule: if converted to Won, trigger lead conversion
    if (stage === 'Won') {
      await get().convertLeadToClient(id);
    }
  },

  convertLeadToClient: async (leadId) => {
    const lead = get().leads.find((l) => l.id === leadId);
    if (!lead) return null;

    const company = get().companies.find((c) => c.id === lead.companyId);
    if (!company) return null;

    // Check if client already exists for this company (avoid duplicate client creation)
    const existingClient = get().clients.find((cl) => cl.companyId === company.id);
    if (existingClient) {
      return existingClient;
    }

    const contact = lead.primaryContactId ? get().contacts.find((c) => c.id === lead.primaryContactId) : null;
    const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const clientId = generateId();

    const newClient: Client = {
      id: clientId,
      companyId: company.id,
      primaryContactId: lead.primaryContactId,
      contactEmail: contact?.email || '',
      portalAccessStatus: 'Not Invited',
      portalUserIds: [],
      servicesPurchased: ['Lead Research & Verification', 'Outbound Outreach', 'Discovery Call Booking'],
      commercialTerms: `$${lead.value.toLocaleString()}/mo retainer commitment`,
      contractStatus: 'Active',
      monthlyValue: lead.value,
      startDate: new Date().toISOString().split('T')[0],
      renewalDate: new Date(Date.now() + 86400000 * 90).toISOString().split('T')[0],
      accountOwner: lead.assignedTo || 'Sarah Jenkins',
      currentObjectives: `Deliver qualified discovery calls for ${company.name}`,
      successMetrics: 'Minimum 15 verified meetings/month with 85%+ ICP accuracy.',
      operationalMetrics: {
        id: generateId(),
        clientId,
        reportingPeriod: currentMonthYear,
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
        internalNotes: '',
        updatedBy: lead.assignedTo || 'Sarah Jenkins',
        updatedAt: Date.now(),
        createdAt: Date.now(),
      },
      onboardingChecklist: [
        { id: generateId(), title: 'Prospect converted to client record', completed: true, completedAt: Date.now() },
        { id: generateId(), title: 'Onboarding checklist created & assigned', completed: true, completedAt: Date.now() },
        { id: generateId(), title: 'Client requirements collected via discovery form', completed: false },
        { id: generateId(), title: 'ICP and target audience criteria documented', completed: false },
        { id: generateId(), title: 'Offer, pricing, and campaign objectives recorded', completed: false },
        { id: generateId(), title: 'Required email domain & tool access tracked', completed: false },
        { id: generateId(), title: 'Delivery project created in RevRecovery OS', completed: false },
        { id: generateId(), title: 'Kickoff meeting scheduled with account owner', completed: false },
        { id: generateId(), title: 'First batch of 250 verified leads approved', completed: false },
        { id: generateId(), title: 'Client marked Ready for Outbound Launch', completed: false },
      ],
      discoveryQuestionnaire: {
        targetMarket: `${company.industry} Mid-Market`,
        idealCustomerProfile: company.icpCriteria || 'B2B tech decision makers',
        targetGeographies: company.country || 'United States',
        dealSizeAverage: `$${lead.value.toLocaleString()}`,
        currentSalesProcess: 'Outbound pipeline expansion',
        monthlyMeetingGoal: '15 qualified calls/month',
        monthlyBudget: `$${lead.value.toLocaleString()}`,
        constraintsAndRequirements: 'Strict ICP verification required before outreach.',
      },
      notes: `Converted from Lead: ${lead.title}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updatedClients = [newClient, ...get().clients];
    set({ clients: updatedClients });
    await saveEntityToRevDB('clients', newClient);

    // Also create initial delivery Project for client
    const newProject: Project = {
      id: generateId(),
      name: `${company.name} Client Delivery & Growth Sprint`,
      description: `B2B lead generation and meeting acquisition sprint for ${company.name}`,
      clientId: newClient.id,
      owner: newClient.accountOwner,
      teamMembers: [newClient.accountOwner, 'Elena Rostova', 'Marcus Vance'],
      status: 'Active',
      priority: 'High',
      startDate: newClient.startDate,
      targetDate: newClient.renewalDate,
      milestones: [
        { id: generateId(), title: 'Complete Client Onboarding Questionnaire', dueDate: newClient.startDate, completed: false },
        { id: generateId(), title: 'Research & Verify First 250 ICP Accounts', dueDate: newClient.startDate, completed: false },
        { id: generateId(), title: 'Deploy Multi-Channel Outreach Sequence', dueDate: newClient.startDate, completed: false },
        { id: generateId(), title: 'Deliver 15 Qualified Discovery Meetings', dueDate: newClient.renewalDate, completed: false },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updatedProjects = [newProject, ...get().projects];
    set({ projects: updatedProjects });
    await saveEntityToRevDB('projects', newProject);

    return newClient;
  },

  // Client Actions
  addClient: async (data) => {
    const clientId = data.id || generateId();
    const contact = data.primaryContactId ? get().contacts.find((c) => c.id === data.primaryContactId) : null;
    const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const newClient: Client = {
      id: clientId,
      companyId: data.companyId || '',
      primaryContactId: data.primaryContactId,
      contactEmail: data.contactEmail || contact?.email || '',
      portalAccessStatus: data.portalAccessStatus || 'Not Invited',
      portalUserIds: data.portalUserIds || [],
      servicesPurchased: data.servicesPurchased || ['Lead Research', 'Outbound Outreach'],
      commercialTerms: data.commercialTerms || '$5,000/mo retainer',
      contractStatus: data.contractStatus || 'Active',
      monthlyValue: data.monthlyValue || 5000,
      startDate: data.startDate || new Date().toISOString().split('T')[0],
      renewalDate: data.renewalDate || new Date(Date.now() + 86400000 * 90).toISOString().split('T')[0],
      accountOwner: data.accountOwner || 'Sarah Jenkins',
      currentObjectives: data.currentObjectives || '',
      successMetrics: data.successMetrics || '',
      operationalMetrics: data.operationalMetrics || {
        id: generateId(),
        clientId,
        reportingPeriod: currentMonthYear,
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
        internalNotes: '',
        updatedBy: data.accountOwner || 'Sarah Jenkins',
        updatedAt: Date.now(),
        createdAt: Date.now(),
      },
      onboardingChecklist: data.onboardingChecklist || [
        { id: generateId(), title: 'Prospect converted to client record', completed: true, completedAt: Date.now() },
        { id: generateId(), title: 'Onboarding checklist created & assigned', completed: true, completedAt: Date.now() },
        { id: generateId(), title: 'Client requirements collected via discovery form', completed: false },
        { id: generateId(), title: 'ICP and target audience criteria documented', completed: false },
        { id: generateId(), title: 'Offer, pricing, and campaign objectives recorded', completed: false },
        { id: generateId(), title: 'Required email domain & tool access tracked', completed: false },
        { id: generateId(), title: 'Delivery project created in RevRecovery OS', completed: false },
        { id: generateId(), title: 'Kickoff meeting scheduled with account owner', completed: false },
        { id: generateId(), title: 'First batch of 250 verified leads approved', completed: false },
        { id: generateId(), title: 'Client marked Ready for Outbound Launch', completed: false },
      ],
      discoveryQuestionnaire: data.discoveryQuestionnaire || {
        targetMarket: '',
        idealCustomerProfile: '',
        targetGeographies: '',
        dealSizeAverage: '',
        currentSalesProcess: '',
        monthlyMeetingGoal: '15 qualified calls/month',
        monthlyBudget: '$5,000',
        constraintsAndRequirements: '',
      },
      notes: data.notes || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newClient, ...get().clients];
    set({ clients: updated });
    await saveEntityToRevDB('clients', newClient);

    const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined' && !(typeof process !== 'undefined' && process.env.VITEST);
    if (isBrowser) {
      try {
        const company = get().companies.find((comp) => comp.id === newClient.companyId);
        const syncRes = await fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveClient',
            clientId: newClient.id,
            client: newClient,
            company,
          }),
        });
        if (!syncRes.ok) {
          const errData = await syncRes.json().catch(() => ({}));
          set({ saveStatus: 'error' });
          console.error('[CloudSync] Failed to persist new client:', errData.error || syncRes.status);
        } else {
          set({ saveStatus: 'saved' });
        }
      } catch (syncErr) {
        set({ saveStatus: 'error' });
        console.warn('[CloudSync] Sync notice in addClient:', syncErr);
      }
    }
    return newClient;
  },

  updateClientOperationalMetrics: async (clientId, metricsUpdates) => {
    const client = get().clients.find((c) => c.id === clientId);
    if (!client) return;

    const cleanNum = (val: unknown, fallback = 0) => {
      const parsed = typeof val === 'number' ? val : Number(val);
      return isNaN(parsed) || parsed < 0 ? fallback : Math.round(parsed * 100) / 100;
    };

    const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const currentRaw = client.operationalMetrics || {};
    const current: ClientOperationalMetrics = {
      id: currentRaw.id || generateId(),
      clientId,
      reportingPeriod: currentRaw.reportingPeriod || currentMonthYear,
      campaignStatus: currentRaw.campaignStatus || 'Active',
      targetAccounts: currentRaw.targetAccounts ?? 0,
      contactsReached: currentRaw.contactsReached ?? 0,
      totalReplies: currentRaw.totalReplies ?? 0,
      positiveReplies: currentRaw.positiveReplies ?? 0,
      qualifiedProspects: currentRaw.qualifiedProspects ?? 0,
      meetingsBooked: currentRaw.meetingsBooked ?? 0,
      meetingsCompleted: currentRaw.meetingsCompleted ?? 0,
      dealsClosed: currentRaw.dealsClosed ?? 0,
      revenueGenerated: currentRaw.revenueGenerated ?? 0,
      internalNotes: currentRaw.internalNotes || '',
      updatedBy: currentRaw.updatedBy || 'RevRecovery Team',
      updatedAt: currentRaw.updatedAt || Date.now(),
      createdAt: currentRaw.createdAt || Date.now(),
    };

    const updatedMetrics: ClientOperationalMetrics = {
      ...current,
      ...metricsUpdates,
      clientId,
      targetAccounts: metricsUpdates.targetAccounts !== undefined ? cleanNum(metricsUpdates.targetAccounts) : current.targetAccounts,
      contactsReached: metricsUpdates.contactsReached !== undefined ? cleanNum(metricsUpdates.contactsReached) : current.contactsReached,
      totalReplies: metricsUpdates.totalReplies !== undefined ? cleanNum(metricsUpdates.totalReplies) : current.totalReplies,
      positiveReplies: metricsUpdates.positiveReplies !== undefined ? cleanNum(metricsUpdates.positiveReplies) : current.positiveReplies,
      qualifiedProspects: metricsUpdates.qualifiedProspects !== undefined ? cleanNum(metricsUpdates.qualifiedProspects) : current.qualifiedProspects,
      meetingsBooked: metricsUpdates.meetingsBooked !== undefined ? cleanNum(metricsUpdates.meetingsBooked) : current.meetingsBooked,
      meetingsCompleted: metricsUpdates.meetingsCompleted !== undefined ? cleanNum(metricsUpdates.meetingsCompleted) : current.meetingsCompleted,
      dealsClosed: metricsUpdates.dealsClosed !== undefined ? cleanNum(metricsUpdates.dealsClosed) : current.dealsClosed,
      revenueGenerated: metricsUpdates.revenueGenerated !== undefined ? cleanNum(metricsUpdates.revenueGenerated) : current.revenueGenerated,
      meetingsUpcoming: metricsUpdates.meetingsUpcoming !== undefined ? cleanNum(metricsUpdates.meetingsUpcoming) : current.meetingsUpcoming,
      meetingsCancelled: metricsUpdates.meetingsCancelled !== undefined ? cleanNum(metricsUpdates.meetingsCancelled) : current.meetingsCancelled,
      meetingsRescheduled: metricsUpdates.meetingsRescheduled !== undefined ? cleanNum(metricsUpdates.meetingsRescheduled) : current.meetingsRescheduled,
      meetingNoShows: metricsUpdates.meetingNoShows !== undefined ? cleanNum(metricsUpdates.meetingNoShows) : current.meetingNoShows,
      dealsLost: metricsUpdates.dealsLost !== undefined ? cleanNum(metricsUpdates.dealsLost) : current.dealsLost,
      dealsInProgress: metricsUpdates.dealsInProgress !== undefined ? cleanNum(metricsUpdates.dealsInProgress) : current.dealsInProgress,
      linkedinConnectionRequestsSent: metricsUpdates.linkedinConnectionRequestsSent !== undefined ? cleanNum(metricsUpdates.linkedinConnectionRequestsSent) : current.linkedinConnectionRequestsSent,
      linkedinConnectionRequestsAccepted: metricsUpdates.linkedinConnectionRequestsAccepted !== undefined ? cleanNum(metricsUpdates.linkedinConnectionRequestsAccepted) : current.linkedinConnectionRequestsAccepted,
      linkedinProspectsMessaged: metricsUpdates.linkedinProspectsMessaged !== undefined ? cleanNum(metricsUpdates.linkedinProspectsMessaged) : current.linkedinProspectsMessaged,
      linkedinFollowUpsSent: metricsUpdates.linkedinFollowUpsSent !== undefined ? cleanNum(metricsUpdates.linkedinFollowUpsSent) : current.linkedinFollowUpsSent,
      linkedinRepliesReceived: metricsUpdates.linkedinRepliesReceived !== undefined ? cleanNum(metricsUpdates.linkedinRepliesReceived) : current.linkedinRepliesReceived,
      linkedinPositiveReplies: metricsUpdates.linkedinPositiveReplies !== undefined ? cleanNum(metricsUpdates.linkedinPositiveReplies) : current.linkedinPositiveReplies,
      linkedinInterestedProspects: metricsUpdates.linkedinInterestedProspects !== undefined ? cleanNum(metricsUpdates.linkedinInterestedProspects) : current.linkedinInterestedProspects,
      linkedinMeetingsBooked: metricsUpdates.linkedinMeetingsBooked !== undefined ? cleanNum(metricsUpdates.linkedinMeetingsBooked) : current.linkedinMeetingsBooked,
      emailProspectsContacted: metricsUpdates.emailProspectsContacted !== undefined ? cleanNum(metricsUpdates.emailProspectsContacted) : current.emailProspectsContacted,
      emailSent: metricsUpdates.emailSent !== undefined ? cleanNum(metricsUpdates.emailSent) : current.emailSent,
      emailFollowUpsSent: metricsUpdates.emailFollowUpsSent !== undefined ? cleanNum(metricsUpdates.emailFollowUpsSent) : current.emailFollowUpsSent,
      emailRepliesReceived: metricsUpdates.emailRepliesReceived !== undefined ? cleanNum(metricsUpdates.emailRepliesReceived) : current.emailRepliesReceived,
      emailPositiveReplies: metricsUpdates.emailPositiveReplies !== undefined ? cleanNum(metricsUpdates.emailPositiveReplies) : current.emailPositiveReplies,
      emailInterestedProspects: metricsUpdates.emailInterestedProspects !== undefined ? cleanNum(metricsUpdates.emailInterestedProspects) : current.emailInterestedProspects,
      emailBounced: metricsUpdates.emailBounced !== undefined ? cleanNum(metricsUpdates.emailBounced) : current.emailBounced,
      emailMeetingsBooked: metricsUpdates.emailMeetingsBooked !== undefined ? cleanNum(metricsUpdates.emailMeetingsBooked) : current.emailMeetingsBooked,
      historicalDate: metricsUpdates.historicalDate || current.historicalDate,
      campaignStatus: metricsUpdates.campaignStatus || current.campaignStatus,
      reportingPeriod: metricsUpdates.reportingPeriod || current.reportingPeriod,
      internalNotes: metricsUpdates.internalNotes !== undefined ? metricsUpdates.internalNotes : current.internalNotes,
      updatedBy: metricsUpdates.updatedBy || 'RevRecovery Team',
      updatedAt: Date.now(),
    };

    await get().updateClient(clientId, { operationalMetrics: updatedMetrics }, true);

    // Explicitly verify and sync operational metrics to Cloud Firestore
    const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined' && !(typeof process !== 'undefined' && process.env.VITEST);
    if (isBrowser) {
      const targetClient = get().clients.find((c) => c.id === clientId);
      const targetCompany = targetClient
        ? get().companies.find((comp) => comp.id === targetClient.companyId)
        : undefined;

      try {
        const syncRes = await fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveOperationalMetrics',
            clientId,
            client: targetClient,
            company: targetCompany,
            metrics: updatedMetrics,
          }),
        });

        if (!syncRes.ok) {
          const errData = await syncRes.json().catch(() => ({}));
          set({ saveStatus: 'error' });
          throw new Error(
            errData.error || 'Failed to persist operational metrics to Cloud Firestore.'
          );
        }
        const syncData = await syncRes.json().catch(() => ({}));
        if (syncData.cloudPersisted === false) {
          set({ saveStatus: 'error' });
          throw new Error(
            syncData.error || 'Cloud Firestore persistence could not be confirmed.'
          );
        }
        set({ saveStatus: 'saved' });
      } catch (cloudErr) {
        console.error('[CloudSync] Operational metrics cloud save error:', cloudErr);
        throw cloudErr;
      }
    }
  },

  updateClient: async (id, updates, skipCloudSync = false) => {
    const updated = get().clients.map((c) =>
      c.id === id ? { ...c, ...updates, updatedAt: Date.now() } : c
    );
    set({ clients: updated });
    const target = updated.find((c) => c.id === id);
    if (target) {
      await saveEntityToRevDB('clients', target);

      // Persist client and company to Cloud Firestore via synchronization API
      const isBrowser =
        typeof window !== 'undefined' &&
        typeof window.document !== 'undefined' &&
        !(typeof process !== 'undefined' && process.env.VITEST);
      if (isBrowser && !skipCloudSync) {
        try {
          const company = get().companies.find((comp) => comp.id === target.companyId);
          const syncRes = await fetch('/api/client-portal/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'saveClient',
              clientId: target.id,
              client: target,
              company,
            }),
          });
          if (!syncRes.ok) {
            const errData = await syncRes.json().catch(() => ({}));
            set({ saveStatus: 'error' });
            console.error('[CloudSync] Failed to persist client update:', errData.error);
          } else {
            set({ saveStatus: 'saved' });
          }
        } catch (syncErr) {
          set({ saveStatus: 'error' });
          console.warn('[CloudSync] Sync notice in updateClient:', syncErr);
        }
      }
    }
  },

  archiveClient: async (id) => {
    const target = get().clients.find((c) => c.id === id);
    if (!target) return;
    const updated = get().clients.map((c) =>
      c.id === id ? { ...c, archived: true, updatedAt: Date.now() } : c
    );
    set({ clients: updated });
    const saved = updated.find((c) => c.id === id);
    if (saved) await saveEntityToRevDB('clients', saved);
  },

  restoreClient: async (id) => {
    const target = get().clients.find((c) => c.id === id);
    if (!target) return;
    const updated = get().clients.map((c) =>
      c.id === id ? { ...c, archived: false, updatedAt: Date.now() } : c
    );
    set({ clients: updated });
    const saved = updated.find((c) => c.id === id);
    if (saved) await saveEntityToRevDB('clients', saved);
  },

  deleteClient: async (id) => {
    const updated = get().clients.filter((c) => c.id !== id);
    set({
      clients: updated,
      selectedClientId: get().selectedClientId === id ? null : get().selectedClientId,
    });
    await deleteEntityFromRevDB('clients', id);
  },

  toggleOnboardingItem: async (clientId, itemId) => {
    const client = get().clients.find((c) => c.id === clientId);
    if (!client) return;

    const checklist = Array.isArray(client.onboardingChecklist) ? client.onboardingChecklist : [];
    const updatedChecklist = checklist.map((item) =>
      item.id === itemId
        ? { ...item, completed: !item.completed, completedAt: !item.completed ? Date.now() : undefined }
        : item
    );

    await get().updateClient(clientId, { onboardingChecklist: updatedChecklist });
  },

  updateDiscoveryQuestionnaire: async (clientId, questionnaire) => {
    const client = get().clients.find((c) => c.id === clientId);
    if (!client) return;

    const updatedQ = {
      ...(client.discoveryQuestionnaire || {}),
      ...questionnaire,
    };

    await get().updateClient(clientId, { discoveryQuestionnaire: updatedQ });
  },

  // Client Portal & Isolated Experience Actions
  inviteClientPortalUser: async (clientId, data) => {
    const client = get().clients.find((c) => c.id === clientId);
    const company = client ? get().companies.find((comp) => comp.id === client.companyId) : null;
    const clientName = company?.name || 'Client';
    const normalizedEmail = data.email.trim().toLowerCase();

    const existingUser = get().clientPortalUsers.find(
      (u) => (u.clientId === clientId && u.email === normalizedEmail) || u.email === normalizedEmail
    );

    let newUser: ClientPortalUser;
    if (existingUser) {
      newUser = {
        ...existingUser,
        clientId,
        clientName,
        status: 'invited',
        role: data.role || existingUser.role || 'client_admin',
        invitedAt: Date.now(),
      };
      const updatedUsers = get().clientPortalUsers.map((u) => (u.id === existingUser.id ? newUser : u));
      set({ clientPortalUsers: updatedUsers });
      await saveEntityToRevDB('clientPortalUsers', newUser);
    } else {
      newUser = {
        id: generateId(),
        email: normalizedEmail,
        name: data.name.trim() || normalizedEmail.split('@')[0],
        clientId,
        clientName,
        role: data.role || 'client_admin',
        status: 'invited',
        invitedBy: 'Sanskar Anand',
        invitedAt: Date.now(),
        createdAt: Date.now(),
      };
      const updatedUsers = [newUser, ...get().clientPortalUsers];
      set({ clientPortalUsers: updatedUsers });
      await saveEntityToRevDB('clientPortalUsers', newUser);
    }

    if (client) {
      const existingUserIds = client.portalUserIds || [];
      const updatedUserIds = existingUserIds.includes(newUser.id)
        ? existingUserIds
        : [...existingUserIds, newUser.id];

      await get().updateClient(clientId, {
        portalUserIds: updatedUserIds,
        portalAccessStatus: 'Invitation Pending',
        contactEmail: newUser.email,
      });
    }

    const inviteLink = getClientPortalLoginUrl(newUser.email, clientId);
    return { user: newUser, inviteLink };
  },

  resendClientPortalInvitation: async (id) => {
    const user = get().clientPortalUsers.find((u) => u.id === id);
    if (!user) throw new Error('Client portal user not found');

    const updatedUser: ClientPortalUser = {
      ...user,
      invitedAt: Date.now(),
      status: user.status === 'revoked' ? 'invited' : user.status,
    };

    const updated = get().clientPortalUsers.map((u) => (u.id === id ? updatedUser : u));
    set({ clientPortalUsers: updated });
    await saveEntityToRevDB('clientPortalUsers', updatedUser);

    const client = get().clients.find((c) => c.id === user.clientId);
    if (client && client.portalAccessStatus !== 'Active') {
      await get().updateClient(client.id, { portalAccessStatus: 'Invitation Pending' });
    }

    const inviteLink = getClientPortalLoginUrl(user.email, user.clientId);
    return { inviteLink };
  },

  updateClientPortalUserRole: async (id, role) => {
    const updated = get().clientPortalUsers.map((u) =>
      u.id === id ? { ...u, role } : u
    );
    set({ clientPortalUsers: updated });
    const target = updated.find((u) => u.id === id);
    if (target) await saveEntityToRevDB('clientPortalUsers', target);
  },

  updateClientPortalUser: async (id, updates) => {
    const updated = get().clientPortalUsers.map((u) =>
      u.id === id ? { ...u, ...updates } : u
    );
    set({ clientPortalUsers: updated });
    const target = updated.find((u) => u.id === id);
    if (target) await saveEntityToRevDB('clientPortalUsers', target);
  },

  revokeClientPortalUser: async (id) => {
    const user = get().clientPortalUsers.find((u) => u.id === id);
    const updated = get().clientPortalUsers.map((u) =>
      u.id === id ? { ...u, status: 'revoked' as const } : u
    );
    set({ clientPortalUsers: updated });
    const target = updated.find((u) => u.id === id);
    if (target) await saveEntityToRevDB('clientPortalUsers', target);

    if (user?.clientId) {
      const clientUsers = updated.filter((u) => u.clientId === user.clientId);
      const allRevokedOrEmpty = clientUsers.length === 0 || clientUsers.every((u) => u.status === 'revoked');
      if (allRevokedOrEmpty) {
        await get().updateClient(user.clientId, { portalAccessStatus: 'Revoked' });
      }
    }
  },

  restoreClientPortalUser: async (id) => {
    const user = get().clientPortalUsers.find((u) => u.id === id);
    const updated = get().clientPortalUsers.map((u) =>
      u.id === id ? { ...u, status: 'active' as const } : u
    );
    set({ clientPortalUsers: updated });
    const target = updated.find((u) => u.id === id);
    if (target) await saveEntityToRevDB('clientPortalUsers', target);

    if (user?.clientId) {
      await get().updateClient(user.clientId, { portalAccessStatus: 'Active' });
    }
  },

  deleteClientPortalUser: async (id) => {
    const user = get().clientPortalUsers.find((u) => u.id === id);
    const updated = get().clientPortalUsers.filter((u) => u.id !== id);
    set({ clientPortalUsers: updated });
    await deleteEntityFromRevDB('clientPortalUsers', id);

    if (user?.clientId) {
      const client = get().clients.find((c) => c.id === user.clientId);
      if (client?.portalUserIds) {
        await get().updateClient(client.id, {
          portalUserIds: client.portalUserIds.filter((uid) => uid !== id),
        });
      }
    }
  },

  updateClientPortalSettings: async (clientId, settings) => {
    const client = get().clients.find((c) => c.id === clientId);
    if (!client) return;

    const currentSettings: ClientPortalSettings = client.portalSettings || {
      enabled: true,
      allowedMetrics: ['leads', 'outreach', 'replies', 'qualified', 'meetings', 'conversions'],
      allowedTabs: ['overview', 'campaigns', 'meetings', 'projects', 'documents'],
      kpiTargets: {},
      sharedDocIds: [],
    };

    const updatedSettings: ClientPortalSettings = {
      ...currentSettings,
      ...settings,
      kpiTargets: {
        ...currentSettings.kpiTargets,
        ...(settings.kpiTargets || {}),
      },
    };

    await get().updateClient(clientId, { portalSettings: updatedSettings });
  },

  generateClientDirectLink: async (clientId: string, expiryDays: number | null = 30) => {
    const isBrowser = typeof window !== 'undefined';
    const baseUrl = isBrowser && window.location?.origin ? window.location.origin : 'http://localhost:3000';
    const res = await fetch(`${baseUrl}/api/client-portal/direct-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', clientId, expiryDays }),
    });
    const data = await res.json();
    if (!data.success || !data.link) {
      throw new Error(data.error || 'Failed to generate direct access link.');
    }
    const client = get().clients.find((c) => c.id === clientId);
    if (client) {
      const updatedClient = { ...client, directAccessLink: data.link, portalAccessStatus: 'Active' as PortalAccessStatus };
      const updatedClients = get().clients.map((c) => (c.id === clientId ? updatedClient : c));
      set({ clients: updatedClients });
      await saveEntityToRevDB('clients', updatedClient);
    }
    return data.link;
  },

  regenerateClientDirectLink: async (clientId: string, expiryDays: number | null = 30) => {
    const isBrowser = typeof window !== 'undefined';
    const baseUrl = isBrowser && window.location?.origin ? window.location.origin : 'http://localhost:3000';
    const res = await fetch(`${baseUrl}/api/client-portal/direct-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'regenerate', clientId, expiryDays }),
    });
    const data = await res.json();
    if (!data.success || !data.link) {
      throw new Error(data.error || 'Failed to regenerate direct access link.');
    }
    const client = get().clients.find((c) => c.id === clientId);
    if (client) {
      const updatedClient = { ...client, directAccessLink: data.link, portalAccessStatus: 'Active' as PortalAccessStatus };
      const updatedClients = get().clients.map((c) => (c.id === clientId ? updatedClient : c));
      set({ clients: updatedClients });
      await saveEntityToRevDB('clients', updatedClient);
    }
    return data.link;
  },

  revokeClientDirectLink: async (clientId: string) => {
    const isBrowser = typeof window !== 'undefined';
    const baseUrl = isBrowser && window.location?.origin ? window.location.origin : 'http://localhost:3000';
    const res = await fetch(`${baseUrl}/api/client-portal/direct-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke', clientId }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to revoke direct access link.');
    }
    const client = get().clients.find((c) => c.id === clientId);
    if (client && client.directAccessLink) {
      const updatedLink = { ...client.directAccessLink, status: 'revoked' as const, revokedAt: Date.now() };
      const updatedClient = { ...client, directAccessLink: updatedLink };
      const updatedClients = get().clients.map((c) => (c.id === clientId ? updatedClient : c));
      set({ clients: updatedClients });
      await saveEntityToRevDB('clients', updatedClient);
    }
  },

  configureClientDirectLinkExpiry: async (clientId: string, expiryDays: number | null) => {
    const isBrowser = typeof window !== 'undefined';
    const baseUrl = isBrowser && window.location?.origin ? window.location.origin : 'http://localhost:3000';
    const res = await fetch(`${baseUrl}/api/client-portal/direct-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'configureExpiry', clientId, expiryDays }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to update direct link expiry.');
    }
    const expiresAt = data.expiresAt;
    const client = get().clients.find((c) => c.id === clientId);
    if (client && client.directAccessLink) {
      const updatedLink = {
        ...client.directAccessLink,
        expiresAt,
        status: expiresAt && Date.now() > expiresAt ? ('expired' as const) : ('active' as const),
      };
      const updatedClient = { ...client, directAccessLink: updatedLink };
      const updatedClients = get().clients.map((c) => (c.id === clientId ? updatedClient : c));
      set({ clients: updatedClients });
      await saveEntityToRevDB('clients', updatedClient);
    }
    return expiresAt;
  },

  getClientPortalData: (clientId, dateFilter = 'all') => {
    const client = get().clients.find((c) => c.id === clientId) || null;
    let company = client ? get().companies.find((comp) => comp.id === client?.companyId) || null : null;

    const defaultSettings: ClientPortalSettings = {
      enabled: true,
      allowedMetrics: ['leads', 'outreach', 'replies', 'qualified', 'meetings', 'conversions'],
      allowedTabs: ['overview', 'campaigns', 'meetings', 'projects', 'documents'],
      kpiTargets: {
        monthlyOutreach: 500,
        monthlyLeads: 250,
        monthlyQualified: 30,
        monthlyMeetings: 15,
        targetConversionRate: 5.0,
      },
      sharedDocIds: [],
    };

    if (!client) {
      return {
        client: null,
        company: null,
        settings: defaultSettings,
        leads: [],
        activities: [],
        meetings: [],
        projects: [],
        documents: [],
        metrics: {
          outreachSent: 0,
          repliesReceived: 0,
          positiveReplies: 0,
          qualifiedProspects: 0,
          meetingsBooked: 0,
          dealsClosed: 0,
          revenueGenerated: 0,
          replyRate: 0,
          positiveRate: 0,
          conversionRate: 0,
          leadsGenerated: 0,
          meetingsCompleted: 0,
          conversions: 0,
          contactsReached: 0,
          targetAccounts: 0,
          totalReplies: 0,
        },
        sharedDocuments: [],
        historicalMetrics: [],
      };
    }

    if (!company && client) {
      const activeClient = client;
      company = {
        id: activeClient.companyId || `comp-${activeClient.id}`,
        name: (activeClient as any).name || (activeClient as any).clientName || 'Client Organization',
        website: '',
        linkedinUrl: '',
        industry: 'B2B Services',
        country: 'Global',
        city: '',
        size: '11-50',
        type: 'Client',
        servicesOffered: 'Outbound',
        icpCriteria: '',
        icpMatchStatus: 'matched',
        researchSource: 'Portal Access',
        verificationStatus: 'Verified',
        assignedResearcher: 'Account Manager',
        notes: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    }

    const settings: ClientPortalSettings = client?.portalSettings || defaultSettings;

    // Date filtering helper
    const now = Date.now();
    const isWithinDate = (timestamp: number | string | undefined): boolean => {
      if (!timestamp) return false;
      const time = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp;
      if (isNaN(time)) return false;
      if (dateFilter === 'all') return true;
      if (dateFilter === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return time >= today.getTime();
      }
      if (dateFilter === 'week') return time >= now - 7 * 86400000;
      if (dateFilter === 'month') return time >= now - 30 * 86400000;
      if (dateFilter === 'quarter') return time >= now - 90 * 86400000;
      return true;
    };

    // Client-isolated leads (internal notes sanitized)
    const rawLeads = get().leads.filter(
      (l) => (l.clientId === clientId || (client?.companyId && l.companyId === client.companyId)) && isWithinDate(l.createdAt || l.nextFollowUpDate)
    );
    const isolatedLeads: LeadDeal[] = rawLeads.map((l) => ({
      ...l,
      notes: '', // Strictly hide internal notes
      customFields: {},
    }));

    // Client-isolated activities (internal notes sanitized)
    const rawActivities = get().activities.filter(
      (a) => (a.clientId === clientId || (client?.companyId && a.companyId === client.companyId)) && isWithinDate(a.createdAt)
    );
    const isolatedActivities: LeadActivity[] = rawActivities.map((a) => ({
      ...a,
      notes: undefined, // Strictly hide internal notes
      metadata: undefined,
    }));

    // Client-isolated meetings (internal notes sanitized)
    const rawMeetings = get().meetings.filter(
      (m) => (m.relatedClientId === clientId || (client?.companyId && m.relatedCompanyId === client.companyId)) && isWithinDate(m.date)
    );
    const isolatedMeetings: Meeting[] = rawMeetings.map((m) => ({
      ...m,
      notes: '', // Strictly hide internal notes
      decisions: '',
      actionItems: (m.actionItems || []).map((ai) => ({ ...ai })),
    }));

    // Client-isolated delivery projects (team internal tasks strictly omitted)
    const rawProjects = get().projects.filter((p) => p.clientId === clientId);
    const isolatedProjects: Project[] = rawProjects.map((p) => ({
      ...p,
    }));

    // Metrics calculations from real stored records
    const outreachFromActivities = rawActivities.filter(
      (a) => a.type === 'message_sent' || a.type === 'connection_request_sent'
    ).length;
    const outreachFromLeads = rawLeads.filter(
      (l) => l.connectionStatus === 'Sent' || l.connectionStatus === 'Accepted' || l.messageStatus === 'Sent' || l.messageStatus === 'Replied'
    ).length;
    const outreachSent = Math.max(outreachFromActivities, outreachFromLeads);

    const repliesFromActivities = rawActivities.filter(
      (a) => a.type === 'reply_received' || a.type === 'positive_reply'
    ).length;
    const repliesFromLeads = rawLeads.filter(
      (l) => l.messageStatus === 'Replied' || l.isPositiveReply || Boolean(l.lastReplyDate)
    ).length;
    const repliesFromRecords = Math.max(repliesFromActivities, repliesFromLeads);

    const leadsGenerated = rawLeads.length;

    const qualifiedProspects = rawLeads.filter((l) =>
      ['Qualified', 'Interested', 'Meeting Booked', 'Meeting Completed', 'Proposal Sent', 'Won'].includes(l.stage)
    ).length;

    const meetingsBookedFromList = rawMeetings.length;
    const meetingsBookedFromLeads = rawLeads.filter((l) => l.meetingStatus === 'Booked' || l.meetingStatus === 'Completed' || l.stage === 'Meeting Booked' || l.stage === 'Meeting Completed').length;
    const meetingsBooked = Math.max(meetingsBookedFromList, meetingsBookedFromLeads);

    const meetingsCompletedFromList = rawMeetings.filter((m) => m.outcome === 'Completed').length;
    const meetingsCompletedFromLeads = rawLeads.filter((l) => l.meetingStatus === 'Completed' || l.stage === 'Meeting Completed').length;
    const meetingsCompleted = Math.max(meetingsCompletedFromList, meetingsCompletedFromLeads);

    const conversions = rawLeads.filter((l) => l.stage === 'Won' || l.dealStatus === 'Won').length;

    // Use team-managed operational metrics when provided, blending accurately with records
    const opMetrics = client?.operationalMetrics;

    const effectiveTargetAccounts = opMetrics?.targetAccounts !== undefined && opMetrics.targetAccounts > 0
      ? opMetrics.targetAccounts
      : leadsGenerated;
    const effectiveContactsReached = opMetrics?.contactsReached !== undefined && opMetrics.contactsReached > 0
      ? opMetrics.contactsReached
      : outreachSent;
    const effectiveTotalReplies = opMetrics?.totalReplies !== undefined && opMetrics.totalReplies > 0
      ? opMetrics.totalReplies
      : repliesFromRecords;
    const positiveRepliesFromActivities = rawActivities.filter((a) => a.type === 'positive_reply').length;
    const positiveRepliesFromLeads = rawLeads.filter((l) => l.isPositiveReply).length;
    const effectivePositiveReplies = opMetrics?.positiveReplies !== undefined && opMetrics.positiveReplies > 0
      ? opMetrics.positiveReplies
      : Math.max(positiveRepliesFromActivities, positiveRepliesFromLeads);
    const effectiveQualifiedProspects = opMetrics?.qualifiedProspects !== undefined && opMetrics.qualifiedProspects > 0
      ? opMetrics.qualifiedProspects
      : qualifiedProspects;
    const effectiveMeetingsBooked = opMetrics?.meetingsBooked !== undefined && opMetrics.meetingsBooked > 0
      ? opMetrics.meetingsBooked
      : meetingsBooked;
    const effectiveMeetingsCompleted = opMetrics?.meetingsCompleted !== undefined && opMetrics.meetingsCompleted > 0
      ? opMetrics.meetingsCompleted
      : meetingsCompleted;
    const effectiveDealsClosed = opMetrics?.dealsClosed !== undefined && opMetrics.dealsClosed > 0
      ? opMetrics.dealsClosed
      : conversions;
    const effectiveRevenueGenerated = opMetrics?.revenueGenerated !== undefined && opMetrics.revenueGenerated > 0
      ? opMetrics.revenueGenerated
      : (conversions * (client?.monthlyValue || 0));

    const conversionRate = effectiveTargetAccounts > 0
      ? Number(((effectiveDealsClosed / effectiveTargetAccounts) * 100).toFixed(1))
      : (leadsGenerated > 0 ? Number(((conversions / leadsGenerated) * 100).toFixed(1)) : 0);

    // Shared documents
    const sharedDocuments = [
      {
        id: 'doc-kickoff',
        title: `${company?.name || 'Client'} Outbound Campaign Strategy & Protocol`,
        type: 'Strategy Deck',
        updatedAt: client?.createdAt || Date.now(),
      },
      {
        id: 'doc-icp',
        title: 'Ideal Customer Profile (ICP) & Targeting Criteria',
        type: 'Specification',
        updatedAt: client?.updatedAt || Date.now(),
      },
      {
        id: 'doc-report-latest',
        title: 'Monthly Campaign Performance & Meeting Attribution Summary',
        type: 'Executive Report',
        updatedAt: Date.now() - 86400000 * 2,
      },
    ];

    // Sanitize operational metrics to strictly hide internalNotes and internal financial details
    const sanitizedOpMetrics: Partial<ClientOperationalMetrics> | undefined = opMetrics
      ? {
        id: opMetrics.id,
        clientId: opMetrics.clientId,
        reportingPeriod: opMetrics.reportingPeriod,
        campaignStatus: opMetrics.campaignStatus,
        targetAccounts: opMetrics.targetAccounts,
        contactsReached: opMetrics.contactsReached,
        totalReplies: opMetrics.totalReplies,
        positiveReplies: opMetrics.positiveReplies,
        qualifiedProspects: opMetrics.qualifiedProspects,
        meetingsBooked: opMetrics.meetingsBooked,
        meetingsCompleted: opMetrics.meetingsCompleted,
        dealsClosed: opMetrics.dealsClosed,
        revenueGenerated: opMetrics.revenueGenerated,
        connectionRequestsSent: opMetrics.connectionRequestsSent,
        connectionRequestsAccepted: opMetrics.connectionRequestsAccepted,
        messagesSent: opMetrics.messagesSent,
        meetingsUpcoming: opMetrics.meetingsUpcoming,
        meetingsCancelled: opMetrics.meetingsCancelled,
        meetingsRescheduled: opMetrics.meetingsRescheduled,
        meetingNoShows: opMetrics.meetingNoShows,
        dealsLost: opMetrics.dealsLost,
        dealsInProgress: opMetrics.dealsInProgress,
        linkedinConnectionRequestsSent: opMetrics.linkedinConnectionRequestsSent,
        linkedinConnectionRequestsAccepted: opMetrics.linkedinConnectionRequestsAccepted,
        linkedinProspectsMessaged: opMetrics.linkedinProspectsMessaged,
        linkedinFollowUpsSent: opMetrics.linkedinFollowUpsSent,
        linkedinRepliesReceived: opMetrics.linkedinRepliesReceived,
        linkedinPositiveReplies: opMetrics.linkedinPositiveReplies,
        linkedinInterestedProspects: opMetrics.linkedinInterestedProspects,
        linkedinMeetingsBooked: opMetrics.linkedinMeetingsBooked,
        emailProspectsContacted: opMetrics.emailProspectsContacted,
        emailSent: opMetrics.emailSent,
        emailFollowUpsSent: opMetrics.emailFollowUpsSent,
        emailRepliesReceived: opMetrics.emailRepliesReceived,
        emailPositiveReplies: opMetrics.emailPositiveReplies,
        emailInterestedProspects: opMetrics.emailInterestedProspects,
        emailBounced: opMetrics.emailBounced,
        emailMeetingsBooked: opMetrics.emailMeetingsBooked,
        historicalDate: opMetrics.historicalDate,
        updatedBy: opMetrics.updatedBy,
        updatedAt: opMetrics.updatedAt,
        createdAt: opMetrics.createdAt,
        internalNotes: undefined, // Strictly hidden
      }
      : undefined;

    // Detailed outreach performance metrics
    const connSentFromActivities = rawActivities.filter((a) => a.type === 'connection_request_sent' || a.type === 'connection_request_accepted').length;
    const connSentFromLeads = rawLeads.filter((l) => l.connectionStatus === 'Sent' || l.connectionStatus === 'Accepted').length;
    const connectionRequestsSent = opMetrics?.connectionRequestsSent !== undefined && opMetrics.connectionRequestsSent > 0
      ? opMetrics.connectionRequestsSent
      : Math.max(connSentFromActivities, connSentFromLeads);

    const connAcceptedFromActivities = rawActivities.filter((a) => a.type === 'connection_request_accepted').length;
    const connAcceptedFromLeads = rawLeads.filter((l) => l.connectionStatus === 'Accepted').length;
    const connectionRequestsAccepted = opMetrics?.connectionRequestsAccepted !== undefined && opMetrics.connectionRequestsAccepted > 0
      ? opMetrics.connectionRequestsAccepted
      : Math.max(connAcceptedFromActivities, connAcceptedFromLeads);

    const msgsSentFromActivities = rawActivities.filter((a) => a.type === 'message_sent').length;
    const msgsSentFromLeads = rawLeads.filter((l) => l.messageStatus === 'Sent' || l.messageStatus === 'Replied' || l.messageStatus === 'Awaiting Reply' || l.messageStatus === 'Follow-up Needed').length;
    const messagesSent = opMetrics?.messagesSent !== undefined && opMetrics.messagesSent > 0
      ? opMetrics.messagesSent
      : Math.max(msgsSentFromActivities, msgsSentFromLeads);

    const repliesReceived = effectiveTotalReplies;
    const positiveReplies = effectivePositiveReplies;

    // Rates calculated safely against zero
    const acceptanceRate = connectionRequestsSent > 0
      ? Number(((connectionRequestsAccepted / connectionRequestsSent) * 100).toFixed(1))
      : 0;
    const replyRate = messagesSent > 0
      ? Number(((repliesReceived / messagesSent) * 100).toFixed(1))
      : 0;
    const positiveReplyRate = repliesReceived > 0
      ? Number(((positiveReplies / repliesReceived) * 100).toFixed(1))
      : (messagesSent > 0 ? Number(((positiveReplies / messagesSent) * 100).toFixed(1)) : 0);

    // Dedicated Meeting Management metrics
    const totalMeetingsBooked = effectiveMeetingsBooked;
    const todayStr = new Date().toISOString().split('T')[0];

    const meetingsUpcoming = opMetrics?.meetingsUpcoming !== undefined && opMetrics.meetingsUpcoming > 0
      ? opMetrics.meetingsUpcoming
      : rawMeetings.filter((m) => {
        const outcome = m.status || m.outcome;
        return (outcome === 'Scheduled' || outcome === 'Rescheduled') && m.date >= todayStr;
      }).length;

    const meetingsCancelled = opMetrics?.meetingsCancelled !== undefined && opMetrics.meetingsCancelled > 0
      ? opMetrics.meetingsCancelled
      : rawMeetings.filter((m) => (m.outcome === 'Cancelled' || m.status === 'Cancelled' || m.outcome === 'No Show' || m.status === 'No Show')).length;

    const meetingsRescheduled = opMetrics?.meetingsRescheduled !== undefined && opMetrics.meetingsRescheduled > 0
      ? opMetrics.meetingsRescheduled
      : rawMeetings.filter((m) => (m.outcome === 'Rescheduled' || m.status === 'Rescheduled' || (m.rescheduleHistory && m.rescheduleHistory.length > 0))).length;

    const meetingsPending = opMetrics?.meetingsPending !== undefined && opMetrics.meetingsPending > 0
      ? opMetrics.meetingsPending
      : rawMeetings.filter((m) => (m.outcome === 'Scheduled' || m.status === 'Scheduled')).length;

    // Dedicated Sales Pipeline & Deal Tracking metrics
    // STRICT RULE: Cancelled meetings are NEVER counted as lost deals.
    const wonDeals = rawLeads.filter((l) => l.stage === 'Won' || l.dealStatus === 'Won');
    const lostDeals = rawLeads.filter((l) => l.stage === 'Lost' || l.stage === 'Disqualified' || l.dealStatus === 'Lost');
    const inProgressDeals = rawLeads.filter((l) =>
      l.dealStatus === 'In Progress' ||
      (!['Won', 'Lost', 'Disqualified'].includes(l.stage) && l.dealStatus !== 'Won' && l.dealStatus !== 'Lost')
    );

    const dealsWon = opMetrics?.dealsClosed !== undefined && opMetrics.dealsClosed > 0
      ? opMetrics.dealsClosed
      : wonDeals.length;
    const dealsLost = opMetrics?.dealsLost !== undefined && opMetrics.dealsLost > 0
      ? opMetrics.dealsLost
      : lostDeals.length;
    const dealsInProgress = opMetrics?.dealsInProgress !== undefined && opMetrics.dealsInProgress > 0
      ? opMetrics.dealsInProgress
      : inProgressDeals.length;

    const wonRevenueFromDeals = wonDeals.reduce((sum, l) => sum + (l.value || 0), 0);
    const totalRevenueGenerated = opMetrics?.revenueGenerated !== undefined && opMetrics.revenueGenerated > 0
      ? opMetrics.revenueGenerated
      : (wonRevenueFromDeals || (dealsWon * (client?.monthlyValue || 0)));

    const potentialDealValue = opMetrics?.potentialDealValue !== undefined && opMetrics.potentialDealValue > 0
      ? opMetrics.potentialDealValue
      : inProgressDeals.reduce((sum, l) => sum + (l.value || 0), 0);

    return {
      client,
      company,
      settings,
      campaignStatus: opMetrics?.campaignStatus || 'Active',
      reportingPeriod: opMetrics?.reportingPeriod || 'Current Period',
      operationalMetrics: sanitizedOpMetrics,
      metrics: {
        leadsGenerated: effectiveTargetAccounts,
        outreachSent: effectiveContactsReached,
        repliesReceived: effectiveTotalReplies,
        positiveReplies: effectivePositiveReplies,
        qualifiedProspects: effectiveQualifiedProspects,
        meetingsBooked: effectiveMeetingsBooked,
        meetingsCompleted: effectiveMeetingsCompleted,
        conversions: effectiveDealsClosed,
        conversionRate,
        dealsClosed: effectiveDealsClosed,
        revenueGenerated: effectiveRevenueGenerated,
        targetAccounts: effectiveTargetAccounts,
        contactsReached: effectiveContactsReached,

        // Outreach Performance Metrics
        connectionRequestsSent,
        connectionRequestsAccepted,
        messagesSent,
        acceptanceRate,
        replyRate,
        positiveReplyRate,

        // Meeting Management Metrics
        totalMeetingsBooked,
        meetingsUpcoming,
        meetingsCancelled,
        meetingsRescheduled,
        meetingsPending,

        // Sales Pipeline & Deal Tracking Metrics
        dealsWon,
        dealsLost,
        dealsInProgress,
        totalRevenueGenerated,
        potentialDealValue,
      },
      leads: isolatedLeads,
      meetings: isolatedMeetings,
      projects: isolatedProjects,
      activities: isolatedActivities,
      sharedDocuments,
    };
  },

  // Project Actions
  addProject: async (data) => {
    const newProject: Project = {
      id: generateId(),
      name: data.name || 'New Client Growth Project',
      description: data.description || '',
      clientId: data.clientId,
      owner: data.owner || 'Sarah Jenkins',
      teamMembers: data.teamMembers || ['Sarah Jenkins', 'Elena Rostova'],
      status: data.status || 'Active',
      priority: data.priority || 'Medium',
      startDate: data.startDate || new Date().toISOString().split('T')[0],
      targetDate: data.targetDate || new Date(Date.now() + 86400000 * 60).toISOString().split('T')[0],
      milestones: data.milestones || [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newProject, ...get().projects];
    set({ projects: updated });
    await saveEntityToRevDB('projects', newProject);
    return newProject;
  },

  updateProject: async (id, updates) => {
    const updated = get().projects.map((p) =>
      p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
    );
    set({ projects: updated });
    const target = updated.find((p) => p.id === id);
    if (target) await saveEntityToRevDB('projects', target);
  },

  deleteProject: async (id) => {
    const updated = get().projects.filter((p) => p.id !== id);
    set({ projects: updated });
    await deleteEntityFromRevDB('projects', id);
  },

  toggleMilestone: async (projectId, milestoneId) => {
    const project = get().projects.find((p) => p.id === projectId);
    if (!project) return;

    const updatedMilestones = project.milestones.map((m) =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );

    await get().updateProject(projectId, { milestones: updatedMilestones });
  },

  // Task Actions
  addTask: async (data) => {
    const newTask: RevTask = {
      id: generateId(),
      title: data.title || 'Untitled Task',
      description: data.description || '',
      status: data.status || 'Todo',
      priority: data.priority || 'Medium',
      assignedTo: data.assignedTo || 'Sanskar Anand',
      creator: data.creator || 'Sanskar Anand',
      dueDate: data.dueDate || new Date().toISOString().split('T')[0],
      relatedProjectId: data.relatedProjectId,
      relatedClientId: data.relatedClientId,
      relatedCompanyId: data.relatedCompanyId,
      relatedMeetingId: data.relatedMeetingId,
      labels: data.labels || [],
      subtasks: data.subtasks || [],
      completedAt: data.status === 'Done' ? Date.now() : undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newTask, ...get().tasks];
    set({ tasks: updated });
    await saveEntityToRevDB('tasks', newTask);
    return newTask;
  },

  updateTask: async (id, updates) => {
    const updated = get().tasks.map((t) =>
      t.id === id
        ? {
          ...t,
          ...updates,
          completedAt: updates.status === 'Done' ? Date.now() : updates.status ? undefined : t.completedAt,
          updatedAt: Date.now(),
        }
        : t
    );
    set({ tasks: updated });
    const target = updated.find((t) => t.id === id);
    if (target) await saveEntityToRevDB('tasks', target);
  },

  deleteTask: async (id) => {
    const updated = get().tasks.filter((t) => t.id !== id);
    set({ tasks: updated });
    await deleteEntityFromRevDB('tasks', id);
  },

  toggleSubtask: async (taskId, subtaskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;

    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const updatedSubtasks = subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st
    );

    const allCompleted = updatedSubtasks.length > 0 && updatedSubtasks.every((st) => st.completed);
    await get().updateTask(taskId, {
      subtasks: updatedSubtasks,
      status: allCompleted ? 'Done' : task.status === 'Done' ? 'In Progress' : task.status,
    });
  },

  // Meeting Actions
  addMeeting: async (data) => {
    const statusVal = data.status || data.outcome || 'Scheduled';
    const newMeeting: Meeting = {
      id: (data as any).id || generateId(),
      title: data.title || (data.prospectName ? `Meeting with ${data.prospectName}` : 'Untitled Meeting'),
      type: data.type || 'Sales Discovery',
      date: data.date || new Date().toISOString().split('T')[0],
      time: data.time || '14:00',
      durationMinutes: data.durationMinutes || 30,
      attendees: data.attendees || (data.assignedTeamMember ? [data.assignedTeamMember] : ['Sanskar Anand']),
      relatedCompanyId: data.relatedCompanyId,
      relatedClientId: data.relatedClientId || (data as any).clientId,
      relatedProjectId: data.relatedProjectId,
      agenda: data.agenda || '',
      notes: data.notes || '',
      decisions: data.decisions || '',
      actionItems: data.actionItems || [],
      outcome: statusVal as MeetingOutcome,
      status: statusVal as MeetingOutcome,
      prospectName: data.prospectName || '',
      companyName: data.companyName || '',
      emailOrLinkedIn: data.emailOrLinkedIn || '',
      timeZone: data.timeZone || 'EST',
      meetingLink: data.meetingLink || '',
      assignedTeamMember: data.assignedTeamMember || (data.attendees?.[0]) || 'Sanskar Anand',
      rescheduleHistory: data.rescheduleHistory || [],
      followUpDate: data.followUpDate,
      createdAt: (data as any).createdAt || Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newMeeting, ...get().meetings];
    set({ meetings: updated });
    await saveEntityToRevDB('meetings', newMeeting);

    // Sync to shared cloud database if related to a client
    const targetClientId = newMeeting.relatedClientId || (newMeeting as any).clientId;
    if (typeof window !== 'undefined' && targetClientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'saveMeeting', meeting: newMeeting, clientId: targetClientId }),
      }).catch(() => { });
    }

    return newMeeting;
  },

  updateMeeting: async (id, updates: Partial<Meeting> & { rescheduleReason?: string }) => {
    const existing = get().meetings.find((m) => m.id === id);
    let updatedHistory = updates.rescheduleHistory || existing?.rescheduleHistory || [];

    const newStatus = updates.status || updates.outcome;
    const isRescheduling = newStatus === 'Rescheduled' ||
      (updates.date && existing && updates.date !== existing.date) ||
      (updates.time && existing && updates.time !== existing.time);

    if (existing && isRescheduling) {
      const historyItem = {
        previousDate: existing.date,
        previousTime: existing.time,
        previousTimeZone: existing.timeZone,
        rescheduledAt: Date.now(),
        reason: updates.rescheduleReason || 'Rescheduled schedule update',
      };
      const alreadyLogged = updatedHistory.some(
        (h) => h.previousDate === existing.date && h.previousTime === existing.time
      );
      if (!alreadyLogged) {
        updatedHistory = [...updatedHistory, historyItem];
      }
    }

    const resolvedStatus = (updates.status || updates.outcome || existing?.outcome || 'Scheduled') as MeetingOutcome;

    const updated = get().meetings.map((m) =>
      m.id === id
        ? {
          ...m,
          ...updates,
          outcome: resolvedStatus,
          status: resolvedStatus,
          rescheduleHistory: updatedHistory,
          updatedAt: Date.now(),
        }
        : m
    );
    set({ meetings: updated });
    const target = updated.find((m) => m.id === id);
    if (target) {
      await saveEntityToRevDB('meetings', target);
      const targetClientId = target.relatedClientId || (target as any).clientId;
      if (typeof window !== 'undefined' && targetClientId) {
        fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'saveMeeting', meeting: target, clientId: targetClientId }),
        }).catch(() => { });
      }
    }
  },

  deleteMeeting: async (id) => {
    const existing = get().meetings.find((m) => m.id === id);
    const updated = get().meetings.filter((m) => m.id !== id);
    set({ meetings: updated });
    await deleteEntityFromRevDB('meetings', id);

    const targetClientId = existing?.relatedClientId || (existing as any)?.clientId;
    if (typeof window !== 'undefined' && targetClientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteMeeting', id, clientId: targetClientId }),
      }).catch(() => { });
    }
  },

  convertActionItemToTask: async (meetingId, actionItemId) => {
    const meeting = get().meetings.find((m) => m.id === meetingId);
    if (!meeting) return null;

    const actionItems = Array.isArray(meeting.actionItems) ? meeting.actionItems : [];
    const actionItem = actionItems.find((ai) => ai.id === actionItemId);
    if (!actionItem) return null;

    // Create real Task linked to this meeting
    const newTask = await get().addTask({
      title: actionItem.title,
      description: `Action item created from meeting: "${meeting.title}" on ${meeting.date}`,
      assignedTo: actionItem.assignedTo,
      dueDate: actionItem.dueDate,
      priority: 'High',
      relatedMeetingId: meetingId,
      relatedCompanyId: meeting.relatedCompanyId,
      relatedClientId: meeting.relatedClientId,
      relatedProjectId: meeting.relatedProjectId,
      labels: ['Meeting Action Item', meeting.type],
    });

    // Mark action item as converted
    const updatedActionItems = actionItems.map((ai) =>
      ai.id === actionItemId ? { ...ai, convertedToTaskId: newTask.id } : ai
    );
    await get().updateMeeting(meetingId, { actionItems: updatedActionItems });

    return newTask;
  },

  // Proposal Actions
  addProposal: async (data) => {
    const newProposal: Proposal = {
      id: generateId(),
      companyId: data.companyId || '',
      contactId: data.contactId,
      meetingId: data.meetingId,
      title: data.title || 'Growth Proposal',
      amount: data.amount || 5000,
      currency: data.currency || 'USD',
      status: data.status || 'Draft',
      sentDate: data.sentDate,
      expectedDecisionDate: data.expectedDecisionDate,
      nextAction: data.nextAction || 'Follow up with decision-maker',
      notes: data.notes || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newProposal, ...get().proposals];
    set({ proposals: updated });
    await saveEntityToRevDB('proposals', newProposal);
    return newProposal;
  },

  updateProposal: async (id, updates) => {
    const updated = get().proposals.map((p) =>
      p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
    );
    set({ proposals: updated });
    const target = updated.find((p) => p.id === id);
    if (target) await saveEntityToRevDB('proposals', target);
  },

  deleteProposal: async (id) => {
    const updated = get().proposals.filter((p) => p.id !== id);
    set({ proposals: updated });
    await deleteEntityFromRevDB('proposals', id);
  },

  // Content Actions
  addContentItem: async (data) => {
    const newItem: ContentItem = {
      id: generateId(),
      title: data.title || 'Untitled Content',
      channel: data.channel || 'LinkedIn',
      type: data.type || 'Post',
      topicOrCampaign: data.topicOrCampaign || 'Lead Generation',
      targetAudience: data.targetAudience || 'B2B Tech Founders',
      draft: data.draft || '',
      owner: data.owner || 'Sanskar Anand',
      status: data.status || 'Draft',
      plannedDate: data.plannedDate || new Date().toISOString().split('T')[0],
      publishedUrl: data.publishedUrl,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newItem, ...get().contentItems];
    set({ contentItems: updated });
    await saveEntityToRevDB('contentItems', newItem);
    return newItem;
  },

  updateContentItem: async (id, updates) => {
    const updated = get().contentItems.map((ci) =>
      ci.id === id ? { ...ci, ...updates, updatedAt: Date.now() } : ci
    );
    set({ contentItems: updated });
    const target = updated.find((ci) => ci.id === id);
    if (target) await saveEntityToRevDB('contentItems', target);
  },

  deleteContentItem: async (id) => {
    const updated = get().contentItems.filter((ci) => ci.id !== id);
    set({ contentItems: updated });
    await deleteEntityFromRevDB('contentItems', id);
  },

  // Integration Actions
  updateIntegration: async (provider, status, config, errorMessage) => {
    const updated = get().integrations.map((i) =>
      i.provider === provider
        ? {
          ...i,
          status,
          config: config || i.config,
          errorMessage,
          lastSyncAt: status === 'Connected' ? Date.now() : i.lastSyncAt,
        }
        : i
    );
    set({ integrations: updated });
    const target = updated.find((i) => i.provider === provider);
    if (target) await saveEntityToRevDB('integrations', target);
  },

  // Automation Actions
  toggleAutomation: async (id) => {
    const updated = get().automationRules.map((a) =>
      a.id === id ? { ...a, enabled: !a.enabled } : a
    );
    set({ automationRules: updated });
    const target = updated.find((a) => a.id === id);
    if (target) await saveEntityToRevDB('automationRules', target);
  },

  // CSV Import / Export
  importLeadsFromCSV: (csvText) => {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
      return { imported: 0, duplicates: 0, errors: ['CSV contains no data rows'] };
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    let imported = 0;
    let duplicates = 0;
    const errors: string[] = [];

    const companyIndex = headers.findIndex((h) => h.includes('company'));
    const websiteIndex = headers.findIndex((h) => h.includes('website') || h.includes('url'));
    const contactIndex = headers.findIndex((h) => h.includes('contact') || h.includes('name'));
    const emailIndex = headers.findIndex((h) => h.includes('email'));
    const titleIndex = headers.findIndex((h) => h.includes('title'));
    const industryIndex = headers.findIndex((h) => h.includes('industry'));

    if (companyIndex === -1) {
      return { imported: 0, duplicates: 0, errors: ['Missing required column: "Company"'] };
    }

    const existingWebsites = new Set(get().companies.map((c) => c.website.toLowerCase().replace(/https?:\/\/(www\.)?/, '')));
    const existingEmails = new Set(get().contacts.map((c) => c.email.toLowerCase()));

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
      if (row.length === 0 || !row[companyIndex]) {
        errors.push(`Row ${i + 1}: Missing required Company Name`);
        continue;
      }

      const compName = row[companyIndex];
      const website = websiteIndex !== -1 ? row[websiteIndex] : '';
      const contactName = contactIndex !== -1 ? row[contactIndex] : '';
      const email = emailIndex !== -1 ? row[emailIndex] : '';
      const jobTitle = titleIndex !== -1 ? row[titleIndex] : 'Decision Maker';
      const industry = industryIndex !== -1 ? row[industryIndex] : 'B2B Tech';

      const cleanWebsite = website.toLowerCase().replace(/https?:\/\/(www\.)?/, '');
      if (cleanWebsite && existingWebsites.has(cleanWebsite)) {
        duplicates++;
        continue;
      }

      if (email && existingEmails.has(email.toLowerCase())) {
        duplicates++;
        continue;
      }

      // Create company
      const companyId = generateId();
      const newComp: Company = {
        id: companyId,
        name: compName,
        website: website.startsWith('http') ? website : website ? `https://${website}` : '',
        linkedinUrl: '',
        industry,
        country: 'United States',
        city: '',
        size: '11-50',
        type: 'B2B SaaS',
        servicesOffered: '',
        icpCriteria: 'Imported CSV prospect',
        icpMatchStatus: 'unreviewed',
        researchSource: 'CSV Import',
        verificationStatus: 'Pending',
        assignedResearcher: 'Elena Rostova',
        notes: 'Imported via CSV',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      saveEntityToRevDB('companies', newComp);

      // Create contact if provided
      let contactId: string | undefined;
      if (contactName) {
        contactId = generateId();
        const newCont: Contact = {
          id: contactId,
          companyId,
          name: contactName,
          title: jobTitle,
          email,
          linkedinUrl: '',
          source: 'CSV Import',
          verificationStatus: 'Pending',
          assignedOwner: 'Marcus Vance',
          notes: 'Imported via CSV',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        saveEntityToRevDB('contacts', newCont);
      }

      // Create lead
      const newLead: LeadDeal = {
        id: generateId(),
        companyId,
        primaryContactId: contactId,
        title: `${compName} — Outbound Opportunity`,
        stage: 'New',
        value: 5000,
        currency: 'USD',
        assignedTo: 'Marcus Vance',
        nextFollowUpDate: new Date().toISOString().split('T')[0],
        outreachChannel: 'Email',
        campaignName: 'CSV Import Campaign',
        notes: 'Imported from CSV list',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      saveEntityToRevDB('leads', newLead);
      imported++;
    }

    // Refresh store from DB
    get().init();
    return { imported, duplicates, errors };
  },

  // Team Member Management Actions
  inviteTeamMember: async (data) => {
    const inviteToken = generateId();
    const cleanRole = normalizeRole(data.role);
    const newMember: TeamMember = {
      id: generateId(),
      name: data.name || data.email.split('@')[0],
      email: data.email.trim().toLowerCase(),
      role: cleanRole,
      title: data.title || (cleanRole === 'co-founder' ? 'Co-Founder' : cleanRole === 'admin' ? 'Workspace Admin' : 'Outbound Specialist'),
      avatarUrl: `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=128&q=80`,
      status: 'invited',
      isActive: false,
      inviteToken,
      invitedAt: Date.now(),
      assignedAccountsCount: 0,
    };

    const updated = [...get().teamMembers, newMember];
    set({ teamMembers: updated });
    await saveEntityToRevDB('teamMembers', newMember);

    const baseUrl = getAppOrigin();
    const inviteLink = `${baseUrl}/invite?token=${inviteToken}&email=${encodeURIComponent(newMember.email)}&role=${newMember.role}`;

    return { member: newMember, inviteLink };
  },

  updateTeamMemberRole: async (id, role) => {
    const target = get().teamMembers.find((m) => m.id === id);
    if (target?.role === 'owner' && role !== 'owner') {
      throw new Error('Cannot demote the primary workspace owner');
    }
    const cleanRole = normalizeRole(role);
    const updated = get().teamMembers.map((m) =>
      m.id === id ? { ...m, role: cleanRole, updatedAt: Date.now() } : m
    );
    set({ teamMembers: updated });
    const saved = updated.find((m) => m.id === id);
    if (saved) await saveEntityToRevDB('teamMembers', saved);
  },

  updateProfile: async (updates) => {
    const members = get().teamMembers;
    let target = members.find((m) => m.role === 'owner' || m.id === 'team-sanskar') || members[0];
    if (!target) return undefined;

    const updatedMember: TeamMember = {
      ...target,
      ...updates,
      updatedAt: Date.now(),
    };
    const updated = members.map((m) => (m.id === target.id ? updatedMember : m));
    set({ teamMembers: updated });
    await saveEntityToRevDB('teamMembers', updatedMember);
    return updatedMember;
  },

  removeTeamMember: async (id) => {
    // Prevent removing the primary owner
    const target = get().teamMembers.find((m) => m.id === id);
    if (target?.role === 'owner' && get().teamMembers.filter((m) => m.role === 'owner').length <= 1) {
      throw new Error('Cannot remove the primary workspace owner');
    }
    const updated = get().teamMembers.filter((m) => m.id !== id);
    set({ teamMembers: updated });
    await deleteEntityFromRevDB('teamMembers', id);
  },

  resendInvitation: async (id) => {
    const member = get().teamMembers.find((m) => m.id === id);
    if (!member) throw new Error('Member not found');
    const token = member.inviteToken || generateId();
    const updatedMember = { ...member, inviteToken: token, invitedAt: Date.now() };
    await saveEntityToRevDB('teamMembers', updatedMember);
    set({ teamMembers: get().teamMembers.map((m) => (m.id === id ? updatedMember : m)) });
    const baseUrl = getAppOrigin();
    return { inviteLink: `${baseUrl}/invite?token=${token}&email=${encodeURIComponent(member.email)}&role=${member.role}` };
  },

  cancelInvitation: async (id) => {
    await get().removeTeamMember(id);
  },

  // Activity Tracking Actions
  logActivity: async (activityData) => {
    const newActivity: LeadActivity = {
      id: generateId(),
      companyId: activityData.companyId,
      clientId: activityData.clientId,
      leadId: activityData.leadId,
      contactId: activityData.contactId,
      prospectName: activityData.prospectName,
      companyName: activityData.companyName,
      type: activityData.type,
      title: activityData.title,
      notes: activityData.notes || '',
      recordedBy: activityData.recordedBy || 'Sanskar Anand',
      outreachSource: activityData.outreachSource || 'LinkedIn',
      campaign: activityData.campaign,
      metadata: activityData.metadata,
      createdAt: Date.now(),
    };

    const updatedActivities = [newActivity, ...get().activities];
    set({ activities: updatedActivities });
    await saveEntityToRevDB('activities', newActivity);

    // Derived updates on associated lead or company
    if (activityData.leadId) {
      const lead = get().leads.find((l) => l.id === activityData.leadId);
      if (lead) {
        const leadUpdates: Partial<LeadDeal> = {};
        const todayStr = new Date().toISOString().split('T')[0];

        if (activityData.type === 'message_sent') {
          leadUpdates.messageStatus = 'Sent';
          leadUpdates.lastContactDate = todayStr;
          if (lead.stage === 'New' || lead.stage === 'Verified' || lead.stage === 'Ready for Outreach') {
            leadUpdates.stage = 'Contacted';
          }
        } else if (activityData.type === 'reply_received' || activityData.type === 'positive_reply') {
          leadUpdates.messageStatus = 'Replied';
          leadUpdates.lastReplyDate = todayStr;
          if (activityData.type === 'positive_reply') {
            leadUpdates.isPositiveReply = true;
            leadUpdates.stage = 'Interested';
          } else if (lead.stage === 'Contacted' || lead.stage === 'Follow-up Due') {
            leadUpdates.stage = 'Replied';
          }
        } else if (activityData.type === 'connection_request_sent') {
          leadUpdates.connectionStatus = 'Sent';
        } else if (activityData.type === 'connection_request_accepted') {
          leadUpdates.connectionStatus = 'Accepted';
        } else if (activityData.type === 'meeting_booked') {
          leadUpdates.meetingStatus = 'Booked';
          leadUpdates.stage = 'Meeting Booked';
        } else if (activityData.type === 'meeting_completed') {
          leadUpdates.meetingStatus = 'Completed';
          leadUpdates.stage = 'Meeting Completed';
        } else if (activityData.type === 'proposal_sent') {
          leadUpdates.proposalStatus = 'Sent';
          leadUpdates.stage = 'Proposal Sent';
        } else if (activityData.type === 'deal_won') {
          leadUpdates.dealStatus = 'Won';
          leadUpdates.stage = 'Won';
          leadUpdates.closedAt = Date.now();
        } else if (activityData.type === 'deal_lost') {
          leadUpdates.dealStatus = 'Lost';
          leadUpdates.stage = 'Lost';
        }

        if (Object.keys(leadUpdates).length > 0) {
          await get().updateLead(lead.id, leadUpdates);
        }
      }
    }

    const targetClientId = activityData.clientId || (activityData.leadId ? get().leads.find((l) => l.id === activityData.leadId)?.clientId : undefined);
    if (typeof window !== 'undefined' && targetClientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'saveActivity', activity: newActivity, clientId: targetClientId }),
      }).catch(() => { });
    }

    return newActivity;
  },

  updateActivity: async (id, updates) => {
    const existing = get().activities.find((a) => a.id === id);
    if (!existing) return undefined;
    const updatedActivity: LeadActivity = { ...existing, ...updates };
    const updatedList = get().activities.map((a) => (a.id === id ? updatedActivity : a));
    set({ activities: updatedList });
    await saveEntityToRevDB('activities', updatedActivity);

    const targetClientId = updatedActivity.clientId || existing.clientId;
    if (typeof window !== 'undefined' && targetClientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'saveActivity', activity: updatedActivity, clientId: targetClientId }),
      }).catch(() => { });
    }

    return updatedActivity;
  },

  deleteActivity: async (id) => {
    const existing = get().activities.find((a) => a.id === id);
    const updated = get().activities.filter((a) => a.id !== id);
    set({ activities: updated });
    await deleteEntityFromRevDB('activities', id);

    const targetClientId = existing?.clientId;
    if (typeof window !== 'undefined' && targetClientId) {
      fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteActivity', id, clientId: targetClientId }),
      }).catch(() => { });
    }
  },

  // Outreach Sources Actions
  addOutreachSource: async (data) => {
    const newSource: OutreachSourceConfig = {
      id: generateId(),
      name: data.name,
      active: data.active ?? true,
      isCustom: true,
      icon: data.icon || 'Share2',
      color: data.color || '#4F46E5',
      description: data.description || '',
    };
    const updated = [...get().outreachSources, newSource];
    set({ outreachSources: updated });
    await saveEntityToRevDB('outreachSources', newSource);
    return newSource;
  },

  updateOutreachSource: async (id, updates) => {
    const updated = get().outreachSources.map((s) =>
      s.id === id ? { ...s, ...updates } : s
    );
    set({ outreachSources: updated });
    const target = updated.find((s) => s.id === id);
    if (target) await saveEntityToRevDB('outreachSources', target);
  },

  deleteOutreachSource: async (id) => {
    const updated = get().outreachSources.filter((s) => s.id !== id);
    set({ outreachSources: updated });
    await deleteEntityFromRevDB('outreachSources', id);
  },

  // Custom Operating Modules Actions
  setSelectedCustomModuleId: (id) => set({ selectedCustomModuleId: id }),
  setSelectedCustomRecordId: (id) => set({ selectedCustomRecordId: id }),

  addCustomModule: async (data) => {
    const id = `mod-${generateId()}`;
    const newModule: CustomModule = {
      id,
      name: data.name,
      slug: data.slug || data.name.toLowerCase().replace(/\s+/g, '-'),
      description: data.description || '',
      icon: data.icon || 'Folder',
      category: data.category || 'Operations',
      type: data.type || 'database',
      accessRoles: data.accessRoles || ['owner', 'admin', 'member', 'viewer'],
      fields: data.fields || [],
      stages: data.stages || [],
      views: data.views || [
        { id: generateId(), name: 'All Records', type: 'table', visibleFields: [] }
      ],
      relations: data.relations || [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [...get().customModules, newModule];
    set({ customModules: updated });
    await saveEntityToRevDB('customModules', newModule);
    return newModule;
  },

  updateCustomModule: async (id, updates) => {
    const updated = get().customModules.map((m) =>
      m.id === id ? { ...m, ...updates, updatedAt: Date.now() } : m
    );
    set({ customModules: updated });
    const target = updated.find((m) => m.id === id);
    if (target) await saveEntityToRevDB('customModules', target);
  },

  deleteCustomModule: async (id) => {
    const updated = get().customModules.filter((m) => m.id !== id);
    set({ customModules: updated });
    await deleteEntityFromRevDB('customModules', id);
    // Also remove associated records
    const remainingRecords = get().customRecords.filter((r) => r.moduleId !== id);
    set({ customRecords: remainingRecords });
  },

  duplicateCustomModule: async (id) => {
    const existing = get().customModules.find((m) => m.id === id);
    if (!existing) throw new Error('Module not found');
    const copy = await get().addCustomModule({
      name: `${existing.name} (Copy)`,
      slug: `${existing.slug}-copy-${Date.now()}`,
      description: existing.description,
      icon: existing.icon,
      category: existing.category,
      type: existing.type,
      accessRoles: [...existing.accessRoles],
      fields: existing.fields.map((f) => ({ ...f, id: generateId() })),
      stages: existing.stages.map((s) => ({ ...s, id: generateId() })),
      views: existing.views.map((v) => ({ ...v, id: generateId() })),
      relations: existing.relations ? [...existing.relations] : [],
    });
    return copy;
  },

  addCustomRecord: async (data) => {
    const newRecord: CustomRecord = {
      id: generateId(),
      moduleId: data.moduleId,
      title: data.title || 'Untitled Record',
      stageId: data.stageId,
      data: data.data || {},
      archived: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const updated = [newRecord, ...get().customRecords];
    set({ customRecords: updated });
    await saveEntityToRevDB('customRecords', newRecord);
    return newRecord;
  },

  updateCustomRecord: async (id, updates) => {
    const updated = get().customRecords.map((r) =>
      r.id === id ? { ...r, ...updates, updatedAt: Date.now() } : r
    );
    set({ customRecords: updated });
    const target = updated.find((r) => r.id === id);
    if (target) await saveEntityToRevDB('customRecords', target);
  },

  deleteCustomRecord: async (id) => {
    const updated = get().customRecords.filter((r) => r.id !== id);
    set({ customRecords: updated });
    await deleteEntityFromRevDB('customRecords', id);
  },

  archiveCustomRecord: async (id) => {
    await get().updateCustomRecord(id, { archived: true });
  },

  // Email Outreach Analytics Implementations
  addEmailOutreachRecord: async (data) => {
    const pos = Number(data.positiveReplies ?? data.interestedProspects ?? 0);
    const neg = Number(data.negativeReplies ?? data.notInterestedProspects ?? 0);
    const inb = Number(data.interestedNotBooked ?? data.interestedMeetingsNotBooked ?? 0);

    const newRecord: EmailOutreachStatsRecord = {
      id: generateId(),
      clientId: data.clientId,
      companyId: data.companyId,
      date: data.date || new Date().toISOString().split('T')[0],
      campaign: data.campaign || data.campaignName || 'Email Outreach',
      campaignName: data.campaign || data.campaignName || 'Email Outreach',
      recordedBy: data.recordedBy || 'Growth Specialist',
      notes: data.notes || '',
      // 15 Email Outreach Metrics
      totalProspectsContacted: Number(data.totalProspectsContacted || 0),
      newProspectsContacted: Number(data.newProspectsContacted || 0),
      totalEmailsSent: Number(data.totalEmailsSent || 0),
      emailsDelivered: Number(data.emailsDelivered || 0),
      emailsOpened: Number(data.emailsOpened || 0),
      followUpEmailsSent: Number(data.followUpEmailsSent || 0),
      emailsBounced: Number(data.emailsBounced || 0),
      emailsUnsubscribed: Number(data.emailsUnsubscribed || 0),
      totalRepliesReceived: Number(data.totalRepliesReceived || 0),
      noResponse: Number(data.noResponse || 0),
      positiveReplies: pos,
      negativeReplies: neg,
      interestedProspects: pos,
      notInterestedProspects: neg,
      neutralReplies: Number(data.neutralReplies || 0),
      qualifiedProspects: Number(data.qualifiedProspects || 0),
      prospectsAwaitingFollowUp: Number(data.prospectsAwaitingFollowUp || 0),
      // 8 Meeting Conversion Metrics
      meetingsBooked: Number(data.meetingsBooked || 0),
      interestedNotBooked: inb,
      interestedMeetingsNotBooked: inb,
      meetingsAwaitingConfirmation: Number(data.meetingsAwaitingConfirmation || 0),
      upcomingMeetings: Number(data.upcomingMeetings || 0),
      meetingsCompleted: Number(data.meetingsCompleted || 0),
      meetingsCancelled: Number(data.meetingsCancelled || 0),
      meetingsRescheduled: Number(data.meetingsRescheduled || 0),
      meetingNoShows: Number(data.meetingNoShows || 0),
      // 5 Sales Conversion Metrics
      dealsInProgress: Number(data.dealsInProgress || 0),
      dealsClosedWon: Number(data.dealsClosedWon || 0),
      dealsLost: Number(data.dealsLost || 0),
      revenueGenerated: Number(data.revenueGenerated || 0),
      potentialRevenue: Number(data.potentialRevenue || 0),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const updated = [newRecord, ...get().emailOutreachRecords];
    set({ emailOutreachRecords: updated });
    await saveEntityToRevDB('emailOutreachRecords', newRecord);

    if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
      try {
        await fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveEmailRecord',
            emailRecord: newRecord,
            clientId: newRecord.clientId,
          }),
        });
      } catch (err) {
        console.warn('Notice syncing email outreach record to cloud:', err);
      }
    }

    return newRecord;
  },

  updateEmailOutreachRecord: async (id, updates) => {
    let targetRecord: EmailOutreachStatsRecord | undefined;
    const updated = get().emailOutreachRecords.map((r): EmailOutreachStatsRecord => {
      if (r.id === id) {
        const positiveVal = updates.positiveReplies !== undefined
          ? Number(updates.positiveReplies)
          : updates.interestedProspects !== undefined
            ? Number(updates.interestedProspects)
            : r.positiveReplies;

        const negativeVal = updates.negativeReplies !== undefined
          ? Number(updates.negativeReplies)
          : updates.notInterestedProspects !== undefined
            ? Number(updates.notInterestedProspects)
            : r.negativeReplies;

        const interestedNotBookedVal = updates.interestedNotBooked !== undefined
          ? Number(updates.interestedNotBooked)
          : updates.interestedMeetingsNotBooked !== undefined
            ? Number(updates.interestedMeetingsNotBooked)
            : (r.interestedNotBooked || 0);

        targetRecord = {
          ...r,
          ...updates,
          campaign: updates.campaign || updates.campaignName || r.campaign,
          campaignName: updates.campaign || updates.campaignName || r.campaignName,
          totalProspectsContacted: updates.totalProspectsContacted !== undefined ? Number(updates.totalProspectsContacted) : r.totalProspectsContacted,
          newProspectsContacted: updates.newProspectsContacted !== undefined ? Number(updates.newProspectsContacted) : r.newProspectsContacted,
          totalEmailsSent: updates.totalEmailsSent !== undefined ? Number(updates.totalEmailsSent) : r.totalEmailsSent,
          emailsDelivered: updates.emailsDelivered !== undefined ? Number(updates.emailsDelivered) : r.emailsDelivered,
          emailsOpened: updates.emailsOpened !== undefined ? Number(updates.emailsOpened) : r.emailsOpened,
          followUpEmailsSent: updates.followUpEmailsSent !== undefined ? Number(updates.followUpEmailsSent) : r.followUpEmailsSent,
          emailsBounced: updates.emailsBounced !== undefined ? Number(updates.emailsBounced) : r.emailsBounced,
          emailsUnsubscribed: updates.emailsUnsubscribed !== undefined ? Number(updates.emailsUnsubscribed) : r.emailsUnsubscribed,
          totalRepliesReceived: updates.totalRepliesReceived !== undefined ? Number(updates.totalRepliesReceived) : r.totalRepliesReceived,
          noResponse: updates.noResponse !== undefined ? Number(updates.noResponse) : r.noResponse,
          positiveReplies: positiveVal,
          negativeReplies: negativeVal,
          interestedProspects: positiveVal,
          notInterestedProspects: negativeVal,
          neutralReplies: updates.neutralReplies !== undefined ? Number(updates.neutralReplies) : r.neutralReplies,
          qualifiedProspects: updates.qualifiedProspects !== undefined ? Number(updates.qualifiedProspects) : r.qualifiedProspects,
          prospectsAwaitingFollowUp: updates.prospectsAwaitingFollowUp !== undefined ? Number(updates.prospectsAwaitingFollowUp) : r.prospectsAwaitingFollowUp,
          meetingsBooked: updates.meetingsBooked !== undefined ? Number(updates.meetingsBooked) : (r.meetingsBooked || 0),
          interestedNotBooked: interestedNotBookedVal,
          interestedMeetingsNotBooked: interestedNotBookedVal,
          meetingsAwaitingConfirmation: updates.meetingsAwaitingConfirmation !== undefined ? Number(updates.meetingsAwaitingConfirmation) : (r.meetingsAwaitingConfirmation || 0),
          upcomingMeetings: updates.upcomingMeetings !== undefined ? Number(updates.upcomingMeetings) : (r.upcomingMeetings || 0),
          meetingsCompleted: updates.meetingsCompleted !== undefined ? Number(updates.meetingsCompleted) : (r.meetingsCompleted || 0),
          meetingsCancelled: updates.meetingsCancelled !== undefined ? Number(updates.meetingsCancelled) : (r.meetingsCancelled || 0),
          meetingsRescheduled: updates.meetingsRescheduled !== undefined ? Number(updates.meetingsRescheduled) : (r.meetingsRescheduled || 0),
          meetingNoShows: updates.meetingNoShows !== undefined ? Number(updates.meetingNoShows) : (r.meetingNoShows || 0),
          dealsInProgress: updates.dealsInProgress !== undefined ? Number(updates.dealsInProgress) : (r.dealsInProgress || 0),
          dealsClosedWon: updates.dealsClosedWon !== undefined ? Number(updates.dealsClosedWon) : (r.dealsClosedWon || 0),
          dealsLost: updates.dealsLost !== undefined ? Number(updates.dealsLost) : (r.dealsLost || 0),
          revenueGenerated: updates.revenueGenerated !== undefined ? Number(updates.revenueGenerated) : (r.revenueGenerated || 0),
          potentialRevenue: updates.potentialRevenue !== undefined ? Number(updates.potentialRevenue) : (r.potentialRevenue || 0),
          updatedAt: Date.now(),
        };
        return targetRecord;
      }
      return r;
    });

    set({ emailOutreachRecords: updated });
    if (targetRecord) {
      await saveEntityToRevDB('emailOutreachRecords', targetRecord);
      if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
        try {
          await fetch('/api/client-portal/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'saveEmailRecord',
              emailRecord: targetRecord,
              clientId: targetRecord.clientId,
            }),
          });
        } catch (err) {
          console.warn('Notice syncing email outreach update to cloud:', err);
        }
      }
    }

    return targetRecord;
  },

  deleteEmailOutreachRecord: async (id) => {
    const target = get().emailOutreachRecords.find((r) => r.id === id);
    const updated = get().emailOutreachRecords.filter((r) => r.id !== id);
    set({ emailOutreachRecords: updated });
    await deleteEntityFromRevDB('emailOutreachRecords', id);

    if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
      try {
        await fetch('/api/client-portal/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'deleteEmailRecord',
            recordId: id,
            clientId: target?.clientId,
          }),
        });
      } catch (err) {
        console.warn('Notice syncing email outreach deletion to cloud:', err);
      }
    }
  },

  getEmailOutreachSummary: (clientId, dateFilter = 'all', customRange) => {
    const effectiveClientId = clientId || get().portalClientId;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterdayStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;

    const weekAgoMs = Date.now() - 7 * 86400000;
    const monthAgoMs = Date.now() - 30 * 86400000;

    const filteredRecords = get().emailOutreachRecords.filter((r) => {
      if (effectiveClientId && r.clientId !== effectiveClientId) return false;

      const recDate = r.date ? (r.date.includes('T') ? r.date.split('T')[0] : r.date) : '';
      const recTime = r.date ? new Date(r.date).getTime() : r.createdAt;

      if (dateFilter === 'today') {
        return recDate === todayStr;
      }
      if (dateFilter === 'yesterday') {
        return recDate === yesterdayStr;
      }
      if (dateFilter === 'week') {
        return recTime >= weekAgoMs;
      }
      if (dateFilter === 'month') {
        return recTime >= monthAgoMs;
      }
      if (dateFilter === 'custom' && customRange?.start && customRange?.end) {
        return recDate >= customRange.start && recDate <= customRange.end;
      }
      return true;
    });

    const summary: EmailOutreachMetricsSummary = filteredRecords.reduce(
      (acc, r) => {
        // 15 Email Metrics
        acc.totalProspectsContacted += Number(r.totalProspectsContacted || 0);
        acc.newProspectsContacted += Number(r.newProspectsContacted || 0);
        acc.totalEmailsSent += Number(r.totalEmailsSent || 0);
        acc.emailsDelivered += Number(r.emailsDelivered || 0);
        acc.emailsOpened += Number(r.emailsOpened || 0);
        acc.followUpEmailsSent += Number(r.followUpEmailsSent || 0);
        acc.emailsBounced += Number(r.emailsBounced || 0);
        acc.emailsUnsubscribed += Number(r.emailsUnsubscribed || 0);
        acc.totalRepliesReceived += Number(r.totalRepliesReceived || 0);
        acc.noResponse += Number(r.noResponse || 0);
        const pos = Number(r.positiveReplies ?? r.interestedProspects ?? 0);
        const neg = Number(r.negativeReplies ?? r.notInterestedProspects ?? 0);
        acc.positiveReplies += pos;
        acc.negativeReplies += neg;
        acc.interestedProspects = (acc.interestedProspects || 0) + pos;
        acc.notInterestedProspects = (acc.notInterestedProspects || 0) + neg;
        acc.neutralReplies += Number(r.neutralReplies || 0);
        acc.qualifiedProspects += Number(r.qualifiedProspects || 0);
        acc.prospectsAwaitingFollowUp += Number(r.prospectsAwaitingFollowUp || 0);

        // 8 Meeting Conversion Metrics
        acc.meetingsBooked += Number(r.meetingsBooked || 0);
        const inb = Number(r.interestedNotBooked ?? r.interestedMeetingsNotBooked ?? 0);
        acc.interestedNotBooked += inb;
        acc.interestedMeetingsNotBooked = (acc.interestedMeetingsNotBooked || 0) + inb;
        acc.meetingsAwaitingConfirmation += Number(r.meetingsAwaitingConfirmation || 0);
        acc.upcomingMeetings += Number(r.upcomingMeetings || 0);
        acc.meetingsCompleted += Number(r.meetingsCompleted || 0);
        acc.meetingsCancelled += Number(r.meetingsCancelled || 0);
        acc.meetingsRescheduled += Number(r.meetingsRescheduled || 0);
        acc.meetingNoShows += Number(r.meetingNoShows || 0);

        // 5 Sales Conversion Metrics
        acc.dealsInProgress += Number(r.dealsInProgress || 0);
        acc.dealsClosedWon += Number(r.dealsClosedWon || 0);
        acc.dealsLost += Number(r.dealsLost || 0);
        acc.revenueGenerated += Number(r.revenueGenerated || 0);
        acc.potentialRevenue += Number(r.potentialRevenue || 0);

        return acc;
      },
      {
        totalProspectsContacted: 0,
        newProspectsContacted: 0,
        totalEmailsSent: 0,
        emailsDelivered: 0,
        emailsOpened: 0,
        followUpEmailsSent: 0,
        emailsBounced: 0,
        emailsUnsubscribed: 0,
        totalRepliesReceived: 0,
        noResponse: 0,
        positiveReplies: 0,
        negativeReplies: 0,
        interestedProspects: 0,
        notInterestedProspects: 0,
        neutralReplies: 0,
        qualifiedProspects: 0,
        prospectsAwaitingFollowUp: 0,
        meetingsBooked: 0,
        interestedNotBooked: 0,
        interestedMeetingsNotBooked: 0,
        meetingsAwaitingConfirmation: 0,
        upcomingMeetings: 0,
        meetingsCompleted: 0,
        meetingsCancelled: 0,
        meetingsRescheduled: 0,
        meetingNoShows: 0,
        dealsInProgress: 0,
        dealsClosedWon: 0,
        dealsLost: 0,
        revenueGenerated: 0,
        potentialRevenue: 0,
        emailDeliveryRate: 0,
        emailOpenRate: 0,
        replyRate: 0,
        positiveReplyRate: 0,
        bounceRate: 0,
        meetingBookingRate: 0,
        meetingCompletionRate: 0,
        dealClosingRate: 0,
      }
    );

    // Automatic Performance Rates (Zero-Division Safe)
    const emailDeliveryRate = summary.totalEmailsSent > 0
      ? Number(((summary.emailsDelivered / summary.totalEmailsSent) * 100).toFixed(1))
      : 0;

    const emailOpenRate = summary.emailsDelivered > 0
      ? Number(((summary.emailsOpened / summary.emailsDelivered) * 100).toFixed(1))
      : 0;

    const replyRate = summary.emailsDelivered > 0
      ? Number(((summary.totalRepliesReceived / summary.emailsDelivered) * 100).toFixed(1))
      : (summary.totalEmailsSent > 0 ? Number(((summary.totalRepliesReceived / summary.totalEmailsSent) * 100).toFixed(1)) : 0);

    const positiveReplyRate = summary.totalRepliesReceived > 0
      ? Number(((summary.positiveReplies / summary.totalRepliesReceived) * 100).toFixed(1))
      : 0;

    const bounceRate = summary.totalEmailsSent > 0
      ? Number(((summary.emailsBounced / summary.totalEmailsSent) * 100).toFixed(1))
      : 0;

    const meetingBookingRate = summary.totalProspectsContacted > 0
      ? Number(((summary.meetingsBooked / summary.totalProspectsContacted) * 100).toFixed(1))
      : (summary.positiveReplies > 0 ? Number(((summary.meetingsBooked / summary.positiveReplies) * 100).toFixed(1)) : 0);

    const meetingCompletionRate = summary.meetingsBooked > 0
      ? Number(((summary.meetingsCompleted / summary.meetingsBooked) * 100).toFixed(1))
      : 0;

    const totalClosedOrLost = summary.dealsClosedWon + summary.dealsLost;
    const dealClosingRate = totalClosedOrLost > 0
      ? Number(((summary.dealsClosedWon / totalClosedOrLost) * 100).toFixed(1))
      : (summary.dealsInProgress + summary.dealsClosedWon > 0
        ? Number(((summary.dealsClosedWon / (summary.dealsInProgress + summary.dealsClosedWon)) * 100).toFixed(1))
        : 0);

    return {
      ...summary,
      emailDeliveryRate,
      emailOpenRate,
      replyRate,
      positiveReplyRate,
      bounceRate,
      meetingBookingRate,
      meetingCompletionRate,
      dealClosingRate,
    };
  },

  exportLeadsToCSV: () => {
    const leads = get().leads;
    const companiesMap = new Map(get().companies.map((c) => [c.id, c]));
    const contactsMap = new Map(get().contacts.map((ct) => [ct.id, ct]));

    const headers = [
      'Lead Title',
      'Stage',
      'Value (USD)',
      'Assigned To',
      'Next Follow-Up',
      'Company Name',
      'Website',
      'Industry',
      'Verification Status',
      'Contact Name',
      'Contact Title',
      'Contact Email',
    ];

    const rows = leads.map((l) => {
      const comp = companiesMap.get(l.companyId);
      const cont = l.primaryContactId ? contactsMap.get(l.primaryContactId) : undefined;
      return [
        `"${l.title}"`,
        `"${l.stage}"`,
        l.value,
        `"${l.assignedTo}"`,
        `"${l.nextFollowUpDate || ''}"`,
        `"${comp?.name || ''}"`,
        `"${comp?.website || ''}"`,
        `"${comp?.industry || ''}"`,
        `"${comp?.verificationStatus || ''}"`,
        `"${cont?.name || ''}"`,
        `"${cont?.title || ''}"`,
        `"${cont?.email || ''}"`,
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  },
}));
