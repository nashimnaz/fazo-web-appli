'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FileBarChart,
  Layers,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import SectionHeader from '@/admin/components/SectionHeader';
import StatCard from '@/admin/components/StatCard';
import StatusBadge from '@/admin/components/StatusBadge';
import ConfirmDialog from '@/admin/components/ConfirmDialog';
import { useBreadcrumbSync } from '@/admin/contexts/BreadcrumbContext';
import { useToast } from '@/admin/components/Toast';
import { adminService } from '@/admin/services/adminService';
import {
  pushCampaignsService,
  type CampaignStatus,
  type CustomerSegmentItem,
  type NotificationGlobalSettingData,
  type PushCampaignItem,
} from '@/admin/services/pushCampaignsService';
import { CampaignWizard } from '@/components/admin/push-campaigns/CampaignWizard';
import { SegmentBuilderModal } from '@/components/admin/push-campaigns/SegmentBuilderModal';
import { CampaignReportModal } from '@/components/admin/push-campaigns/CampaignReportModal';

type TabKey = 'overview' | 'campaigns' | 'create' | 'segments' | 'reports' | 'settings';

const STATUS_BADGE_MAP: Record<CampaignStatus, 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'purple'> = {
  DRAFT: 'neutral',
  SCHEDULED: 'purple',
  QUEUED: 'info',
  PROCESSING: 'info',
  COMPLETED: 'success',
  PARTIALLY_COMPLETED: 'warning',
  FAILED: 'error',
  CANCELLED: 'neutral',
};

export default function AdminPushCampaignsPage() {
  useBreadcrumbSync([
    { label: 'Intelligence' },
    { label: 'Push Notification Campaigns', path: '/admin/push-campaigns' },
  ]);

  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<PushCampaignItem[]>([]);
  const [segments, setSegments] = useState<CustomerSegmentItem[]>([]);
  const [reportsData, setReportsData] = useState<any>(null);
  const [globalData, setGlobalData] = useState<NotificationGlobalSettingData | null>(null);

  const [products, setProducts] = useState<Array<{ id: string; name: string; slug?: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug?: string }>>([]);

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [segmentModalOpen, setSegmentModalOpen] = useState(false);
  const [editingSegment, setEditingSegment] = useState<CustomerSegmentItem | null>(null);
  const [reportCampaignId, setReportCampaignId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    action: 'send' | 'cancel' | 'delete';
    campaign: PushCampaignItem;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Settings form
  const [settingsForm, setSettingsForm] = useState<NotificationGlobalSettingData['settings'] | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadDropdownCatalog = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        adminService.getProductsDropdown(),
        adminService.getCategoriesDropdown(),
      ]);
      if (prodRes?.success && Array.isArray(prodRes.data)) {
        setProducts(prodRes.data);
      }
      if (catRes?.success && Array.isArray(catRes.data)) {
        setCategories(catRes.data);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const dateParams = {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      };
      const [ov, campList, segs, reps, gData] = await Promise.all([
        pushCampaignsService.getOverview(dateParams),
        pushCampaignsService.getCampaigns({
          ...dateParams,
          status: statusFilter || undefined,
          search: searchQuery || undefined,
        }),
        pushCampaignsService.getSegments(false),
        pushCampaignsService.getDeliveryReports(dateParams),
        pushCampaignsService.getGlobalSettings(),
      ]);
      setOverview(ov);
      setCampaigns(campList.results || []);
      setSegments(segs || []);
      setReportsData(reps);
      setGlobalData(gData);
      setSettingsForm(gData?.settings || null);
    } catch (err: any) {
      toast.error('Load Error', err?.response?.data?.message || 'Failed to load push campaign dashboard.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, statusFilter, searchQuery, toast]);

  useEffect(() => {
    void loadAll();
    void loadDropdownCatalog();
  }, [loadAll, loadDropdownCatalog]);

  const handleConfirmCampaignAction = async () => {
    if (!confirmTarget) return;
    const { action, campaign } = confirmTarget;
    setBusyId(campaign.id);
    try {
      if (action === 'send') {
        await pushCampaignsService.sendNow(campaign.id);
        toast.success('Campaign Queued', `"${campaign.name}" queued for immediate push delivery.`);
      } else if (action === 'cancel') {
        await pushCampaignsService.cancelCampaign(campaign.id);
        toast.success('Campaign Cancelled', `"${campaign.name}" cancelled.`);
      } else if (action === 'delete') {
        await pushCampaignsService.deleteCampaign(campaign.id);
        toast.success('Campaign Deleted', `"${campaign.name}" deleted.`);
      }
      await loadAll();
    } catch (err: any) {
      toast.error('Action Failed', err?.response?.data?.message || 'Unable to execute campaign action.');
    } finally {
      setBusyId(null);
      setConfirmTarget(null);
    }
  };

  const handleRefreshSegments = async () => {
    setLoading(true);
    try {
      const segs = await pushCampaignsService.getSegments(true);
      setSegments(segs || []);
      toast.success('Segments Refreshed', 'Real-time audience counts updated.');
    } catch {
      toast.error('Refresh Failed', 'Could not recalculate segment audiences.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setSavingSettings(true);
    try {
      const updated = await pushCampaignsService.updateGlobalSettings(settingsForm);
      setSettingsForm(updated);
      toast.success('Settings Saved', 'Promotional push limits and batching settings updated.');
    } catch (err: any) {
      toast.error('Save Failed', err?.response?.data?.message || 'Could not update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const summary = overview?.summary || {};
  const devices = overview?.devices || {};

  const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'campaigns', label: 'All Campaigns', icon: <Megaphone className="w-4 h-4" /> },
    { key: 'create', label: 'Create Campaign', icon: <Plus className="w-4 h-4" /> },
    { key: 'segments', label: 'Customer Segments', icon: <Users className="w-4 h-4" /> },
    { key: 'reports', label: 'Delivery Reports', icon: <FileBarChart className="w-4 h-4" /> },
    { key: 'settings', label: 'Notification Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Push Notification Campaigns"
        subtitle="Create segmented Android & iOS promotional campaigns, preview rich notifications, schedule in IST, and track confirmed delivery receipts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
              title="From Date"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
              title="To Date"
            />
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50]"
            >
              <Plus className="w-4 h-4" />
              New Campaign
            </button>
          </div>
        }
      />

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              activeTab === t.key
                ? 'bg-[#005B63] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              loading={loading && !overview}
              stat={{
                id: 'active_devices',
                label: 'Active Push Devices',
                value: devices.active_total ?? 0,
                subValue: `${devices.active_android ?? 0} Android • ${devices.active_ios ?? 0} iOS`,
                variant: 'teal',
                icon: 'Smartphone',
              }}
              onClick={() => setActiveTab('settings')}
            />
            <StatCard
              loading={loading && !overview}
              stat={{
                id: 'total_campaigns',
                label: 'Campaigns Sent / Total',
                value: `${summary.completed_campaigns ?? 0} / ${summary.total_campaigns ?? 0}`,
                subValue: `${summary.scheduled_campaigns ?? 0} scheduled • ${summary.active_dispatching ?? 0} active`,
                variant: 'blue',
                icon: 'Megaphone',
              }}
              onClick={() => setActiveTab('campaigns')}
            />
            <StatCard
              loading={loading && !overview}
              stat={{
                id: 'delivery_funnel',
                label: 'Confirmed / Accepted',
                value: `${summary.total_confirmed_delivered ?? 0} / ${summary.total_submitted ?? 0}`,
                subValue: `${summary.total_failed ?? 0} failed • ${summary.total_invalid_tokens ?? 0} invalidated tokens`,
                variant: 'green',
                icon: 'CheckCircle2',
              }}
              onClick={() => setActiveTab('reports')}
            />
            <StatCard
              loading={loading && !overview}
              stat={{
                id: 'engagement',
                label: 'Open / Click Rate',
                value: `${summary.open_rate ?? 0}% / ${summary.click_rate ?? 0}%`,
                subValue: `${summary.total_opened ?? 0} opened • ${summary.opted_out_users ?? 0} users opted out`,
                variant: 'purple',
                icon: 'TrendingUp',
              }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Campaigns */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-800">Recent Push Campaigns</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('campaigns')}
                  className="text-xs font-semibold text-[#005B63] hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="space-y-2.5">
                {(overview?.recent_campaigns || []).length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">No campaigns created yet.</p>
                ) : (
                  (overview.recent_campaigns as PushCampaignItem[]).map((c) => (
                    <div
                      key={c.id}
                      onClick={() => setReportCampaignId(c.id)}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 hover:border-[#005B63]/30 hover:bg-slate-50/70 cursor-pointer transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{c.title}</div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-slate-500">
                          {c.confirmed_delivered_count}/{c.submitted_count} delivered
                        </span>
                        <StatusBadge label={c.status} variant={STATUS_BADGE_MAP[c.status]} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Failures & Invalid Tokens */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-800">Recent Provider Failures & Invalid Tokens</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="text-xs font-semibold text-[#005B63] hover:underline"
                >
                  Open Reports
                </button>
              </div>
              <div className="space-y-2">
                {(overview?.recent_failures || []).length === 0 ? (
                  <p className="text-xs text-emerald-600 py-6 text-center font-medium">
                    No recent push delivery failures.
                  </p>
                ) : (
                  overview.recent_failures.map((f: any) => (
                    <div key={f.id} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-rose-700">{f.error_code || f.status}</span>
                        <span className="text-[10px] text-slate-500 uppercase">{f.provider}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                        {f.campaign_name || 'Campaign'} — {f.error_message || 'Provider error'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALL CAMPAIGNS */}
      {activeTab === 'campaigns' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campaign name, title, or body..."
              className="w-full sm:w-72 rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PROCESSING">Processing</option>
              <option value="COMPLETED">Completed</option>
              <option value="PARTIALLY_COMPLETED">Partially Completed</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Segment & Platform</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Delivery Funnel</th>
                  <th className="px-4 py-3">Engagement</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No promotional push campaigns match the current filter.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-bold text-slate-800">{c.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{c.title}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{c.category}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-700">{c.segment_name || 'All Eligible Users'}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.target_platform} • {c.eligible_customers_count} users ({c.targeted_devices_count} devices)
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge label={c.status} variant={STATUS_BADGE_MAP[c.status]} />
                        {c.status === 'SCHEDULED' && c.scheduled_at_ist && (
                          <div className="text-[10px] text-purple-600 mt-1 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {new Date(c.scheduled_at_ist).toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        <div>Accepted: <strong>{c.submitted_count}</strong></div>
                        <div className="text-emerald-700">Confirmed: <strong>{c.confirmed_delivered_count}</strong></div>
                        {c.failed_count > 0 && (
                          <div className="text-rose-600">Failed: <strong>{c.failed_count}</strong></div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        <div>Opened: <strong>{c.opened_count}</strong> ({c.open_rate}%)</div>
                        <div>Clicked: <strong>{c.clicked_count}</strong> ({c.click_rate}%)</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(c.status === 'DRAFT' || c.status === 'SCHEDULED') && (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => setConfirmTarget({ action: 'send', campaign: c })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#005B63] text-white text-[11px] font-semibold hover:bg-[#004a50]"
                            >
                              <Send className="w-3 h-3" /> Send
                            </button>
                          )}
                          {(c.status === 'SCHEDULED' || c.status === 'QUEUED') && (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => setConfirmTarget({ action: 'cancel', campaign: c })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 text-amber-700 text-[11px] font-semibold hover:bg-amber-50"
                            >
                              <XCircle className="w-3 h-3" /> Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReportCampaignId(c.id)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 text-[11px] font-semibold hover:bg-slate-100"
                          >
                            Report
                          </button>
                          {(c.status === 'DRAFT' || c.status === 'CANCELLED') && (
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => setConfirmTarget({ action: 'delete', campaign: c })}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                              title="Delete Draft"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CREATE CAMPAIGN WIZARD */}
      {activeTab === 'create' && (
        <CampaignWizard
          segments={segments}
          products={products}
          categories={categories}
          states={globalData?.location_facets?.states || []}
          cities={globalData?.location_facets?.cities || []}
          onCompleted={() => {
            setActiveTab('campaigns');
            void loadAll();
          }}
        />
      )}

      {/* TAB 4: CUSTOMER SEGMENTS */}
      {activeTab === 'segments' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Predefined & Custom Audience Segments</h3>
              <p className="text-xs text-slate-500">
                Computed live against PostgreSQL orders, carts, location, device tokens & promotional consent.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshSegments}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Recalculate All Counts
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSegment(null);
                  setSegmentModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50]"
              >
                <Plus className="w-4 h-4" /> New Custom Segment
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {segments.map((seg) => (
              <div
                key={seg.id}
                className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-[#005B63]/40 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <StatusBadge
                      label={seg.segment_type === 'PREDEFINED' ? 'Predefined' : `Custom (${seg.filter_logic})`}
                      variant={seg.segment_type === 'PREDEFINED' ? 'info' : 'purple'}
                    />
                    {!seg.is_system && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSegment(seg);
                          setSegmentModalOpen(true);
                        }}
                        className="text-xs font-semibold text-[#005B63] hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{seg.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{seg.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#005B63] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {seg.last_estimated_users} users
                  </span>
                  <span className="text-slate-500 flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" /> {seg.last_estimated_devices} devices
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: DELIVERY REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-800">Provider Error Summary</h3>
            {(reportsData?.error_summary || []).length === 0 ? (
              <p className="text-xs text-emerald-600 font-medium">
                No delivery rejections or permanent token errors in this date range.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {reportsData.error_summary.map((err: any, i: number) => (
                  <div key={i} className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 flex items-center justify-between">
                    <div>
                      <code className="text-xs font-bold text-rose-700">{err.error_code}</code>
                      <div className="text-[10px] uppercase text-slate-500">{err.provider}</div>
                    </div>
                    <span className="text-lg font-extrabold text-rose-600">{err.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-800">Recent Push Delivery Attempts</h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">Campaign</th>
                    <th className="px-3 py-2.5">Provider</th>
                    <th className="px-3 py-2.5">Attempt #</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Ticket / Message ID</th>
                    <th className="px-3 py-2.5">Error</th>
                    <th className="px-3 py-2.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reportsData?.attempts?.results || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No push delivery attempts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    reportsData.attempts.results.map((att: any) => (
                      <tr key={att.id}>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{att.campaign_name || 'Campaign'}</td>
                        <td className="px-3 py-2.5 uppercase">{att.provider}</td>
                        <td className="px-3 py-2.5">#{att.attempt_number}</td>
                        <td className="px-3 py-2.5">
                          <StatusBadge
                            label={att.status}
                            variant={
                              att.status === 'DELIVERED'
                                ? 'success'
                                : att.status === 'ACCEPTED'
                                ? 'info'
                                : att.status === 'RETRYING'
                                ? 'warning'
                                : 'error'
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                          {att.provider_message_id || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-rose-600 text-[11px]">
                          {att.error_code || att.error_message || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {new Date(att.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: NOTIFICATION SETTINGS */}
      {activeTab === 'settings' && globalData && settingsForm && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-800">
              Promotional Frequency Cap, Batching & Quiet Hours ({globalData.provider_health.timezone})
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Batch Size (max 100 per Expo API call)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settingsForm.default_batch_size}
                  onChange={(e) =>
                    setSettingsForm((p) => (p ? { ...p, default_batch_size: Number(e.target.value) } : p))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delay Between Batches (seconds)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  value={settingsForm.batch_delay_seconds}
                  onChange={(e) =>
                    setSettingsForm((p) => (p ? { ...p, batch_delay_seconds: Number(e.target.value) } : p))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Max Promo Push / User / Day
                </label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.max_promotional_per_day_per_user}
                  onChange={(e) =>
                    setSettingsForm((p) =>
                      p ? { ...p, max_promotional_per_day_per_user: Number(e.target.value) } : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Max Promo Push / User / 7 Days
                </label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.max_promotional_per_week_per_user}
                  onChange={(e) =>
                    setSettingsForm((p) =>
                      p ? { ...p, max_promotional_per_week_per_user: Number(e.target.value) } : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cooldown Between Campaigns (Hours)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.cooldown_hours_between_campaigns}
                  onChange={(e) =>
                    setSettingsForm((p) =>
                      p ? { ...p, cooldown_hours_between_campaigns: Number(e.target.value) } : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Android Promotional Channel ID
                </label>
                <input
                  type="text"
                  value={settingsForm.default_android_channel_id}
                  onChange={(e) =>
                    setSettingsForm((p) => (p ? { ...p, default_android_channel_id: e.target.value } : p))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.quiet_hours_enabled}
                  onChange={(e) =>
                    setSettingsForm((p) => (p ? { ...p, quiet_hours_enabled: e.target.checked } : p))
                  }
                />
                Enforce Quiet Hours for Scheduled Campaigns (IST)
              </label>

              {settingsForm.quiet_hours_enabled && (
                <div className="grid grid-cols-2 gap-3 max-w-sm">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start (IST)</label>
                    <input
                      type="time"
                      value={settingsForm.quiet_hours_start || '22:00'}
                      onChange={(e) =>
                        setSettingsForm((p) => (p ? { ...p, quiet_hours_start: e.target.value } : p))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">End (IST)</label>
                    <input
                      type="time"
                      value={settingsForm.quiet_hours_end || '08:00'}
                      onChange={(e) =>
                        setSettingsForm((p) => (p ? { ...p, quiet_hours_end: e.target.value } : p))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50] disabled:opacity-50"
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>

          {/* Provider & Registered Device Health Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#005B63]" /> Provider & Device Health
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Expo Access Token</span>
                <StatusBadge
                  label={globalData.provider_health.expo_access_token_configured ? 'Configured' : 'Default Mode'}
                  variant={globalData.provider_health.expo_access_token_configured ? 'success' : 'info'}
                />
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Direct FCM Server Key</span>
                <StatusBadge
                  label={globalData.provider_health.fcm_server_key_configured ? 'Configured' : 'Via Expo Push'}
                  variant={globalData.provider_health.fcm_server_key_configured ? 'success' : 'neutral'}
                />
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Active Android Tokens</span>
                <span className="font-bold text-slate-800">{globalData.device_summary.android_active}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Active iOS / iPhone Tokens</span>
                <span className="font-bold text-slate-800">{globalData.device_summary.ios_active}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Invalidated / Logged Out</span>
                <span className="font-bold text-rose-600">{globalData.device_summary.invalidated_total}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-700 mb-2">Recent Registered Devices</h4>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {(globalData.recent_devices || []).map((d) => (
                  <div key={d.id} className="p-2 rounded-lg bg-slate-50 text-[11px] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{d.device_name || d.user__email}</div>
                      <div className="text-slate-400 uppercase text-[10px]">
                        {d.platform} / {d.provider} • v{d.app_version || '1.0'}
                      </div>
                    </div>
                    <StatusBadge label={d.is_active ? 'Active' : 'Inactive'} variant={d.is_active ? 'success' : 'error'} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <SegmentBuilderModal
        isOpen={segmentModalOpen}
        onClose={() => setSegmentModalOpen(false)}
        initialSegment={editingSegment}
        categories={categories}
        products={products}
        states={globalData?.location_facets?.states || []}
        cities={globalData?.location_facets?.cities || []}
        onSaved={() => void loadAll()}
      />

      <CampaignReportModal
        campaignId={reportCampaignId}
        onClose={() => setReportCampaignId(null)}
        onUpdated={() => void loadAll()}
      />

      <ConfirmDialog
        isOpen={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirmCampaignAction()}
        loading={busyId !== null}
        variant={confirmTarget?.action === 'delete' || confirmTarget?.action === 'cancel' ? 'danger' : 'default'}
        title={
          confirmTarget?.action === 'send'
            ? 'Send Campaign Now?'
            : confirmTarget?.action === 'cancel'
            ? 'Cancel Scheduled / Queued Campaign?'
            : 'Delete Draft Campaign?'
        }
        message={
          confirmTarget
            ? `Are you sure you want to ${confirmTarget.action} "${confirmTarget.campaign.name}"?`
            : ''
        }
        confirmLabel={
          confirmTarget?.action === 'send'
            ? 'Confirm Send'
            : confirmTarget?.action === 'cancel'
            ? 'Cancel Campaign'
            : 'Delete'
        }
      />
    </div>
  );
}
