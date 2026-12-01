'use client';

import React, { useState, useEffect } from 'react';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import {
  Briefcase,
  Building,
  CheckCircle2,
  Circle,
  FileText,
  Calendar,
  DollarSign,
  TrendingUp,
  FolderGit2,
  ExternalLink,
  ChevronRight,
  Plus,
  ShieldCheck,
  Edit,
  Save,
  MoreVertical,
  Archive,
  Trash2,
  Eye,
  RefreshCw,
  Pencil,
  Shield,
  Sliders,
  Lock,
  Users,
  Copy,
  Check,
  Mail,
  UserPlus,
  AlertCircle,
  BarChart2,
  PhoneCall,
  Award,
  Layers,
  Sparkles,
  Info,
  Key,
  KeyRound,
  EyeOff,
  X,
  Link2,
} from 'lucide-react';
import {
  Client,
  ClientDiscoveryQuestionnaire,
  ClientOperationalMetrics,
  ClientPortalUser,
  ClientRole,
  getClientPortalAccessStatus,
} from '@/types/revrecovery';
import { getClientPortalLoginUrl, sanitizePortalUrl } from '@/lib/domainConfig';
import { EditClientModal } from './EditClientModal';
import { DeleteClientModal } from './DeleteClientModal';
import { ClientPortalManageModal } from './ClientPortalManageModal';
import { AddClientModal } from './AddClientModal';
import { OutreachPerformanceCard } from './OutreachPerformanceCard';
import { MeetingManagementDashboard } from './MeetingManagementDashboard';
import { SalesPipelineDashboard } from './SalesPipelineDashboard';
import { EmailOutreachAnalytics } from './EmailOutreachAnalytics';
import { CombinedOutreachOverview } from './CombinedOutreachOverview';
import { ClientDashboardRedesign } from './ClientDashboardRedesign';
import { Meeting, LeadDeal } from '@/types/revrecovery';

type ClientDetailTab =
  | 'overview'
  | 'campaigns'
  | 'metrics'
  | 'meetings'
  | 'deals'
  | 'reports'
  | 'portal';

export const ClientsView: React.FC = () => {
  const {
    clients,
    companies,
    contacts,
    leads,
    meetings,
    projects,
    tasks,
    teamMembers,
    selectedClientId,
    setSelectedClientId,
    toggleOnboardingItem,
    updateDiscoveryQuestionnaire,
    updateClient,
    updateClientOperationalMetrics,
    archiveClient,
    restoreClient,
    deleteClient,
    setActiveModule,
    clientPortalUsers,
    inviteClientPortalUser,
    resendClientPortalInvitation,
    revokeClientPortalUser,
    restoreClientPortalUser,
    deleteClientPortalUser,
    updateClientPortalUserRole,
    updateClientPortalUser,
    updateClientPortalSettings,
    setPortalClientId,
    setIsClientPortalMode,
    addMeeting,
    updateMeeting,
    deleteMeeting,
    addLead,
    updateLead,
    deleteLead,
    activities,
    logActivity,
    updateActivity,
    deleteActivity,
    getClientPortalData,
    getEmailOutreachSummary,
    generateClientDirectLink,
    regenerateClientDirectLink,
    revokeClientDirectLink,
    configureClientDirectLinkExpiry,
  } = useRevRecoveryStore();

  const [activeTab, setActiveTab] = useState<ClientDetailTab>('overview');
  const [outreachChannelView, setOutreachChannelView] = useState<'combined' | 'linkedin' | 'email'>('combined');
  const [editingQuestionnaire, setEditingQuestionnaire] = useState(false);
  const [directoryFilter, setDirectoryFilter] = useState<'active' | 'archived'>('active');

  // Modals & Action State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [portalModalOpen, setPortalModalOpen] = useState(false);
  const [actionClient, setActionClient] = useState<Client | null>(null);
  const [openMenuClientId, setOpenMenuClientId] = useState<string | null>(null);

  // Filtered Client Sets
  const nonArchivedClients = clients.filter((c) => !c.archived);
  const archivedClients = clients.filter((c) => !!c.archived);
  const displayedClients = directoryFilter === 'active' ? nonArchivedClients : archivedClients;

  // Active client
  const activeClient =
    displayedClients.find((c) => c.id === selectedClientId) ||
    displayedClients[0] ||
    nonArchivedClients[0] ||
    null;
  const activeCompany = activeClient ? companies.find((c) => c.id === activeClient.companyId) : null;
  const activeContact = activeClient?.primaryContactId
    ? contacts.find((c) => c.id === activeClient.primaryContactId)
    : contacts.find((c) => c.companyId === activeClient?.companyId) || null;

  // Questionnaire form state
  const [qForm, setQForm] = useState<Partial<ClientDiscoveryQuestionnaire>>({});

  // Operational Metrics Form State (Internal Team Edit)
  const [metricsForm, setMetricsForm] = useState<Partial<ClientOperationalMetrics>>({});
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsSuccess, setMetricsSuccess] = useState<string | null>(null);
  const [isSavingMetrics, setIsSavingMetrics] = useState(false);

  // Client Portal Tab Local State
  const [portalInviteEmail, setPortalInviteEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalConfirmPassword, setPortalConfirmPassword] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [showPortalConfirmPassword, setShowPortalConfirmPassword] = useState(false);
  const [isSavingAccess, setIsSavingAccess] = useState(false);
  const [lastCreatedCredentials, setLastCreatedCredentials] = useState<{
    clientId: string;
    password?: string;
    portalUrl: string;
    email?: string;
  } | null>(null);
  const [copiedLoginLink, setCopiedLoginLink] = useState(false);
  const [copiedClientId, setCopiedClientId] = useState(false);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [portalActionError, setPortalActionError] = useState<string | null>(null);
  const [portalActionSuccess, setPortalActionSuccess] = useState<string | null>(null);

  // Direct Link Access State
  const [isGeneratingDirectLink, setIsGeneratingDirectLink] = useState(false);
  const [directLinkExpiryDays, setDirectLinkExpiryDays] = useState<number | null>(30);
  const [copiedDirectLink, setCopiedDirectLink] = useState(false);

  // Reset Password Modal State
  const [resetModalUser, setResetModalUser] = useState<ClientPortalUser | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetModalError, setResetModalError] = useState<string | null>(null);

  // Sync metrics form whenever activeClient changes
  useEffect(() => {
    if (activeClient) {
      const existing = activeClient.operationalMetrics;
      const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      setMetricsForm({
        reportingPeriod: existing?.reportingPeriod || currentMonthYear,
        campaignStatus: existing?.campaignStatus || 'Active',
        targetAccounts: existing?.targetAccounts ?? 0,
        contactsReached: existing?.contactsReached ?? 0,
        totalReplies: existing?.totalReplies ?? 0,
        positiveReplies: existing?.positiveReplies ?? 0,
        qualifiedProspects: existing?.qualifiedProspects ?? 0,
        meetingsBooked: existing?.meetingsBooked ?? 0,
        meetingsCompleted: existing?.meetingsCompleted ?? 0,
        dealsClosed: existing?.dealsClosed ?? 0,
        revenueGenerated: existing?.revenueGenerated ?? 0,
        internalNotes: existing?.internalNotes || '',
        updatedBy: existing?.updatedBy || activeClient.accountOwner || 'Sarah Jenkins',
      });
      setPortalInviteEmail(activeClient.contactEmail || activeContact?.email || '');
      setMetricsError(null);
      setMetricsSuccess(null);
      setPortalActionError(null);
      setPortalActionSuccess(null);
      setLastCreatedCredentials(null);
    }
  }, [activeClient?.id, activeClient?.contactEmail, activeContact?.email, activeTab]);

  const handleOpenQuestionnaire = (client: Client) => {
    setQForm(
      client.discoveryQuestionnaire || {
        targetMarket: 'Enterprise B2B',
        idealCustomerProfile: 'Founders / CROs of $2M-$50M ARR Tech Companies',
        targetGeographies: 'US & UK',
        dealSizeAverage: '$25,000 ARR',
        currentSalesProcess: 'Inbound only, no outbound',
        monthlyMeetingGoal: '15 qualified calls/month',
        monthlyBudget: '$6,500/mo',
        constraintsAndRequirements: 'Requires HIPAA compliance awareness',
      }
    );
    setEditingQuestionnaire(true);
  };

  const handleSaveQuestionnaire = async () => {
    if (!activeClient) return;
    await updateDiscoveryQuestionnaire(activeClient.id, {
      targetMarket: qForm.targetMarket || '',
      idealCustomerProfile: qForm.idealCustomerProfile || '',
      targetGeographies: qForm.targetGeographies || '',
      dealSizeAverage: qForm.dealSizeAverage || '',
      currentSalesProcess: qForm.currentSalesProcess || '',
      monthlyMeetingGoal: qForm.monthlyMeetingGoal || '',
      monthlyBudget: qForm.monthlyBudget || '',
      constraintsAndRequirements: qForm.constraintsAndRequirements || '',
    });
    setEditingQuestionnaire(false);
  };

  // Operational metrics save with numeric validation
  const handleSaveOperationalMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClient) return;

    // Validate numbers
    const numFields = [
      { key: 'targetAccounts', label: 'Target Accounts' },
      { key: 'contactsReached', label: 'Contacts Reached' },
      { key: 'totalReplies', label: 'Total Replies' },
      { key: 'positiveReplies', label: 'Positive Replies' },
      { key: 'qualifiedProspects', label: 'Qualified Prospects' },
      { key: 'meetingsBooked', label: 'Meetings Booked' },
      { key: 'meetingsCompleted', label: 'Meetings Completed' },
      { key: 'dealsClosed', label: 'Deals Closed' },
      { key: 'revenueGenerated', label: 'Revenue Generated' },
    ];

    for (const field of numFields) {
      const val = Number((metricsForm as any)[field.key]);
      if (isNaN(val) || val < 0) {
        setMetricsError(`${field.label} must be a valid non-negative number.`);
        return;
      }
    }

    if (Number(metricsForm.meetingsCompleted) > Number(metricsForm.meetingsBooked)) {
      setMetricsError('Meetings completed cannot exceed total meetings booked.');
      return;
    }

    setIsSavingMetrics(true);
    setMetricsError(null);
    setMetricsSuccess(null);

    try {
      await updateClientOperationalMetrics(activeClient.id, {
        ...metricsForm,
        updatedBy: activeClient.accountOwner || 'Sarah Jenkins',
      });
      setMetricsSuccess('Operational metrics saved and synced to database records successfully.');
      setTimeout(() => setMetricsSuccess(null), 4000);
    } catch (err: unknown) {
      setMetricsError(err instanceof Error ? err.message : 'Failed to save operational metrics.');
    } finally {
      setIsSavingMetrics(false);
    }
  };


  // Generate a strong random password helper
  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
    let pass = '';
    for (let i = 0; i < 9; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPortalPassword(`${pass}8!`);
    setShowPortalPassword(true);
  };

  // Copy Client ID handler
  const handleCopyClientId = () => {
    if (!activeClient) return;
    navigator.clipboard.writeText(activeClient.id);
    setCopiedClientId(true);
    setTimeout(() => setCopiedClientId(false), 2000);
  };

  // Revoke Client Access
  const handleRevokeClientAccess = async () => {
    if (!activeClient) return;
    setIsSavingAccess(true);
    setPortalActionError(null);
    setPortalActionSuccess(null);
    try {
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'revokeAccess',
          clientId: activeClient.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to revoke access.');
      }
      await updateClient(activeClient.id, {
        portalAccessStatus: 'Disabled',
        portalSettings: {
          ...(activeClient.portalSettings || {
            enabled: false,
            allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
            allowedTabs: ['overview', 'campaigns', 'meetings'],
            kpiTargets: {},
            sharedDocIds: [],
          }),
          enabled: false,
        },
      });
      setPortalActionSuccess(`Portal access for Client ID "${activeClient.id}" has been revoked.`);
    } catch (err: unknown) {
      setPortalActionError(err instanceof Error ? err.message : 'Failed to revoke access.');
    } finally {
      setIsSavingAccess(false);
    }
  };

  // Restore Client Access
  const handleRestoreClientAccess = async () => {
    if (!activeClient) return;
    setIsSavingAccess(true);
    setPortalActionError(null);
    setPortalActionSuccess(null);
    try {
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'restoreAccess',
          clientId: activeClient.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to restore access.');
      }
      await updateClient(activeClient.id, {
        portalAccessStatus: 'Active',
        portalSettings: {
          ...(activeClient.portalSettings || {
            enabled: true,
            allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
            allowedTabs: ['overview', 'campaigns', 'meetings'],
            kpiTargets: {},
            sharedDocIds: [],
          }),
          enabled: true,
        },
      });
      setPortalActionSuccess(`Portal access for Client ID "${activeClient.id}" has been restored.`);
    } catch (err: unknown) {
      setPortalActionError(err instanceof Error ? err.message : 'Failed to restore access.');
    } finally {
      setIsSavingAccess(false);
    }
  };

  // Set / Reset Client Password Handler
  const handleSaveClientAccess = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeClient) return;

    if (!portalPassword || portalPassword.length < 6) {
      setPortalActionError('Password must be at least 6 characters long.');
      return;
    }

    if (portalPassword !== portalConfirmPassword) {
      setPortalActionError('Password and Confirm Password do not match.');
      return;
    }

    setIsSavingAccess(true);
    setPortalActionError(null);
    setPortalActionSuccess(null);

    try {
      // Call server API to set client password and activate access in Firebase Auth + Firestore
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setPassword',
          clientId: activeClient.id,
          password: portalPassword,
          confirmPassword: portalConfirmPassword,
          name: activeCompany?.name || 'Client Representative',
          client: activeClient,
          company: activeCompany,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const detail = data?.diagnostic ? ` (${data.diagnostic})` : '';
        if (res.status === 403 && !data?.error?.includes('Clear Client Session')) {
          throw new Error(`${data?.error || 'Admin access blocked by an active Client Portal session.'}${detail}`);
        }
        throw new Error(`${data?.error || 'Failed to save client access password.'}${detail}`);
      }

      // create-access has already persisted the client in Firestore; update local Admin state cleanly
      await updateClient(
        activeClient.id,
        {
          portalAccessStatus: 'Active',
          portalUserIds: Array.isArray(data?.client?.portalUserIds)
            ? data.client.portalUserIds
            : activeClient.portalUserIds,
          portalSettings: {
            ...(activeClient.portalSettings || {
              enabled: true,
              allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
              allowedTabs: ['overview', 'campaigns', 'meetings'],
              kpiTargets: {},
              sharedDocIds: [],
            }),
            enabled: true,
          },
        },
        true
      );

      const portalUrl =
        sanitizePortalUrl(data.portalUrl) ||
        getClientPortalLoginUrl(undefined, activeClient.id);

      setLastCreatedCredentials({
        clientId: activeClient.id,
        password: portalPassword,
        portalUrl,
      });

      setPortalActionSuccess(
        `Portal password set and access activated for Client ID: ${activeClient.id}!`
      );
      setPortalPassword('');
      setPortalConfirmPassword('');
    } catch (err: unknown) {
      setPortalActionError(err instanceof Error ? err.message : 'Failed to save client access.');
    } finally {
      setIsSavingAccess(false);
    }
  };

  // Admin Direct Password Reset Handler (from modal)
  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClient) return;

    if (!resetNewPassword || resetNewPassword.length < 6) {
      setResetModalError('New password must be at least 6 characters long.');
      return;
    }

    if (resetNewPassword !== resetConfirmPassword) {
      setResetModalError('Password and Confirm Password do not match.');
      return;
    }

    setIsResettingPassword(true);
    setResetModalError(null);

    try {
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setPassword',
          clientId: activeClient.id,
          password: resetNewPassword,
          confirmPassword: resetConfirmPassword,
          client: activeClient,
          company: activeCompany,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to reset client password.');
      }

      if (resetModalUser) {
        await updateClientPortalUser(resetModalUser.id, {
          status: 'active',
        });
      }

      await updateClient(
        activeClient.id,
        {
          portalAccessStatus: 'Active',
          portalSettings: {
            ...(activeClient.portalSettings || {
              enabled: true,
              allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'],
              allowedTabs: ['overview', 'campaigns', 'meetings'],
              kpiTargets: {},
              sharedDocIds: [],
            }),
            enabled: true,
          },
        },
        true
      );

      const portalUrl =
        sanitizePortalUrl(data.portalUrl) ||
        getClientPortalLoginUrl(undefined, activeClient.id);

      setLastCreatedCredentials({
        clientId: activeClient.id,
        password: resetNewPassword,
        portalUrl,
      });

      setPortalActionSuccess(`Password for Client ID "${activeClient.id}" has been securely updated.`);
      setResetModalUser(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
    } catch (err: unknown) {
      setResetModalError(err instanceof Error ? err.message : 'Error resetting password.');
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Revoke Client Access Handler
  const handleRevokeAccess = async (user: ClientPortalUser) => {
    if (!activeClient) return;
    try {
      await revokeClientPortalUser(user.id);
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'revokeAccess',
          clientId: activeClient.id,
          email: user.email,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to revoke access.');
      }
      setPortalActionSuccess(`Client access revoked for ${user.email}.`);
    } catch (err: unknown) {
      setPortalActionError(err instanceof Error ? err.message : 'Failed to revoke access.');
    }
  };

  // Restore Client Access Handler
  const handleRestoreAccess = async (user: ClientPortalUser) => {
    if (!activeClient) return;
    try {
      await restoreClientPortalUser(user.id);
      const res = await fetch('/api/client-portal/create-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'restoreAccess',
          clientId: activeClient.id,
          email: user.email,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to restore access.');
      }
      setPortalActionSuccess(`Client access restored for ${user.email}.`);
    } catch (err: unknown) {
      setPortalActionError(err instanceof Error ? err.message : 'Failed to restore access.');
    }
  };

  // Copy login link handler
  const handleCopyLoginLink = (targetId?: string) => {
    const cId = targetId || activeClient?.id;
    if (!cId) return;
    const loginUrl = getClientPortalLoginUrl(undefined, cId);
    navigator.clipboard.writeText(loginUrl);
    setCopiedLoginLink(true);
    setTimeout(() => setCopiedLoginLink(false), 2000);
  };

  // Direct Link Handlers
  const handleGenerateDirectLink = async (days?: number | null) => {
    if (!activeClient) return;
    setIsGeneratingDirectLink(true);
    setPortalActionError(null);
    try {
      const expiry = days !== undefined ? days : directLinkExpiryDays;
      const link = await generateClientDirectLink(activeClient.id, expiry);
      setPortalActionSuccess(
        `Private access link generated for ${activeCompany?.name || 'client'}! Client can open this link to access their dashboard directly.`
      );
      if (link.url) {
        navigator.clipboard.writeText(link.url);
        setCopiedDirectLink(true);
        setTimeout(() => setCopiedDirectLink(false), 3000);
      }
    } catch (err: any) {
      setPortalActionError(err.message || 'Failed to generate direct access link.');
    } finally {
      setIsGeneratingDirectLink(false);
    }
  };

  const handleRegenerateDirectLink = async () => {
    if (!activeClient) return;
    if (typeof window !== 'undefined' && !window.confirm('Regenerating will immediately revoke the existing link. Are you sure you want to generate a new private link?')) {
      return;
    }
    setIsGeneratingDirectLink(true);
    setPortalActionError(null);
    try {
      const link = await regenerateClientDirectLink(activeClient.id, directLinkExpiryDays);
      setPortalActionSuccess(
        `New private access link generated! Previous link has been revoked.`
      );
      if (link.url) {
        navigator.clipboard.writeText(link.url);
        setCopiedDirectLink(true);
        setTimeout(() => setCopiedDirectLink(false), 3000);
      }
    } catch (err: any) {
      setPortalActionError(err.message || 'Failed to regenerate direct access link.');
    } finally {
      setIsGeneratingDirectLink(false);
    }
  };

  const handleRevokeDirectLink = async () => {
    if (!activeClient) return;
    if (typeof window !== 'undefined' && !window.confirm('Are you sure you want to revoke this client\'s private access link? Anyone using it will immediately be denied access.')) {
      return;
    }
    try {
      await revokeClientDirectLink(activeClient.id);
      setPortalActionSuccess('Private access link has been revoked.');
    } catch (err: any) {
      setPortalActionError(err.message || 'Failed to revoke direct access link.');
    }
  };

  const handleConfigureExpiry = async (days: number | null) => {
    if (!activeClient) return;
    setDirectLinkExpiryDays(days);
    try {
      await configureClientDirectLinkExpiry(activeClient.id, days);
      setPortalActionSuccess(
        days === null ? 'Link configured to never expire.' : `Link expiry updated to ${days} days.`
      );
    } catch (err: any) {
      setPortalActionError(err.message || 'Failed to update link expiry.');
    }
  };

  const handleCopyDirectLink = (url: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedDirectLink(true);
    setTimeout(() => setCopiedDirectLink(false), 2500);
  };

  // Copy full credentials message (Client ID, Password, and Portal Login URL)
  const handleCopyCredentialsMessage = () => {
    if (!activeClient) return;
    const cId = lastCreatedCredentials?.clientId || activeClient.id;
    const pwd = lastCreatedCredentials?.password || portalPassword || '(Set by Admin)';
    const cleanPortalUrl =
      (lastCreatedCredentials?.portalUrl ? sanitizePortalUrl(lastCreatedCredentials.portalUrl) : '') ||
      getClientPortalLoginUrl(undefined, cId);

    const msg = `RevRecovery Client Portal Credentials:

Client ID: ${cId}
Password: ${pwd}
Login URL: ${cleanPortalUrl}

Please sign in at the URL above using your Client ID and Password.`;

    navigator.clipboard.writeText(msg);
    setCopiedCredentials(true);
    setTimeout(() => setCopiedCredentials(false), 2500);
  };


  // Overall metrics
  const activeClientsCount = nonArchivedClients.filter((c) => c.contractStatus === 'Active').length;
  const totalRetainerMRR = nonArchivedClients
    .filter((c) => c.contractStatus === 'Active')
    .reduce((sum, c) => sum + (c.monthlyValue || 0), 0);

  // Active client calculations
  const clientLeads = activeClient
    ? leads.filter((l) => l.clientId === activeClient.id || l.companyId === activeClient.companyId)
    : [];
  const clientMeetings = activeClient
    ? meetings.filter(
        (m) => m.relatedClientId === activeClient.id || m.relatedCompanyId === activeClient.companyId
      )
    : [];
  const clientActivities = activeClient
    ? activities.filter(
        (a) => a.clientId === activeClient.id || a.companyId === activeClient.companyId
      )
    : [];
  const clientProjects = activeClient
    ? projects.filter((p) => p.clientId === activeClient.id)
    : [];
  const clientPortalData = activeClient ? getClientPortalData(activeClient.id) : null;
  const clientPortalUsersList = activeClient
    ? clientPortalUsers.filter(
        (u) =>
          u.clientId === activeClient.id ||
          activeClient.portalUserIds?.includes(u.id) ||
          (activeClient.contactEmail && u.email.toLowerCase() === activeClient.contactEmail.toLowerCase())
      )
    : [];

  const portalStatus = activeClient
    ? getClientPortalAccessStatus(activeClient, clientPortalUsers)
    : 'Not Invited';

  const portalBadgeStyle = (status: string) => {
    switch (status) {
      case 'Active':
        return 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30';
      case 'Invitation Pending':
        return 'bg-amber-500/15 text-amber-500 border-amber-500/30';
      case 'Revoked':
        return 'bg-rose-500/15 text-rose-500 border-rose-500/30';
      default:
        return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
      {/* Header */}
      <div className="p-4 border-b border-border bg-card flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold">Client Management & Operations</h1>
            <span className="px-2 py-0.5 text-xs rounded-full bg-emerald-500/15 text-emerald-500 font-semibold font-mono">
              {clients.length} accounts
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Internal RevRecovery client governance, operational performance tracking, and client portal access control
          </p>
        </div>

        {/* Top Controls & Add Client */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-3 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-muted/60 border border-border">
              <span className="text-muted-foreground">Active Retainers: </span>
              <span className="font-bold text-foreground">${totalRetainerMRR.toLocaleString()}/mo</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500">
              <span className="font-medium">Active Accounts: </span>
              <strong className="font-bold">{activeClientsCount}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Client</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Layout: Master List + Detail View */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Master Client Directory List */}
        <div className="w-80 border-r border-border bg-muted/20 flex flex-col overflow-y-auto shrink-0">
          <div className="p-3 border-b border-border bg-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Client Directory
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {displayedClients.length} accounts
              </span>
            </div>

            {/* Directory Filter Tabs */}
            <div className="flex items-center bg-muted p-0.5 rounded-lg border border-border text-[11px]">
              <button
                type="button"
                onClick={() => setDirectoryFilter('active')}
                className={`flex-1 py-1 rounded-md font-medium text-center transition-colors ${
                  directoryFilter === 'active'
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Active ({nonArchivedClients.length})
              </button>
              <button
                type="button"
                onClick={() => setDirectoryFilter('archived')}
                className={`flex-1 py-1 rounded-md font-medium text-center transition-colors ${
                  directoryFilter === 'archived'
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Archived ({archivedClients.length})
              </button>
            </div>
          </div>

          <div className="divide-y divide-border">
            {displayedClients.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
                <Building className="w-8 h-8 mx-auto text-muted-foreground/40" />
                <p>{directoryFilter === 'active' ? 'No active clients registered.' : 'No archived clients.'}</p>
                {directoryFilter === 'active' && (
                  <button
                    onClick={() => setAddModalOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs inline-flex items-center gap-1 mt-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create First Client</span>
                  </button>
                )}
              </div>
            ) : (
              displayedClients.map((client) => {
                const comp = companies.find((c) => c.id === client.companyId);
                const checklist = Array.isArray(client.onboardingChecklist)
                  ? client.onboardingChecklist
                  : [];
                const completedSteps = checklist.filter((s) => s.completed).length;
                const totalSteps = checklist.length;
                const onboardingPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
                const clientStatus = getClientPortalAccessStatus(client, clientPortalUsers);

                return (
                  <div
                    key={client.id}
                    onClick={() => {
                      setSelectedClientId(client.id);
                      setOpenMenuClientId(null);
                    }}
                    className={`p-3.5 hover:bg-muted/40 cursor-pointer transition-colors relative ${
                      activeClient?.id === client.id ? 'bg-card border-l-2 border-accent shadow-xs' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-sm text-foreground truncate max-w-[140px]">
                        {comp?.name || 'Client Account'}
                      </span>
                      <div className="flex items-center gap-1.5 relative">
                        {/* Portal Access Status Badge */}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${portalBadgeStyle(
                            clientStatus
                          )}`}
                          title={`Portal Access: ${clientStatus}`}
                        >
                          {clientStatus}
                        </span>

                        {/* 3-dots actions menu button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuClientId(openMenuClientId === client.id ? null : client.id);
                          }}
                          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                          title="Client Actions"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>

                        {/* Dropdown Menu */}
                        {openMenuClientId === client.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-full mt-1 w-40 bg-card border border-border rounded-xl shadow-xl py-1 z-30 space-y-0.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientId(client.id);
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 text-foreground"
                            >
                              <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                              <span>View Client</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionClient(client);
                                setEditModalOpen(true);
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 text-foreground"
                            >
                              <Pencil className="w-3.5 h-3.5 text-accent" />
                              <span>Edit Client</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientId(client.id);
                                setActiveTab('portal');
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 text-sky-500 font-medium"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>Portal Access</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPortalClientId(client.id);
                                setIsClientPortalMode(true);
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 text-foreground"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                              <span>Preview Portal</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (client.archived) {
                                  await restoreClient(client.id);
                                } else {
                                  await archiveClient(client.id);
                                }
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 text-foreground"
                            >
                              {client.archived ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>Restore Client</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="w-3.5 h-3.5 text-muted-foreground" />
                                  <span>Archive Client</span>
                                </>
                              )}
                            </button>
                            <div className="border-t border-border my-1" />
                            <button
                              type="button"
                              onClick={() => {
                                setActionClient(client);
                                setDeleteModalOpen(true);
                                setOpenMenuClientId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-rose-500/10 flex items-center gap-2 text-rose-500 font-medium"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Client</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-muted-foreground flex items-center justify-between">
                      <span className="font-medium text-foreground">
                        ${client.monthlyValue?.toLocaleString()}/mo
                      </span>
                      <span>Lead: {client.accountOwner}</span>
                    </div>

                    {/* Onboarding progress bar */}
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                        <span>Onboarding Protocol</span>
                        <span className="font-mono font-medium">{onboardingPct}%</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
                        <div
                          className="bg-accent h-full transition-all duration-300"
                          style={{ width: `${onboardingPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Pane */}
        {activeClient && activeCompany ? (
          <div className="flex-1 flex flex-col overflow-hidden bg-card">
            {/* Detail Sub-Navigation Header */}
            <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-muted/10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/20 flex items-center justify-center font-bold text-accent text-lg">
                  {activeCompany.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">{activeCompany.name}</h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${portalBadgeStyle(
                        portalStatus
                      )}`}
                    >
                      Portal: {portalStatus}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                    <span>{activeCompany.industry}</span>
                    <span>•</span>
                    <span>Account Lead: {activeClient.accountOwner}</span>
                    <span>•</span>
                    <span className="font-semibold text-emerald-500">
                      ${activeClient.monthlyValue?.toLocaleString()}/mo Retainer
                    </span>
                  </div>
                </div>
              </div>

              {/* 7 Dedicated Tabs Selector */}
              <div className="flex items-center bg-muted p-0.5 rounded-lg border border-border text-xs overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    activeTab === 'overview'
                      ? 'bg-card text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('campaigns')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    activeTab === 'campaigns'
                      ? 'bg-card text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Campaigns & Work
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('metrics')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                    activeTab === 'metrics'
                      ? 'bg-card text-emerald-500 shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>Performance Metrics</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('meetings')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                    activeTab === 'meetings'
                      ? 'bg-card text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Meetings ({clientMeetings.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('deals')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                    activeTab === 'deals'
                      ? 'bg-card text-amber-500 shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Deals & Revenue</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                    activeTab === 'reports'
                      ? 'bg-card text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Reports & Updates</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('portal')}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                    activeTab === 'portal'
                      ? 'bg-card text-sky-500 shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Client Portal Access</span>
                </button>
              </div>
            </div>

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6 max-w-4xl">
                  {/* Account Summary & Commercial Terms */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">
                          Commercial Engagement
                        </h3>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                          {activeClient.contractStatus}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Monthly Retainer:</span>
                          <span className="font-bold text-foreground text-sm">
                            ${activeClient.monthlyValue?.toLocaleString()}/mo
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Contract Start:</span>
                          <span className="font-medium text-foreground">{activeClient.startDate}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Renewal Date:</span>
                          <span className="font-medium text-foreground">{activeClient.renewalDate}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Account Owner:</span>
                          <span className="font-medium text-foreground">{activeClient.accountOwner}</span>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-border">
                        <span className="text-muted-foreground block text-[11px]">Services Purchased:</span>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {(Array.isArray(activeClient.servicesPurchased)
                            ? activeClient.servicesPurchased
                            : []
                          ).map((svc, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-muted text-[11px] font-medium">
                              {svc}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Portal Access Status Card */}
                    <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-sky-500" />
                          <span>Client Portal Access Status</span>
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${portalBadgeStyle(
                            portalStatus
                          )}`}
                        >
                          {portalStatus}
                        </span>
                      </div>
                      <div className="text-xs space-y-2">
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Primary Contact Email:</span>
                          <span className="font-mono text-foreground font-medium">
                            {activeClient.contactEmail || activeContact?.email || 'No contact email set'}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[11px]">Active Portal Representatives:</span>
                          <span className="text-foreground font-medium">
                            {clientPortalUsersList.length} user(s) associated with this organization
                          </span>
                        </div>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => setActiveTab('portal')}
                            className="px-3 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-500 border border-sky-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            <span>Manage Portal Access & Invitations →</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 10-Step Onboarding Checklist */}
                  <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-border">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          10-Step Client Onboarding Protocol
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Rigorous operational workflow executed upon client engagement.
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent/15 text-accent font-mono">
                        {(Array.isArray(activeClient.onboardingChecklist)
                          ? activeClient.onboardingChecklist
                          : []
                        ).filter((s) => s.completed).length}{' '}
                        /{' '}
                        {(Array.isArray(activeClient.onboardingChecklist)
                          ? activeClient.onboardingChecklist
                          : []
                        ).length}{' '}
                        Complete
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {(Array.isArray(activeClient.onboardingChecklist)
                        ? activeClient.onboardingChecklist
                        : []
                      ).map((step) => (
                        <div
                          key={step.id}
                          onClick={() => toggleOnboardingItem(activeClient.id, step.id)}
                          className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-3 text-xs ${
                            step.completed
                              ? 'bg-emerald-500/5 border-emerald-500/30 text-muted-foreground'
                              : 'bg-card border-border hover:border-accent/40 text-foreground'
                          }`}
                        >
                          {step.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-muted-foreground shrink-0" />
                          )}
                          <span className={step.completed ? 'line-through' : 'font-medium'}>
                            {step.title}
                          </span>
                          {step.completed && step.completedAt && (
                            <span className="ml-auto text-[10px] text-emerald-500 font-mono">
                              ✓ {new Date(step.completedAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Internal Notes & Strategy (Strictly Hidden from Client) */}
                  <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-500" />
                        <span>Internal Strategic Notes</span>
                      </h3>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-mono font-medium">
                        Hidden from Client Portal
                      </span>
                    </div>
                    <p className="text-xs text-foreground leading-relaxed">
                      {activeClient.notes || 'No internal notes entered for this client account.'}
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: CAMPAIGNS & WORK */}
              {activeTab === 'campaigns' && (
                <div className="space-y-6 max-w-4xl">
                  {/* Campaign Header & Scope */}
                  <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">
                          Outbound Campaign & Delivery Scope
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Campaign parameters, target accounts, and delivery sprints for {activeCompany.name}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-500 font-mono">
                        Status: {activeClient.operationalMetrics?.campaignStatus || 'Active'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                      <div className="p-3 rounded-lg bg-muted/30 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Reporting Period:</span>
                        <span className="font-bold text-foreground">
                          {activeClient.operationalMetrics?.reportingPeriod || 'Current Period'}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-muted/30 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Target Accounts:</span>
                        <span className="font-bold text-foreground">
                          {activeClient.operationalMetrics?.targetAccounts ?? clientLeads.length} accounts
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-muted/30 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Contacts Reached:</span>
                        <span className="font-bold text-foreground">
                          {activeClient.operationalMetrics?.contactsReached ?? 0} prospects
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Projects & Milestones */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Associated Delivery Projects ({clientProjects.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => setActiveModule('projects')}
                        className="text-xs text-accent hover:underline flex items-center gap-1 font-semibold"
                      >
                        <span>Open Projects Module</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {clientProjects.length === 0 ? (
                      <div className="p-6 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                        No delivery project linked yet. A project is automatically generated upon lead conversion.
                      </div>
                    ) : (
                      clientProjects.map((proj) => (
                        <div key={proj.id} className="p-4 rounded-xl border border-border bg-card space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-foreground">{proj.name}</span>
                            <span className="px-2 py-0.5 rounded text-xs bg-accent/15 text-accent font-semibold font-mono">
                              {proj.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">{proj.description}</p>
                          <div className="space-y-1.5 pt-2 border-t border-border">
                            <span className="text-[11px] font-semibold text-muted-foreground block">
                              Key Sprints & Milestones:
                            </span>
                            {proj.milestones.map((m) => (
                              <div key={m.id} className="flex items-center justify-between text-xs py-1">
                                <span className={m.completed ? 'line-through text-muted-foreground' : 'text-foreground'}>
                                  {m.title}
                                </span>
                                <span className="text-[10px] text-muted-foreground font-mono">{m.dueDate}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Discovery Questionnaire Snapshot */}
                  <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Target Market & ICP Criteria
                      </h4>
                      {!editingQuestionnaire ? (
                        <button
                          onClick={() => handleOpenQuestionnaire(activeClient)}
                          className="px-2.5 py-1 rounded-md border border-border bg-card text-foreground hover:bg-muted text-xs font-medium flex items-center gap-1"
                        >
                          <Edit className="w-3 h-3" /> Edit ICP
                        </button>
                      ) : (
                        <button
                          onClick={handleSaveQuestionnaire}
                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1"
                        >
                          <Save className="w-3 h-3" /> Save ICP
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Target Market:</span>
                        <span className="font-semibold text-foreground">
                          {activeClient.discoveryQuestionnaire?.targetMarket || 'B2B Mid-Market'}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">ICP Criteria:</span>
                        <span className="font-semibold text-foreground">
                          {activeClient.discoveryQuestionnaire?.idealCustomerProfile || 'Founders & CROs'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: PERFORMANCE METRICS (TEAM EDITABLE & LIVE DATABASE SYNC) */}
              {activeTab === 'metrics' && (
                <div className="space-y-6">
                  <ClientDashboardRedesign
                    client={activeClient}
                    company={activeCompany}
                    isClientUser={false}
                    embedded={true}
                  />
                </div>
              )}

              {/* TAB 4: MEETINGS (AVOID DOUBLE COUNTING) */}
              {activeTab === 'meetings' && (
                <div className="space-y-6">
                  <MeetingManagementDashboard
                    meetings={clientMeetings}
                    clientId={activeClient.id}
                    canEdit={true}
                    teamMembers={teamMembers}
                    onAddMeeting={async (m) => {
                      await addMeeting({
                        ...m,
                        relatedClientId: activeClient.id,
                        relatedCompanyId: activeCompany?.id,
                      });
                    }}
                    onUpdateMeeting={async (id, updates) => {
                      await updateMeeting(id, updates);
                    }}
                    onDeleteMeeting={async (id) => {
                      await deleteMeeting(id);
                    }}
                  />
                </div>
              )}

              {/* TAB 5: DEALS & REVENUE (INTERNAL CRM FINANCIALS) */}
              {activeTab === 'deals' && (
                <div className="space-y-6">
                  {/* Financial Governance Alert */}
                  <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-1">
                    <div className="flex items-center gap-2 text-amber-500 font-bold text-xs uppercase tracking-wider">
                      <Lock className="w-4 h-4" />
                      <span>Internal CRM Financials & Revenue Governance</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Deals, pipeline values, and revenue generation figures are kept strictly private to internal RevRecovery
                      team members unless the <strong>Deals & Revenue</strong> widget is explicitly enabled in the Client Portal Access settings.
                    </p>
                  </div>

                  <SalesPipelineDashboard
                    deals={clientLeads}
                    clientId={activeClient.id}
                    canEdit={true}
                    teamMembers={teamMembers}
                    onAddDeal={async (d) => {
                      await addLead({
                        ...d,
                        clientId: activeClient.id,
                        companyId: activeCompany?.id,
                      });
                    }}
                    onUpdateDeal={async (id, updates) => {
                      await updateLead(id, updates);
                    }}
                    onDeleteDeal={async (id) => {
                      await deleteLead(id);
                    }}
                  />
                </div>
              )}

              {/* TAB 6: REPORTS & UPDATES */}
              {activeTab === 'reports' && (
                <div className="space-y-6 max-w-4xl">
                  <div className="p-4 rounded-xl border border-border bg-card space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                      Client Deliverables & Executive Reports
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Standard operational artifacts shared with {activeCompany.name}.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-accent" />
                        <span className="font-bold text-xs text-foreground">Outbound Strategy & Protocol</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Documented ICP targeting parameters, email infrastructure configuration, and sequence copy.
                      </p>
                      <span className="text-[10px] text-muted-foreground font-mono block pt-1">
                        Status: Active & Deployed
                      </span>
                    </div>

                    <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-2">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-emerald-500" />
                        <span className="font-bold text-xs text-foreground">Monthly Performance Attribution</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Comprehensive audit of target accounts reached, reply sentiments, and qualified meetings delivered.
                      </p>
                      <span className="text-[10px] text-emerald-500 font-mono block pt-1">
                        Period: {activeClient.operationalMetrics?.reportingPeriod || 'Current Month'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: CLIENT PORTAL ACCESS */}
              {activeTab === 'portal' && (
                <div className="space-y-6 max-w-4xl">
                  {/* Access Governance Banner */}
                  <div className="p-4 rounded-xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-sky-500" />
                        <h3 className="text-sm font-bold text-foreground">
                          Client Portal Access for {activeCompany.name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${portalBadgeStyle(
                            portalStatus
                          )}`}
                        >
                          {portalStatus === 'Revoked' ? 'Disabled' : portalStatus}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Administrator-provisioned access. Client representatives authenticate directly to view their read-only dashboard.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPortalClientId(activeClient.id);
                          setIsClientPortalMode(true);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview Portal</span>
                      </button>
                    </div>
                  </div>

                  {/* Feedback Alerts */}
                  {portalActionError && (
                    <div className="p-3.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{portalActionError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPortalActionError(null)}
                        className="p-1 hover:bg-destructive/20 rounded text-destructive"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {portalActionSuccess && (
                    <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{portalActionSuccess}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLoginLink(activeClient.id)}
                          className="px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          {copiedLoginLink ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Copied Link!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Login Link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortalActionSuccess(null)}
                          className="p-1 hover:bg-emerald-500/20 rounded text-emerald-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Section 1: Simple & Secure Direct-Link Access (Private Dashboard URL) */}
                  {(() => {
                    const activeDirectLink = activeClient?.directAccessLink;
                    const directLinkStatus = activeDirectLink
                      ? activeDirectLink.status === 'revoked'
                        ? 'revoked'
                        : activeDirectLink.expiresAt && Date.now() > activeDirectLink.expiresAt
                        ? 'expired'
                        : 'active'
                      : 'none';

                    return (
                      <div className="p-5 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <Link2 className="w-4 h-4 text-sky-500" />
                              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                Direct-Link Access (Private Dashboard URL)
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                  directLinkStatus === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                    : directLinkStatus === 'revoked'
                                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                    : directLinkStatus === 'expired'
                                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                    : 'bg-muted text-muted-foreground border-border'
                                }`}
                              >
                                {directLinkStatus === 'active'
                                  ? 'Active Link'
                                  : directLinkStatus === 'revoked'
                                  ? 'Revoked'
                                  : directLinkStatus === 'expired'
                                  ? 'Expired'
                                  : 'Not Generated'}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Generate a unique, private dashboard URL for {activeCompany?.name || 'this client'}. The client opens their read-only dashboard directly without entering an email or password.
                            </p>
                          </div>

                          {/* Expiry Selector */}
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-muted-foreground font-medium">Link Expiry:</span>
                            <select
                              value={directLinkExpiryDays === null ? 'never' : String(directLinkExpiryDays)}
                              onChange={(e) => {
                                const val = e.target.value === 'never' ? null : Number(e.target.value);
                                if (activeClient?.directAccessLink?.status === 'active') {
                                  handleConfigureExpiry(val);
                                } else {
                                  setDirectLinkExpiryDays(val);
                                }
                              }}
                              className="px-2.5 py-1 bg-background border border-border rounded-lg text-foreground text-xs font-medium focus:outline-none focus:ring-1 focus:ring-sky-500"
                            >
                              <option value="7">7 Days</option>
                              <option value="30">30 Days (Recommended)</option>
                              <option value="90">90 Days</option>
                              <option value="never">Never (No Expiration)</option>
                            </select>
                          </div>
                        </div>

                        {/* Active Direct Link View */}
                        {activeDirectLink && directLinkStatus === 'active' ? (
                          <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3.5 rounded-lg border border-border">
                              <div className="flex-1 min-w-0">
                                <span className="text-[10px] text-muted-foreground block font-mono">Private Dashboard URL:</span>
                                <span className="font-mono text-xs text-sky-400 font-medium truncate block select-all">
                                  {activeDirectLink.url || (typeof window !== 'undefined' ? `${window.location.origin}/client-portal/dashboard?token=${activeDirectLink.tokenPrefix}` : '')}
                                </span>
                                <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
                                  <span>Created: {new Date(activeDirectLink.createdAt).toLocaleDateString()}</span>
                                  <span>•</span>
                                  <span className={activeDirectLink.expiresAt && Date.now() > activeDirectLink.expiresAt ? 'text-amber-400 font-medium' : 'text-emerald-400 font-medium'}>
                                    {activeDirectLink.expiresAt
                                      ? `Expires: ${new Date(activeDirectLink.expiresAt).toLocaleDateString()}`
                                      : 'Never Expires (Permanent)'}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {/* Copy Button */}
                                <button
                                  type="button"
                                  onClick={() => handleCopyDirectLink(activeDirectLink.url)}
                                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                                >
                                  {copiedDirectLink ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Copied Link!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy Private Link</span>
                                    </>
                                  )}
                                </button>

                                {/* Test / Open Link */}
                                {activeDirectLink.url && (
                                  <a
                                    href={activeDirectLink.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors"
                                    title="Open Private Link in New Tab"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                {/* Regenerate Button */}
                                <button
                                  type="button"
                                  onClick={handleRegenerateDirectLink}
                                  disabled={isGeneratingDirectLink}
                                  className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-medium text-foreground transition-colors flex items-center gap-1"
                                  title="Invalidate old link and generate a new token"
                                >
                                  <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingDirectLink ? 'animate-spin' : ''}`} />
                                  <span>Regenerate</span>
                                </button>

                                {/* Revoke Button */}
                                <button
                                  type="button"
                                  onClick={handleRevokeDirectLink}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-semibold transition-colors flex items-center gap-1"
                                  title="Immediately revoke access"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Revoke</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : activeDirectLink && (directLinkStatus === 'revoked' || directLinkStatus === 'expired') ? (
                          <div className="p-4 rounded-lg bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div>
                              <div className="flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                                <span className="font-semibold text-foreground">
                                  {directLinkStatus === 'revoked' ? 'Private Link Revoked' : 'Private Link Expired'}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                {directLinkStatus === 'revoked'
                                  ? 'Access through the previous private link is permanently disabled. Click Regenerate to issue a new secure link.'
                                  : 'The validity duration for this link has elapsed. Click Regenerate to issue a fresh link.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleRegenerateDirectLink}
                              disabled={isGeneratingDirectLink}
                              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingDirectLink ? 'animate-spin' : ''}`} />
                              <span>Regenerate Private Link</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3.5 rounded-lg border border-border text-xs">
                            <div>
                              <span className="font-medium text-foreground">No Private Link Generated Yet</span>
                              <p className="text-[11px] text-muted-foreground">
                                Create an unguessable direct access link for {activeCompany?.name || 'this client'} with one click.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleGenerateDirectLink()}
                              disabled={isGeneratingDirectLink}
                              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
                            >
                              <Key className="w-3.5 h-3.5" />
                              <span>Generate Private Link</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Section 2: Client Portal Access Management (Client ID & Password) */}
                  <div className="p-5 rounded-xl border border-border bg-card space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-sky-500" />
                          <span>Client Portal Access Management (Client ID & Password)</span>
                        </h4>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Configure permanent Client ID credentials and manage portal access permissions for {activeCompany?.name || 'this organization'}.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                            activeClient.portalAccessStatus === 'Disabled' || activeClient.portalAccessStatus === 'Revoked'
                              ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              : activeClient.portalPasswordHash || activeClient.portalAccessStatus === 'Active'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          }`}
                        >
                          {activeClient.portalAccessStatus === 'Disabled' || activeClient.portalAccessStatus === 'Revoked'
                            ? 'Access Revoked'
                            : activeClient.portalPasswordHash || activeClient.portalAccessStatus === 'Active'
                            ? 'Access Active'
                            : 'Password Not Set'}
                        </span>
                        {activeClient.portalAccessStatus === 'Disabled' || activeClient.portalAccessStatus === 'Revoked' ? (
                          <button
                            type="button"
                            onClick={handleRestoreClientAccess}
                            disabled={isSavingAccess}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Restore Access</span>
                          </button>
                        ) : activeClient.portalPasswordHash || activeClient.portalAccessStatus === 'Active' ? (
                          <button
                            type="button"
                            onClick={handleRevokeClientAccess}
                            disabled={isSavingAccess}
                            className="px-3 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Revoke Access</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Permanent Client ID Banner */}
                    <div className="p-3.5 rounded-xl bg-muted/30 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-sky-500 shrink-0" />
                          <span className="text-muted-foreground font-medium">Permanent Client ID:</span>
                          <span className="font-mono font-bold text-foreground text-sm bg-muted/60 px-2 py-0.5 rounded border border-border select-all">
                            {activeClient.id}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          This unique, permanent ID is automatically generated for {activeCompany?.name} and used to sign in.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleCopyClientId}
                          className="px-2.5 py-1.5 bg-card hover:bg-muted border border-border rounded-lg text-[11px] font-medium text-foreground flex items-center gap-1.5 transition-colors"
                        >
                          {copiedClientId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
                          <span>{copiedClientId ? 'Copied Client ID!' : 'Copy Client ID'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyLoginLink()}
                          className="px-2.5 py-1.5 bg-card hover:bg-muted border border-border rounded-lg text-[11px] font-medium text-foreground flex items-center gap-1.5 transition-colors"
                        >
                          {copiedLoginLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
                          <span>{copiedLoginLink ? 'Copied Link!' : 'Copy Login Link'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Set / Reset Password Form */}
                    <form onSubmit={handleSaveClientAccess} className="space-y-4 text-xs pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* 1. Client ID (Permanent) */}
                        <div>
                          <label className="block text-muted-foreground font-medium mb-1">
                            Client ID (Automatic & Permanent)
                          </label>
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={activeClient.id}
                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-foreground font-mono font-bold cursor-not-allowed text-xs"
                          />
                          <span className="text-[10px] text-muted-foreground mt-1 block">
                            Permanent identifier for client authentication.
                          </span>
                        </div>

                        {/* 2. Client Organization */}
                        <div>
                          <label className="block text-muted-foreground font-medium mb-1">
                            Client Organization
                          </label>
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={activeCompany?.name || 'Selected Client'}
                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-foreground/80 cursor-not-allowed font-medium text-xs"
                          />
                          <span className="text-[10px] text-muted-foreground mt-1 block">
                            Organization profile linked to this Client ID.
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* 3. Password */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-muted-foreground font-medium">Set / Reset Password *</label>
                            <button
                              type="button"
                              onClick={handleGeneratePassword}
                              className="text-[10px] text-sky-500 hover:text-sky-400 font-medium underline"
                            >
                              Generate Secure Password
                            </button>
                          </div>
                          <div className="relative">
                            <input
                              type={showPortalPassword ? 'text' : 'password'}
                              required
                              placeholder="Minimum 6 characters"
                              value={portalPassword}
                              onChange={(e) => setPortalPassword(e.target.value)}
                              className="w-full pl-3 pr-8 py-2 bg-muted/50 border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPortalPassword(!showPortalPassword)}
                              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                            >
                              {showPortalPassword ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* 4. Confirm Password */}
                        <div>
                          <label className="block text-muted-foreground font-medium mb-1">Confirm Password *</label>
                          <div className="relative">
                            <input
                              type={showPortalConfirmPassword ? 'text' : 'password'}
                              required
                              placeholder="Confirm password"
                              value={portalConfirmPassword}
                              onChange={(e) => setPortalConfirmPassword(e.target.value)}
                              className="w-full pl-3 pr-8 py-2 bg-muted/50 border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPortalConfirmPassword(!showPortalConfirmPassword)}
                              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                            >
                              {showPortalConfirmPassword ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Inline Feedback Alerts above submit button */}
                      {portalActionError && (
                        <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-xs flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{portalActionError}</span>
                          </div>
                          {portalActionError.toLowerCase().includes('client portal session') && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch('/api/client-portal/auth', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ action: 'logout' }),
                                }).catch(() => {});
                                setPortalActionError(null);
                              }}
                              className="px-2.5 py-1 bg-destructive text-destructive-foreground rounded font-medium text-[11px] hover:opacity-90"
                            >
                              Clear Client Session
                            </button>
                          )}
                        </div>
                      )}

                      {portalActionSuccess && (
                        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-lg text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{portalActionSuccess}</span>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border/60">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyCredentialsMessage}
                            className="px-3.5 py-2 bg-card hover:bg-muted border border-border rounded-lg font-medium text-xs text-foreground flex items-center gap-1.5 transition-colors"
                          >
                            {copiedCredentials ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="text-emerald-500 font-semibold">Copied Credentials!</span>
                              </>
                            ) : (
                              <>
                                <Key className="w-3.5 h-3.5 text-sky-500" />
                                <span>Copy Credentials</span>
                              </>
                            )}
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={isSavingAccess}
                          className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
                        >
                          {isSavingAccess ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Saving Password & Activating...</span>
                            </>
                          ) : (
                            <>
                              <Key className="w-3.5 h-3.5" />
                              <span>Save Password & Activate Access</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>

                    {/* Active Credentials Card */}
                    {lastCreatedCredentials && (
                      <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-3 animate-in fade-in duration-200">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Client Portal Credentials Configured</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyLoginLink(lastCreatedCredentials.clientId)}
                              className="px-2.5 py-1 bg-card hover:bg-muted border border-border rounded-md text-[11px] font-medium text-foreground flex items-center gap-1 transition-colors"
                            >
                              {copiedLoginLink ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span className="text-emerald-500 font-semibold">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy Login Link</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={handleCopyCredentialsMessage}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-xs"
                            >
                              {copiedCredentials ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Copied Credentials!</span>
                                </>
                              ) : (
                                <>
                                  <Key className="w-3 h-3" />
                                  <span>Copy Credentials</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-card/60 p-3 rounded-lg border border-border">
                          <div>
                            <span className="text-muted-foreground block text-[10px]">Client ID:</span>
                            <span className="font-mono font-bold text-foreground truncate block">
                              {lastCreatedCredentials.clientId}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block text-[10px]">Password:</span>
                            <span className="font-mono font-bold text-foreground truncate block">
                              {lastCreatedCredentials.password || '(Configured)'}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block text-[10px]">Portal Login URL:</span>
                            <span className="font-mono text-muted-foreground truncate block">
                              {sanitizePortalUrl(lastCreatedCredentials.portalUrl)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section 2: Admin Access Management Table */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Admin Access Management ({clientPortalUsersList.length})
                      </h4>
                    </div>

                    {clientPortalUsersList.length === 0 ? (
                      <div className="p-8 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground space-y-2">
                        <Users className="w-8 h-8 mx-auto text-muted-foreground/40" />
                        <p>No client access password configured yet for {activeCompany?.name}.</p>
                        <p className="text-[11px] text-muted-foreground/80">
                          Use the form above to set a password and activate portal access for Client ID: {activeClient.id}.
                        </p>
                      </div>
                    ) : (
                      <div className="border border-border rounded-xl divide-y divide-border overflow-hidden bg-card">
                        {clientPortalUsersList.map((user) => {
                          const isRevoked = user.status === 'revoked';
                          return (
                            <div
                              key={user.id}
                              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                                    isRevoked
                                      ? 'bg-rose-500/15 border border-rose-500/25 text-rose-500'
                                      : 'bg-sky-500/15 border border-sky-500/25 text-sky-500'
                                  }`}
                                >
                                  {user.name ? user.name.charAt(0).toUpperCase() : 'C'}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-foreground">
                                      {user.name || activeCompany.name}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                        isRevoked
                                          ? 'bg-rose-500/15 text-rose-500 border-rose-500/30'
                                          : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                      }`}
                                    >
                                      {isRevoked ? 'Disabled' : 'Active'}
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-muted-foreground font-mono">{user.email}</span>
                                </div>
                              </div>

                              {/* Access Management Action Buttons */}
                              <div className="flex items-center flex-wrap gap-2">
                                {/* 1. Copy Login Link */}
                                <button
                                  type="button"
                                  onClick={() => handleCopyLoginLink(user.clientId || activeClient.id)}
                                  className="px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted text-[11px] font-medium text-foreground transition-colors flex items-center gap-1"
                                  title="Copy direct login link"
                                >
                                  <Copy className="w-3 h-3 text-muted-foreground" />
                                  <span>Copy Login Link</span>
                                </button>

                                {/* 2. Reset Password Button */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetModalUser(user);
                                    setResetNewPassword('');
                                    setResetConfirmPassword('');
                                    setResetModalError(null);
                                  }}
                                  className="px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted text-[11px] font-medium text-foreground transition-colors flex items-center gap-1"
                                  title="Reset password securely"
                                >
                                  <Key className="w-3 h-3 text-sky-500" />
                                  <span>Reset Password</span>
                                </button>

                                {/* 3. Revoke or Restore Access Button */}
                                {isRevoked ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreAccess(user)}
                                    className="px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 text-[11px] font-semibold transition-colors flex items-center gap-1"
                                    title="Restore client access"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Restore Access</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeAccess(user)}
                                    className="px-2.5 py-1 rounded-md border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-semibold transition-colors flex items-center gap-1"
                                    title="Revoke client access"
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>Revoke Access</span>
                                  </button>
                                )}

                                {/* 4. Remove / Delete User */}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await deleteClientPortalUser(user.id);
                                      setPortalActionSuccess(`Account ${user.email} removed.`);
                                    } catch (err) {
                                      setPortalActionError('Failed to delete user.');
                                    }
                                  }}
                                  className="p-1 rounded text-muted-foreground hover:text-rose-500 transition-colors ml-1"
                                  title="Remove account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-xs">
            No client selected.
          </div>
        )}
      </div>

      {/* Modals for Adding, Editing and Deleting Clients */}
      <AddClientModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={(clientId) => {
          setSelectedClientId(clientId);
          setActiveTab('overview');
        }}
      />

      <EditClientModal
        isOpen={editModalOpen}
        client={actionClient || activeClient}
        onClose={() => {
          setEditModalOpen(false);
          setActionClient(null);
        }}
      />

      <DeleteClientModal
        isOpen={deleteModalOpen}
        client={actionClient || activeClient}
        onClose={() => {
          setDeleteModalOpen(false);
          setActionClient(null);
        }}
      />

      <ClientPortalManageModal
        isOpen={portalModalOpen}
        client={actionClient || activeClient}
        companyName={activeCompany ? activeCompany.name : 'Client'}
        onClose={() => {
          setPortalModalOpen(false);
          setActionClient(null);
        }}
      />

      {/* Reset Client Password Modal */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-border flex items-center justify-between bg-muted/30">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-sky-500" />
                <h3 className="font-bold text-sm text-foreground">Reset Client Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetModalUser(null)}
                className="p-1 text-muted-foreground hover:text-foreground rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdminResetPassword} className="p-4 space-y-4 text-xs">
              <div className="p-3 bg-muted/40 rounded-lg border border-border space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Client Organization:</span>
                  <span className="font-semibold text-foreground">{activeCompany?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Client ID:</span>
                  <span className="font-mono text-foreground font-semibold">{resetModalUser.clientId || activeClient?.id}</span>
                </div>
                {resetModalUser.email && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Contact Email:</span>
                    <span className="font-mono text-foreground">{resetModalUser.email}</span>
                  </div>
                )}
              </div>

              {resetModalError && (
                <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{resetModalError}</span>
                </div>
              )}

              <div>
                <label className="block text-muted-foreground font-medium mb-1">New Password *</label>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    placeholder="Minimum 6 characters"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    className="w-full pl-3 pr-8 py-2 bg-muted/50 border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(!showResetPassword)}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                  >
                    {showResetPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Confirm New Password *</label>
                <div className="relative">
                  <input
                    type={showResetConfirmPassword ? 'text' : 'password'}
                    required
                    placeholder="Confirm new password"
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    className="w-full pl-3 pr-8 py-2 bg-muted/50 border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetConfirmPassword(!showResetConfirmPassword)}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                  >
                    {showResetConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setResetModalUser(null)}
                  className="px-3 py-1.5 border border-border rounded-lg text-muted-foreground hover:bg-muted text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isResettingPassword ? (
                    <>
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3 h-3" />
                      <span>Save New Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
