'use client';

import React, { useState, useMemo } from 'react';
import {
  DollarSign,
  Briefcase,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Edit2,
  Trash2,
  Search,
  Filter,
  Building,
  User,
  Calendar,
  Sparkles,
  ArrowRight,
  X,
  FileText,
} from 'lucide-react';
import { LeadDeal, TeamMember } from '@/types/revrecovery';

interface SalesPipelineDashboardProps {
  deals: LeadDeal[];
  teamMembers?: TeamMember[];
  canEdit?: boolean;
  onAddDeal?: (data: Partial<LeadDeal>) => Promise<any>;
  onUpdateDeal?: (id: string, updates: Partial<LeadDeal>) => Promise<any>;
  onDeleteDeal?: (id: string) => Promise<any>;
  clientId?: string;
  defaultClientId?: string;
  defaultCompanyName?: string;
}

export const SalesPipelineDashboard: React.FC<SalesPipelineDashboardProps> = ({
  deals,
  teamMembers = [],
  canEdit = false,
  onAddDeal,
  onUpdateDeal,
  onDeleteDeal,
  clientId,
  defaultClientId,
  defaultCompanyName,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Won' | 'Lost' | 'In Progress'>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<LeadDeal | null>(null);
  const [deleteConfirmDeal, setDeleteConfirmDeal] = useState<LeadDeal | null>(null);

  // Form state
  const [formData, setFormData] = useState<Partial<LeadDeal>>({
    prospectName: '',
    companyName: defaultCompanyName || '',
    value: 5000,
    dealStatus: 'In Progress',
    closingDate: new Date(Date.now() + 86400000 * 30).toISOString().split('T')[0],
    notes: '',
    assignedTo: teamMembers[0]?.name || 'Sanskar Anand',
  });

  // Calculate the 5 primary editable metrics accurately
  // STRICT RULE: Cancelled meetings are NEVER counted as lost deals!
  const wonDeals = useMemo(() => deals.filter((d) => d.dealStatus === 'Won' || d.stage === 'Won'), [deals]);
  const lostDeals = useMemo(() => deals.filter((d) => d.dealStatus === 'Lost' || d.stage === 'Lost'), [deals]);
  const inProgressDeals = useMemo(
    () =>
      deals.filter(
        (d) =>
          d.dealStatus === 'In Progress' ||
          (!['Won', 'Lost', 'Disqualified'].includes(d.stage) && d.dealStatus !== 'Won' && d.dealStatus !== 'Lost')
      ),
    [deals]
  );

  const dealsWonCount = wonDeals.length;
  const dealsLostCount = lostDeals.length;
  const dealsInProgressCount = inProgressDeals.length;

  const totalRevenueGenerated = wonDeals.reduce((sum, d) => sum + (d.value || 0), 0);
  const potentialDealValue = inProgressDeals.reduce((sum, d) => sum + (d.value || 0), 0);

  // Filtered list
  const filteredDeals = useMemo(() => {
    return deals.filter((d) => {
      const matchSearch =
        !searchQuery ||
        (d.title && d.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (d.prospectName && d.prospectName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (d.companyName && d.companyName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (d.notes && d.notes.toLowerCase().includes(searchQuery.toLowerCase()));

      let currentStatus: 'Won' | 'Lost' | 'In Progress' = 'In Progress';
      if (d.dealStatus === 'Won' || d.stage === 'Won') currentStatus = 'Won';
      else if (d.dealStatus === 'Lost' || d.stage === 'Lost') currentStatus = 'Lost';

      const matchStatus = statusFilter === 'all' || currentStatus === statusFilter;
      const matchMember = memberFilter === 'all' || d.assignedTo === memberFilter;

      return matchSearch && matchStatus && matchMember;
    });
  }, [deals, searchQuery, statusFilter, memberFilter]);

  const handleOpenAdd = () => {
    setFormData({
      prospectName: '',
      companyName: defaultCompanyName || '',
      value: 5000,
      dealStatus: 'In Progress',
      closingDate: new Date(Date.now() + 86400000 * 30).toISOString().split('T')[0],
      notes: '',
      assignedTo: teamMembers[0]?.name || 'Sanskar Anand',
    });
    setEditingDeal(null);
    setAddModalOpen(true);
  };

  const handleOpenEdit = (deal: LeadDeal) => {
    setEditingDeal(deal);
    let resolvedStatus: 'Won' | 'Lost' | 'In Progress' = 'In Progress';
    if (deal.dealStatus === 'Won' || deal.stage === 'Won') resolvedStatus = 'Won';
    else if (deal.dealStatus === 'Lost' || deal.stage === 'Lost') resolvedStatus = 'Lost';

    setFormData({
      ...deal,
      prospectName: deal.prospectName || deal.title || '',
      companyName: deal.companyName || '',
      value: deal.value || 5000,
      dealStatus: resolvedStatus,
      closingDate: deal.closingDate || deal.nextFollowUpDate || '',
      assignedTo: deal.assignedTo || 'Sanskar Anand',
      notes: deal.notes || '',
    });
    setAddModalOpen(true);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedStage =
      formData.dealStatus === 'Won' ? 'Won' : formData.dealStatus === 'Lost' ? 'Lost' : 'Qualified';

    const payload: Partial<LeadDeal> = {
      ...formData,
      title: formData.prospectName
        ? `${formData.prospectName} Opportunity`
        : formData.title || 'Pipeline Deal',
      stage: resolvedStage,
      dealStatus: formData.dealStatus,
      value: Number(formData.value) || 0,
      clientId: defaultClientId,
      closedAt: formData.dealStatus === 'Won' ? Date.now() : undefined,
    };

    if (editingDeal) {
      if (onUpdateDeal) await onUpdateDeal(editingDeal.id, payload);
    } else {
      if (onAddDeal) await onAddDeal(payload);
    }

    setAddModalOpen(false);
    setEditingDeal(null);
  };

  const handleQuickStatusChange = async (deal: LeadDeal, newStatus: 'Won' | 'Lost' | 'In Progress') => {
    if (!onUpdateDeal) return;
    const stage = newStatus === 'Won' ? 'Won' : newStatus === 'Lost' ? 'Lost' : 'Qualified';
    await onUpdateDeal(deal.id, {
      dealStatus: newStatus,
      stage,
      closedAt: newStatus === 'Won' ? Date.now() : undefined,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmDeal || !onDeleteDeal) return;
    await onDeleteDeal(deleteConfirmDeal.id);
    setDeleteConfirmDeal(null);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Bar with Metrics & Action Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-card shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold text-foreground">Sales Pipeline & Deal Tracking</h3>
            <span className="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-500 font-bold font-mono">
              ${totalRevenueGenerated.toLocaleString()} Won
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monetary deal velocity, qualified pipeline value, closing dates, and client contract attribution
          </p>
        </div>

        {canEdit && onAddDeal && (
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Deal</span>
          </button>
        )}
      </div>

      {/* 2. Five Primary Deal Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 shadow-xs">
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block">Deals Won / Closed</span>
          <div className="text-2xl font-bold font-mono text-emerald-500 mt-0.5">{dealsWonCount}</div>
          <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-mono">
            ${totalRevenueGenerated.toLocaleString()} generated
          </span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Deals in Progress</span>
          <div className="text-2xl font-bold font-mono text-foreground mt-0.5">{dealsInProgressCount}</div>
          <span className="text-[10px] text-muted-foreground font-mono">Active pipeline</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Deals Lost</span>
          <div className="text-2xl font-bold font-mono text-rose-500 mt-0.5">{dealsLostCount}</div>
          <span className="text-[10px] text-muted-foreground font-mono">Strictly sales outcomes</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-border bg-card shadow-xs">
          <span className="text-[11px] text-muted-foreground font-medium block">Total Revenue Generated</span>
          <div className="text-2xl font-bold font-mono text-emerald-500 mt-0.5">
            ${totalRevenueGenerated.toLocaleString()}
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Closed won value</span>
        </div>

        <div className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/5 shadow-xs col-span-2 sm:col-span-1">
          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold block">Potential Deal Value</span>
          <div className="text-2xl font-bold font-mono text-amber-500 mt-0.5">
            ${potentialDealValue.toLocaleString()}
          </div>
          <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-mono">In-progress pipeline</span>
        </div>
      </div>

      {/* 3. Controls Bar: View Mode Switcher, Status Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border border-border bg-card text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-muted/50 p-0.5 rounded-xl border border-border">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Table View
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                viewMode === 'cards'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Pipeline Cards
            </button>
          </div>

          <div className="flex items-center gap-1 pl-2 border-l border-border">
            {(['all', 'In Progress', 'Won', 'Lost'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors text-[11px] ${
                  statusFilter === st
                    ? 'bg-accent/15 text-accent font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {st === 'all' ? 'All Deals' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search deals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1 bg-muted/40 border border-border rounded-xl text-xs focus:outline-hidden w-40 sm:w-48"
            />
          </div>
        </div>
      </div>

      {/* 4. VIEW A: TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
          {filteredDeals.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground space-y-2">
              <Briefcase className="w-8 h-8 mx-auto text-muted-foreground/40" />
              <p className="font-semibold text-foreground text-sm">No Pipeline Deals Found</p>
              <p>No sales deals match the current filters. Add a deal to track contract values and closing milestones.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Prospect & Company</th>
                    <th className="py-3 px-4">Deal Value</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Closing Date</th>
                    <th className="py-3 px-4">Assigned Member</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {filteredDeals.map((d) => {
                    const status =
                      d.dealStatus === 'Won' || d.stage === 'Won'
                        ? 'Won'
                        : d.dealStatus === 'Lost' || d.stage === 'Lost'
                        ? 'Lost'
                        : 'In Progress';

                    return (
                      <tr key={d.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3.5 px-4">
                          <div>
                            <span className="font-bold text-foreground text-sm block">
                              {d.prospectName || d.title}
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Building className="w-3 h-3" />
                              {d.companyName || 'Target Client'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono font-bold text-sm text-foreground">
                          ${(d.value || 0).toLocaleString()}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              status === 'Won'
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                : status === 'Lost'
                                ? 'bg-rose-500/15 text-rose-500 border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                            }`}
                          >
                            {status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-muted-foreground">
                          {d.closingDate || d.nextFollowUpDate || '—'}
                        </td>

                        <td className="py-3.5 px-4 text-foreground">
                          {d.assignedTo || 'Sanskar Anand'}
                        </td>

                        <td className="py-3.5 px-4 text-muted-foreground max-w-[200px] truncate" title={d.notes}>
                          {d.notes || '—'}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <>
                                {status !== 'Won' && (
                                  <button
                                    onClick={() => handleQuickStatusChange(d, 'Won')}
                                    className="px-2 py-1 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors"
                                    title="Mark Won"
                                  >
                                    Mark Won
                                  </button>
                                )}
                                {status !== 'Lost' && (
                                  <button
                                    onClick={() => handleQuickStatusChange(d, 'Lost')}
                                    className="px-2 py-1 rounded text-[10px] font-bold bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition-colors"
                                    title="Mark Lost"
                                  >
                                    Mark Lost
                                  </button>
                                )}
                                <button
                                  onClick={() => handleOpenEdit(d)}
                                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                                  title="Edit Deal"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                {onDeleteDeal && (
                                  <button
                                    onClick={() => setDeleteConfirmDeal(d)}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                                    title="Delete Deal"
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

      {/* 5. VIEW B: PIPELINE CARDS VIEW */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Column 1: In Progress */}
          <div className="space-y-3">
            <div className="p-3 rounded-xl border border-border bg-card flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wider text-amber-500">
                In Progress ({inProgressDeals.length})
              </span>
              <span className="font-mono font-bold text-xs">${potentialDealValue.toLocaleString()}</span>
            </div>
            <div className="space-y-2.5">
              {inProgressDeals.map((d) => (
                <div
                  key={d.id}
                  onClick={() => canEdit && handleOpenEdit(d)}
                  className="p-3.5 rounded-2xl border border-border bg-card hover:border-accent/40 shadow-xs cursor-pointer space-y-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-foreground block truncate">
                      {d.prospectName || d.title}
                    </span>
                    <span className="font-mono font-bold text-sm text-amber-500 shrink-0">
                      ${(d.value || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">{d.companyName || 'Target Company'}</div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <span>Close: {d.closingDate || 'TBD'}</span>
                    <span>{d.assignedTo || 'Team'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Column 2: Won */}
          <div className="space-y-3">
            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wider text-emerald-500">
                Won / Closed ({wonDeals.length})
              </span>
              <span className="font-mono font-bold text-xs text-emerald-500">
                ${totalRevenueGenerated.toLocaleString()}
              </span>
            </div>
            <div className="space-y-2.5">
              {wonDeals.map((d) => (
                <div
                  key={d.id}
                  onClick={() => canEdit && handleOpenEdit(d)}
                  className="p-3.5 rounded-2xl border border-emerald-500/20 bg-card hover:border-emerald-500/40 shadow-xs cursor-pointer space-y-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-foreground block truncate">
                      {d.prospectName || d.title}
                    </span>
                    <span className="font-mono font-bold text-sm text-emerald-500 shrink-0">
                      ${(d.value || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">{d.companyName || 'Target Company'}</div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <span className="text-emerald-500 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Won
                    </span>
                    <span>{d.assignedTo || 'Team'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Lost */}
          <div className="space-y-3">
            <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/5 flex items-center justify-between">
              <span className="font-bold text-xs uppercase tracking-wider text-rose-500">
                Lost ({lostDeals.length})
              </span>
              <span className="font-mono font-bold text-xs text-rose-500">
                ${lostDeals.reduce((sum, d) => sum + (d.value || 0), 0).toLocaleString()}
              </span>
            </div>
            <div className="space-y-2.5">
              {lostDeals.map((d) => (
                <div
                  key={d.id}
                  onClick={() => canEdit && handleOpenEdit(d)}
                  className="p-3.5 rounded-2xl border border-rose-500/20 bg-card hover:border-rose-500/40 shadow-xs cursor-pointer space-y-2 transition-colors opacity-80"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-foreground block truncate">
                      {d.prospectName || d.title}
                    </span>
                    <span className="font-mono font-bold text-sm text-rose-500 shrink-0">
                      ${(d.value || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">{d.companyName || 'Target Company'}</div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <span className="text-rose-500 font-semibold flex items-center gap-1">
                      <XCircle className="w-3 h-3" /> Lost
                    </span>
                    <span>{d.assignedTo || 'Team'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: Add / Edit Deal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-foreground">
                  {editingDeal ? 'Edit Deal Record' : 'Add New Pipeline Deal'}
                </h3>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDeal} className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Prospect / Contact Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. John Doe"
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
                    placeholder="e.g. Acme Tech"
                    value={formData.companyName || ''}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Deal Value ($ USD) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="100"
                    placeholder="5000"
                    value={formData.value || 0}
                    onChange={(e) => setFormData({ ...formData, value: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Deal Status *</label>
                  <select
                    value={formData.dealStatus || 'In Progress'}
                    onChange={(e) => setFormData({ ...formData, dealStatus: e.target.value as any })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-medium"
                  >
                    <option value="In Progress">In Progress</option>
                    <option value="Won">Won / Closed</option>
                    <option value="Lost">Lost</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Target Closing Date</label>
                  <input
                    type="date"
                    value={formData.closingDate || ''}
                    onChange={(e) => setFormData({ ...formData, closingDate: e.target.value })}
                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Assigned Team Member</label>
                  <select
                    value={formData.assignedTo || 'Sanskar Anand'}
                    onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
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

                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Deal Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Contract scope, terms, decision criteria..."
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
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white font-semibold hover:bg-emerald-600 transition-colors shadow-xs"
                >
                  {editingDeal ? 'Update Deal' : 'Save Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. MODAL: Delete Confirmation */}
      {deleteConfirmDeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h4 className="font-bold text-foreground text-sm">Delete Pipeline Deal?</h4>
              <p className="text-muted-foreground">
                Are you sure you want to delete the deal for{' '}
                <strong className="text-foreground">
                  {deleteConfirmDeal.prospectName || deleteConfirmDeal.title}
                </strong>
                ? This will remove the deal and automatically recalculate pipeline revenue.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmDeal(null)}
                className="px-3 py-2 rounded-xl text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold hover:bg-rose-600 transition-colors shadow-xs"
              >
                Delete Deal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
