'use client';

import React, { useState, useMemo } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  Eye,
  RotateCw,
  AlertOctagon,
  UserX,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  MinusCircle,
  Award,
  Clock,
  Calendar,
  CalendarCheck,
  CalendarX,
  CalendarClock,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Percent,
  Plus,
  Edit2,
  Trash2,
  Search,
  Filter,
  Save,
  X,
  Sparkles,
  ArrowRight,
  BarChart2,
  PieChart,
  Layers,
  ChevronRight,
  Users,
} from 'lucide-react';
import {
  EmailOutreachStatsRecord,
  EmailOutreachMetricsSummary,
} from '@/types/revrecovery';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';

interface EmailOutreachAnalyticsProps {
  clientId?: string;
  clientName?: string;
  canEdit?: boolean;
}

export const EmailOutreachAnalytics: React.FC<EmailOutreachAnalyticsProps> = ({
  clientId,
  clientName,
  canEdit = true,
}) => {
  const {
    emailOutreachRecords,
    addEmailOutreachRecord,
    updateEmailOutreachRecord,
    deleteEmailOutreachRecord,
    getEmailOutreachSummary,
    portalClientId,
  } = useRevRecoveryStore();

  const effectiveClientId = clientId || portalClientId || undefined;

  // View & Filter States
  const [activeTab, setActiveTab] = useState<'analytics' | 'records'>('analytics');
  const [dateFilter, setDateFilter] = useState<'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<{ start: string; end: string }>({
    start: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  });

  // Table filters
  const [recordSearch, setRecordSearch] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('all');

  // Modal States
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EmailOutreachStatsRecord | null>(null);
  const [deleteConfirmRecord, setDeleteConfirmRecord] = useState<EmailOutreachStatsRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const defaultFormState = {
    date: new Date().toISOString().split('T')[0],
    campaign: 'Cold Outreach Sequence 1',
    recordedBy: 'Growth Team',
    notes: '',
    // 15 Email Metrics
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
    neutralReplies: 0,
    qualifiedProspects: 0,
    prospectsAwaitingFollowUp: 0,
    // 8 Meeting Metrics
    meetingsBooked: 0,
    interestedNotBooked: 0,
    meetingsAwaitingConfirmation: 0,
    upcomingMeetings: 0,
    meetingsCompleted: 0,
    meetingsCancelled: 0,
    meetingsRescheduled: 0,
    meetingNoShows: 0,
    // 5 Sales Metrics
    dealsInProgress: 0,
    dealsClosedWon: 0,
    dealsLost: 0,
    revenueGenerated: 0,
    potentialRevenue: 0,
  };

  const [formState, setFormState] = useState(defaultFormState);

  // Calculate Metrics Summary based on active date filter
  const summary: EmailOutreachMetricsSummary = useMemo(() => {
    return getEmailOutreachSummary(effectiveClientId, dateFilter, customRange);
  }, [getEmailOutreachSummary, effectiveClientId, dateFilter, customRange, emailOutreachRecords]);

  // Filtered Records for Table
  const filteredRecords = useMemo(() => {
    return emailOutreachRecords
      .filter((r) => {
        if (effectiveClientId && r.clientId !== effectiveClientId) return false;
        if (campaignFilter !== 'all' && (r.campaign || r.campaignName) !== campaignFilter) return false;
        if (recordSearch.trim()) {
          const q = recordSearch.toLowerCase();
          const matchCampaign = (r.campaign || r.campaignName || '').toLowerCase().includes(q);
          const matchNotes = (r.notes || '').toLowerCase().includes(q);
          const matchDate = (r.date || '').toLowerCase().includes(q);
          const matchRecorder = (r.recordedBy || '').toLowerCase().includes(q);
          if (!matchCampaign && !matchNotes && !matchDate && !matchRecorder) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [emailOutreachRecords, effectiveClientId, campaignFilter, recordSearch]);

  // Unique campaign names for dropdown filter
  const uniqueCampaigns = useMemo(() => {
    const setNames = new Set<string>();
    emailOutreachRecords.forEach((r) => {
      const name = r.campaign || r.campaignName;
      if (name) setNames.add(name);
    });
    return Array.from(setNames);
  }, [emailOutreachRecords]);

  // Daily Chart Trend data (last 7 or 14 recorded days)
  const chartDays = useMemo(() => {
    const clientRecs = emailOutreachRecords.filter(
      (r) => !effectiveClientId || r.clientId === effectiveClientId
    );
    const sorted = [...clientRecs].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.slice(-7); // Last 7 entries for trend graph
  }, [emailOutreachRecords, effectiveClientId]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingRecord(null);
    setFormState({
      ...defaultFormState,
      date: new Date().toISOString().split('T')[0],
    });
    setModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (rec: EmailOutreachStatsRecord) => {
    setEditingRecord(rec);
    setFormState({
      date: rec.date || new Date().toISOString().split('T')[0],
      campaign: rec.campaign || rec.campaignName || 'General Outreach',
      recordedBy: rec.recordedBy || 'Growth Specialist',
      notes: rec.notes || '',
      totalProspectsContacted: rec.totalProspectsContacted || 0,
      newProspectsContacted: rec.newProspectsContacted || 0,
      totalEmailsSent: rec.totalEmailsSent || 0,
      emailsDelivered: rec.emailsDelivered || 0,
      emailsOpened: rec.emailsOpened || 0,
      followUpEmailsSent: rec.followUpEmailsSent || 0,
      emailsBounced: rec.emailsBounced || 0,
      emailsUnsubscribed: rec.emailsUnsubscribed || 0,
      totalRepliesReceived: rec.totalRepliesReceived || 0,
      noResponse: rec.noResponse || 0,
      positiveReplies: rec.positiveReplies ?? rec.interestedProspects ?? 0,
      negativeReplies: rec.negativeReplies ?? rec.notInterestedProspects ?? 0,
      neutralReplies: rec.neutralReplies || 0,
      qualifiedProspects: rec.qualifiedProspects || 0,
      prospectsAwaitingFollowUp: rec.prospectsAwaitingFollowUp || 0,
      meetingsBooked: rec.meetingsBooked || 0,
      interestedNotBooked: rec.interestedNotBooked ?? rec.interestedMeetingsNotBooked ?? 0,
      meetingsAwaitingConfirmation: rec.meetingsAwaitingConfirmation || 0,
      upcomingMeetings: rec.upcomingMeetings || 0,
      meetingsCompleted: rec.meetingsCompleted || 0,
      meetingsCancelled: rec.meetingsCancelled || 0,
      meetingsRescheduled: rec.meetingsRescheduled || 0,
      meetingNoShows: rec.meetingNoShows || 0,
      dealsInProgress: rec.dealsInProgress || 0,
      dealsClosedWon: rec.dealsClosedWon || 0,
      dealsLost: rec.dealsLost || 0,
      revenueGenerated: rec.revenueGenerated || 0,
      potentialRevenue: rec.potentialRevenue || 0,
    });
    setModalOpen(true);
  };

  // Submit Add or Edit
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveClientId) return;
    setIsSubmitting(true);
    try {
      if (editingRecord) {
        await updateEmailOutreachRecord(editingRecord.id, {
          ...formState,
        });
      } else {
        await addEmailOutreachRecord({
          clientId: effectiveClientId,
          ...formState,
        });
      }
      setModalOpen(false);
      setEditingRecord(null);
    } catch (err) {
      console.error('Error saving email outreach stats record:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Record
  const handleDeleteConfirm = async () => {
    if (!deleteConfirmRecord) return;
    setIsSubmitting(true);
    try {
      await deleteEmailOutreachRecord(deleteConfirmRecord.id);
      setDeleteConfirmRecord(null);
    } catch (err) {
      console.error('Error deleting record:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-gradient-to-tr from-sky-600/30 to-indigo-600/30 border border-sky-500/30 rounded-xl text-sky-400">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold text-white tracking-tight">Email Outreach Analytics</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  Cold Inbound & Outbound
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-0.5">
                Multi-touch email campaign metrics, sentiment classification, and deal attribution
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex rounded-lg bg-slate-950/80 p-1 border border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('analytics')}
                className={`px-3 py-1.5 rounded-md font-medium transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Analytics & Funnel
              </button>
              <button
                onClick={() => setActiveTab('records')}
                className={`px-3 py-1.5 rounded-md font-medium transition-all ${
                  activeTab === 'records'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Daily Logs ({filteredRecords.length})
              </button>
            </div>

            {/* Manual Entry Button */}
            {canEdit && (
              <button
                onClick={handleOpenAdd}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-sky-600/20 transition-all transform active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Log Email Stats</span>
              </button>
            )}
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium mr-1 flex items-center">
              <Calendar className="w-3.5 h-3.5 mr-1" />
              Range:
            </span>
            {(['today', 'yesterday', 'week', 'month', 'all', 'custom'] as const).map((filter) => {
              const labels: Record<string, string> = {
                today: 'Today',
                yesterday: 'Yesterday',
                week: 'This Week',
                month: 'This Month',
                all: 'All Time',
                custom: 'Custom Range',
              };
              return (
                <button
                  key={filter}
                  onClick={() => setDateFilter(filter)}
                  className={`px-2.5 py-1 rounded-md transition-all font-medium ${
                    dateFilter === filter
                      ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {labels[filter]}
                </button>
              );
            })}
          </div>

          {/* Custom Date Pickers */}
          {dateFilter === 'custom' && (
            <div className="flex items-center space-x-2 text-xs bg-slate-950/70 border border-slate-800 px-3 py-1.5 rounded-lg">
              <label className="text-slate-400">From:</label>
              <input
                type="date"
                value={customRange.start}
                onChange={(e) => setCustomRange((prev) => ({ ...prev, start: e.target.value }))}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 text-xs focus:outline-none focus:border-sky-500"
              />
              <label className="text-slate-400">To:</label>
              <input
                type="date"
                value={customRange.end}
                onChange={(e) => setCustomRange((prev) => ({ ...prev, end: e.target.value }))}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 text-xs focus:outline-none focus:border-sky-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* 8 Automatic Performance Calculation Rates Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          {
            label: 'Delivery Rate',
            value: `${summary.emailDeliveryRate}%`,
            sub: `${summary.emailsDelivered}/${summary.totalEmailsSent}`,
            color: 'text-emerald-400',
            bg: 'from-emerald-500/10 to-transparent',
            border: 'border-emerald-500/20',
          },
          {
            label: 'Open Rate',
            value: `${summary.emailOpenRate}%`,
            sub: `${summary.emailsOpened}/${summary.emailsDelivered}`,
            color: 'text-sky-400',
            bg: 'from-sky-500/10 to-transparent',
            border: 'border-sky-500/20',
          },
          {
            label: 'Reply Rate',
            value: `${summary.replyRate}%`,
            sub: `${summary.totalRepliesReceived}/${summary.emailsDelivered || summary.totalEmailsSent}`,
            color: 'text-indigo-400',
            bg: 'from-indigo-500/10 to-transparent',
            border: 'border-indigo-500/20',
          },
          {
            label: 'Positive Reply Rate',
            value: `${summary.positiveReplyRate}%`,
            sub: `${summary.positiveReplies}/${summary.totalRepliesReceived}`,
            color: 'text-teal-400',
            bg: 'from-teal-500/10 to-transparent',
            border: 'border-teal-500/20',
          },
          {
            label: 'Bounce Rate',
            value: `${summary.bounceRate}%`,
            sub: `${summary.emailsBounced}/${summary.totalEmailsSent}`,
            color: summary.bounceRate > 5 ? 'text-amber-400' : 'text-slate-300',
            bg: 'from-slate-800/40 to-transparent',
            border: 'border-slate-800',
          },
          {
            label: 'Booking Rate',
            value: `${summary.meetingBookingRate}%`,
            sub: `${summary.meetingsBooked}/${summary.totalProspectsContacted || summary.positiveReplies}`,
            color: 'text-purple-400',
            bg: 'from-purple-500/10 to-transparent',
            border: 'border-purple-500/20',
          },
          {
            label: 'Completion Rate',
            value: `${summary.meetingCompletionRate}%`,
            sub: `${summary.meetingsCompleted}/${summary.meetingsBooked}`,
            color: 'text-emerald-400',
            bg: 'from-emerald-500/10 to-transparent',
            border: 'border-emerald-500/20',
          },
          {
            label: 'Deal Win Rate',
            value: `${summary.dealClosingRate}%`,
            sub: `${summary.dealsClosedWon}/${summary.dealsClosedWon + summary.dealsLost}`,
            color: 'text-amber-400',
            bg: 'from-amber-500/10 to-transparent',
            border: 'border-amber-500/20',
          },
        ].map((rate, idx) => (
          <div
            key={idx}
            className={`bg-slate-900/80 border ${rate.border} bg-gradient-to-b ${rate.bg} rounded-xl p-3 flex flex-col justify-between`}
          >
            <span className="text-[11px] font-medium text-slate-400 tracking-wide uppercase truncate">
              {rate.label}
            </span>
            <div className="my-1.5">
              <span className={`text-lg font-bold tracking-tight ${rate.color}`}>{rate.value}</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono truncate">{rate.sub}</span>
          </div>
        ))}
      </div>

      {activeTab === 'analytics' ? (
        <>
          {/* SECTION 1: 15 EMAIL OUTREACH METRICS KPI CARDS */}
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                1. Email Outreach & Engagement Metrics
              </h3>
              <span className="text-xs text-slate-500">(15 Core Indicators)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                {
                  label: 'Total Prospects Contacted',
                  value: summary.totalProspectsContacted,
                  icon: Users,
                  color: 'text-sky-400',
                  bg: 'bg-sky-500/10',
                },
                {
                  label: 'New Prospects Contacted',
                  value: summary.newProspectsContacted,
                  icon: Plus,
                  color: 'text-blue-400',
                  bg: 'bg-blue-500/10',
                },
                {
                  label: 'Total Emails Sent',
                  value: summary.totalEmailsSent,
                  icon: Send,
                  color: 'text-indigo-400',
                  bg: 'bg-indigo-500/10',
                },
                {
                  label: 'Emails Delivered',
                  value: summary.emailsDelivered,
                  icon: CheckCircle2,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-500/10',
                },
                {
                  label: 'Emails Opened',
                  value: summary.emailsOpened,
                  icon: Eye,
                  color: 'text-cyan-400',
                  bg: 'bg-cyan-500/10',
                },
                {
                  label: 'Follow-up Emails Sent',
                  value: summary.followUpEmailsSent,
                  icon: RotateCw,
                  color: 'text-purple-400',
                  bg: 'bg-purple-500/10',
                },
                {
                  label: 'Emails Bounced',
                  value: summary.emailsBounced,
                  icon: AlertOctagon,
                  color: 'text-rose-400',
                  bg: 'bg-rose-500/10',
                },
                {
                  label: 'Emails Unsubscribed',
                  value: summary.emailsUnsubscribed,
                  icon: UserX,
                  color: 'text-amber-400',
                  bg: 'bg-amber-500/10',
                },
                {
                  label: 'Total Replies Received',
                  value: summary.totalRepliesReceived,
                  icon: MessageSquare,
                  color: 'text-indigo-400',
                  bg: 'bg-indigo-500/10',
                },
                {
                  label: 'No Response',
                  value: summary.noResponse,
                  icon: Clock,
                  color: 'text-slate-400',
                  bg: 'bg-slate-500/10',
                },
                {
                  label: 'Interested Prospects (Positive)',
                  value: summary.positiveReplies,
                  icon: ThumbsUp,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-500/10',
                },
                {
                  label: 'Not Interested (Negative)',
                  value: summary.negativeReplies,
                  icon: ThumbsDown,
                  color: 'text-rose-400',
                  bg: 'bg-rose-500/10',
                },
                {
                  label: 'Neutral Replies',
                  value: summary.neutralReplies,
                  icon: MinusCircle,
                  color: 'text-amber-400',
                  bg: 'bg-amber-500/10',
                },
                {
                  label: 'Qualified Prospects',
                  value: summary.qualifiedProspects,
                  icon: Award,
                  color: 'text-violet-400',
                  bg: 'bg-violet-500/10',
                },
                {
                  label: 'Prospects Awaiting Follow-up',
                  value: summary.prospectsAwaitingFollowUp,
                  icon: RotateCw,
                  color: 'text-teal-400',
                  bg: 'bg-teal-500/10',
                },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={idx}
                    className="bg-slate-900/80 border border-slate-800 hover:border-slate-700/80 rounded-xl p-3.5 transition-all hover:shadow-lg hover:shadow-slate-950/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-400 line-clamp-1">
                        {kpi.label}
                      </span>
                      <div className={`p-1.5 rounded-lg ${kpi.bg} ${kpi.color}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="mt-2 text-xl font-bold text-white tracking-tight">
                      {kpi.value.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 2: FUNNEL, SENTIMENT BREAKDOWN, AND TREND CHART */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Conversion Funnel (7 cols) */}
            <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
                    <BarChart2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Email Outreach Conversion Funnel</h4>
                    <p className="text-xs text-slate-400">Step-by-step pipeline drop-off</p>
                  </div>
                </div>
              </div>

              {/* Visual Funnel Stages */}
              <div className="space-y-3.5">
                {[
                  {
                    stage: 'Prospects Contacted',
                    count: summary.totalProspectsContacted,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-sky-500',
                  },
                  {
                    stage: 'Emails Delivered',
                    count: summary.emailsDelivered,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-indigo-500',
                  },
                  {
                    stage: 'Emails Opened',
                    count: summary.emailsOpened,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-cyan-500',
                  },
                  {
                    stage: 'Replies Received',
                    count: summary.totalRepliesReceived,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-teal-500',
                  },
                  {
                    stage: 'Positive Replies',
                    count: summary.positiveReplies,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-emerald-500',
                  },
                  {
                    stage: 'Meetings Booked',
                    count: summary.meetingsBooked,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-purple-500',
                  },
                  {
                    stage: 'Deals Won',
                    count: summary.dealsClosedWon,
                    max: summary.totalProspectsContacted || 1,
                    color: 'bg-amber-500',
                  },
                ].map((item, idx, arr) => {
                  const pctOfTotal = summary.totalProspectsContacted > 0
                    ? ((item.count / summary.totalProspectsContacted) * 100).toFixed(1)
                    : '0';
                  const dropFromPrev = idx > 0 && arr[idx - 1].count > 0
                    ? ((item.count / arr[idx - 1].count) * 100).toFixed(1)
                    : null;

                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-300 flex items-center space-x-1.5">
                          <span className="w-4 h-4 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center text-[10px] font-mono">
                            {idx + 1}
                          </span>
                          <span>{item.stage}</span>
                        </span>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-white">{item.count.toLocaleString()}</span>
                          <span className="text-[11px] text-slate-500 font-mono">({pctOfTotal}%)</span>
                          {dropFromPrev !== null && (
                            <span className="text-[10px] text-sky-400 font-mono bg-sky-500/10 px-1.5 py-0.5 rounded">
                              {dropFromPrev}% step conv.
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${item.color} rounded-full transition-all duration-500`}
                          style={{
                            width: `${Math.min(100, Math.max(item.count > 0 ? 3 : 0, Number(pctOfTotal)))}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sentiment Breakdown & Daily Trend (5 cols) */}
            <div className="lg:col-span-5 space-y-6">
              {/* Reply Breakdown */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center space-x-2 mb-4">
                  <div className="p-2 bg-teal-500/10 text-teal-400 rounded-lg">
                    <PieChart className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Reply Sentiment Breakdown</h4>
                    <p className="text-xs text-slate-400">Total: {summary.totalRepliesReceived} replies</p>
                  </div>
                </div>

                {summary.totalRepliesReceived > 0 ? (
                  <div className="space-y-4">
                    {/* Visual Tri-color bar */}
                    <div className="h-3.5 w-full bg-slate-800 rounded-full overflow-hidden flex">
                      <div
                        style={{
                          width: `${(summary.positiveReplies / summary.totalRepliesReceived) * 100}%`,
                        }}
                        className="bg-emerald-500 h-full transition-all"
                        title={`Interested: ${summary.positiveReplies}`}
                      />
                      <div
                        style={{
                          width: `${(summary.neutralReplies / summary.totalRepliesReceived) * 100}%`,
                        }}
                        className="bg-amber-500 h-full transition-all"
                        title={`Neutral: ${summary.neutralReplies}`}
                      />
                      <div
                        style={{
                          width: `${(summary.negativeReplies / summary.totalRepliesReceived) * 100}%`,
                        }}
                        className="bg-rose-500 h-full transition-all"
                        title={`Not Interested: ${summary.negativeReplies}`}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-center">
                        <span className="text-[11px] font-medium text-emerald-400 block">Interested</span>
                        <span className="text-base font-bold text-white mt-1 block">
                          {summary.positiveReplies}
                        </span>
                        <span className="text-[10px] text-emerald-400/80 font-mono">
                          {summary.totalRepliesReceived > 0
                            ? ((summary.positiveReplies / summary.totalRepliesReceived) * 100).toFixed(0)
                            : 0}
                          %
                        </span>
                      </div>

                      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-center">
                        <span className="text-[11px] font-medium text-amber-400 block">Neutral</span>
                        <span className="text-base font-bold text-white mt-1 block">
                          {summary.neutralReplies}
                        </span>
                        <span className="text-[10px] text-amber-400/80 font-mono">
                          {summary.totalRepliesReceived > 0
                            ? ((summary.neutralReplies / summary.totalRepliesReceived) * 100).toFixed(0)
                            : 0}
                          %
                        </span>
                      </div>

                      <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-center">
                        <span className="text-[11px] font-medium text-rose-400 block">Not Interested</span>
                        <span className="text-base font-bold text-white mt-1 block">
                          {summary.negativeReplies}
                        </span>
                        <span className="text-[10px] text-rose-400/80 font-mono">
                          {summary.totalRepliesReceived > 0
                            ? ((summary.negativeReplies / summary.totalRepliesReceived) * 100).toFixed(0)
                            : 0}
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                    No replies logged for this period yet.
                  </div>
                )}
              </div>

              {/* Daily Trend Sparkline Visual */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-300">Daily Trend Activity</span>
                  <span className="text-[11px] text-slate-500">{chartDays.length} recent logged days</span>
                </div>
                {chartDays.length > 0 ? (
                  <div className="flex items-end justify-between h-20 pt-2 gap-1.5">
                    {chartDays.map((d, i) => {
                      const maxVal = Math.max(...chartDays.map((x) => x.totalEmailsSent || 1), 1);
                      const heightPct = Math.min(100, Math.max(15, ((d.totalEmailsSent || 0) / maxVal) * 100));
                      return (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                          <div className="w-full bg-slate-800/80 rounded-t h-full flex items-end overflow-hidden">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full bg-sky-500 group-hover:bg-sky-400 transition-all rounded-t"
                            />
                          </div>
                          <span className="text-[9px] text-slate-500 truncate w-full text-center">
                            {d.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-4 text-center text-xs text-slate-500">
                    No daily snapshots available.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 3: 8 MEETING CONVERSION METRICS */}
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                2. Meeting Conversion Metrics
              </h3>
              <span className="text-xs text-slate-500">(8 Key Conversion States)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {[
                {
                  label: 'Booked',
                  value: summary.meetingsBooked,
                  icon: Calendar,
                  color: 'text-indigo-400',
                  bg: 'bg-indigo-500/10',
                },
                {
                  label: 'Interested, Not Yet Booked',
                  value: summary.interestedNotBooked,
                  icon: Clock,
                  color: 'text-amber-400',
                  bg: 'bg-amber-500/10',
                },
                {
                  label: 'Awaiting Confirm',
                  value: summary.meetingsAwaitingConfirmation,
                  icon: RotateCw,
                  color: 'text-sky-400',
                  bg: 'bg-sky-500/10',
                },
                {
                  label: 'Upcoming',
                  value: summary.upcomingMeetings,
                  icon: CalendarClock,
                  color: 'text-blue-400',
                  bg: 'bg-blue-500/10',
                },
                {
                  label: 'Completed',
                  value: summary.meetingsCompleted,
                  icon: CalendarCheck,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-500/10',
                },
                {
                  label: 'Cancelled',
                  value: summary.meetingsCancelled,
                  icon: CalendarX,
                  color: 'text-rose-400',
                  bg: 'bg-rose-500/10',
                },
                {
                  label: 'Rescheduled',
                  value: summary.meetingsRescheduled,
                  icon: RotateCw,
                  color: 'text-teal-400',
                  bg: 'bg-teal-500/10',
                },
                {
                  label: 'No-Shows',
                  value: summary.meetingNoShows,
                  icon: AlertOctagon,
                  color: 'text-rose-400',
                  bg: 'bg-rose-500/10',
                },
              ].map((m, idx) => {
                const Icon = m.icon;
                return (
                  <div
                    key={idx}
                    className="bg-slate-900/80 border border-slate-800 hover:border-slate-700/80 rounded-xl p-3 transition-all"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-medium text-slate-400 line-clamp-1">
                        {m.label}
                      </span>
                      <div className={`p-1 rounded ${m.bg} ${m.color}`}>
                        <Icon className="w-3 h-3" />
                      </div>
                    </div>
                    <div className="text-lg font-bold text-white tracking-tight">
                      {m.value.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 4: 5 SALES CONVERSION METRICS */}
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                3. Sales Conversion & Revenue Metrics
              </h3>
              <span className="text-xs text-slate-500">(5 Financial & Deal Indicators)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {[
                {
                  label: 'Deals In Progress',
                  value: summary.dealsInProgress.toLocaleString(),
                  sub: 'Active opportunities in pipeline',
                  icon: Clock,
                  color: 'text-sky-400',
                  bg: 'from-sky-500/10 to-transparent',
                  border: 'border-sky-500/20',
                },
                {
                  label: 'Deals Closed / Won',
                  value: summary.dealsClosedWon.toLocaleString(),
                  sub: 'Won contracts & accounts',
                  icon: Award,
                  color: 'text-emerald-400',
                  bg: 'from-emerald-500/10 to-transparent',
                  border: 'border-emerald-500/20',
                },
                {
                  label: 'Deals Lost',
                  value: summary.dealsLost.toLocaleString(),
                  sub: 'Closed disqualified or lost',
                  icon: AlertOctagon,
                  color: 'text-rose-400',
                  bg: 'from-rose-500/10 to-transparent',
                  border: 'border-rose-500/20',
                },
                {
                  label: 'Revenue Generated',
                  value: `$${summary.revenueGenerated.toLocaleString()}`,
                  sub: 'Closed realized revenue',
                  icon: DollarSign,
                  color: 'text-emerald-400',
                  bg: 'from-emerald-500/10 to-transparent',
                  border: 'border-emerald-500/30',
                },
                {
                  label: 'Potential Revenue',
                  value: `$${summary.potentialRevenue.toLocaleString()}`,
                  sub: 'Open pipeline weighted potential',
                  icon: TrendingUp,
                  color: 'text-amber-400',
                  bg: 'from-amber-500/10 to-transparent',
                  border: 'border-amber-500/20',
                },
              ].map((s, idx) => {
                const Icon = s.icon;
                return (
                  <div
                    key={idx}
                    className={`bg-slate-900/90 border ${s.border} bg-gradient-to-b ${s.bg} rounded-xl p-4 flex flex-col justify-between`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400 truncate">{s.label}</span>
                      <div className={`p-1.5 rounded-lg bg-slate-950/60 ${s.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="my-2">
                      <span className={`text-2xl font-bold tracking-tight ${s.color}`}>
                        {s.value}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 truncate">{s.sub}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* SECTION 5: DAILY RECORDS MANAGEMENT TABLE & HISTORY */
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white">Daily Email Outreach Logs & Records</h3>
              <p className="text-xs text-slate-400">
                Historical campaign logs, manually managed and synchronized to cloud database
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Campaign Filter */}
              <select
                value={campaignFilter}
                onChange={(e) => setCampaignFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Campaigns</option>
                {uniqueCampaigns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search logs..."
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-sky-500 placeholder-slate-600"
                />
              </div>

              {canEdit && (
                <button
                  onClick={handleOpenAdd}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Log</span>
                </button>
              )}
            </div>
          </div>

          {filteredRecords.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3.5">Date</th>
                    <th className="py-3 px-3.5">Campaign</th>
                    <th className="py-3 px-3.5">Sent / Delivered / Opened</th>
                    <th className="py-3 px-3.5">Replies (Pos / Neu / Neg)</th>
                    <th className="py-3 px-3.5">Meetings Booked</th>
                    <th className="py-3 px-3.5">Deals Won</th>
                    <th className="py-3 px-3.5">Revenue</th>
                    <th className="py-3 px-3.5">Recorded By</th>
                    {canEdit && <th className="py-3 px-3.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-3.5 whitespace-nowrap font-medium text-white">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[11px]">
                          {r.date}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap font-medium text-sky-400">
                        {r.campaign || r.campaignName || 'Email Campaign'}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-white font-semibold">{r.totalEmailsSent || 0}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-emerald-400">{r.emailsDelivered || 0}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-sky-400">{r.emailsOpened || 0}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5 font-mono">
                          <span className="font-bold text-white">{r.totalRepliesReceived || 0}</span>
                          <span className="text-slate-600">(</span>
                          <span className="text-emerald-400 font-semibold">
                            +{r.positiveReplies ?? r.interestedProspects ?? 0}
                          </span>
                          <span className="text-slate-600">/</span>
                          <span className="text-amber-400 font-semibold">{r.neutralReplies || 0}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-rose-400 font-semibold">
                            -{r.negativeReplies ?? r.notInterestedProspects ?? 0}
                          </span>
                          <span className="text-slate-600">)</span>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 font-semibold">
                          {r.meetingsBooked || 0}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold">
                          {r.dealsClosedWon || 0}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap font-mono text-emerald-400 font-semibold">
                        ${(r.revenueGenerated || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap text-slate-400 text-[11px]">
                        {r.recordedBy || 'Growth Specialist'}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => handleOpenEdit(r)}
                              className="p-1.5 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded transition-colors"
                              title="Edit Record"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirmRecord(r)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors"
                              title="Delete Record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl space-y-2">
              <Mail className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-sm font-medium text-slate-400">No email outreach records found</p>
              <p className="text-xs text-slate-500">
                Log daily statistics manually to calculate automatic delivery, open, reply, and booking rates.
              </p>
              {canEdit && (
                <button
                  onClick={handleOpenAdd}
                  className="mt-2 inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-sky-600/20"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log First Email Record</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT RECORD MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 my-8 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6 pb-4 border-b border-slate-800">
              <div className="p-2.5 bg-sky-500/10 border border-sky-500/20 text-sky-400 rounded-xl">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {editingRecord ? 'Edit Email Outreach Statistics' : 'Log Email Outreach Record'}
                </h3>
                <p className="text-xs text-slate-400">
                  Enter actual numbers for historical date. All 8 performance rates recalculate automatically.
                </p>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-6">
              {/* General Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Record Date (Historical) *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.date}
                    onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Campaign / Sequence Name
                  </label>
                  <input
                    type="text"
                    value={formState.campaign}
                    onChange={(e) => setFormState({ ...formState, campaign: e.target.value })}
                    placeholder="e.g. Q4 Enterprise Sequence"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Recorded By
                  </label>
                  <input
                    type="text"
                    value={formState.recordedBy}
                    onChange={(e) => setFormState({ ...formState, recordedBy: e.target.value })}
                    placeholder="e.g. Growth Specialist"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* SECTION A: 15 Email Outreach Metrics */}
              <div>
                <h4 className="text-xs font-bold text-sky-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                  <Send className="w-3.5 h-3.5" />
                  <span>1. Email Outreach Metrics (15 Core Fields)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    { key: 'totalProspectsContacted', label: 'Total Prospects Contacted' },
                    { key: 'newProspectsContacted', label: 'New Prospects Contacted' },
                    { key: 'totalEmailsSent', label: 'Total Emails Sent' },
                    { key: 'emailsDelivered', label: 'Emails Delivered' },
                    { key: 'emailsOpened', label: 'Emails Opened' },
                    { key: 'followUpEmailsSent', label: 'Follow-up Emails Sent' },
                    { key: 'emailsBounced', label: 'Emails Bounced' },
                    { key: 'emailsUnsubscribed', label: 'Emails Unsubscribed' },
                    { key: 'totalRepliesReceived', label: 'Total Replies Received' },
                    { key: 'noResponse', label: 'No Response' },
                    { key: 'positiveReplies', label: 'Interested (Positive)' },
                    { key: 'negativeReplies', label: 'Not Interested (Negative)' },
                    { key: 'neutralReplies', label: 'Neutral Replies' },
                    { key: 'qualifiedProspects', label: 'Qualified Prospects' },
                    { key: 'prospectsAwaitingFollowUp', label: 'Awaiting Follow-up' },
                  ].map((field) => (
                    <div key={field.key} className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                      <label className="block text-[11px] font-medium text-slate-400 mb-1 truncate" title={field.label}>
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(formState as any)[field.key] || 0}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION B: 8 Meeting Conversion Metrics */}
              <div>
                <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>2. Meeting Conversion Metrics (8 Fields)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'meetingsBooked', label: 'Meetings Booked' },
                    { key: 'interestedNotBooked', label: 'Interested, Not Yet Booked' },
                    { key: 'meetingsAwaitingConfirmation', label: 'Awaiting Confirmation' },
                    { key: 'upcomingMeetings', label: 'Upcoming Meetings' },
                    { key: 'meetingsCompleted', label: 'Meetings Completed' },
                    { key: 'meetingsCancelled', label: 'Meetings Cancelled' },
                    { key: 'meetingsRescheduled', label: 'Meetings Rescheduled' },
                    { key: 'meetingNoShows', label: 'Meeting No-Shows' },
                  ].map((field) => (
                    <div key={field.key} className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                      <label className="block text-[11px] font-medium text-slate-400 mb-1 truncate" title={field.label}>
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(formState as any)[field.key] || 0}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-white font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION C: 5 Sales Conversion Metrics */}
              <div>
                <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>3. Sales Conversion Metrics (5 Fields)</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { key: 'dealsInProgress', label: 'Deals In Progress' },
                    { key: 'dealsClosedWon', label: 'Deals Closed / Won' },
                    { key: 'dealsLost', label: 'Deals Lost' },
                    { key: 'revenueGenerated', label: 'Revenue Generated ($)' },
                    { key: 'potentialRevenue', label: 'Potential Revenue ($)' },
                  ].map((field) => (
                    <div key={field.key} className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800">
                      <label className="block text-[11px] font-medium text-slate-400 mb-1 truncate" title={field.label}>
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={(formState as any)[field.key] || 0}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            [field.key]: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notes & Context (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder="e.g. Completed initial round of 250 cold emails to VP Engineering prospects..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-sky-500 placeholder-slate-600"
                />
              </div>

              {/* Form Action Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center space-x-1.5 px-5 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-lg shadow-sky-600/20 transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? 'Saving...' : editingRecord ? 'Save Changes' : 'Log Stats'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center space-x-3 text-rose-400">
              <div className="p-2.5 bg-rose-500/10 rounded-xl border border-rose-500/20">
                <AlertOctagon className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Confirm Deletion</h4>
                <p className="text-xs text-slate-400">Permanently delete daily email outreach log</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to delete the email outreach record for{' '}
              <strong className="text-white font-mono">{deleteConfirmRecord.date}</strong> (Campaign:{' '}
              <span className="text-sky-400 font-medium">
                {deleteConfirmRecord.campaign || deleteConfirmRecord.campaignName || 'Email Campaign'}
              </span>
              )? This action will update cloud database synchronization.
            </p>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRecord(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isSubmitting}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-lg shadow-rose-600/20 transition-all"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Deleting...' : 'Delete Record'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
