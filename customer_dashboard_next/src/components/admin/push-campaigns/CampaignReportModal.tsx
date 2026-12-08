'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import AdminModal from '@/admin/components/AdminModal';
import StatusBadge from '@/admin/components/StatusBadge';
import { pushCampaignsService } from '@/admin/services/pushCampaignsService';
import { useToast } from '@/admin/components/Toast';

interface CampaignReportModalProps {
  campaignId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export const CampaignReportModal: React.FC<CampaignReportModalProps> = ({
  campaignId,
  onClose,
  onUpdated,
}) => {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    try {
      const res = await pushCampaignsService.getCampaignReport(campaignId, {
        recipient_status: statusFilter || undefined,
        platform: platformFilter || undefined,
      });
      setReport(res);
    } catch (err: any) {
      toast.error('Report Error', err?.response?.data?.message || 'Failed to load delivery report.');
    } finally {
      setLoading(false);
    }
  }, [campaignId, statusFilter, platformFilter, toast]);

  useEffect(() => {
    if (campaignId) {
      void loadReport();
    } else {
      setReport(null);
    }
  }, [campaignId, loadReport]);

  const handlePollReceipts = async () => {
    if (!campaignId) return;
    setBusyAction('poll');
    try {
      const res = await pushCampaignsService.pollReceipts(campaignId);
      toast.success(
        'Receipts Checked',
        `Checked ${res.checked || 0} ticket(s): ${res.confirmed_delivered || 0} confirmed delivered, ${res.invalidated || 0} invalidated.`
      );
      await loadReport();
      onUpdated?.();
    } catch (err: any) {
      toast.error('Receipt Check Failed', err?.response?.data?.message || 'Could not reconcile receipts.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryFailed = async () => {
    if (!campaignId) return;
    setBusyAction('retry');
    try {
      const res = await pushCampaignsService.retryFailed(campaignId);
      toast.success('Retry Triggered', `Re-queued ${res.requeued_count || 0} failed recipient(s).`);
      await loadReport();
      onUpdated?.();
    } catch (err: any) {
      toast.error('Retry Failed', err?.response?.data?.message || 'Could not retry failed recipients.');
    } finally {
      setBusyAction(null);
    }
  };

  const camp = report?.campaign;
  const recipients = report?.recipients?.results || [];

  return (
    <AdminModal
      isOpen={Boolean(campaignId)}
      onClose={onClose}
      title={camp ? `Delivery Report: ${camp.name}` : 'Campaign Delivery Report'}
      size="2xl"
      footer={
        <>
          <button
            type="button"
            onClick={handlePollReceipts}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#005B63]/30 text-[#005B63] text-xs font-semibold hover:bg-[#005B63]/5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'poll' ? 'animate-spin' : ''}`} />
            Check Provider Receipts
          </button>
          <button
            type="button"
            onClick={handleRetryFailed}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry Failed
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Close
          </button>
        </>
      }
    >
      {loading && !report ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading campaign delivery report...</div>
      ) : camp ? (
        <div className="space-y-5">
          {/* Funnel Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {[
              { label: 'Eligible Users', val: camp.eligible_customers_count },
              { label: 'Devices Targeted', val: camp.targeted_devices_count },
              { label: 'Accepted by Provider', val: camp.submitted_count },
              { label: 'Confirmed Delivered', val: camp.confirmed_delivered_count },
              { label: 'Failed / Bounced', val: camp.failed_count },
              { label: 'Invalid Tokens', val: camp.invalid_tokens_count },
              { label: 'Opened / Clicked', val: `${camp.opened_count} / ${camp.clicked_count}` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{item.label}</div>
                <div className="text-lg font-extrabold text-slate-800 mt-1">{item.val}</div>
              </div>
            ))}
          </div>

          {/* Android vs iOS + Error Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <h5 className="text-xs font-bold text-slate-700 mb-2">Platform Breakdown</h5>
              {(report?.platform_breakdown || []).length === 0 ? (
                <p className="text-xs text-slate-400">No recipient dispatches yet.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {report.platform_breakdown.map((p: any) => (
                    <div key={p.platform} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                      <span className="font-semibold uppercase text-slate-700">{p.platform}</span>
                      <span className="text-slate-600">
                        {p.submitted} sent • {p.confirmed_delivered} delivered • {p.failed} failed • {p.opened} opened
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <h5 className="text-xs font-bold text-slate-700 mb-2">Failure & Rejection Reasons</h5>
              {(report?.error_breakdown || []).length === 0 ? (
                <p className="text-xs text-emerald-600 font-medium">No provider errors recorded.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {report.error_breakdown.map((e: any) => (
                    <div key={e.error_code} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                      <code className="font-mono text-rose-600">{e.error_code}</code>
                      <span className="font-semibold text-slate-700">{e.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recipient Table */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h5 className="text-xs font-bold text-slate-700">
                Recipient Delivery Log ({report?.recipients?.count || 0})
              </h5>
              <div className="flex items-center gap-2">
                <select
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white"
                >
                  <option value="">All Platforms</option>
                  <option value="android">Android</option>
                  <option value="ios">iOS</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white"
                >
                  <option value="">All Statuses</option>
                  <option value="SENT">Accepted / Sent</option>
                  <option value="DELIVERED">Confirmed Delivered</option>
                  <option value="FAILED">Failed</option>
                  <option value="SKIPPED">Skipped (Frequency Cap)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Platform</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Provider Ticket ID</th>
                    <th className="px-3 py-2">Opened / Clicked</th>
                    <th className="px-3 py-2">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recipients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                        No matching recipient rows found.
                      </td>
                    </tr>
                  ) : (
                    recipients.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800">{r.user_name || 'Customer'}</div>
                          <div className="text-[11px] text-slate-400">{r.user_email}</div>
                        </td>
                        <td className="px-3 py-2 uppercase font-medium text-slate-600">
                          {r.platform} / {r.provider}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            label={r.status}
                            variant={
                              r.status === 'DELIVERED'
                                ? 'success'
                                : r.status === 'SENT'
                                ? 'info'
                                : r.status === 'FAILED'
                                ? 'error'
                                : 'neutral'
                            }
                          />
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                          {r.provider_message_id ? `${r.provider_message_id.slice(0, 18)}…` : '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {r.opened_at ? 'Opened' : '—'} {r.clicked_at ? '• Clicked' : ''}
                        </td>
                        <td className="px-3 py-2 text-rose-600 text-[11px]">
                          {r.error_code || r.error_message || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </AdminModal>
  );
};
