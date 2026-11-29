'use client';

import React, { useState, useMemo } from 'react';
import {
  Send,
  UserCheck,
  UserPlus,
  MessageSquare,
  ThumbsUp,
  Calendar,
  CheckCircle2,
  TrendingUp,
  Edit3,
  Target,
  ArrowRight,
  Sparkles,
  X,
  Save,
  Percent,
  Filter,
  Search,
  Trash2,
  Edit2,
  Layers,
  Building,
  User,
  Clock,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { computeKpiMetric } from '@/lib/clientPortalKpi';
import {
  ClientPortalSettings,
  ClientOperationalMetrics,
  LeadActivity,
  TeamMember,
  LeadDeal,
  ActivityType,
} from '@/types/revrecovery';

interface OutreachMetricsProps {
  metrics: {
    connectionRequestsSent?: number;
    connectionRequestsAccepted?: number;
    messagesSent?: number;
    repliesReceived?: number;
    positiveReplies?: number;
    qualifiedProspects?: number;
    meetingsBooked?: number;
    acceptanceRate?: number;
    replyRate?: number;
    positiveReplyRate?: number;
    outreachSent?: number;
  };
  targets?: ClientPortalSettings['kpiTargets'];
  canEdit?: boolean;
  onUpdateTargets?: (newTargets: Partial<ClientPortalSettings['kpiTargets']>) => Promise<void>;
  activities?: LeadActivity[];
  teamMembers?: TeamMember[];
  leads?: LeadDeal[];
  clientId?: string;
  defaultCompanyName?: string;
  onLogActivity?: (data: Omit<LeadActivity, 'id' | 'createdAt'>) => Promise<any>;
  onUpdateActivity?: (id: string, updates: Partial<LeadActivity>) => Promise<any>;
  onDeleteActivity?: (id: string) => Promise<any>;
  reportingPeriod?: string;
  isSyncing?: boolean;
  title?: string;
  subtitle?: string;
}

export const OutreachPerformanceCard: React.FC<OutreachMetricsProps> = ({
  metrics,
  targets = {},
  canEdit = false,
  onUpdateTargets,
  activities = [],
  teamMembers = [],
  leads = [],
  clientId,
  defaultCompanyName,
  onLogActivity,
  onUpdateActivity,
  onDeleteActivity,
  reportingPeriod = 'Current Period',
  isSyncing = false,
  title = 'Outreach Performance Metrics',
  subtitle = 'Dynamic conversion metrics and progress tracking',
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'records'>('overview');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [isSavingTargets, setIsSavingTargets] = useState(false);

  // Activity Management Modals
  const [addActivityOpen, setAddActivityOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<LeadActivity | null>(null);
  const [deleteConfirmActivity, setDeleteConfirmActivity] = useState<LeadActivity | null>(null);
  const [isSavingActivity, setIsSavingActivity] = useState(false);

  // Filters for Activity Records tab
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'quarter'>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');

  // Activity Form State
  const [activityForm, setActivityForm] = useState<{
    type: ActivityType;
    channel: string;
    prospectName: string;
    companyName: string;
    title: string;
    notes: string;
    recordedBy: string;
    campaign: string;
    date: string;
    time: string;
  }>({
    type: 'message_sent',
    channel: 'LinkedIn',
    prospectName: '',
    companyName: defaultCompanyName || '',
    title: '',
    notes: '',
    recordedBy: teamMembers[0]?.name || 'Sanskar Anand',
    campaign: '',
    date: new Date().toISOString().split('T')[0],
    time: '12:00',
  });

  // Safe defaults for metrics
  const connSent = metrics.connectionRequestsSent ?? 0;
  const connAccepted = metrics.connectionRequestsAccepted ?? 0;
  const msgsSent = metrics.messagesSent ?? metrics.outreachSent ?? 0;
  const replies = metrics.repliesReceived ?? 0;
  const posReplies = metrics.positiveReplies ?? 0;
  const qualified = metrics.qualifiedProspects ?? 0;
  const booked = metrics.meetingsBooked ?? 0;

  // Accurately calculate rates handling zero values safely
  const acceptanceRate =
    metrics.acceptanceRate ?? (connSent > 0 ? Number(((connAccepted / connSent) * 100).toFixed(1)) : 0);
  const replyRate =
    metrics.replyRate ?? (msgsSent > 0 ? Number(((replies / msgsSent) * 100).toFixed(1)) : 0);
  const positiveReplyRate =
    metrics.positiveReplyRate ??
    (replies > 0
      ? Number(((posReplies / replies) * 100).toFixed(1))
      : msgsSent > 0
      ? Number(((posReplies / msgsSent) * 100).toFixed(1))
      : 0);

  // Targets
  const targetConnSent = targets.connectionRequestsSent || targets.monthlyOutreach || 500;
  const targetConnAccepted = targets.connectionRequestsAccepted || Math.round(targetConnSent * 0.3);
  const targetMsgsSent = targets.messagesSent || targetConnSent;
  const targetReplies = targets.repliesReceived || Math.round(targetMsgsSent * 0.15);
  const targetPosReplies = targets.positiveReplies || Math.round(targetReplies * 0.4);
  const targetQualified = targets.monthlyQualified || targets.monthlyLeads || 30;
  const targetBooked = targets.monthlyMeetings || 15;

  // Local form for editing targets
  const [formTargets, setFormTargets] = useState({
    connectionRequestsSent: targetConnSent,
    connectionRequestsAccepted: targetConnAccepted,
    messagesSent: targetMsgsSent,
    repliesReceived: targetReplies,
    positiveReplies: targetPosReplies,
    monthlyQualified: targetQualified,
    monthlyMeetings: targetBooked,
  });

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTargets) return;
    setIsSavingTargets(true);
    try {
      await onUpdateTargets(formTargets);
      setEditModalOpen(false);
    } finally {
      setIsSavingTargets(false);
    }
  };

  // KPI computations for progress bars
  const kpiConnSent = computeKpiMetric(connSent, targetConnSent, connSent >= targetConnSent && targetConnSent > 0);
  const kpiConnAccepted = computeKpiMetric(connAccepted, targetConnAccepted, connAccepted >= targetConnAccepted && targetConnAccepted > 0);
  const kpiMsgs = computeKpiMetric(msgsSent, targetMsgsSent, msgsSent >= targetMsgsSent && targetMsgsSent > 0);
  const kpiReplies = computeKpiMetric(replies, targetReplies, replies >= targetReplies && targetReplies > 0);
  const kpiPosReplies = computeKpiMetric(posReplies, targetPosReplies, posReplies >= targetPosReplies && targetPosReplies > 0);
  const kpiQualified = computeKpiMetric(qualified, targetQualified, qualified >= targetQualified && targetQualified > 0);
  const kpiBooked = computeKpiMetric(booked, targetBooked, booked >= targetBooked && targetBooked > 0);

  // Filtered Activities for Records tab
  const filteredActivities = useMemo(() => {
    const now = Date.now();
    return activities.filter((act) => {
      // Date filter
      if (dateFilter === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (act.createdAt < today.getTime()) return false;
      } else if (dateFilter === 'week') {
        if (act.createdAt < now - 7 * 86400000) return false;
      } else if (dateFilter === 'month') {
        if (act.createdAt < now - 30 * 86400000) return false;
      } else if (dateFilter === 'quarter') {
        if (act.createdAt < now - 90 * 86400000) return false;
      }

      // Channel filter
      if (channelFilter !== 'all' && (act.outreachSource || 'LinkedIn') !== channelFilter) return false;

      // Type filter
      if (typeFilter !== 'all' && act.type !== typeFilter) return false;

      // Team Member filter
      if (memberFilter !== 'all' && act.recordedBy !== memberFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = act.title && act.title.toLowerCase().includes(q);
        const matchNotes = act.notes && act.notes.toLowerCase().includes(q);
        const matchProspect = act.prospectName && act.prospectName.toLowerCase().includes(q);
        const matchCompany = act.companyName && act.companyName.toLowerCase().includes(q);
        const matchCampaign = act.campaign && act.campaign.toLowerCase().includes(q);
        if (!matchTitle && !matchNotes && !matchProspect && !matchCompany && !matchCampaign) return false;
      }

      return true;
    });
  }, [activities, dateFilter, channelFilter, typeFilter, memberFilter, searchQuery]);

  // Open Add Activity modal
  const handleOpenAddActivity = (presetType?: ActivityType) => {
    setActivityForm({
      type: presetType || 'message_sent',
      channel: 'LinkedIn',
      prospectName: '',
      companyName: defaultCompanyName || '',
      title: '',
      notes: '',
      recordedBy: teamMembers[0]?.name || 'Sanskar Anand',
      campaign: '',
      date: new Date().toISOString().split('T')[0],
      time: '12:00',
    });
    setEditingActivity(null);
    setAddActivityOpen(true);
  };

  // Open Edit Activity modal
  const handleOpenEditActivity = (act: LeadActivity) => {
    setEditingActivity(act);
    const dateObj = new Date(act.createdAt);
    setActivityForm({
      type: act.type,
      channel: act.outreachSource || 'LinkedIn',
      prospectName: act.prospectName || '',
      companyName: act.companyName || defaultCompanyName || '',
      title: act.title || '',
      notes: act.notes || '',
      recordedBy: act.recordedBy || teamMembers[0]?.name || 'Sanskar Anand',
      campaign: act.campaign || '',
      date: dateObj.toISOString().split('T')[0],
      time: dateObj.toTimeString().substring(0, 5),
    });
    setAddActivityOpen(true);
  };

  // Handle Save (Add or Edit) Activity
  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingActivity(true);
    try {
      const dateTimeStr = `${activityForm.date}T${activityForm.time || '12:00'}:00`;
      const timestamp = new Date(dateTimeStr).getTime() || Date.now();

      const defaultTitle =
        activityForm.title.trim() ||
        (activityForm.type === 'connection_request_sent'
          ? `Connection request sent to ${activityForm.prospectName || 'contact'}`
          : activityForm.type === 'connection_request_accepted'
          ? `Connection accepted by ${activityForm.prospectName || 'contact'}`
          : activityForm.type === 'message_sent'
          ? `Outbound message dispatched to ${activityForm.prospectName || 'contact'}`
          : activityForm.type === 'positive_reply'
          ? `Positive reply received from ${activityForm.prospectName || 'contact'}`
          : activityForm.type === 'reply_received'
          ? `Reply received from ${activityForm.prospectName || 'contact'}`
          : activityForm.type === 'meeting_booked'
          ? `Meeting booked with ${activityForm.prospectName || 'contact'}`
          : `Outreach activity: ${activityForm.type}`);

      if (editingActivity) {
        if (onUpdateActivity) {
          await onUpdateActivity(editingActivity.id, {
            type: activityForm.type,
            title: defaultTitle,
            outreachSource: activityForm.channel,
            prospectName: activityForm.prospectName,
            companyName: activityForm.companyName,
            notes: activityForm.notes,
            recordedBy: activityForm.recordedBy,
            campaign: activityForm.campaign,
            createdAt: timestamp,
          });
        }
      } else {
        if (onLogActivity) {
          await onLogActivity({
            type: activityForm.type,
            title: defaultTitle,
            companyId: clientId ? `comp-${clientId}` : 'comp-main',
            clientId,
            outreachSource: activityForm.channel,
            prospectName: activityForm.prospectName,
            companyName: activityForm.companyName,
            notes: activityForm.notes,
            recordedBy: activityForm.recordedBy,
            campaign: activityForm.campaign,
          });
        }
      }
      setAddActivityOpen(false);
      setEditingActivity(null);
    } finally {
      setIsSavingActivity(false);
    }
  };

  // Handle Delete Activity
  const handleDeleteActivity = async () => {
    if (!deleteConfirmActivity || !onDeleteActivity) return;
    try {
      await onDeleteActivity(deleteConfirmActivity.id);
      setDeleteConfirmActivity(null);
    } catch (e) {
      console.error('Failed to delete activity:', e);
    }
  };

  // Activity Type Badge styling helper
  const getActivityTypeBadge = (type: ActivityType) => {
    switch (type) {
      case 'connection_request_sent':
        return { label: 'Conn. Request Sent', bg: 'bg-sky-500/15 text-sky-500 border-sky-500/30' };
      case 'connection_request_accepted':
        return { label: 'Conn. Accepted', bg: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' };
      case 'message_sent':
        return { label: 'Message Sent', bg: 'bg-purple-500/15 text-purple-500 border-purple-500/30' };
      case 'reply_received':
        return { label: 'Reply Received', bg: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30' };
      case 'positive_reply':
        return { label: 'Positive Reply', bg: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' };
      case 'meeting_booked':
        return { label: 'Meeting Booked', bg: 'bg-pink-500/15 text-pink-500 border-pink-500/30' };
      default:
        return { label: type.replace(/_/g, ' '), bg: 'bg-muted text-muted-foreground border-border' };
    }
  };

  const kpiCards = [
    {
      id: 'conn_sent',
      title: 'Connection Requests Sent',
      icon: <Send className="w-4 h-4 text-sky-500" />,
      actual: connSent,
      target: targetConnSent,
      kpi: kpiConnSent,
      color: 'bg-sky-500',
      actionType: 'connection_request_sent' as ActivityType,
    },
    {
      id: 'conn_accepted',
      title: 'Connection Requests Accepted',
      icon: <UserCheck className="w-4 h-4 text-emerald-500" />,
      actual: connAccepted,
      target: targetConnAccepted,
      kpi: kpiConnAccepted,
      color: 'bg-emerald-500',
      rateLabel: `${acceptanceRate}% Acceptance`,
      actionType: 'connection_request_accepted' as ActivityType,
    },
    {
      id: 'messages_sent',
      title: 'Messages Sent',
      icon: <Send className="w-4 h-4 text-purple-500" />,
      actual: msgsSent,
      target: targetMsgsSent,
      kpi: kpiMsgs,
      color: 'bg-purple-500',
      actionType: 'message_sent' as ActivityType,
    },
    {
      id: 'replies_received',
      title: 'Replies Received',
      icon: <MessageSquare className="w-4 h-4 text-cyan-500" />,
      actual: replies,
      target: targetReplies,
      kpi: kpiReplies,
      color: 'bg-cyan-500',
      rateLabel: `${replyRate}% Reply Rate`,
      actionType: 'reply_received' as ActivityType,
    },
    {
      id: 'positive_replies',
      title: 'Positive Replies',
      icon: <ThumbsUp className="w-4 h-4 text-emerald-500" />,
      actual: posReplies,
      target: targetPosReplies,
      kpi: kpiPosReplies,
      color: 'bg-emerald-500',
      rateLabel: `${positiveReplyRate}% Positive`,
      actionType: 'positive_reply' as ActivityType,
    },
    {
      id: 'qualified_prospects',
      title: 'Qualified Prospects',
      icon: <Sparkles className="w-4 h-4 text-amber-500" />,
      actual: qualified,
      target: targetQualified,
      kpi: kpiQualified,
      color: 'bg-amber-500',
    },
    {
      id: 'meetings_booked',
      title: 'Meetings Booked',
      icon: <Calendar className="w-4 h-4 text-pink-500" />,
      actual: booked,
      target: targetBooked,
      kpi: kpiBooked,
      color: 'bg-pink-500',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Header & Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-card shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-accent" />
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <span className="px-2 py-0.5 text-[10px] rounded-full bg-accent/15 text-accent font-semibold font-mono">
              {reportingPeriod}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Tab Switcher */}
          <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                activeTab === 'overview'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Overview & Funnel
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('records')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'records'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>Activity Records</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-accent/15 text-accent font-mono font-bold">
                {activities.length}
              </span>
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-accent" />
              <span>Configure Targets</span>
            </button>
          )}

          {canEdit && onLogActivity && (
            <button
              type="button"
              onClick={() => handleOpenAddActivity()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Log Outreach</span>
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: OVERVIEW & FUNNEL */}
      {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          {/* Conversion Rate Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-[11px] text-muted-foreground font-medium block">
                  Connection Acceptance Rate
                </span>
                <div className="text-xl font-bold font-mono text-emerald-500 mt-0.5">
                  {acceptanceRate}%
                </div>
              </div>
              <div className="text-right text-[11px] text-muted-foreground font-mono">
                {connAccepted} / {connSent || 0}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-[11px] text-muted-foreground font-medium block">Outbound Reply Rate</span>
                <div className="text-xl font-bold font-mono text-cyan-500 mt-0.5">{replyRate}%</div>
              </div>
              <div className="text-right text-[11px] text-muted-foreground font-mono">
                {replies} / {msgsSent || 0}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-[11px] text-muted-foreground font-medium block">Positive Reply Rate</span>
                <div className="text-xl font-bold font-mono text-amber-500 mt-0.5">{positiveReplyRate}%</div>
              </div>
              <div className="text-right text-[11px] text-muted-foreground font-mono">
                {posReplies} / {replies || msgsSent || 0}
              </div>
            </div>
          </div>

          {/* 7 KPI Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {kpiCards.map((card) => (
              <div
                key={card.id}
                className="p-3.5 rounded-2xl border border-border bg-card shadow-xs flex flex-col justify-between hover:border-accent/40 transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between text-muted-foreground text-xs mb-1.5">
                    <span className="text-[11px] font-medium leading-tight truncate pr-1" title={card.title}>
                      {card.title}
                    </span>
                    {card.icon}
                  </div>

                  <div className="text-2xl font-bold font-mono text-foreground">{card.actual}</div>

                  {card.rateLabel && (
                    <span className="inline-block mt-0.5 text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.2 rounded">
                      {card.rateLabel}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 mt-3 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">Target: {card.target}</span>
                    <span className="font-mono font-semibold text-foreground">{card.kpi.formattedPercent}</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`${card.color} h-full transition-all duration-500`}
                      style={{ width: `${card.kpi.barWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                    <span>{card.kpi.statusLabel}</span>
                    {canEdit && card.actionType && onLogActivity && (
                      <button
                        type="button"
                        onClick={() => handleOpenAddActivity(card.actionType)}
                        className="opacity-0 group-hover:opacity-100 text-accent hover:underline font-sans transition-opacity"
                      >
                        + Log
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Outreach Funnel Visualization */}
          <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-accent" />
                <h4 className="text-sm font-bold text-foreground">Outbound Conversion Funnel Velocity</h4>
              </div>
              <span className="text-xs text-muted-foreground font-mono">Pipeline Drop-off Attribution</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-7 gap-2 pt-2">
              {[
                {
                  label: '1. Invites Sent',
                  count: connSent,
                  sub: 'Top of funnel',
                  color: 'bg-sky-500/15 border-sky-500/30 text-sky-500',
                },
                {
                  label: '2. Accepted',
                  count: connAccepted,
                  sub: `${acceptanceRate}% accept`,
                  color: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500',
                },
                {
                  label: '3. Messages Sent',
                  count: msgsSent,
                  sub: 'Sequenced',
                  color: 'bg-purple-500/15 border-purple-500/30 text-purple-500',
                },
                {
                  label: '4. Replies',
                  count: replies,
                  sub: `${replyRate}% reply`,
                  color: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-500',
                },
                {
                  label: '5. Positive Replies',
                  count: posReplies,
                  sub: `${positiveReplyRate}% positive`,
                  color: 'bg-amber-500/15 border-amber-500/30 text-amber-500',
                },
                {
                  label: '6. Qualified',
                  count: qualified,
                  sub: 'ICP Verified',
                  color: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-500',
                },
                {
                  label: '7. Meetings Booked',
                  count: booked,
                  sub: 'Sales ready',
                  color: 'bg-pink-500/15 border-pink-500/30 text-pink-500',
                },
              ].map((step) => (
                <div
                  key={step.label}
                  className={`p-3 rounded-xl border flex flex-col justify-between text-xs space-y-1.5 ${step.color}`}
                >
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider opacity-80 block truncate">
                      {step.label}
                    </span>
                    <span className="text-xl font-bold font-mono block mt-1">{step.count}</span>
                  </div>
                  <span className="text-[10px] font-mono opacity-90 truncate">{step.sub}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Activity Stream Preview */}
          <div className="p-4 rounded-2xl border border-border bg-card shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-accent" />
                <h4 className="text-xs font-bold text-foreground">Recent Outreach Activity Stream</h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('records')}
                className="text-xs text-accent hover:underline flex items-center gap-1 font-medium"
              >
                <span>View all {activities.length} activity records</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {activities.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                No outreach activities recorded yet. Click &quot;+ Log Outreach&quot; to manually record connection requests,
                messages, or replies.
              </div>
            ) : (
              <div className="space-y-2">
                {activities.slice(0, 5).map((act) => {
                  const badge = getActivityTypeBadge(act.type);
                  return (
                    <div
                      key={act.id}
                      className="p-2.5 rounded-xl border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${badge.bg}`}>
                          {badge.label}
                        </span>
                        <span className="font-semibold text-foreground">{act.title}</span>
                        {(act.prospectName || act.companyName) && (
                          <span className="text-muted-foreground text-[11px]">
                            — {act.prospectName} {act.companyName ? `(${act.companyName})` : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono shrink-0">
                        <span>{act.outreachSource || 'LinkedIn'}</span>
                        <span>•</span>
                        <span>{new Date(act.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: DETAILED ACTIVITY RECORDS & MANAGEMENT TABLE */}
      {/* ==================================================================== */}
      {activeTab === 'records' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Filters Bar */}
          <div className="p-3.5 rounded-2xl border border-border bg-card space-y-3 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by prospect, company, title, or notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-muted/30 border border-border rounded-xl focus:outline-hidden focus:ring-1 focus:ring-accent"
                />
              </div>

              {/* Action */}
              {canEdit && onLogActivity && (
                <button
                  type="button"
                  onClick={() => handleOpenAddActivity()}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 transition-colors shrink-0 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Log Outreach Record</span>
                </button>
              )}
            </div>

            {/* Filter Dropdowns */}
            <div className="flex items-center gap-2 flex-wrap text-xs pt-1 border-t border-border/50">
              <span className="text-muted-foreground text-[11px] flex items-center gap-1 font-medium">
                <Filter className="w-3 h-3" /> Filters:
              </span>

              {/* Date Filter */}
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="bg-muted/30 border border-border rounded-lg px-2.5 py-1 text-xs font-medium"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Past 7 Days</option>
                <option value="month">Past 30 Days</option>
                <option value="quarter">This Quarter</option>
              </select>

              {/* Channel Filter */}
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="bg-muted/30 border border-border rounded-lg px-2.5 py-1 text-xs font-medium"
              >
                <option value="all">All Channels</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Email">Email</option>
                <option value="Phone">Phone</option>
                <option value="Twitter">Twitter / X</option>
                <option value="In-Person">In-Person</option>
              </select>

              {/* Type Filter */}
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-muted/30 border border-border rounded-lg px-2.5 py-1 text-xs font-medium"
              >
                <option value="all">All Outreach Types</option>
                <option value="connection_request_sent">Connection Requests Sent</option>
                <option value="connection_request_accepted">Connection Requests Accepted</option>
                <option value="message_sent">Messages Sent</option>
                <option value="reply_received">Replies Received</option>
                <option value="positive_reply">Positive Replies</option>
                <option value="meeting_booked">Meetings Booked</option>
              </select>

              {/* Member Filter */}
              {teamMembers.length > 0 && (
                <select
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  className="bg-muted/30 border border-border rounded-lg px-2.5 py-1 text-xs font-medium"
                >
                  <option value="all">All Team Members</option>
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}

              <span className="text-[11px] text-muted-foreground ml-auto font-mono">
                Showing {filteredActivities.length} of {activities.length} record(s)
              </span>
            </div>
          </div>

          {/* Table of Activity Records */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            {filteredActivities.length === 0 ? (
              <div className="p-12 text-center text-xs text-muted-foreground space-y-3">
                <Send className="w-8 h-8 mx-auto text-muted-foreground/60" />
                <div>
                  <h4 className="font-bold text-foreground text-sm">No Outreach Records Found</h4>
                  <p className="max-w-md mx-auto text-muted-foreground mt-0.5">
                    No activity records match the selected filters. Log manual outreach records or adjust your search filters.
                  </p>
                </div>
                {canEdit && onLogActivity && (
                  <button
                    type="button"
                    onClick={() => handleOpenAddActivity()}
                    className="px-4 py-2 rounded-xl bg-accent text-accent-foreground text-xs font-semibold hover:bg-accent/90 transition-colors"
                  >
                    + Log First Outreach Activity
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Prospect / Company</th>
                      <th className="py-3 px-4">Channel</th>
                      <th className="py-3 px-4">Recorded By</th>
                      <th className="py-3 px-4">Notes / Details</th>
                      {canEdit && (onUpdateActivity || onDeleteActivity) && (
                        <th className="py-3 px-4 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredActivities.map((act) => {
                      const badge = getActivityTypeBadge(act.type);
                      return (
                        <tr key={act.id} className="hover:bg-muted/20 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {new Date(act.createdAt).toLocaleDateString()} {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${badge.bg}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">
                              {act.prospectName || act.title || '—'}
                            </div>
                            {act.companyName && (
                              <div className="text-[11px] text-muted-foreground">{act.companyName}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                            {act.outreachSource || 'LinkedIn'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                            {act.recordedBy || 'Team'}
                          </td>
                          <td className="py-3 px-4 max-w-xs truncate text-muted-foreground" title={act.notes || act.title}>
                            {act.notes || act.title || '—'}
                          </td>
                          {canEdit && (onUpdateActivity || onDeleteActivity) && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                {onUpdateActivity && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditActivity(act)}
                                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                    title="Edit record"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onDeleteActivity && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmActivity(act)}
                                    className="p-1 rounded-md text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                    title="Delete record"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADD / EDIT OUTREACH ACTIVITY */}
      {/* ==================================================================== */}
      {addActivityOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-bold text-foreground">
                  {editingActivity ? 'Edit Outreach Record' : 'Log New Outreach Record'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddActivityOpen(false);
                  setEditingActivity(null);
                }}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveActivity} className="p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Activity Type */}
                <div>
                  <label className="font-semibold block mb-1">Activity Type *</label>
                  <select
                    value={activityForm.type}
                    onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value as ActivityType })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                    required
                  >
                    <option value="connection_request_sent">Connection Request Sent</option>
                    <option value="connection_request_accepted">Connection Request Accepted</option>
                    <option value="message_sent">Message Sent / Sequenced</option>
                    <option value="reply_received">Reply Received (General / Neutral)</option>
                    <option value="positive_reply">Positive Reply (Interested)</option>
                    <option value="meeting_booked">Meeting Booked</option>
                  </select>
                </div>

                {/* Channel / Source */}
                <div>
                  <label className="font-semibold block mb-1">Outreach Channel *</label>
                  <select
                    value={activityForm.channel}
                    onChange={(e) => setActivityForm({ ...activityForm, channel: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                    required
                  >
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Email">Email</option>
                    <option value="Phone">Phone / Cold Call</option>
                    <option value="Twitter">Twitter / X</option>
                    <option value="In-Person">In-Person</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Prospect Contact Name */}
                <div>
                  <label className="font-semibold block mb-1">Prospect / Contact Name</label>
                  <input
                    type="text"
                    placeholder="e.g. John Doe, VP Marketing"
                    value={activityForm.prospectName}
                    onChange={(e) => setActivityForm({ ...activityForm, prospectName: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>

                {/* Company Name */}
                <div>
                  <label className="font-semibold block mb-1">Company Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Acme Corp"
                    value={activityForm.companyName}
                    onChange={(e) => setActivityForm({ ...activityForm, companyName: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Date */}
                <div>
                  <label className="font-semibold block mb-1">Date *</label>
                  <input
                    type="date"
                    value={activityForm.date}
                    onChange={(e) => setActivityForm({ ...activityForm, date: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                    required
                  />
                </div>

                {/* Assigned Team Member */}
                <div>
                  <label className="font-semibold block mb-1">Recorded By</label>
                  <select
                    value={activityForm.recordedBy}
                    onChange={(e) => setActivityForm({ ...activityForm, recordedBy: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    {teamMembers.length > 0 ? (
                      teamMembers.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))
                    ) : (
                      <option value="Sanskar Anand">Sanskar Anand</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Title / Headline */}
              <div>
                <label className="font-semibold block mb-1">Record Headline / Title (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. First LinkedIn touchpoint with VP"
                  value={activityForm.title}
                  onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                />
              </div>

              {/* Notes / Message Body */}
              <div>
                <label className="font-semibold block mb-1">Notes / Message or Reply Summary</label>
                <textarea
                  rows={3}
                  placeholder="Record what was sent or prospect reply contents..."
                  value={activityForm.notes}
                  onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setAddActivityOpen(false);
                    setEditingActivity(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingActivity}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-accent-foreground hover:bg-accent/90 transition-colors shadow-xs"
                >
                  {isSavingActivity ? 'Saving...' : editingActivity ? 'Update Record' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE CONFIRMATION */}
      {/* ==================================================================== */}
      {deleteConfirmActivity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl overflow-hidden p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-foreground">Delete Outreach Record</h3>
              <p className="text-xs text-muted-foreground">
                Are you sure you want to delete this record ({deleteConfirmActivity.title})? The dashboard outreach metrics and conversion rates will automatically recalculate.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmActivity(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteActivity}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500 text-white hover:bg-rose-600 transition-colors shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CONFIGURE TARGETS */}
      {/* ==================================================================== */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-bold text-foreground">Configure Monthly Outreach Targets</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTargets} className="p-4 space-y-4 text-xs">
              <p className="text-muted-foreground">
                Set benchmark monthly targets for this campaign. Completion percentages and progress bars will recalculate automatically from recorded activities.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Target Connection Requests Sent</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.connectionRequestsSent}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, connectionRequestsSent: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Requests Accepted</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.connectionRequestsAccepted}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, connectionRequestsAccepted: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Messages Sent</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.messagesSent}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, messagesSent: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Replies Received</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.repliesReceived}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, repliesReceived: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Positive Replies</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.positiveReplies}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, positiveReplies: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Qualified Prospects</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.monthlyQualified}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, monthlyQualified: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Meetings Booked</label>
                  <input
                    type="number"
                    min="1"
                    value={formTargets.monthlyMeetings}
                    onChange={(e) =>
                      setFormTargets({ ...formTargets, monthlyMeetings: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTargets}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent text-accent-foreground hover:bg-accent/90 transition-colors shadow-xs"
                >
                  {isSavingTargets ? 'Saving...' : 'Save Targets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
