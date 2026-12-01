'use client';

import React, { useState, useMemo } from 'react';
import {
  Users,
  MessageSquare,
  ThumbsUp,
  Calendar,
  CalendarCheck,
  Award,
  Clock,
  CalendarX,
  RotateCw,
  AlertOctagon,
  ExternalLink,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Filter,
  Save,
  X,
  Mail,
  Send,
  UserCheck,
  UserPlus,
  RefreshCw,
  LogOut,
  ChevronDown,
} from 'lucide-react';
import {
  Client,
  Company,
  Meeting,
  LeadDeal,
  ClientOperationalMetrics,
  ClientPortalUser,
  MeetingOutcome,
} from '@/types/revrecovery';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';

const LinkedInIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.25V10.9H6.46M7.86 6.32a1.64 1.64 0 1 0 0 3.28 1.64 1.64 0 0 0 0-3.28Z" />
  </svg>
);

interface ClientDashboardRedesignProps {
  client: Client | null;
  company: Company | null;
  portalUser?: ClientPortalUser | null;
  isClientUser?: boolean;
  onRefreshCloud?: () => Promise<void>;
  onSignOut?: () => void;
  onExitPreview?: () => void;
  isSyncing?: boolean;
  syncNotice?: string | null;
  embedded?: boolean;
}

export const ClientDashboardRedesign: React.FC<ClientDashboardRedesignProps> = ({
  client,
  company,
  portalUser,
  isClientUser = false,
  onRefreshCloud,
  onSignOut,
  onExitPreview,
  isSyncing = false,
  syncNotice,
  embedded = false,
}) => {
  const {
    meetings,
    leads,
    updateClientOperationalMetrics,
    addMeeting,
    updateMeeting,
    deleteMeeting,
  } = useRevRecoveryStore();

  const clientId = client?.id || '';

  // Date Range Filter State
  const [dateRange, setDateRange] = useState<'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState({
    start: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  });

  // Modal States
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isAddMeetingOpen, setIsAddMeetingOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [reschedulingMeeting, setReschedulingMeeting] = useState<Meeting | null>(null);
  const [deleteConfirmMeeting, setDeleteConfirmMeeting] = useState<Meeting | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Operational metrics
  const op = client?.operationalMetrics || ({} as Partial<ClientOperationalMetrics>);

  // Helper date filtering
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterdayStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  const weekAgoMs = Date.now() - 7 * 86400000;
  const monthAgoMs = Date.now() - 30 * 86400000;

  // Filtered Meetings strictly scoped to this Client ID
  const clientMeetings = useMemo(() => {
    if (!clientId) return [];
    return meetings.filter((m) => {
      if (m.relatedClientId !== clientId) return false;

      const mTime = m.date ? new Date(m.date).getTime() : m.createdAt;
      if (dateRange === 'today') return m.date === todayStr;
      if (dateRange === 'yesterday') return m.date === yesterdayStr;
      if (dateRange === 'week') return mTime >= weekAgoMs;
      if (dateRange === 'month') return mTime >= monthAgoMs;
      if (dateRange === 'custom' && customRange.start && customRange.end) {
        return m.date >= customRange.start && m.date <= customRange.end;
      }
      return true;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [meetings, clientId, dateRange, customRange, todayStr, yesterdayStr, weekAgoMs, monthAgoMs]);

  // Filtered Leads / Deals strictly scoped to this Client ID
  const clientLeads = useMemo(() => {
    if (!clientId) return [];
    return leads.filter((l) => l.clientId === clientId);
  }, [leads, clientId]);

  // =========================================================================
  // METRICS COMPUTATIONS (WITHOUT DOUBLE COUNTING)
  // =========================================================================

  // 1. LinkedIn Outreach Metrics (8 metrics)
  const liConnSent = op.linkedinConnectionRequestsSent ?? op.connectionRequestsSent ?? 0;
  const liConnAccepted = op.linkedinConnectionRequestsAccepted ?? op.connectionRequestsAccepted ?? 0;
  const liMessaged = op.linkedinProspectsMessaged ?? op.messagesSent ?? op.contactsReached ?? 0;
  const liFollowUps = op.linkedinFollowUpsSent ?? 0;
  const liReplies = op.linkedinRepliesReceived ?? op.repliesReceived ?? op.totalReplies ?? 0;
  const liPositive = op.linkedinPositiveReplies ?? op.positiveReplies ?? 0;
  const liInterested = op.linkedinInterestedProspects ?? op.qualifiedProspects ?? 0;
  const liMeetingsBooked = op.linkedinMeetingsBooked ?? 0;

  // 2. Email Outreach Metrics (8 metrics)
  const emContacted = op.emailProspectsContacted ?? op.contactsReached ?? 0;
  const emSent = op.emailSent ?? 0;
  const emFollowUps = op.emailFollowUpsSent ?? 0;
  const emReplies = op.emailRepliesReceived ?? 0;
  const emPositive = op.emailPositiveReplies ?? 0;
  const emInterested = op.emailInterestedProspects ?? 0;
  const emBounced = op.emailBounced ?? 0;
  const emMeetingsBooked = op.emailMeetingsBooked ?? 0;

  // 3. Meeting Performance Metrics (6 metrics)
  // Derive from actual meetings list when available, or fall back to op metrics
  const meetingsBookedList = clientMeetings.length;
  const meetingsCompletedList = clientMeetings.filter((m) => (m.status || m.outcome) === 'Completed').length;
  const meetingsUpcomingList = clientMeetings.filter((m) => {
    const s = m.status || m.outcome;
    return (s === 'Scheduled' || s === 'Rescheduled') && m.date >= todayStr;
  }).length;
  const meetingsCancelledList = clientMeetings.filter((m) => (m.status || m.outcome) === 'Cancelled').length;
  const meetingsRescheduledList = clientMeetings.filter((m) => {
    const s = m.status || m.outcome;
    return s === 'Rescheduled' || (m.rescheduleHistory && m.rescheduleHistory.length > 0);
  }).length;
  const meetingNoShowsList = clientMeetings.filter((m) => (m.status || m.outcome) === 'No Show').length;

  const mBooked = Math.max(meetingsBookedList, op.meetingsBooked ?? (liMeetingsBooked + emMeetingsBooked));
  const mCompleted = Math.max(meetingsCompletedList, op.meetingsCompleted ?? 0);
  const mUpcoming = Math.max(meetingsUpcomingList, op.meetingsUpcoming ?? 0);
  const mCancelled = Math.max(meetingsCancelledList, op.meetingsCancelled ?? 0);
  const mRescheduled = Math.max(meetingsRescheduledList, op.meetingsRescheduled ?? 0);
  const mNoShows = Math.max(meetingNoShowsList, op.meetingNoShows ?? 0);

  // 4. Sales Outcomes (3 metrics)
  const wonDealsList = clientLeads.filter((l) => l.stage === 'Won' || l.dealStatus === 'Won').length;
  const lostDealsList = clientLeads.filter((l) => l.stage === 'Lost' || l.stage === 'Disqualified' || l.dealStatus === 'Lost').length;
  const inProgressDealsList = clientLeads.filter((l) =>
    l.dealStatus === 'In Progress' || (!['Won', 'Lost', 'Disqualified'].includes(l.stage) && l.dealStatus !== 'Won' && l.dealStatus !== 'Lost')
  ).length;

  const dealsClosed = Math.max(wonDealsList, op.dealsClosed ?? 0);
  const dealsLost = Math.max(lostDealsList, op.dealsLost ?? 0);
  const dealsInProgress = Math.max(inProgressDealsList, op.dealsInProgress ?? 0);

  // 5. Six Primary Overview Cards (Calculated without double-counting)
  // Positive replies and interested prospects may overlap: we use positive replies alone for the primary KPI
  const primaryProspectsContacted = (liMessaged > 0 || emContacted > 0)
    ? liMessaged + emContacted
    : (op.contactsReached || op.targetAccounts || clientLeads.length || 0);

  const primaryTotalReplies = (liReplies > 0 || emReplies > 0)
    ? liReplies + emReplies
    : (op.totalReplies || 0);

  const primaryPositiveReplies = (liPositive > 0 || emPositive > 0)
    ? liPositive + emPositive
    : (op.positiveReplies || 0);

  const primaryMeetingsBooked = mBooked;
  const primaryMeetingsCompleted = mCompleted;
  const primaryDealsClosed = dealsClosed;

  // Last updated date and time display
  const lastUpdatedDisplay = useMemo(() => {
    const ts = op.updatedAt || client?.updatedAt;
    const dateObj = ts ? new Date(ts) : new Date();
    return dateObj.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }, [op.updatedAt, client?.updatedAt]);

  // =========================================================================
  // UPDATE DASHBOARD MODAL STATE
  // =========================================================================
  const [updateForm, setUpdateForm] = useState({
    campaignStatus: op.campaignStatus || 'Active',
    reportingPeriod: op.reportingPeriod || 'Current Period',
    historicalDate: op.historicalDate || todayStr,
    // LinkedIn (8)
    linkedinConnectionRequestsSent: liConnSent,
    linkedinConnectionRequestsAccepted: liConnAccepted,
    linkedinProspectsMessaged: liMessaged,
    linkedinFollowUpsSent: liFollowUps,
    linkedinRepliesReceived: liReplies,
    linkedinPositiveReplies: liPositive,
    linkedinInterestedProspects: liInterested,
    linkedinMeetingsBooked: liMeetingsBooked,
    // Email (8)
    emailProspectsContacted: emContacted,
    emailSent: emSent,
    emailFollowUpsSent: emFollowUps,
    emailRepliesReceived: emReplies,
    emailPositiveReplies: emPositive,
    emailInterestedProspects: emInterested,
    emailBounced: emBounced,
    emailMeetingsBooked: emMeetingsBooked,
    // Meetings (4)
    meetingsUpcoming: mUpcoming,
    meetingsCancelled: mCancelled,
    meetingsRescheduled: mRescheduled,
    meetingNoShows: mNoShows,
    // Sales (3)
    dealsClosed: dealsClosed,
    dealsLost: dealsLost,
    dealsInProgress: dealsInProgress,
  });

  const handleOpenUpdateModal = () => {
    if (isClientUser) return;
    setSaveError(null);
    setUpdateForm({
      campaignStatus: op.campaignStatus || 'Active',
      reportingPeriod: op.reportingPeriod || 'Current Period',
      historicalDate: op.historicalDate || todayStr,
      linkedinConnectionRequestsSent: liConnSent,
      linkedinConnectionRequestsAccepted: liConnAccepted,
      linkedinProspectsMessaged: liMessaged,
      linkedinFollowUpsSent: liFollowUps,
      linkedinRepliesReceived: liReplies,
      linkedinPositiveReplies: liPositive,
      linkedinInterestedProspects: liInterested,
      linkedinMeetingsBooked: liMeetingsBooked,
      emailProspectsContacted: emContacted,
      emailSent: emSent,
      emailFollowUpsSent: emFollowUps,
      emailRepliesReceived: emReplies,
      emailPositiveReplies: emPositive,
      emailInterestedProspects: emInterested,
      emailBounced: emBounced,
      emailMeetingsBooked: emMeetingsBooked,
      meetingsUpcoming: mUpcoming,
      meetingsCancelled: mCancelled,
      meetingsRescheduled: mRescheduled,
      meetingNoShows: mNoShows,
      dealsClosed: dealsClosed,
      dealsLost: dealsLost,
      dealsInProgress: dealsInProgress,
    });
    setIsUpdateModalOpen(true);
  };

  const handleSaveUpdateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClientUser || !clientId) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      // Calculate derived totals explicitly (allow legitimate updates setting metrics to 0)
      const calculatedContactsReached = updateForm.linkedinProspectsMessaged + updateForm.emailProspectsContacted;
      const calculatedTotalReplies = updateForm.linkedinRepliesReceived + updateForm.emailRepliesReceived;
      const calculatedPositiveReplies = updateForm.linkedinPositiveReplies + updateForm.emailPositiveReplies;
      const calculatedMeetingsBooked = updateForm.linkedinMeetingsBooked + updateForm.emailMeetingsBooked;

      await updateClientOperationalMetrics(clientId, {
        campaignStatus: updateForm.campaignStatus as any,
        reportingPeriod: updateForm.reportingPeriod,
        historicalDate: updateForm.historicalDate,
        // Combined auto-calculated totals
        contactsReached: calculatedContactsReached,
        totalReplies: calculatedTotalReplies,
        positiveReplies: calculatedPositiveReplies,
        meetingsBooked: calculatedMeetingsBooked,
        dealsClosed: updateForm.dealsClosed,
        // Dedicated LinkedIn numbers
        linkedinConnectionRequestsSent: updateForm.linkedinConnectionRequestsSent,
        linkedinConnectionRequestsAccepted: updateForm.linkedinConnectionRequestsAccepted,
        linkedinProspectsMessaged: updateForm.linkedinProspectsMessaged,
        linkedinFollowUpsSent: updateForm.linkedinFollowUpsSent,
        linkedinRepliesReceived: updateForm.linkedinRepliesReceived,
        linkedinPositiveReplies: updateForm.linkedinPositiveReplies,
        linkedinInterestedProspects: updateForm.linkedinInterestedProspects,
        linkedinMeetingsBooked: updateForm.linkedinMeetingsBooked,
        // Dedicated Email numbers
        emailProspectsContacted: updateForm.emailProspectsContacted,
        emailSent: updateForm.emailSent,
        emailFollowUpsSent: updateForm.emailFollowUpsSent,
        emailRepliesReceived: updateForm.emailRepliesReceived,
        emailPositiveReplies: updateForm.emailPositiveReplies,
        emailInterestedProspects: updateForm.emailInterestedProspects,
        emailBounced: updateForm.emailBounced,
        emailMeetingsBooked: updateForm.emailMeetingsBooked,
        // Meeting numbers
        meetingsUpcoming: updateForm.meetingsUpcoming,
        meetingsCancelled: updateForm.meetingsCancelled,
        meetingsRescheduled: updateForm.meetingsRescheduled,
        meetingNoShows: updateForm.meetingNoShows,
        // Sales numbers
        dealsLost: updateForm.dealsLost,
        dealsInProgress: updateForm.dealsInProgress,
      });
      setIsUpdateModalOpen(false);
    } catch (err) {
      console.error('Error updating dashboard metrics:', err);
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Failed to persist dashboard metrics to Firebase Cloud Firestore.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // =========================================================================
  // MEETING MANAGEMENT HANDLERS
  // =========================================================================
  const [meetingForm, setMeetingForm] = useState<{
    prospectName: string;
    companyName: string;
    date: string;
    time: string;
    outreachSource: 'LinkedIn' | 'Email';
    status: MeetingOutcome;
    meetingLink: string;
  }>({
    prospectName: '',
    companyName: company?.name || '',
    date: todayStr,
    time: '14:00',
    outreachSource: 'LinkedIn',
    status: 'Scheduled',
    meetingLink: '',
  });

  const handleOpenAddMeeting = () => {
    if (isClientUser) return;
    setEditingMeeting(null);
    setMeetingForm({
      prospectName: '',
      companyName: company?.name || '',
      date: todayStr,
      time: '14:00',
      outreachSource: 'LinkedIn',
      status: 'Scheduled',
      meetingLink: 'https://meet.google.com/new',
    });
    setIsAddMeetingOpen(true);
  };

  const handleOpenEditMeeting = (m: Meeting) => {
    if (isClientUser) return;
    setEditingMeeting(m);
    setMeetingForm({
      prospectName: m.prospectName || m.title || '',
      companyName: m.companyName || company?.name || '',
      date: m.date || todayStr,
      time: m.time || '14:00',
      outreachSource: (m.outreachSource as any) || 'LinkedIn',
      status: (m.status || m.outcome) as MeetingOutcome,
      meetingLink: m.meetingLink || '',
    });
    setIsAddMeetingOpen(true);
  };

  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClientUser || !clientId) return;
    setIsSaving(true);
    try {
      if (editingMeeting) {
        await updateMeeting(editingMeeting.id, {
          title: `Discovery: ${meetingForm.prospectName} (${meetingForm.companyName})`,
          prospectName: meetingForm.prospectName,
          companyName: meetingForm.companyName,
          date: meetingForm.date,
          time: meetingForm.time,
          outreachSource: meetingForm.outreachSource,
          status: meetingForm.status,
          outcome: meetingForm.status,
          meetingLink: meetingForm.meetingLink,
        });
      } else {
        await addMeeting({
          title: `Discovery: ${meetingForm.prospectName} (${meetingForm.companyName})`,
          prospectName: meetingForm.prospectName,
          companyName: meetingForm.companyName,
          date: meetingForm.date,
          time: meetingForm.time,
          durationMinutes: 30,
          outreachSource: meetingForm.outreachSource,
          status: meetingForm.status,
          outcome: meetingForm.status,
          meetingLink: meetingForm.meetingLink,
          relatedClientId: clientId,
          relatedCompanyId: company?.id,
          agenda: `Outbound sales discovery meeting with ${meetingForm.prospectName}`,
          notes: '',
        });
      }
      setIsAddMeetingOpen(false);
      setEditingMeeting(null);
    } catch (err) {
      console.error('Error saving meeting:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Quick Status Changes: Complete / Cancel / Reschedule
  const handleSetMeetingStatus = async (meetingId: string, status: MeetingOutcome) => {
    if (isClientUser) return;
    await updateMeeting(meetingId, {
      status,
      outcome: status,
    });
  };

  // Reschedule Form
  const [rescheduleData, setRescheduleData] = useState({
    newDate: todayStr,
    newTime: '15:00',
    reason: 'Client requested postponement',
  });

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClientUser || !reschedulingMeeting) return;
    setIsSaving(true);
    try {
      const history = reschedulingMeeting.rescheduleHistory || [];
      const newHistory = [
        ...history,
        {
          previousDate: reschedulingMeeting.date,
          previousTime: reschedulingMeeting.time,
          rescheduledAt: Date.now(),
          reason: rescheduleData.reason,
        },
      ];

      await updateMeeting(reschedulingMeeting.id, {
        date: rescheduleData.newDate,
        time: rescheduleData.newTime,
        status: 'Rescheduled',
        outcome: 'Rescheduled',
        rescheduleHistory: newHistory,
      });
      setReschedulingMeeting(null);
    } catch (err) {
      console.error('Error rescheduling meeting:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMeetingConfirm = async () => {
    if (isClientUser || !deleteConfirmMeeting) return;
    setIsSaving(true);
    try {
      await deleteMeeting(deleteConfirmMeeting.id);
      setDeleteConfirmMeeting(null);
    } catch (err) {
      console.error('Error deleting meeting:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={embedded ? "space-y-6 text-slate-900 dark:text-slate-100 font-sans antialiased" : "min-h-screen bg-[#F9FAFB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-16 antialiased"}>
      {/* ===================================================================== */}
      {/* TOP HEADER: CLIENT ORG, STATUS, DATE FILTER & ADMIN ACTION */}
      {/* ===================================================================== */}
      <div className={embedded ? "bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl px-4 sm:px-6 py-3.5 shadow-2xs" : "sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 py-3.5 transition-colors"}>
        <div className={embedded ? "flex flex-col md:flex-row md:items-center justify-between gap-3.5" : "max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3.5"}>
          {/* Client Identity & Status */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-bold text-sm tracking-tight shadow-xs">
              {(company?.name || 'R').charAt(0)}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  {company?.name || 'Client Organization'}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
                  {op.campaignStatus || 'Active'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Campaign performance overview • Last updated: {lastUpdatedDisplay}
              </p>
            </div>
          </div>

          {/* Right Toolbar: Date Filter, Cloud Sync & Admin Update Dashboard */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Clean Date Filter Group */}
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
              {(['today', 'yesterday', 'week', 'month', 'all', 'custom'] as const).map((r) => {
                const labels: Record<string, string> = {
                  today: 'Today',
                  yesterday: 'Yesterday',
                  week: 'This Week',
                  month: 'This Month',
                  all: 'All Time',
                  custom: 'Custom',
                };
                return (
                  <button
                    key={r}
                    onClick={() => setDateRange(r)}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      dateRange === r
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {labels[r]}
                  </button>
                );
              })}
            </div>

            {/* Custom Date Pickers */}
            {dateRange === 'custom' && (
              <div className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-1 rounded-lg text-xs">
                <input
                  type="date"
                  value={customRange.start}
                  onChange={(e) => setCustomRange((p) => ({ ...p, start: e.target.value }))}
                  className="bg-transparent text-slate-700 dark:text-slate-300 text-xs focus:outline-none"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  value={customRange.end}
                  onChange={(e) => setCustomRange((p) => ({ ...p, end: e.target.value }))}
                  className="bg-transparent text-slate-700 dark:text-slate-300 text-xs focus:outline-none"
                />
              </div>
            )}

            {/* Cloud Sync Button */}
            {onRefreshCloud && (
              <button
                onClick={onRefreshCloud}
                disabled={isSyncing}
                title="Synchronize latest cloud data"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-600' : ''}`} />
              </button>
            )}

            {/* Update Dashboard Button (STRICTLY HIDDEN FROM CLIENT USERS) */}
            {!isClientUser && (
              <button
                onClick={handleOpenUpdateModal}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs transition-all active:scale-95"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Update Dashboard</span>
              </button>
            )}

            {/* Client User Logout or Exit Preview (Standalone only) */}
            {!embedded && isClientUser && onSignOut && (
              <button
                onClick={onSignOut}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}

            {!embedded && !isClientUser && onExitPreview && (
              <button
                onClick={onExitPreview}
                className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100"
              >
                Exit Preview
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MAIN CONTAINER */}
      {/* ===================================================================== */}
      <main className={embedded ? "space-y-8" : "max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-8"}>
        {/* =================================================================== */}
        {/* 1. PRIMARY OVERVIEW: EXACTLY SIX KPI CARDS (NO TARGETS OR BARS)     */}
        {/* =================================================================== */}
        <section>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {[
              {
                label: 'Prospects Contacted',
                value: primaryProspectsContacted,
                icon: Users,
                sub: 'Total reached',
              },
              {
                label: 'Total Replies',
                value: primaryTotalReplies,
                icon: MessageSquare,
                sub: 'Inbound responses',
              },
              {
                label: 'Positive Replies',
                value: primaryPositiveReplies,
                icon: ThumbsUp,
                sub: 'Interested leads',
                highlight: true,
              },
              {
                label: 'Meetings Booked',
                value: primaryMeetingsBooked,
                icon: Calendar,
                sub: 'Confirmed calls',
              },
              {
                label: 'Meetings Completed',
                value: primaryMeetingsCompleted,
                icon: CalendarCheck,
                sub: 'Held discovery calls',
              },
              {
                label: 'Deals Closed',
                value: primaryDealsClosed,
                icon: Award,
                sub: 'Customer wins',
              },
            ].map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={idx}
                  className={`p-4 rounded-xl border bg-white dark:bg-slate-900 transition-all ${
                    kpi.highlight
                      ? 'border-emerald-200/80 dark:border-emerald-800/60 shadow-xs'
                      : 'border-slate-200/80 dark:border-slate-800 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                    <span className="text-[11px] font-medium tracking-tight truncate">{kpi.label}</span>
                    <Icon className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {kpi.value.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 truncate">
                    {kpi.sub}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2 & 3. OUTREACH PERFORMANCE: LINKEDIN & EMAIL (COMPACT & MATCHED)   */}
        {/* =================================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LinkedIn Outreach Card (Only 8 metrics) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center space-x-2.5">
                <div className="p-1.5 rounded-lg bg-[#0077B5]/10 text-[#0077B5]">
                  <LinkedInIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">LinkedIn Outreach</h3>
                  <p className="text-[11px] text-slate-500">Target connection & direct messaging sequence</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Connection Requests Sent', value: liConnSent },
                { label: 'Requests Accepted', value: liConnAccepted },
                { label: 'Prospects Messaged', value: liMessaged },
                { label: 'Follow-ups Sent', value: liFollowUps },
                { label: 'Replies Received', value: liReplies },
                { label: 'Positive Replies', value: liPositive },
                { label: 'Interested Prospects', value: liInterested },
                { label: 'Meetings Booked', value: liMeetingsBooked },
              ].map((m, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                >
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block line-clamp-1" title={m.label}>
                    {m.label}
                  </span>
                  <span className="text-base font-bold text-slate-900 dark:text-white mt-1 block">
                    {m.value.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Email Outreach Card (Only 8 metrics, matching layout) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center space-x-2.5">
                <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Email Outreach</h3>
                  <p className="text-[11px] text-slate-500">Cold email outreach & follow-up sequence</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Prospects Contacted', value: emContacted },
                { label: 'Emails Sent', value: emSent },
                { label: 'Follow-up Emails Sent', value: emFollowUps },
                { label: 'Replies Received', value: emReplies },
                { label: 'Positive Replies', value: emPositive },
                { label: 'Interested Prospects', value: emInterested },
                { label: 'Emails Bounced', value: emBounced },
                { label: 'Meetings Booked', value: emMeetingsBooked },
              ].map((m, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                >
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block line-clamp-1" title={m.label}>
                    {m.label}
                  </span>
                  <span className="text-base font-bold text-slate-900 dark:text-white mt-1 block">
                    {m.value.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* ONE CLEAN PERFORMANCE COMPARISON CHART (LINKEDIN VS EMAIL)          */}
        {/* =================================================================== */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Channel Performance Comparison
              </h3>
              <p className="text-[11px] text-slate-500">Direct comparative volume across key pipeline milestones</p>
            </div>
            <div className="flex items-center space-x-4 text-xs font-medium">
              <span className="inline-flex items-center text-slate-600 dark:text-slate-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0077B5] mr-1.5" />
                LinkedIn
              </span>
              <span className="inline-flex items-center text-slate-600 dark:text-slate-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 mr-1.5" />
                Email
              </span>
            </div>
          </div>

          {/* Minimalist Bar Chart */}
          <div className="space-y-4 pt-1">
            {[
              {
                label: 'Prospects Contacted',
                li: liMessaged,
                em: emContacted,
              },
              {
                label: 'Replies Received',
                li: liReplies,
                em: emReplies,
              },
              {
                label: 'Positive Replies',
                li: liPositive,
                em: emPositive,
              },
              {
                label: 'Meetings Booked',
                li: liMeetingsBooked,
                em: emMeetingsBooked,
              },
            ].map((row, idx) => {
              const maxVal = Math.max(row.li, row.em, 1);
              const liWidth = Math.min(100, Math.max(row.li > 0 ? 3 : 0, (row.li / maxVal) * 100));
              const emWidth = Math.min(100, Math.max(row.em > 0 ? 3 : 0, (row.em / maxVal) * 100));

              return (
                <div key={idx} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{row.label}</span>
                    <div className="flex space-x-4 text-[11px] font-mono">
                      <span className="text-[#0077B5]">LI: {row.li}</span>
                      <span className="text-sky-600 dark:text-sky-400">Email: {row.em}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="bg-[#0077B5] h-full rounded-full transition-all duration-300"
                        style={{ width: `${liWidth}%` }}
                      />
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="bg-sky-500 h-full rounded-full transition-all duration-300"
                        style={{ width: `${emWidth}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* =================================================================== */}
        {/* 4. MEETING PERFORMANCE OVERVIEW (COMPACT)                           */}
        {/* =================================================================== */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Meeting Performance</h3>
            <span className="text-[11px] text-slate-500">Reschedules tracked separately</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Meetings Booked', value: mBooked, icon: Calendar, color: 'text-indigo-600' },
              { label: 'Meetings Completed', value: mCompleted, icon: CalendarCheck, color: 'text-emerald-600' },
              { label: 'Upcoming Meetings', value: mUpcoming, icon: Clock, color: 'text-blue-600' },
              { label: 'Meetings Cancelled', value: mCancelled, icon: CalendarX, color: 'text-slate-500' },
              { label: 'Meetings Rescheduled', value: mRescheduled, icon: RotateCw, color: 'text-amber-600' },
              { label: 'No-Shows', value: mNoShows, icon: AlertOctagon, color: 'text-rose-600' },
            ].map((m, idx) => {
              const Icon = m.icon;
              return (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-slate-400 mb-1.5">
                    <span className="text-[11px] font-medium truncate">{m.label}</span>
                    <Icon className={`w-3.5 h-3.5 ${m.color}`} />
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white">
                    {m.value.toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* =================================================================== */}
        {/* 5. UPCOMING MEETINGS TABLE (CLEAN & PROFESSIONAL)                   */}
        {/* =================================================================== */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
          <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Scheduled Meetings</h3>
              <p className="text-[11px] text-slate-500">Upcoming client discovery & presentation calls</p>
            </div>
            {!isClientUser && (
              <button
                onClick={handleOpenAddMeeting}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Meeting</span>
              </button>
            )}
          </div>

          {clientMeetings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Prospect Name</th>
                    <th className="py-3 px-4">Company Name</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Meeting Link</th>
                    {!isClientUser && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {clientMeetings.map((m) => {
                    const statusVal = m.status || m.outcome || 'Scheduled';
                    const isUpcoming = m.date >= todayStr && (statusVal === 'Scheduled' || statusVal === 'Rescheduled');

                    return (
                      <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap text-slate-900 dark:text-white font-semibold">
                          {m.prospectName || m.title}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {m.companyName || company?.name || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                          {m.date}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                          {m.time}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {m.outreachSource === 'Email' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                              Email
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              LinkedIn
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                              statusVal === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : statusVal === 'Cancelled'
                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                : statusVal === 'Rescheduled'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : statusVal === 'No Show'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            }`}
                          >
                            {statusVal}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {m.meetingLink ? (
                            <a
                              href={m.meetingLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center space-x-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <span>Join Call</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </td>
                        {!isClientUser && (
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center space-x-1 text-slate-500">
                              <button
                                onClick={() => handleSetMeetingStatus(m.id, 'Completed')}
                                title="Mark Completed"
                                className="p-1 hover:text-emerald-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setReschedulingMeeting(m);
                                  setRescheduleData({
                                    newDate: m.date,
                                    newTime: m.time,
                                    reason: '',
                                  });
                                }}
                                title="Reschedule Meeting"
                                className="p-1 hover:text-amber-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleOpenEditMeeting(m)}
                                title="Edit Meeting"
                                className="p-1 hover:text-blue-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirmMeeting(m)}
                                title="Delete Meeting"
                                className="p-1 hover:text-rose-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500 text-xs space-y-1">
              <Calendar className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">No meetings scheduled for this period</p>
              <p className="text-slate-400">Prospect confirmations will be listed here automatically.</p>
            </div>
          )}
        </section>

        {/* =================================================================== */}
        {/* 6. SALES OUTCOMES (SIMPLE, NO FINANCIAL/REVENUE CLUTTER)            */}
        {/* =================================================================== */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Sales Outcomes</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
              <span className="text-xs text-slate-500 block">Deals Closed</span>
              <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                {dealsClosed.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">Won partnerships & contracts</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
              <span className="text-xs text-slate-500 block">Deals in Progress</span>
              <span className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1 block">
                {dealsInProgress.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">Active sales opportunities</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs">
              <span className="text-xs text-slate-500 block">Deals Lost</span>
              <span className="text-2xl font-bold text-slate-600 dark:text-slate-400 mt-1 block">
                {dealsLost.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5 block">Disqualified or lost accounts</span>
            </div>
          </div>
        </section>
      </main>

      {/* ===================================================================== */}
      {/* 7. UNIFIED "UPDATE DASHBOARD" MODAL (INTERNAL ADMIN ONLY)            */}
      {/* ===================================================================== */}
      {isUpdateModalOpen && !isClientUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsUpdateModalOpen(false)}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-6 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Update Dashboard Metrics</h2>
              <p className="text-xs text-slate-500">
                Manually calibrate outreach, meeting, and sales metrics for {company?.name || 'this client'}.
                Combined overview statistics will calculate automatically without double-counting.
              </p>
            </div>

            <form onSubmit={handleSaveUpdateForm} className="space-y-6">
              {saveError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {saveError}
                </div>
              )}
              {/* Campaign Status & Reporting Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    Campaign Status
                  </label>
                  <select
                    value={updateForm.campaignStatus}
                    onChange={(e) => setUpdateForm({ ...updateForm, campaignStatus: e.target.value as any })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Pacing Well">Pacing Well</option>
                    <option value="Optimizing">Optimizing</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    Reporting Period
                  </label>
                  <input
                    type="text"
                    value={updateForm.reportingPeriod}
                    onChange={(e) => setUpdateForm({ ...updateForm, reportingPeriod: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                    placeholder="e.g. November 2026"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    Record Date (Historical)
                  </label>
                  <input
                    type="date"
                    value={updateForm.historicalDate}
                    onChange={(e) => setUpdateForm({ ...updateForm, historicalDate: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* LinkedIn Numbers (8 inputs) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
                  <LinkedInIcon className="w-3.5 h-3.5 text-[#0077B5]" />
                  <span>LinkedIn Outreach Metrics (8 Fields)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { key: 'linkedinConnectionRequestsSent', label: 'Connection Requests Sent' },
                    { key: 'linkedinConnectionRequestsAccepted', label: 'Requests Accepted' },
                    { key: 'linkedinProspectsMessaged', label: 'Prospects Messaged' },
                    { key: 'linkedinFollowUpsSent', label: 'Follow-ups Sent' },
                    { key: 'linkedinRepliesReceived', label: 'Replies Received' },
                    { key: 'linkedinPositiveReplies', label: 'Positive Replies' },
                    { key: 'linkedinInterestedProspects', label: 'Interested Prospects' },
                    { key: 'linkedinMeetingsBooked', label: 'Meetings Booked' },
                  ].map((field) => (
                    <div key={field.key} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1 truncate" title={field.label}>
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(updateForm as any)[field.key] || 0}
                        onChange={(e) =>
                          setUpdateForm({
                            ...updateForm,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-white font-mono focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Email Numbers (8 inputs) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
                  <Mail className="w-3.5 h-3.5 text-sky-600" />
                  <span>Email Outreach Metrics (8 Fields)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { key: 'emailProspectsContacted', label: 'Prospects Contacted' },
                    { key: 'emailSent', label: 'Emails Sent' },
                    { key: 'emailFollowUpsSent', label: 'Follow-up Emails Sent' },
                    { key: 'emailRepliesReceived', label: 'Replies Received' },
                    { key: 'emailPositiveReplies', label: 'Positive Replies' },
                    { key: 'emailInterestedProspects', label: 'Interested Prospects' },
                    { key: 'emailBounced', label: 'Emails Bounced' },
                    { key: 'emailMeetingsBooked', label: 'Meetings Booked' },
                  ].map((field) => (
                    <div key={field.key} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1 truncate" title={field.label}>
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(updateForm as any)[field.key] || 0}
                        onChange={(e) =>
                          setUpdateForm({
                            ...updateForm,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-white font-mono focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Sales Outcomes (3 inputs) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Sales Outcomes (3 Fields)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { key: 'dealsClosed', label: 'Deals Closed' },
                    { key: 'dealsInProgress', label: 'Deals in Progress' },
                    { key: 'dealsLost', label: 'Deals Lost' },
                  ].map((field) => (
                    <div key={field.key} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1 truncate">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(updateForm as any)[field.key] || 0}
                        onChange={(e) =>
                          setUpdateForm({
                            ...updateForm,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-white font-mono focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Additional Meeting Counts Override */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Meeting Performance Counts (Optional Overrides)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { key: 'meetingsUpcoming', label: 'Upcoming Meetings' },
                    { key: 'meetingsCancelled', label: 'Meetings Cancelled' },
                    { key: 'meetingsRescheduled', label: 'Meetings Rescheduled' },
                    { key: 'meetingNoShows', label: 'No-Shows' },
                  ].map((field) => (
                    <div key={field.key} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1 truncate">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(updateForm as any)[field.key] || 0}
                        onChange={(e) =>
                          setUpdateForm({
                            ...updateForm,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-white font-mono focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsUpdateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save & Synchronize'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 8. ADD / EDIT MEETING MODAL                                          */}
      {/* ===================================================================== */}
      {isAddMeetingOpen && !isClientUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6">
            <button
              onClick={() => setIsAddMeetingOpen(false)}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              {editingMeeting ? 'Edit Meeting Details' : 'Add New Scheduled Meeting'}
            </h3>

            <form onSubmit={handleSaveMeeting} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  Prospect / Contact Name *
                </label>
                <input
                  type="text"
                  required
                  value={meetingForm.prospectName}
                  onChange={(e) => setMeetingForm({ ...meetingForm, prospectName: e.target.value })}
                  placeholder="e.g. Sarah Jenkins"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={meetingForm.companyName}
                  onChange={(e) => setMeetingForm({ ...meetingForm, companyName: e.target.value })}
                  placeholder="e.g. Vanguard Logistics"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={meetingForm.date}
                    onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">Time *</label>
                  <input
                    type="time"
                    required
                    value={meetingForm.time}
                    onChange={(e) => setMeetingForm({ ...meetingForm, time: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    Outreach Source *
                  </label>
                  <select
                    value={meetingForm.outreachSource}
                    onChange={(e) => setMeetingForm({ ...meetingForm, outreachSource: e.target.value as any })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  >
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Email">Email</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                    Meeting Status *
                  </label>
                  <select
                    value={meetingForm.status}
                    onChange={(e) => setMeetingForm({ ...meetingForm, status: e.target.value as any })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                    <option value="Rescheduled">Rescheduled</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="No Show">No Show</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  Meeting Link (Zoom / Google Meet)
                </label>
                <input
                  type="url"
                  value={meetingForm.meetingLink}
                  onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
                  placeholder="https://meet.google.com/..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddMeetingOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingMeeting ? 'Save Changes' : 'Schedule Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 9. RESCHEDULE MODAL (RETAIN HISTORY)                                 */}
      {/* ===================================================================== */}
      {reschedulingMeeting && !isClientUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6">
            <button
              onClick={() => setReschedulingMeeting(null)}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Reschedule Meeting</h3>
            <p className="text-xs text-slate-500 mb-4">
              Current schedule: <strong className="text-slate-800 dark:text-slate-200">{reschedulingMeeting.date} at {reschedulingMeeting.time}</strong> with {reschedulingMeeting.prospectName || reschedulingMeeting.title}.
              Previous history will be recorded without double-counting as a new booking.
            </p>

            <form onSubmit={handleConfirmReschedule} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">New Date *</label>
                  <input
                    type="date"
                    required
                    value={rescheduleData.newDate}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, newDate: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">New Time *</label>
                  <input
                    type="time"
                    required
                    value={rescheduleData.newTime}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, newTime: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                  Reschedule Reason / Context
                </label>
                <input
                  type="text"
                  value={rescheduleData.reason}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, reason: e.target.value })}
                  placeholder="e.g. Prospect requested postponement to next Tuesday"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setReschedulingMeeting(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {isSaving ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 10. DELETE MEETING CONFIRMATION MODAL                                */}
      {/* ===================================================================== */}
      {deleteConfirmMeeting && !isClientUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-5 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Delete Meeting</h4>
            <p className="text-xs text-slate-500">
              Are you sure you want to delete the meeting with{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {deleteConfirmMeeting.prospectName || deleteConfirmMeeting.title}
              </strong>{' '}
              on {deleteConfirmMeeting.date}?
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmMeeting(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteMeetingConfirm}
                disabled={isSaving}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-xs"
              >
                {isSaving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
