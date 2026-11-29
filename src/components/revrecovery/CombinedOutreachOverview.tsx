'use client';

import React from 'react';
import {
  Layers,
  Send,
  MessageSquare,
  ThumbsUp,
  CalendarCheck,
  Award,
  DollarSign,
  TrendingUp,
  Percent,
  Mail,
  ArrowRight,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { EmailOutreachMetricsSummary } from '@/types/revrecovery';

const LinkedInIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.25V10.9H6.46M7.86 6.32a1.64 1.64 0 1 0 0 3.28 1.64 1.64 0 0 0 0-3.28Z" />
  </svg>
);

interface CombinedOutreachOverviewProps {
  clientId?: string;
  clientName?: string;
  linkedInMetrics: {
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
    totalMeetingsBooked?: number;
    dealsWon?: number;
    totalRevenueGenerated?: number;
  };
  emailSummary: EmailOutreachMetricsSummary;
  onNavigateToLinkedIn?: () => void;
  onNavigateToEmail?: () => void;
}

export const CombinedOutreachOverview: React.FC<CombinedOutreachOverviewProps> = ({
  clientId,
  clientName,
  linkedInMetrics,
  emailSummary,
  onNavigateToLinkedIn,
  onNavigateToEmail,
}) => {
  // Aggregate omni-channel figures
  const linkedInSent = (linkedInMetrics.connectionRequestsSent || 0) + (linkedInMetrics.messagesSent || 0);
  const emailSent = emailSummary.totalEmailsSent || 0;
  const totalOutreachSent = linkedInSent + emailSent;

  const linkedInReplies = linkedInMetrics.repliesReceived || 0;
  const emailReplies = emailSummary.totalRepliesReceived || 0;
  const totalReplies = linkedInReplies + emailReplies;

  const linkedInPositive = linkedInMetrics.positiveReplies || 0;
  const emailPositive = emailSummary.positiveReplies || 0;
  const totalPositiveReplies = linkedInPositive + emailPositive;

  const linkedInQualified = linkedInMetrics.qualifiedProspects || 0;
  const emailQualified = emailSummary.qualifiedProspects || 0;
  const totalQualified = linkedInQualified + emailQualified;

  const linkedInMeetings = linkedInMetrics.totalMeetingsBooked || linkedInMetrics.meetingsBooked || 0;
  const emailMeetings = emailSummary.meetingsBooked || 0;
  const totalMeetingsBooked = linkedInMeetings + emailMeetings;

  const linkedInWon = linkedInMetrics.dealsWon || 0;
  const emailWon = emailSummary.dealsClosedWon || 0;
  const totalDealsWon = linkedInWon + emailWon;

  const linkedInRevenue = linkedInMetrics.totalRevenueGenerated || 0;
  const emailRevenue = emailSummary.revenueGenerated || 0;
  const totalRevenue = linkedInRevenue + emailRevenue;

  // Omni-channel Rates (Zero-safe)
  const combinedReplyRate = totalOutreachSent > 0
    ? Number(((totalReplies / totalOutreachSent) * 100).toFixed(1))
    : 0;

  const combinedPositiveRate = totalReplies > 0
    ? Number(((totalPositiveReplies / totalReplies) * 100).toFixed(1))
    : 0;

  const combinedMeetingRate = totalOutreachSent > 0
    ? Number(((totalMeetingsBooked / totalOutreachSent) * 100).toFixed(1))
    : 0;

  return (
    <div className="space-y-6">
      {/* Omni-Channel Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-gradient-to-tr from-indigo-500/30 to-sky-500/30 border border-indigo-500/30 rounded-xl text-indigo-400">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold text-white tracking-tight">Combined Performance Overview</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Omni-Channel
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-0.5">
                Aggregated cross-channel intelligence: LinkedIn InMail & Cold Email synchronization
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {onNavigateToLinkedIn && (
              <button
                onClick={onNavigateToLinkedIn}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/20 rounded-lg text-xs font-medium transition-colors"
              >
                <LinkedInIcon className="w-3.5 h-3.5" />
                <span>LinkedIn View</span>
              </button>
            )}
            {onNavigateToEmail && (
              <button
                onClick={onNavigateToEmail}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600/10 hover:bg-sky-600/20 text-sky-400 border border-sky-500/20 rounded-lg text-xs font-medium transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email Analytics View</span>
              </button>
            )}
          </div>
        </div>

        {/* Omni-Channel KPI Summary Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mt-6">
          {[
            {
              label: 'Total Outreach Sent',
              value: totalOutreachSent.toLocaleString(),
              sub: `LinkedIn: ${linkedInSent} | Email: ${emailSent}`,
              icon: Send,
              color: 'text-indigo-400',
              bg: 'bg-indigo-500/10',
            },
            {
              label: 'Total Replies',
              value: totalReplies.toLocaleString(),
              sub: `Reply Rate: ${combinedReplyRate}%`,
              icon: MessageSquare,
              color: 'text-sky-400',
              bg: 'bg-sky-500/10',
            },
            {
              label: 'Positive Replies',
              value: totalPositiveReplies.toLocaleString(),
              sub: `Pos. Rate: ${combinedPositiveRate}%`,
              icon: ThumbsUp,
              color: 'text-emerald-400',
              bg: 'bg-emerald-500/10',
            },
            {
              label: 'Qualified Prospects',
              value: totalQualified.toLocaleString(),
              sub: 'Across all channels',
              icon: Users,
              color: 'text-teal-400',
              bg: 'bg-teal-500/10',
            },
            {
              label: 'Meetings Booked',
              value: totalMeetingsBooked.toLocaleString(),
              sub: `Booking Rate: ${combinedMeetingRate}%`,
              icon: CalendarCheck,
              color: 'text-purple-400',
              bg: 'bg-purple-500/10',
            },
            {
              label: 'Total Revenue',
              value: `$${totalRevenue.toLocaleString()}`,
              sub: `${totalDealsWon} deals won`,
              icon: DollarSign,
              color: 'text-emerald-400',
              bg: 'bg-emerald-500/10',
            },
          ].map((kpi, idx) => {
            const Icon = kpi.icon;
            return (
              <div
                key={idx}
                className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-400 truncate">{kpi.label}</span>
                  <div className={`p-1 rounded ${kpi.bg} ${kpi.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="my-1.5 text-xl font-bold text-white tracking-tight">{kpi.value}</div>
                <span className="text-[10px] text-slate-500 truncate">{kpi.sub}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Channel Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* LinkedIn Card */}
        <div className="bg-slate-900/90 border border-blue-500/20 rounded-2xl p-6 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-all pointer-events-none" />
          
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20">
                <LinkedInIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">LinkedIn Outreach</h3>
                <p className="text-xs text-slate-400">Connection requests & InMail sequences</p>
              </div>
            </div>

            {onNavigateToLinkedIn && (
              <button
                onClick={onNavigateToLinkedIn}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 inline-flex items-center space-x-1"
              >
                <span>Full Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4">
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Conn. Sent</span>
              <span className="text-base font-bold text-white mt-0.5 block">
                {linkedInMetrics.connectionRequestsSent || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Accepted</span>
              <span className="text-base font-bold text-emerald-400 mt-0.5 block">
                {linkedInMetrics.connectionRequestsAccepted || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Messages</span>
              <span className="text-base font-bold text-white mt-0.5 block">
                {linkedInMetrics.messagesSent || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Meetings</span>
              <span className="text-base font-bold text-purple-400 mt-0.5 block">
                {linkedInMeetings}
              </span>
            </div>
          </div>

          {/* Progress Breakdown */}
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Acceptance Rate</span>
              <span className="font-semibold text-white">{linkedInMetrics.acceptanceRate || 0}%</span>
            </div>
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-blue-500 h-full rounded-full"
                style={{ width: `${Math.min(100, linkedInMetrics.acceptanceRate || 0)}%` }}
              />
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Positive Reply Rate</span>
              <span className="font-semibold text-emerald-400">{linkedInMetrics.positiveReplyRate || 0}%</span>
            </div>
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full"
                style={{ width: `${Math.min(100, linkedInMetrics.positiveReplyRate || 0)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Email Card */}
        <div className="bg-slate-900/90 border border-sky-500/20 rounded-2xl p-6 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-sky-500/5 rounded-full blur-2xl group-hover:bg-sky-500/10 transition-all pointer-events-none" />

          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-sky-500/10 text-sky-400 rounded-xl border border-sky-500/20">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Email Outreach</h3>
                <p className="text-xs text-slate-400">Cold outbound & multi-touch sequences</p>
              </div>
            </div>

            {onNavigateToEmail && (
              <button
                onClick={onNavigateToEmail}
                className="text-xs font-semibold text-sky-400 hover:text-sky-300 inline-flex items-center space-x-1"
              >
                <span>Full Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4">
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Sent</span>
              <span className="text-base font-bold text-white mt-0.5 block">
                {emailSummary.totalEmailsSent || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Delivered</span>
              <span className="text-base font-bold text-emerald-400 mt-0.5 block">
                {emailSummary.emailsDelivered || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Opened</span>
              <span className="text-base font-bold text-cyan-400 mt-0.5 block">
                {emailSummary.emailsOpened || 0}
              </span>
            </div>
            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Meetings</span>
              <span className="text-base font-bold text-purple-400 mt-0.5 block">
                {emailMeetings}
              </span>
            </div>
          </div>

          {/* Progress Breakdown */}
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Open Rate</span>
              <span className="font-semibold text-white">{emailSummary.emailOpenRate || 0}%</span>
            </div>
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-sky-500 h-full rounded-full"
                style={{ width: `${Math.min(100, emailSummary.emailOpenRate || 0)}%` }}
              />
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Positive Reply Rate</span>
              <span className="font-semibold text-emerald-400">{emailSummary.positiveReplyRate || 0}%</span>
            </div>
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full"
                style={{ width: `${Math.min(100, emailSummary.positiveReplyRate || 0)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
