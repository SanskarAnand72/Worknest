'use client';

import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  User,
  Plus,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  Building,
  MoreVertical,
  Edit2,
  Trash2,
  History,
  Video,
  Eye,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import { Meeting, MeetingOutcome, MeetingType, TeamMember } from '@/types/revrecovery';

interface MeetingManagementDashboardProps {
  meetings: Meeting[];
  teamMembers?: TeamMember[];
  canEdit?: boolean;
  onAddMeeting?: (data: Partial<Meeting>) => Promise<any>;
  onUpdateMeeting?: (id: string, updates: Partial<Meeting> & { rescheduleReason?: string }) => Promise<any>;
  onDeleteMeeting?: (id: string) => Promise<any>;
  clientId?: string;
  defaultClientId?: string;
  defaultCompanyName?: string;
}

export const MeetingManagementDashboard: React.FC<MeetingManagementDashboardProps> = ({
  meetings,
  teamMembers = [],
  canEdit = false,
  onAddMeeting,
  onUpdateMeeting,
  onDeleteMeeting,
  clientId,
  defaultClientId,
  defaultCompanyName,
}) => {
  const [viewMode, setViewMode] = useState<'calendar' | 'weekly' | 'list'>('calendar');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all');

  // Month navigation state for Calendar View
  const [currentDate, setCurrentDate] = useState(new Date());

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [reschedulingMeeting, setReschedulingMeeting] = useState<Meeting | null>(null);
  const [deleteConfirmMeeting, setDeleteConfirmMeeting] = useState<Meeting | null>(null);
  const [viewHistoryMeeting, setViewHistoryMeeting] = useState<Meeting | null>(null);

  // Form state
  const [formData, setFormData] = useState<Partial<Meeting>>({
    prospectName: '',
    companyName: defaultCompanyName || '',
    emailOrLinkedIn: '',
    date: new Date().toISOString().split('T')[0],
    time: '14:00',
    timeZone: 'EST',
    type: 'Sales Discovery',
    meetingLink: '',
    assignedTeamMember: teamMembers[0]?.name || 'Sanskar Anand',
    outcome: 'Scheduled',
    notes: '',
  });

  const [rescheduleData, setRescheduleData] = useState({
    date: '',
    time: '',
    timeZone: 'EST',
    reason: '',
  });

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Filtered meetings
  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      const matchSearch =
        !searchQuery ||
        (m.title && m.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (m.prospectName && m.prospectName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (m.companyName && m.companyName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (m.notes && m.notes.toLowerCase().includes(searchQuery.toLowerCase()));

      const status = m.status || m.outcome;
      const matchStatus = selectedStatusFilter === 'all' || status === selectedStatusFilter;

      const member = m.assignedTeamMember || (m.attendees && m.attendees[0]) || '';
      const matchMember = selectedMemberFilter === 'all' || member === selectedMemberFilter;

      return matchSearch && matchStatus && matchMember;
    });
  }, [meetings, searchQuery, selectedStatusFilter, selectedMemberFilter]);

  // Dedicated Meeting Management Metrics
  const totalBooked = meetings.length;
  const completedCount = meetings.filter((m) => (m.status || m.outcome) === 'Completed').length;
  const upcomingCount = meetings.filter((m) => {
    const s = m.status || m.outcome;
    return (s === 'Scheduled' || s === 'Rescheduled') && m.date >= todayStr;
  }).length;
  const cancelledCount = meetings.filter((m) => {
    const s = m.status || m.outcome;
    return s === 'Cancelled' || s === 'No Show';
  }).length;
  const rescheduledCount = meetings.filter((m) => {
    const s = m.status || m.outcome;
    return s === 'Rescheduled' || (m.rescheduleHistory && m.rescheduleHistory.length > 0);
  }).length;
  const pendingCount = meetings.filter((m) => (m.status || m.outcome) === 'Scheduled').length;

  const todayMeetings = useMemo(() => {
    return meetings.filter((m) => m.date === todayStr && (m.status || m.outcome) !== 'Cancelled');
  }, [meetings, todayStr]);

  // Open add modal
  const handleOpenAdd = (selectedDayStr?: string) => {
    setFormData({
      prospectName: '',
      companyName: defaultCompanyName || '',
      emailOrLinkedIn: '',
      date: selectedDayStr || new Date().toISOString().split('T')[0],
      time: '14:00',
      timeZone: 'EST',
      type: 'Sales Discovery',
      meetingLink: '',
      assignedTeamMember: teamMembers[0]?.name || 'Sanskar Anand',
      outcome: 'Scheduled',
      notes: '',
    });
    setEditingMeeting(null);
    setAddModalOpen(true);
  };

  // Open edit modal
  const handleOpenEdit = (m: Meeting) => {
    setEditingMeeting(m);
    setFormData({
      ...m,
      prospectName: m.prospectName || m.title || '',
      companyName: m.companyName || '',
      emailOrLinkedIn: m.emailOrLinkedIn || '',
      assignedTeamMember: m.assignedTeamMember || (m.attendees && m.attendees[0]) || 'Sanskar Anand',
      timeZone: m.timeZone || 'EST',
      outcome: m.status || m.outcome || 'Scheduled',
    });
    setAddModalOpen(true);
  };

  // Open reschedule modal
  const handleOpenReschedule = (m: Meeting) => {
    setReschedulingMeeting(m);
    setRescheduleData({
      date: m.date,
      time: m.time || '14:00',
      timeZone: m.timeZone || 'EST',
      reason: '',
    });
  };

  // Submit save meeting (Add or Edit)
  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.date || !formData.time) return;

    const payload: Partial<Meeting> = {
      ...formData,
      title: formData.prospectName
        ? `Discovery Call: ${formData.prospectName}`
        : formData.title || 'Executive Meeting',
      attendees: formData.assignedTeamMember ? [formData.assignedTeamMember] : ['Sanskar Anand'],
      status: (formData.outcome || 'Scheduled') as MeetingOutcome,
      outcome: (formData.outcome || 'Scheduled') as MeetingOutcome,
      relatedClientId: defaultClientId,
    };

    if (editingMeeting) {
      if (onUpdateMeeting) {
        await onUpdateMeeting(editingMeeting.id, payload);
      }
    } else {
      if (onAddMeeting) {
        await onAddMeeting(payload);
      }
    }

    setAddModalOpen(false);
    setEditingMeeting(null);
  };

  // Submit reschedule
  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingMeeting || !rescheduleData.date) return;

    if (onUpdateMeeting) {
      await onUpdateMeeting(reschedulingMeeting.id, {
        date: rescheduleData.date,
        time: rescheduleData.time,
        timeZone: rescheduleData.timeZone,
        status: 'Rescheduled',
        outcome: 'Rescheduled',
        rescheduleReason: rescheduleData.reason || 'Rescheduled per prospect request',
      });
    }

    setReschedulingMeeting(null);
  };

  // Confirm delete
  const handleConfirmDelete = async () => {
    if (!deleteConfirmMeeting || !onDeleteMeeting) return;
    await onDeleteMeeting(deleteConfirmMeeting.id);
    setDeleteConfirmMeeting(null);
  };

  // Status helper color badge
  const getStatusBadge = (status: MeetingOutcome | string | undefined) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25';
      case 'Scheduled':
        return 'bg-sky-500/15 text-sky-500 border-sky-500/25';
      case 'Rescheduled':
        return 'bg-amber-500/15 text-amber-500 border-amber-500/25';
      case 'Cancelled':
      case 'No Show':
        return 'bg-rose-500/15 text-rose-500 border-rose-500/25';
      default:
        return 'bg-muted text-muted-foreground border-border';
    }
  };

  // Month Calendar Grid Computation
  const calendarDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDay.getDay(); // 0 = Sun
    const totalDays = lastDay.getDate();

    const days: Array<{
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      dayMeetings: Meeting[];
    }> = [];

    // Prev month padding
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, d);
      const str = prevDate.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dayNumber: d,
        isCurrentMonth: false,
        isToday: str === todayStr,
        dayMeetings: meetings.filter((m) => m.date === str),
      });
    }

    // Current month days
    for (let d = 1; d <= totalDays; d++) {
      const cur = new Date(year, month, d);
      const str = cur.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dayNumber: d,
        isCurrentMonth: true,
        isToday: str === todayStr,
        dayMeetings: meetings.filter((m) => m.date === str),
      });
    }

    // Next month padding to fill 35 or 42 grid cells
    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(year, month + 1, d);
      const str = nextDate.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dayNumber: d,
        isCurrentMonth: false,
        isToday: str === todayStr,
        dayMeetings: meetings.filter((m) => m.date === str),
      });
    }

    return days;
  }, [currentDate, meetings, todayStr]);

  // Week Grid Computation (7 days around currentDate)
  const weekDays = useMemo(() => {
    const current = new Date(currentDate);
    const day = current.getDay();
    const diff = current.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday (Mon as first)
    const monday = new Date(current.setDate(diff));

    const days: Array<{ dateStr: string; dayName: string; dayNumber: number; isToday: boolean; meetings: Meeting[] }> = [];
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const str = d.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dayName: dayNames[i],
        dayNumber: d.getDate(),
        isToday: str === todayStr,
        meetings: meetings.filter((m) => m.date === str),
      });
    }

    return days;
  }, [currentDate, meetings, todayStr]);

  return (
    <div className="space-y-6">
      {/* 1. Header Bar with Metrics & Action Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-card shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-pink-500" />
            <h3 className="text-sm font-bold text-foreground">Discovery & Sales Meeting Management</h3>
            {todayMeetings.length > 0 && (
              <span className="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-500 font-bold border border-emerald-500/30 animate-pulse font-mono">
                {todayMeetings.length} Today
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Confirmed prospect calls, interactive scheduling calendar, weekly view, and reschedule history audit
          </p>
        </div>

        {canEdit && onAddMeeting && (
          <button
            onClick={() => handleOpenAdd()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-pink-500 text-white hover:bg-pink-600 transition-colors shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Schedule Meeting</span>
          </button>
        )}
      </div>

      {/* 2. Six Dedicated Meeting Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Total Booked</span>
          <div className="text-2xl font-bold font-mono text-foreground mt-0.5">{totalBooked}</div>
          <span className="text-[10px] text-muted-foreground font-mono">All discovery syncs</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Completed</span>
          <div className="text-2xl font-bold font-mono text-emerald-500 mt-0.5">{completedCount}</div>
          <span className="text-[10px] text-emerald-500 font-mono">Conducted calls</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-sky-500/30 bg-sky-500/5 shadow-xs">
          <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold block">Upcoming</span>
          <div className="text-2xl font-bold font-mono text-sky-500 mt-0.5">{upcomingCount}</div>
          <span className="text-[10px] text-sky-600/80 dark:text-sky-400/80 font-mono">Ahead on calendar</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Cancelled / No Show</span>
          <div className="text-2xl font-bold font-mono text-rose-500 mt-0.5">{cancelledCount}</div>
          <span className="text-[10px] text-muted-foreground font-mono">Not held</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Rescheduled</span>
          <div className="text-2xl font-bold font-mono text-amber-500 mt-0.5">{rescheduledCount}</div>
          <span className="text-[10px] text-amber-500 font-mono">History preserved</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Pending</span>
          <div className="text-2xl font-bold font-mono text-foreground mt-0.5">{pendingCount}</div>
          <span className="text-[10px] text-muted-foreground font-mono">Awaiting meeting</span>
        </div>
      </div>

      {/* 3. Today's Highlight Banner (if any today) */}
      {todayMeetings.length > 0 && (
        <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-500 animate-pulse" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Today's Scheduled Discovery Calls ({todayMeetings.length})
              </h4>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">{todayStr}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayMeetings.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl border border-border bg-card shadow-2xs flex flex-col justify-between space-y-2"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-xs text-foreground block truncate">
                      {m.prospectName || m.title}
                    </span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold border ${getStatusBadge(m.status || m.outcome)}`}>
                      {m.status || m.outcome}
                    </span>
                  </div>

                  <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                    <Building className="w-3 h-3 shrink-0" />
                    <span className="truncate">{m.companyName || 'Target Account'}</span>
                  </div>

                  <div className="text-[11px] text-foreground font-medium flex items-center gap-2 font-mono">
                    <Clock className="w-3 h-3 text-pink-500 shrink-0" />
                    <span>{m.time} {m.timeZone || 'EST'}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-[11px] text-muted-foreground">
                    Assigned: {m.assignedTeamMember || (m.attendees && m.attendees[0]) || 'Team'}
                  </span>
                  {m.meetingLink && (
                    <a
                      href={m.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-lg bg-pink-500/10 text-pink-500 hover:bg-pink-500/20 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Video className="w-3 h-3" />
                      <span>Join</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Controls Bar: View Switcher, Month Stepper & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl border border-border bg-card text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Switcher */}
          <div className="flex items-center bg-muted/50 p-0.5 rounded-xl border border-border">
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Month Calendar
            </button>
            <button
              onClick={() => setViewMode('weekly')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                viewMode === 'weekly'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Weekly View
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Meetings List
            </button>
          </div>

          {/* Month / Week Stepper (When in Calendar or Weekly View) */}
          {viewMode !== 'list' && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-border">
              <button
                onClick={() => {
                  const d = new Date(currentDate);
                  if (viewMode === 'calendar') d.setMonth(d.getMonth() - 1);
                  else d.setDate(d.getDate() - 7);
                  setCurrentDate(d);
                }}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
                title="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="font-bold text-foreground text-xs min-w-[110px] text-center font-mono">
                {currentDate.toLocaleDateString('en-US', {
                  month: 'short',
                  year: 'numeric',
                  day: viewMode === 'weekly' ? 'numeric' : undefined,
                })}
              </span>

              <button
                onClick={() => {
                  const d = new Date(currentDate);
                  if (viewMode === 'calendar') d.setMonth(d.getMonth() + 1);
                  else d.setDate(d.getDate() + 7);
                  setCurrentDate(d);
                }}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
                title="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => setCurrentDate(new Date())}
                className="px-2 py-0.5 text-[10px] rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted font-medium"
              >
                Today
              </button>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Filter meetings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1 bg-muted/40 border border-border rounded-xl text-xs focus:outline-hidden w-36 sm:w-44"
            />
          </div>

          <select
            value={selectedStatusFilter}
            onChange={(e) => setSelectedStatusFilter(e.target.value)}
            className="px-2.5 py-1 bg-muted/40 border border-border rounded-xl text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Completed">Completed</option>
            <option value="Rescheduled">Rescheduled</option>
            <option value="Cancelled">Cancelled</option>
            <option value="No Show">No Show</option>
          </select>
        </div>
      </div>

      {/* 5. VIEW A: MONTH CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 border-b border-border bg-muted/30 text-center text-[11px] font-bold text-muted-foreground py-2 uppercase tracking-wider">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Calendar Day Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-border text-xs min-h-[480px]">
            {calendarDays.map((day) => {
              const isToday = day.isToday;
              return (
                <div
                  key={day.dateStr}
                  className={`min-h-[96px] p-2 flex flex-col justify-between transition-colors ${
                    !day.isCurrentMonth
                      ? 'bg-muted/10 opacity-50'
                      : isToday
                      ? 'bg-accent/5 ring-1 ring-inset ring-accent/30'
                      : 'hover:bg-muted/15'
                  }`}
                  onClick={() => canEdit && handleOpenAdd(day.dateStr)}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-mono font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday
                          ? 'bg-accent text-accent-foreground shadow-xs'
                          : day.dayMeetings.length > 0
                          ? 'text-foreground'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {day.dayNumber}
                    </span>

                    {day.dayMeetings.length > 0 && (
                      <span className="text-[10px] font-bold font-mono px-1.5 rounded-full bg-pink-500/15 text-pink-500">
                        {day.dayMeetings.length}
                      </span>
                    )}
                  </div>

                  {/* Day Meeting Chips */}
                  <div className="space-y-1 overflow-y-auto max-h-[80px]">
                    {day.dayMeetings.map((m) => (
                      <div
                        key={m.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(m);
                        }}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium border truncate cursor-pointer transition-colors ${getStatusBadge(
                          m.status || m.outcome
                        )}`}
                        title={`${m.time} - ${m.prospectName || m.title} (${m.companyName || ''})`}
                      >
                        <span className="font-mono font-bold mr-1">{m.time}</span>
                        <span>{m.prospectName || m.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. VIEW B: WEEKLY TIMELINE VIEW */}
      {viewMode === 'weekly' && (
        <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-border min-h-[460px]">
            {weekDays.map((day) => (
              <div
                key={day.dateStr}
                className={`flex flex-col p-3 ${
                  day.isToday ? 'bg-accent/5 ring-1 ring-accent/30' : 'bg-card'
                }`}
              >
                {/* Day Header */}
                <div className="pb-3 border-b border-border flex sm:flex-col items-center justify-between gap-1 text-center">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {day.dayName}
                  </span>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-bold font-mono text-xs ${
                      day.isToday ? 'bg-accent text-accent-foreground' : 'text-foreground'
                    }`}
                  >
                    {day.dayNumber}
                  </div>
                  {day.meetings.length > 0 && (
                    <span className="text-[10px] font-mono text-pink-500 font-semibold">
                      {day.meetings.length} call{day.meetings.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {/* Day Schedule Cards */}
                <div className="space-y-2 pt-3 flex-1 overflow-y-auto max-h-[500px]">
                  {day.meetings.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-[11px] text-muted-foreground/60 italic p-2 text-center">
                      No calls
                    </div>
                  ) : (
                    day.meetings.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => handleOpenEdit(m)}
                        className="p-2.5 rounded-xl border border-border bg-muted/20 hover:bg-muted/40 cursor-pointer space-y-1.5 transition-colors text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-foreground truncate block">
                            {m.prospectName || m.title}
                          </span>
                        </div>

                        <div className="text-[11px] text-muted-foreground truncate">
                          {m.companyName || 'Target Company'}
                        </div>

                        <div className="text-[10px] font-mono text-pink-500 font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{m.time} {m.timeZone || 'EST'}</span>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-border/50">
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${getStatusBadge(m.status || m.outcome)}`}>
                            {m.status || m.outcome}
                          </span>
                          {m.rescheduleHistory && m.rescheduleHistory.length > 0 && (
                            <span className="text-[9px] text-amber-500 flex items-center gap-0.5">
                              <History className="w-2.5 h-2.5" />
                              Rescheduled
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. VIEW C: MEETINGS LIST & TABLE VIEW */}
      {viewMode === 'list' && (
        <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
          {filteredMeetings.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground space-y-2">
              <CalendarIcon className="w-8 h-8 mx-auto text-muted-foreground/40" />
              <p className="font-semibold text-foreground text-sm">No Meetings Found</p>
              <p>No meeting records match the selected criteria or filter period.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Prospect & Company</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Assigned Member</th>
                    <th className="py-3 px-4">Meeting Status</th>
                    <th className="py-3 px-4">Link / Contact</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {filteredMeetings.map((m) => {
                    const isToday = m.date === todayStr;
                    return (
                      <tr
                        key={m.id}
                        className={`hover:bg-muted/20 transition-colors ${
                          isToday ? 'bg-accent/5' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            {isToday && (
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                            )}
                            <div>
                              <span className="font-bold text-foreground text-sm block">
                                {m.prospectName || m.title}
                              </span>
                              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                <Building className="w-3 h-3" />
                                {m.companyName || 'Target Company'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <span className="font-semibold text-foreground block">{m.date}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {m.time} ({m.timeZone || 'EST'})
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-muted-foreground">
                          <span className="px-2 py-0.5 rounded-lg bg-muted text-foreground text-[11px] font-medium">
                            {m.type}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-foreground">
                          {m.assignedTeamMember || (m.attendees && m.attendees[0]) || 'Sanskar Anand'}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(
                                m.status || m.outcome
                              )}`}
                            >
                              {m.status || m.outcome}
                            </span>
                            {m.rescheduleHistory && m.rescheduleHistory.length > 0 && (
                              <button
                                onClick={() => setViewHistoryMeeting(m)}
                                className="p-1 text-amber-500 hover:bg-amber-500/10 rounded"
                                title="View Reschedule History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          {m.meetingLink ? (
                            <a
                              href={m.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-pink-500 hover:underline flex items-center gap-1 font-medium"
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>Join Call</span>
                            </a>
                          ) : m.emailOrLinkedIn ? (
                            <span className="text-muted-foreground text-[11px] truncate max-w-[140px] block">
                              {m.emailOrLinkedIn}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <>
                                <button
                                  onClick={() => handleOpenReschedule(m)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium border border-border bg-card hover:bg-muted text-amber-500"
                                  title="Reschedule Meeting"
                                >
                                  Reschedule
                                </button>
                                <button
                                  onClick={() => handleOpenEdit(m)}
                                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                                  title="Edit Meeting"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                {onDeleteMeeting && (
                                  <button
                                    onClick={() => setDeleteConfirmMeeting(m)}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                                    title="Delete Meeting"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 8. MODAL: Add / Edit Meeting */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-pink-500" />
                <h3 className="text-sm font-bold text-foreground">
                  {editingMeeting ? 'Edit Meeting Record' : 'Schedule New Discovery Meeting'}
                </h3>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMeeting} className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Prospect / Contact Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. David Vance"
                    value={formData.prospectName || ''}
                    onChange={(e) => setFormData({ ...formData, prospectName: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Corp"
                    value={formData.companyName || ''}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Email or LinkedIn Profile (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. david@acme.com or https://linkedin.com/in/..."
                    value={formData.emailOrLinkedIn || ''}
                    onChange={(e) => setFormData({ ...formData, emailOrLinkedIn: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Meeting Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Meeting Time *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 14:00 or 2:00 PM"
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Time Zone</label>
                  <select
                    value={formData.timeZone || 'EST'}
                    onChange={(e) => setFormData({ ...formData, timeZone: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    <option value="EST">EST (Eastern)</option>
                    <option value="CST">CST (Central)</option>
                    <option value="MST">MST (Mountain)</option>
                    <option value="PST">PST (Pacific)</option>
                    <option value="GMT">GMT / UTC</option>
                    <option value="BST">BST (London)</option>
                    <option value="CET">CET (Europe)</option>
                    <option value="IST">IST (India)</option>
                    <option value="AEST">AEST (Sydney)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Meeting Type</label>
                  <select
                    value={formData.type || 'Sales Discovery'}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    <option value="Sales Discovery">Sales Discovery</option>
                    <option value="Client Kickoff">Client Kickoff</option>
                    <option value="Campaign Review">Campaign Review</option>
                    <option value="Monthly Review">Monthly Review</option>
                    <option value="Demo Call">Demo Call</option>
                    <option value="Follow-up">Follow-up Call</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Assigned Team Member</label>
                  <select
                    value={formData.assignedTeamMember || 'Sanskar Anand'}
                    onChange={(e) => setFormData({ ...formData, assignedTeamMember: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    {teamMembers.length > 0 ? (
                      teamMembers.map((tm) => (
                        <option key={tm.id} value={tm.name}>
                          {tm.name} ({tm.title || tm.role})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Sanskar Anand">Sanskar Anand (Founder)</option>
                        <option value="Sarah Jenkins">Sarah Jenkins (Account Exec)</option>
                        <option value="Marcus Vance">Marcus Vance (SDR)</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Meeting Status</label>
                  <select
                    value={formData.outcome || 'Scheduled'}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        outcome: e.target.value as MeetingOutcome,
                        status: e.target.value as MeetingOutcome,
                      })
                    }
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                    <option value="Rescheduled">Rescheduled</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="No Show">No Show</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Meeting Link (Zoom / Google Meet)</label>
                  <input
                    type="url"
                    placeholder="https://meet.google.com/... or https://zoom.us/j/..."
                    value={formData.meetingLink || ''}
                    onChange={(e) => setFormData({ ...formData, meetingLink: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Meeting Notes & Context</label>
                  <textarea
                    rows={3}
                    placeholder="Prospect pain points, qualified criteria, agenda notes..."
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-3 py-2 rounded-xl text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-pink-500 text-white font-semibold hover:bg-pink-600 transition-colors shadow-xs"
                >
                  {editingMeeting ? 'Update Meeting' : 'Save Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. MODAL: Reschedule Meeting with History Retention */}
      {reschedulingMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-foreground">Reschedule Meeting</h3>
              </div>
              <button
                onClick={() => setReschedulingMeeting(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReschedule} className="p-4 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-foreground space-y-1">
                <span className="font-semibold text-amber-600 dark:text-amber-400 block">
                  Current Schedule being recorded to history:
                </span>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {reschedulingMeeting.date} at {reschedulingMeeting.time} ({reschedulingMeeting.timeZone || 'EST'})
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  With {reschedulingMeeting.prospectName || reschedulingMeeting.title}
                </p>
              </div>

              <div>
                <label className="font-semibold block mb-1">New Meeting Date *</label>
                <input
                  type="date"
                  required
                  value={rescheduleData.date}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, date: e.target.value })}
                  className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">New Time *</label>
                  <input
                    type="text"
                    required
                    value={rescheduleData.time}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, time: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Time Zone</label>
                  <select
                    value={rescheduleData.timeZone}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, timeZone: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    <option value="EST">EST</option>
                    <option value="CST">CST</option>
                    <option value="MST">MST</option>
                    <option value="PST">PST</option>
                    <option value="GMT">GMT / UTC</option>
                    <option value="CET">CET</option>
                    <option value="IST">IST</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Reason for Rescheduling</label>
                <input
                  type="text"
                  placeholder="e.g. Client requested 2-day pushback for QBR"
                  value={rescheduleData.reason}
                  onChange={(e) => setRescheduleData({ ...rescheduleData, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                />
              </div>

              <div className="pt-2 border-t border-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReschedulingMeeting(null)}
                  className="px-3 py-2 rounded-xl text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 transition-colors shadow-xs"
                >
                  Confirm Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 10. MODAL: View Reschedule History */}
      {viewHistoryMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-foreground">Meeting Schedule History</h3>
              </div>
              <button
                onClick={() => setViewHistoryMeeting(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <div>
                <span className="font-bold text-foreground block text-sm">
                  {viewHistoryMeeting.prospectName || viewHistoryMeeting.title}
                </span>
                <span className="text-muted-foreground">{viewHistoryMeeting.companyName}</span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <span className="font-semibold block">Current Active Schedule:</span>
                <span className="font-mono font-bold">{viewHistoryMeeting.date} at {viewHistoryMeeting.time} ({viewHistoryMeeting.timeZone || 'EST'})</span>
              </div>

              <div className="space-y-2">
                <span className="font-semibold text-muted-foreground uppercase text-[10px] tracking-wider block">
                  Past Schedule Changes ({viewHistoryMeeting.rescheduleHistory?.length || 0})
                </span>

                {(!viewHistoryMeeting.rescheduleHistory || viewHistoryMeeting.rescheduleHistory.length === 0) ? (
                  <p className="text-muted-foreground italic">No previous reschedules recorded for this meeting.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {viewHistoryMeeting.rescheduleHistory.map((h, i) => (
                      <div key={i} className="p-2.5 rounded-xl border border-border bg-muted/20 space-y-1">
                        <div className="flex items-center justify-between text-muted-foreground font-mono text-[11px]">
                          <span>Original: {h.previousDate} {h.previousTime}</span>
                          <span>{new Date(h.rescheduledAt).toLocaleDateString()}</span>
                        </div>
                        {h.reason && (
                          <p className="text-[11px] text-foreground font-medium">Reason: {h.reason}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-border flex justify-end">
                <button
                  onClick={() => setViewHistoryMeeting(null)}
                  className="px-4 py-2 rounded-xl bg-muted text-foreground font-semibold hover:bg-muted/80"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 11. MODAL: Delete Confirmation */}
      {deleteConfirmMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h4 className="font-bold text-foreground text-sm">Delete Meeting Record?</h4>
              <p className="text-muted-foreground">
                Are you sure you want to delete the meeting with{' '}
                <strong className="text-foreground">
                  {deleteConfirmMeeting.prospectName || deleteConfirmMeeting.title}
                </strong>
                ? This will permanently remove it from the schedule and recalculate metrics.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmMeeting(null)}
                className="px-3 py-2 rounded-xl text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold hover:bg-rose-600 transition-colors shadow-xs"
              >
                Delete Meeting
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
