import {
  Client,
  ClientDiscoveryQuestionnaire,
  ClientPortalSettings,
  Company,
  LeadActivity,
  LeadDeal,
  Meeting,
  Project,
  RevTask,
} from '@/types/revrecovery';

export const DEFAULT_DISCOVERY_QUESTIONNAIRE: ClientDiscoveryQuestionnaire = {
  targetMarket: '',
  idealCustomerProfile: '',
  targetGeographies: '',
  dealSizeAverage: '',
  currentSalesProcess: '',
  monthlyMeetingGoal: '',
  monthlyBudget: '',
  constraintsAndRequirements: '',
};

export const DEFAULT_PORTAL_SETTINGS: ClientPortalSettings = {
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

/**
 * Normalizes a Client record loaded from Firestore, IndexedDB, or API payloads
 * so legacy or partially-written documents satisfy array & nested object invariants
 * without deleting or overwriting existing stored fields.
 */
export function normalizeClientRecord(raw: Partial<Client> & { id: string }): Client {
  const rawSettings = raw.portalSettings;
  const normalizedSettings: ClientPortalSettings = {
    enabled: rawSettings?.enabled ?? DEFAULT_PORTAL_SETTINGS.enabled,
    allowedMetrics: Array.isArray(rawSettings?.allowedMetrics)
      ? rawSettings!.allowedMetrics
      : [...DEFAULT_PORTAL_SETTINGS.allowedMetrics],
    allowedTabs: Array.isArray(rawSettings?.allowedTabs)
      ? rawSettings!.allowedTabs
      : [...DEFAULT_PORTAL_SETTINGS.allowedTabs],
    kpiTargets: {
      ...DEFAULT_PORTAL_SETTINGS.kpiTargets,
      ...(rawSettings?.kpiTargets || {}),
    },
    sharedDocIds: Array.isArray(rawSettings?.sharedDocIds)
      ? rawSettings!.sharedDocIds
      : [],
    ...(rawSettings?.sharedNotes !== undefined ? { sharedNotes: rawSettings.sharedNotes } : {}),
  };

  const normalizedQuestionnaire: ClientDiscoveryQuestionnaire = {
    ...DEFAULT_DISCOVERY_QUESTIONNAIRE,
    ...(raw.discoveryQuestionnaire && typeof raw.discoveryQuestionnaire === 'object'
      ? raw.discoveryQuestionnaire
      : {}),
  };

  const now = Date.now();
  return {
    ...raw,
    id: raw.id,
    companyId: raw.companyId || `comp-${raw.id}`,
    servicesPurchased: Array.isArray(raw.servicesPurchased) ? raw.servicesPurchased : [],
    commercialTerms: typeof raw.commercialTerms === 'string' ? raw.commercialTerms : '',
    contractStatus: raw.contractStatus || 'Active',
    portalAccessStatus: raw.portalAccessStatus || 'Not Invited',
    monthlyValue: typeof raw.monthlyValue === 'number' ? raw.monthlyValue : Number(raw.monthlyValue) || 0,
    startDate: typeof raw.startDate === 'string' ? raw.startDate : '',
    renewalDate: typeof raw.renewalDate === 'string' ? raw.renewalDate : '',
    accountOwner: typeof raw.accountOwner === 'string' ? raw.accountOwner : 'Account Manager',
    currentObjectives: typeof raw.currentObjectives === 'string' ? raw.currentObjectives : '',
    successMetrics: typeof raw.successMetrics === 'string' ? raw.successMetrics : '',
    onboardingChecklist: Array.isArray(raw.onboardingChecklist) ? raw.onboardingChecklist : [],
    discoveryQuestionnaire: normalizedQuestionnaire,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    portalSettings: normalizedSettings,
    portalUserIds: Array.isArray(raw.portalUserIds) ? raw.portalUserIds : [],
    operationalMetrics:
      raw.operationalMetrics && typeof raw.operationalMetrics === 'object'
        ? { ...raw.operationalMetrics }
        : undefined,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export function normalizeCompanyRecord(raw: Partial<Company> & { id: string }): Company {
  const now = Date.now();
  return {
    ...raw,
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Client Account',
    website: typeof raw.website === 'string' ? raw.website : '',
    linkedinUrl: typeof raw.linkedinUrl === 'string' ? raw.linkedinUrl : '',
    industry: typeof raw.industry === 'string' ? raw.industry : 'B2B Services',
    country: typeof raw.country === 'string' ? raw.country : 'Global',
    city: typeof raw.city === 'string' ? raw.city : '',
    size: raw.size || '11-50',
    type: raw.type || 'Client',
    servicesOffered: typeof raw.servicesOffered === 'string' ? raw.servicesOffered : 'Outbound',
    icpCriteria: typeof raw.icpCriteria === 'string' ? raw.icpCriteria : '',
    icpMatchStatus: raw.icpMatchStatus || 'matched',
    researchSource: typeof raw.researchSource === 'string' ? raw.researchSource : 'Cloud Sync',
    verificationStatus: raw.verificationStatus || 'Verified',
    assignedResearcher: typeof raw.assignedResearcher === 'string' ? raw.assignedResearcher : 'Account Manager',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export function normalizeMeetingRecord(raw: Partial<Meeting> & { id: string }): Meeting {
  const now = Date.now();
  return {
    ...raw,
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : 'Meeting',
    type: raw.type || 'Client Sync',
    date: typeof raw.date === 'string' ? raw.date : '',
    time: typeof raw.time === 'string' ? raw.time : '',
    durationMinutes: typeof raw.durationMinutes === 'number' ? raw.durationMinutes : 30,
    attendees: Array.isArray(raw.attendees) ? raw.attendees : [],
    agenda: typeof raw.agenda === 'string' ? raw.agenda : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    decisions: typeof raw.decisions === 'string' ? raw.decisions : '',
    actionItems: Array.isArray(raw.actionItems) ? raw.actionItems : [],
    rescheduleHistory: Array.isArray(raw.rescheduleHistory) ? raw.rescheduleHistory : [],
    outcome: raw.outcome || 'Pending',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  } as Meeting;
}

export function normalizeLeadRecord(raw: Partial<LeadDeal> & { id: string }): LeadDeal {
  const now = Date.now();
  return {
    ...raw,
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : 'Untitled Lead',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    customFields:
      raw.customFields && typeof raw.customFields === 'object' ? raw.customFields : {},
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  } as LeadDeal;
}

export function normalizeActivityRecord(raw: Partial<LeadActivity> & { id: string }): LeadActivity {
  return {
    ...raw,
    id: raw.id,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  } as LeadActivity;
}

export function normalizeTaskRecord(raw: Partial<RevTask> & { id: string }): RevTask {
  return {
    ...raw,
    id: raw.id,
    labels: Array.isArray(raw.labels) ? raw.labels : [],
    subtasks: Array.isArray(raw.subtasks) ? raw.subtasks : [],
  } as RevTask;
}

export function normalizeProjectRecord(raw: Partial<Project> & { id: string }): Project {
  return {
    ...raw,
    id: raw.id,
    teamMembers: Array.isArray(raw.teamMembers) ? raw.teamMembers : [],
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
  } as Project;
}
