'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Flame,
  Globe,
  Layers,
  LogOut,
  Mail,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { computeKpiMetric, KpiMetricResult } from '@/lib/clientPortalKpi';
import { OutreachPerformanceCard } from './OutreachPerformanceCard';
import { MeetingManagementDashboard } from './MeetingManagementDashboard';
import { SalesPipelineDashboard } from './SalesPipelineDashboard';
import { EmailOutreachAnalytics } from './EmailOutreachAnalytics';
import { CombinedOutreachOverview } from './CombinedOutreachOverview';
import { ClientDashboardRedesign } from './ClientDashboardRedesign';
import { Meeting, LeadDeal, LeadActivity } from '@/types/revrecovery';

export { computeKpiMetric };
export type { KpiMetricResult };

export const ClientPortalView: React.FC = () => {
  const {
    clients,
    companies,
    meetings: storeMeetings,
    leads: storeLeads,
    activities: storeActivities,
    portalClientId,
    setPortalClientId,
    portalClientUser,
    setPortalClientUser,
    isClientPortalMode,
    setIsClientPortalMode,
    portalDateFilter,
    setPortalDateFilter,
    getClientPortalData,
    setActiveModule,
    fetchClientPortalDataFromCloud,
    teamMembers,
    addMeeting,
    updateMeeting,
    deleteMeeting,
    addLead,
    updateLead,
    deleteLead,
    logActivity,
    updateActivity,
    deleteActivity,
    updateClientPortalSettings,
    getEmailOutreachSummary,
  } = useRevRecoveryStore();

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'campaigns' | 'meetings' | 'projects' | 'documents'>('overview');
  const [outreachChannelView, setOutreachChannelView] = useState<'combined' | 'linkedin' | 'email'>('combined');
  const [campaignsSubView, setCampaignsSubView] = useState<'pipeline' | 'prospects'>('pipeline');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeadStage, setSelectedLeadStage] = useState<string>('all');

  // Session fallback for client users on mobile or fresh sessions
  const sessionData = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('revrecovery_portal_session');
        if (raw) return JSON.parse(raw);
      } catch (e) {}
    }
    return null;
  }, []);

  // Determine current active client organization
  // For authenticated client users, portalClientUser.clientId is strictly authoritative.
  // For internal team preview mode, portalClientId is used. Cross-client fallback is forbidden.
  const activeClientId =
    portalClientUser?.clientId ||
    portalClientId ||
    sessionData?.clientId ||
    sessionData?.user?.clientId ||
    '';

  // Real-Time Background Synchronization:
  // 1. Fetch on mount immediately from Cloud Firestore
  // 2. Poll every 60 seconds in background when tab is visible (strictly within Firebase Spark quota)
  // 3. Auto-sync on window focus or document visibility change with minimum 30-second debounce
  const isSyncInFlightRef = React.useRef(false);
  const lastSyncTimeRef = React.useRef(0);

  useEffect(() => {
    if (!activeClientId) return;

    const clientEmail = portalClientUser?.email || sessionData?.user?.email || '';

    const syncLatestFromCloud = async () => {
      if (isSyncInFlightRef.current) return;
      isSyncInFlightRef.current = true;
      lastSyncTimeRef.current = Date.now();
      try {
        const syncResult = await fetchClientPortalDataFromCloud(activeClientId, clientEmail);
        if (syncResult && syncResult.user?.status === 'revoked') {
          if (typeof window !== 'undefined') {
            localStorage.removeItem('revrecovery_portal_session');
            window.location.href = '/client-portal/login';
          }
        }
      } catch (err) {
        // silent background sync failure handling
      } finally {
        isSyncInFlightRef.current = false;
      }
    };

    // Initial mount sync
    syncLatestFromCloud();

    // 60-second polling interval when tab is visible
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncLatestFromCloud();
      }
    }, 60000);

    // Debounced visibility / focus event listeners (at least 30s since last sync)
    const handleFocus = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        Date.now() - lastSyncTimeRef.current >= 30000
      ) {
        syncLatestFromCloud();
      }
    };
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastSyncTimeRef.current >= 30000
      ) {
        syncLatestFromCloud();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [activeClientId, portalClientUser?.email, sessionData?.user?.email, fetchClientPortalDataFromCloud]);

  const portalData = useMemo(() => {
    if (!activeClientId) return null;
    return getClientPortalData(activeClientId, portalDateFilter);
  }, [activeClientId, portalDateFilter, getClientPortalData, clients, storeMeetings, storeLeads]);

  const client =
    clients.find((c) => c.id === activeClientId) ||
    (portalData?.client && portalData.client.id === activeClientId ? portalData.client : null) ||
    (sessionData?.client && sessionData.client.id === activeClientId ? sessionData.client : null) ||
    null;
  const company =
    (client?.companyId ? companies.find((comp) => comp.id === client.companyId) : null) ||
    (portalData?.company && client && portalData?.client?.id === client.id ? portalData.company : null) ||
    (sessionData?.company && client && sessionData?.client?.id === client.id ? sessionData.company : null) ||
    (client
      ? {
          id: client.companyId || `comp-${client.id}`,
          name: portalClientUser?.clientName || (client.id === sessionData?.client?.id ? sessionData?.user?.clientName : undefined) || 'Client Organization',
          website: '',
          linkedinUrl: '',
          industry: 'Technology',
          country: 'United States',
          city: '',
          size: '11-50' as const,
          type: 'Client',
          servicesOffered: 'Outbound',
          icpCriteria: '',
          icpMatchStatus: 'matched' as const,
          researchSource: 'Portal Access',
          verificationStatus: 'Verified' as const,
          assignedResearcher: 'Account Manager',
          notes: '',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
      : null);

  const settings = portalData?.settings || client?.portalSettings;
  const opMetrics = client?.operationalMetrics;
  const metrics = portalData?.metrics || {
    leadsGenerated: opMetrics?.targetAccounts ?? 0,
    outreachSent: opMetrics?.contactsReached ?? 0,
    repliesReceived: opMetrics?.totalReplies ?? 0,
    positiveReplies: opMetrics?.positiveReplies ?? 0,
    qualifiedProspects: opMetrics?.qualifiedProspects ?? 0,
    meetingsBooked: opMetrics?.meetingsBooked ?? 0,
    meetingsCompleted: opMetrics?.meetingsCompleted ?? 0,
    conversions: opMetrics?.dealsClosed ?? 0,
    conversionRate: 0,
    dealsClosed: opMetrics?.dealsClosed ?? 0,
    revenueGenerated: opMetrics?.revenueGenerated ?? 0,
    targetAccounts: opMetrics?.targetAccounts ?? 0,
    contactsReached: opMetrics?.contactsReached ?? 0,
  };

  const leads = portalData?.leads || [];
  const meetings = portalData?.meetings || [];
  const projects = portalData?.projects || [];
  const activities = portalData?.activities || [];
  const sharedDocs = portalData?.sharedDocuments || [];

  // Filtered leads for campaign tab
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const matchesSearch =
        searchQuery === '' ||
        lead.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (lead.campaignName && lead.campaignName.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesStage = selectedLeadStage === 'all' || lead.stage === selectedLeadStage;
      return matchesSearch && matchesStage;
    });
  }, [leads, searchQuery, selectedLeadStage]);

  // Client Dashboard is STRICTLY read-only: all editing controls belong in the internal admin panel
  const canEdit = false;

  const handleUpdateTargets = async (newTargets: Record<string, number>) => {
    if (!activeClientId) return;
    const currentTargets = settings?.kpiTargets || {};
    await updateClientPortalSettings(activeClientId, {
      kpiTargets: {
        ...currentTargets,
        ...newTargets,
      },
    });
  };

  const handleAddMeeting = async (meetingData: Partial<Meeting>) => {
    if (!activeClientId) return;
    await addMeeting({
      ...meetingData,
      relatedClientId: activeClientId,
      relatedCompanyId: company?.id,
    });
  };

  const handleUpdateMeeting = async (id: string, updates: Partial<Meeting>) => {
    await updateMeeting(id, updates);
  };

  const handleDeleteMeeting = async (id: string) => {
    await deleteMeeting(id);
  };

  const handleAddDeal = async (dealData: Partial<LeadDeal>) => {
    if (!activeClientId) return;
    await addLead({
      ...dealData,
      clientId: activeClientId,
      companyId: company?.id,
    });
  };

  const handleUpdateDeal = async (id: string, updates: Partial<LeadDeal>) => {
    await updateLead(id, updates);
  };

  const handleDeleteDeal = async (id: string) => {
    await deleteLead(id);
  };

  const handleLogActivity = async (data: Omit<LeadActivity, 'id' | 'createdAt'>) => {
    if (!activeClientId) return;
    await logActivity({
      ...data,
      clientId: activeClientId,
      companyId: company?.id || `comp-${activeClientId}`,
    });
  };

  const handleUpdateActivity = async (id: string, updates: Partial<LeadActivity>) => {
    await updateActivity(id, updates);
  };

  const handleDeleteActivity = async (id: string) => {
    await deleteActivity(id);
  };

  const handleExitPreview = () => {
    setIsClientPortalMode(false);
    setPortalClientUser(null);
    setActiveModule('clients');
  };

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('revrecovery_portal_session');
    }
    setPortalClientUser(null);
    setPortalClientId(null);
    setIsClientPortalMode(false);
    if (typeof window !== 'undefined') {
      window.location.href = '/client-portal/login';
    }
  };

  // If no client exists or selected
  if (!client || !company) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-8 text-center bg-background">
        <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-4">
          <Briefcase className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-foreground">No Client Organization Selected</h2>
        <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-6">
          Please select a client account in the RevRecovery internal dashboard to view their dedicated portal.
        </p>
        <button
          onClick={portalClientUser ? handleSignOut : handleExitPreview}
          className="px-4 py-2 text-xs font-semibold rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 transition-colors"
        >
          {portalClientUser ? 'Back to Portal Login' : 'Return to Internal Workspace'}
        </button>
      </div>
    );
  }

  // Check if portal is disabled by internal team
  if (settings && !settings.enabled && !portalClientId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-8 text-center bg-background">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4">
          <Shield className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-foreground">Portal Currently Offline</h2>
        <p className="text-xs text-muted-foreground max-w-md mt-1 mb-6">
          Access to the {company.name} Client Portal is currently paused by your RevRecovery account team.
          Please reach out to your account executive for immediate assistance.
        </p>
        <button
          onClick={handleExitPreview}
          className="px-4 py-2 text-xs font-semibold rounded-xl bg-muted text-foreground hover:bg-muted/80 transition-colors"
        >
          Return to Workspace
        </button>
      </div>
    );
  }

  const handleRefreshCloudData = async () => {
    if (!activeClientId || isSyncing) return;
    setIsSyncing(true);
    setSyncNotice('Syncing with Cloud Firestore...');
    try {
      const email = portalClientUser?.email || sessionData?.user?.email || '';
      const result = await fetchClientPortalDataFromCloud(activeClientId, email);
      if (result && result.success) {
        setSyncNotice('Synced with Cloud Firestore');
      } else {
        setSyncNotice('Data is up to date');
      }
    } catch (e) {
      setSyncNotice('Sync failed');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncNotice(null), 3000);
    }
  };

  // Calculate KPI progress percentages and verified status
  const kpiTargets = settings?.kpiTargets || {};
  const outreachTarget = kpiTargets.monthlyOutreach || 500;
  const leadsTarget = kpiTargets.monthlyLeads || 250;
  const meetingsTarget = kpiTargets.monthlyMeetings || 15;
  const qualifiedTarget = kpiTargets.monthlyQualified || 30;

  const isOutreachVerified = Boolean(
    (settings as any)?.verifiedDeliveries?.outreach ||
    (activities.filter((a) => a.type === 'message_sent' || a.type === 'connection_request_sent' || (a.title && a.title.toLowerCase().includes('outreach'))).length >= outreachTarget && outreachTarget > 0)
  );

  const verifiedLeadsCount = leads.filter((l) => (l as any).verificationStatus === 'Verified' || (l as any).verified === true).length;
  const isLeadsVerified = Boolean(
    (settings as any)?.verifiedDeliveries?.leads ||
    (verifiedLeadsCount >= leadsTarget && leadsTarget > 0)
  );

  const verifiedQualifiedCount = leads.filter((l) => l.stage === 'Qualified' || l.stage === 'Meeting Booked' || l.stage === 'Meeting Completed' || l.stage === 'Won').length;
  const isQualifiedVerified = Boolean(
    (settings as any)?.verifiedDeliveries?.qualified ||
    (verifiedQualifiedCount >= qualifiedTarget && qualifiedTarget > 0)
  );

  const verifiedMeetingsCount = meetings.filter((m) => m.outcome === 'Completed' || (m as any).status === 'Completed').length;
  const isMeetingsVerified = Boolean(
    (settings as any)?.verifiedDeliveries?.meetings ||
    (verifiedMeetingsCount >= meetingsTarget && meetingsTarget > 0) ||
    (metrics.meetingsCompleted >= meetingsTarget && meetingsTarget > 0)
  );

  const outreachKpi = computeKpiMetric(metrics.outreachSent, outreachTarget, isOutreachVerified);
  const leadsKpi = computeKpiMetric(metrics.leadsGenerated, leadsTarget, isLeadsVerified);
  const qualifiedKpi = computeKpiMetric(metrics.qualifiedProspects, qualifiedTarget, isQualifiedVerified);
  const meetingsKpi = computeKpiMetric(metrics.meetingsBooked, meetingsTarget, isMeetingsVerified);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
      {/* Top Banner: Internal Team Preview Notice (if previewing from internal admin mode) */}
      {!portalClientUser && (
        <div className="bg-sky-500/15 border-b border-sky-500/25 px-4 py-2 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-medium">
            <Eye className="w-3.5 h-3.5" />
            <span>
              Internal Team Preview Mode: Viewing Client Portal for <strong className="font-bold text-foreground">{company.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              Client sees only authorized metrics, campaigns & reports
            </span>
            <button
              onClick={handleExitPreview}
              className="px-3 py-1 bg-sky-500 text-white rounded-lg font-medium text-[11px] hover:bg-sky-600 transition-colors"
            >
              Exit Preview
            </button>
          </div>
        </div>
      )}

      {/* Client Portal Header */}
      <header className="p-4 sm:px-6 border-b border-border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center font-bold text-accent text-lg">
            {company.name.charAt(0)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold text-foreground">{company.name} Client Portal</h1>
              <span className="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-500 font-semibold font-mono">
                RevRecovery Verified
              </span>
              <span className="px-2 py-0.5 text-[10px] rounded-full bg-sky-500/15 text-sky-500 font-semibold font-mono">
                Status: {portalData?.campaignStatus || 'Active'}
              </span>
              <span className="px-2 py-0.5 text-[10px] rounded-full bg-muted text-muted-foreground font-mono">
                Period: {portalData?.reportingPeriod || 'Current Period'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {company.industry} • Outbound Pipeline & Executive Meeting Dashboard
            </p>
          </div>
        </div>

        {/* Date Filters & User Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Range Selector */}
          <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs">
            {(['today', 'week', 'month', 'quarter', 'all'] as const).map((range) => (
              <button
                key={range}
                onClick={() => setPortalDateFilter(range)}
                className={`px-2.5 py-1 rounded-lg capitalize font-medium transition-colors ${
                  portalDateFilter === range
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {range === 'all' ? 'All Time' : range}
              </button>
            ))}
          </div>

          {/* Cloud Sync Button */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleRefreshCloudData}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-medium transition-colors disabled:opacity-50"
              title="Sync latest metrics from Cloud Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-accent' : 'text-muted-foreground'}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync Cloud'}</span>
            </button>
            {syncNotice && (
              <span className="text-[10px] text-accent animate-pulse font-mono hidden md:inline">
                {syncNotice}
              </span>
            )}
          </div>

          {/* User Profile / Exit Button */}
          {portalClientUser ? (
            <div className="flex items-center gap-2 pl-2 border-l border-border">
              <div className="text-right hidden sm:block">
                <span className="text-xs font-semibold text-foreground block">{portalClientUser.name}</span>
                <span className="text-[10px] text-muted-foreground capitalize font-mono">
                  {portalClientUser.role.replace('_', ' ')}
                </span>
              </div>
              <button
                onClick={handleSignOut}
                className="p-2 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors"
                title="Log Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleExitPreview}
              className="px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-colors"
            >
              Exit Portal
            </button>
          )}
        </div>
      </header>

      {/* Sub-Navigation Tabs */}
      <div className="border-b border-border bg-muted/20 px-4 sm:px-6 flex items-center justify-between shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 sm:gap-4 text-xs font-medium py-1">
          {[
            { id: 'overview', label: 'Executive Overview', icon: <TrendingUp className="w-3.5 h-3.5" /> },
            { id: 'campaigns', label: 'Outreach & Leads', icon: <Target className="w-3.5 h-3.5" /> },
            { id: 'meetings', label: 'Meetings Booked', icon: <Calendar className="w-3.5 h-3.5" />, badge: metrics.meetingsBooked },
            { id: 'projects', label: 'Deliverables & Sprints', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'documents', label: 'Shared Reports & Strategy', icon: <FileText className="w-3.5 h-3.5" /> },
          ].map((tab) => {
            const isAllowed = settings?.allowedTabs.includes(tab.id as any) ?? true;
            if (!isAllowed) return null;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-accent text-accent font-semibold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-accent/15 text-accent font-bold">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Portal Content Container */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {/* ========================================================= */}
        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {/* ========================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Shared Guidance / Account Briefing Banner if set */}
            {settings?.sharedNotes && (
              <div className="p-4 rounded-2xl border border-accent/20 bg-accent/5 flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <h4 className="font-semibold text-accent">Campaign Briefing & Account Update</h4>
                  <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">{settings.sharedNotes}</p>
                </div>
              </div>
            )}

            {/* Redesigned Clean, Minimal, Modern B2B SaaS Dashboard */}
            <ClientDashboardRedesign
              client={client}
              company={company}
              portalUser={portalClientUser}
              isClientUser={true}
              onRefreshCloud={handleRefreshCloudData}
              onSignOut={handleSignOut}
              onExitPreview={handleExitPreview}
              isSyncing={isSyncing}
              syncNotice={syncNotice}
              embedded={true}
            />
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: OUTREACH & LEADS PIPELINE */}
        {/* ========================================================= */}
        {activeTab === 'campaigns' && (
          <div className="space-y-4">
            {/* Sub-view switcher: Sales Pipeline vs Prospect Table */}
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <button
                onClick={() => setCampaignsSubView('pipeline')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  campaignsSubView === 'pipeline'
                    ? 'bg-accent text-accent-foreground shadow-xs'
                    : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                Sales Pipeline & Deals ({leads.length})
              </button>
              <button
                onClick={() => setCampaignsSubView('prospects')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  campaignsSubView === 'prospects'
                    ? 'bg-accent text-accent-foreground shadow-xs'
                    : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                }`}
              >
                Prospect Directory & Activity Log ({filteredLeads.length})
              </button>
            </div>

            {campaignsSubView === 'pipeline' ? (
              <SalesPipelineDashboard
                deals={leads}
                clientId={activeClientId}
                canEdit={canEdit}
                teamMembers={teamMembers}
                onAddDeal={handleAddDeal}
                onUpdateDeal={handleUpdateDeal}
                onDeleteDeal={handleDeleteDeal}
              />
            ) : (
              <div className="space-y-4">
                {/* Filter & Search Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-border bg-card">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search prospects or campaign names..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-muted/40 border border-border rounded-xl focus:outline-hidden focus:ring-1 focus:ring-accent"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                    <select
                      value={selectedLeadStage}
                      onChange={(e) => setSelectedLeadStage(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-muted/40 border border-border rounded-xl text-foreground font-medium"
                    >
                      <option value="all">All Pipeline Stages</option>
                      <option value="New">New</option>
                      <option value="Contacted">Contacted</option>
                      <option value="Replied">Replied</option>
                      <option value="Interested">Interested</option>
                      <option value="Qualified">Qualified</option>
                      <option value="Meeting Booked">Meeting Booked</option>
                      <option value="Won">Converted (Won)</option>
                    </select>
                  </div>
                </div>

                {/* Leads Table */}
                {filteredLeads.length === 0 ? (
                  <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card text-muted-foreground text-xs space-y-2">
                    <Target className="w-8 h-8 mx-auto text-muted-foreground/60" />
                    <h4 className="font-bold text-foreground text-sm">No Prospect Leads Found</h4>
                    <p className="max-w-md mx-auto text-muted-foreground">
                      {leads.length === 0
                        ? `No outbound leads have been associated with ${company.name} for this filter period yet. When the research team uploads and contacts prospects, they will appear in this pipeline view.`
                        : 'No leads match the selected search filters.'}
                    </p>
                  </div>
                ) : (
                  <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/40 border-b border-border text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">
                          <tr>
                            <th className="py-3 px-4">Opportunity / Prospect</th>
                            <th className="py-3 px-4">Stage</th>
                            <th className="py-3 px-4">Channel</th>
                            <th className="py-3 px-4">Campaign</th>
                            <th className="py-3 px-4">Outreach Status</th>
                            <th className="py-3 px-4 text-right">Meeting</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y border-border font-medium">
                          {filteredLeads.map((lead) => (
                            <tr key={lead.id} className="hover:bg-muted/20 transition-colors">
                              <td className="py-3 px-4">
                                <span className="font-semibold text-foreground block">{lead.title}</span>
                                <span className="text-[11px] text-muted-foreground font-mono">ID: {lead.id.slice(0, 8)}</span>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    lead.stage === 'Won'
                                      ? 'bg-emerald-500/15 text-emerald-500'
                                      : lead.stage === 'Meeting Booked' || lead.stage === 'Interested'
                                      ? 'bg-sky-500/15 text-sky-500'
                                      : 'bg-muted text-muted-foreground'
                                  }`}
                                >
                                  {lead.stage}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-muted-foreground">{lead.outreachChannel || 'Email'}</td>
                              <td className="py-3 px-4 text-muted-foreground">{lead.campaignName || 'General Outreach'}</td>
                              <td className="py-3 px-4">
                                <span className="text-[11px] text-foreground font-medium">
                                  {lead.messageStatus || lead.connectionStatus || 'Initiated'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {lead.meetingStatus && lead.meetingStatus !== 'None' ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-pink-500/15 text-pink-500">
                                    {lead.meetingStatus}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground text-[11px]">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: MEETINGS SCHEDULE */}
        {/* ========================================================= */}
        {activeTab === 'meetings' && (
          <MeetingManagementDashboard
            meetings={meetings}
            clientId={activeClientId}
            canEdit={canEdit}
            teamMembers={teamMembers}
            onAddMeeting={handleAddMeeting}
            onUpdateMeeting={handleUpdateMeeting}
            onDeleteMeeting={handleDeleteMeeting}
          />
        )}

        {/* ========================================================= */}
        {/* TAB 4: DELIVERABLES & SPRINTS */}
        {/* ========================================================= */}
        {activeTab === 'projects' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-border bg-card">
              <h3 className="text-sm font-bold text-foreground">Delivery Sprints & Milestones</h3>
              <p className="text-xs text-muted-foreground">
                Roadmap milestones and operational checkpoints tracked by the RevRecovery delivery team
              </p>
            </div>

            {projects.length === 0 ? (
              <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card text-muted-foreground text-xs space-y-2">
                <Layers className="w-8 h-8 mx-auto text-muted-foreground/60" />
                <h4 className="font-bold text-foreground text-sm">No Delivery Sprints Active</h4>
                <p className="max-w-md mx-auto text-muted-foreground">
                  Sprint deliverables and milestone completions will be documented here as delivery progresses.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {projects.map((p) => {
                  const completedMilestones = p.milestones.filter((m) => m.completed).length;
                  const totalMilestones = p.milestones.length;
                  const pct = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

                  return (
                    <div key={p.id} className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-foreground">{p.name}</h4>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                              {p.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>
                        </div>
                        <div className="text-right sm:shrink-0">
                          <span className="text-xs font-mono font-bold text-foreground">
                            {completedMilestones} of {totalMilestones} Completed
                          </span>
                          <span className="text-[11px] text-muted-foreground block">
                            Target: {p.targetDate}
                          </span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-accent h-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Milestone List */}
                      {p.milestones.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Deliverable Milestones
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {p.milestones.map((m) => (
                              <div
                                key={m.id}
                                className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                                  m.completed
                                    ? 'bg-emerald-500/5 border-emerald-500/20 text-foreground'
                                    : 'bg-muted/20 border-border text-muted-foreground'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                      m.completed ? 'bg-emerald-500 text-white' : 'border border-border'
                                    }`}
                                  >
                                    {m.completed && <CheckCircle2 className="w-3 h-3 stroke-[3]" />}
                                  </div>
                                  <span className={m.completed ? 'font-medium' : ''}>{m.title}</span>
                                </div>
                                <span className="text-[10px] font-mono text-muted-foreground shrink-0 ml-2">
                                  {m.dueDate}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 5: SHARED STRATEGY & DOCUMENTS */}
        {/* ========================================================= */}
        {activeTab === 'documents' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-border bg-card">
              <h3 className="text-sm font-bold text-foreground">Executive Strategy & Compliance Documents</h3>
              <p className="text-xs text-muted-foreground">
                Official documents, ICP specifications, and monthly attribution summaries shared by RevRecovery
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {sharedDocs.map((doc) => (
                <div key={doc.id} className="p-4 rounded-2xl border border-border bg-card shadow-xs space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center text-accent">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground leading-snug">{doc.title}</h4>
                      <span className="text-[10px] text-muted-foreground font-mono block mt-0.5">
                        {doc.type} • Updated {new Date(doc.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                    <span className="text-emerald-500 font-semibold text-[11px] flex items-center gap-1">
                      <Shield className="w-3 h-3" />
                      Client Verified
                    </span>
                    <button
                      onClick={() => alert(`Document "${doc.title}" opened for view.`)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-muted hover:bg-muted/80 text-foreground transition-colors flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
