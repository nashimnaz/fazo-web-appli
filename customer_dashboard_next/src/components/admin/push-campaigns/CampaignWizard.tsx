'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import ConfirmDialog from '@/admin/components/ConfirmDialog';
import { useToast } from '@/admin/components/Toast';
import {
  pushCampaignsService,
  type AudienceEstimateResult,
  type CampaignActionType,
  type CampaignCategory,
  type CampaignScheduleMode,
  type CampaignTargetPlatform,
  type CustomerSegmentItem,
  type FilterLogic,
  type SegmentFilterRules,
} from '@/admin/services/pushCampaignsService';
import { PushPhonePreview } from './PushPhonePreview';

interface CampaignWizardProps {
  segments: CustomerSegmentItem[];
  products: Array<{ id: string; name: string; slug?: string }>;
  categories: Array<{ id: string; name: string; slug?: string }>;
  states: string[];
  cities: string[];
  onCompleted: () => void;
}

const STEPS = [
  { id: 1, label: 'Details' },
  { id: 2, label: 'Audience' },
  { id: 3, label: 'Message & Action' },
  { id: 4, label: 'Schedule' },
  { id: 5, label: 'Review & Send' },
];

export const CampaignWizard: React.FC<CampaignWizardProps> = ({
  segments,
  products,
  categories,
  states,
  cities,
  onCompleted,
}) => {
  const toast = useToast();
  const [step, setStep] = useState(1);

  // Step 1
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CampaignCategory>('OFFERS');

  // Step 2
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('');
  const [inlineLogic, setInlineLogic] = useState<FilterLogic>('AND');
  const [inlineRules, setInlineRules] = useState<SegmentFilterRules>({});
  const [targetPlatform, setTargetPlatform] = useState<CampaignTargetPlatform>('ALL');
  const [respectFreqCap, setRespectFreqCap] = useState(true);
  const [estimate, setEstimate] = useState<AudienceEstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);

  // Step 3
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [actionType, setActionType] = useState<CampaignActionType>('OFFERS');
  const [actionTarget, setActionTarget] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  // Step 4
  const [scheduleMode, setScheduleMode] = useState<CampaignScheduleMode>('IMMEDIATE');
  const [scheduledDateTime, setScheduledDateTime] = useState('');

  // Step 5
  const [submitting, setSubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'send_now' | 'schedule' | null>(null);

  useEffect(() => {
    if (!selectedSegmentId && segments.length > 0) {
      const def = segments.find((s) => s.predefined_key === 'all_eligible_app_users') || segments[0];
      setSelectedSegmentId(def.id);
    }
  }, [segments, selectedSegmentId]);

  const computedActionUrl = (() => {
    if (actionType === 'PRODUCT' && actionTarget) return `/products/${actionTarget}`;
    if (actionType === 'CATEGORY' && actionTarget) return `/categories/${actionTarget}`;
    if (actionType === 'OFFERS') return '/special-offers';
    if (actionType === 'CUSTOM_URL') return customUrl || '/';
    return '/';
  })();

  const handleCalculateAudience = async () => {
    setEstimating(true);
    try {
      const res = await pushCampaignsService.previewAudience({
        segment: selectedSegmentId || null,
        filter_logic: inlineLogic,
        filter_rules: inlineRules,
        target_platform: targetPlatform,
        category,
      });
      setEstimate(res);
    } catch (err: any) {
      toast.error('Audience Preview Failed', err?.response?.data?.message || 'Unable to compute audience.');
    } finally {
      setEstimating(false);
    }
  };

  useEffect(() => {
    if (step === 2 || step === 5) {
      void handleCalculateAudience();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, selectedSegmentId, targetPlatform, category]);

  const validateCurrentStep = (): boolean => {
    if (step === 1 && !name.trim()) {
      toast.error('Campaign Name Required', 'Please give this promotional campaign a clear internal name.');
      return false;
    }
    if (step === 3) {
      if (!title.trim()) {
        toast.error('Title Required', 'Push notification title cannot be empty.');
        return false;
      }
      if (!body.trim()) {
        toast.error('Body Required', 'Push notification message body cannot be empty.');
        return false;
      }
    }
    if (step === 4 && scheduleMode === 'SCHEDULED' && !scheduledDateTime) {
      toast.error('Schedule Time Required', 'Pick a future date and time in Asia/Kolkata (IST).');
      return false;
    }
    return true;
  };

  const submitCampaign = async (dispatchAction: 'draft' | 'send_now' | 'schedule') => {
    setSubmitting(true);
    try {
      const scheduledIso =
        dispatchAction === 'schedule' || scheduleMode === 'SCHEDULED'
          ? `${scheduledDateTime}:00+05:30`
          : null;

      await pushCampaignsService.createCampaign({
        name: name.trim(),
        category,
        segment: selectedSegmentId || null,
        inline_filter_logic: inlineLogic,
        inline_filter_rules: inlineRules,
        target_platform: targetPlatform,
        respect_frequency_cap: respectFreqCap,
        title: title.trim(),
        body: body.trim(),
        image_url: imageUrl.trim(),
        action_type: actionType,
        action_target: actionTarget.trim(),
        action_url: computedActionUrl,
        schedule_mode: dispatchAction === 'send_now' ? 'IMMEDIATE' : scheduleMode,
        scheduled_at: scheduledIso,
        timezone_name: 'Asia/Kolkata',
        dispatch_action: dispatchAction === 'draft' ? '' : dispatchAction,
      });

      toast.success(
        dispatchAction === 'send_now'
          ? 'Campaign Dispatched'
          : dispatchAction === 'schedule'
          ? 'Campaign Scheduled'
          : 'Draft Saved',
        dispatchAction === 'send_now'
          ? 'Push batches queued for async Android & iOS delivery.'
          : dispatchAction === 'schedule'
          ? 'Campaign scheduled in Asia/Kolkata timezone.'
          : 'Campaign saved as draft.'
      );
      onCompleted();
    } catch (err: any) {
      const detail = err?.response?.data?.details ? JSON.stringify(err.response.data.details) : '';
      toast.error(
        'Campaign Error',
        err?.response?.data?.message || detail || err?.message || 'Unable to submit campaign.'
      );
    } finally {
      setSubmitting(false);
      setConfirmAction(null);
    }
  };

  const selectedSegment = segments.find((s) => s.id === selectedSegmentId);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-6">
      {/* Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => (done ? setStep(s.id) : undefined)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-[#005B63] text-white shadow-xs'
                    : done
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-default'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold bg-black/10">
                  {done ? '✓' : s.id}
                </span>
                {s.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium text-slate-400">Step {step} of 5</span>
      </div>

      {/* Step 1: Campaign Details */}
      {step === 1 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Campaign Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Endodontic Flash Sale - Dec"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#005B63]/20"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Used internally in reports, analytics, and audit logs.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Campaign Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CampaignCategory)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#005B63]/20"
            >
              <option value="OFFERS">Offers & Promotions (Respects Offers Opt-In)</option>
              <option value="NEW_ARRIVALS">New Arrivals (Respects New Arrivals Opt-In)</option>
              <option value="CART_RECOVERY">Abandoned Cart Recovery</option>
              <option value="GENERAL_PROMO">General Promotional Announcement</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Transactional order updates never get throttled or blocked by promotional preferences.
            </p>
          </div>
        </div>
      )}

      {/* Step 2: Audience Selection & Dynamic Estimation */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Target Customer Segment</label>
              <select
                value={selectedSegmentId}
                onChange={(e) => setSelectedSegmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="">All Eligible App Users (No Extra Segment)</option>
                {segments.map((seg) => (
                  <option key={seg.id} value={seg.id}>
                    {seg.segment_type === 'PREDEFINED' ? '[Predefined] ' : '[Custom] '}
                    {seg.name} ({seg.last_estimated_users} users)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Platform Filter</label>
              <select
                value={targetPlatform}
                onChange={(e) => setTargetPlatform(e.target.value as CampaignTargetPlatform)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="ALL">Both Android & iOS</option>
                <option value="ANDROID">Android Devices Only</option>
                <option value="IOS">iPhone / iOS Only</option>
              </select>
            </div>
          </div>

          {/* Inline Override Rules */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 className="text-xs font-bold text-slate-700">Additional Inline Audience Refinements</h5>
                <p className="text-[11px] text-slate-500">Combine extra behavioral, order-value, or state rules</p>
              </div>
              <select
                value={inlineLogic}
                onChange={(e) => setInlineLogic(e.target.value as FilterLogic)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white font-medium"
              >
                <option value="AND">Combine inline rules with AND</option>
                <option value="OR">Combine inline rules with OR</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Completed Orders</label>
                <input
                  type="number"
                  min={0}
                  value={inlineRules.min_completed_orders ?? ''}
                  onChange={(e) =>
                    setInlineRules((p) => ({
                      ...p,
                      min_completed_orders: e.target.value === '' ? undefined : Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Order Value (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={inlineRules.min_completed_order_value ?? ''}
                  onChange={(e) =>
                    setInlineRules((p) => ({
                      ...p,
                      min_completed_order_value: e.target.value === '' ? undefined : Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category Filter</label>
                <select
                  value={(inlineRules.category_ids || [])[0] || ''}
                  onChange={(e) =>
                    setInlineRules((p) => ({
                      ...p,
                      category_ids: e.target.value ? [e.target.value] : [],
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="">Any Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Customer State / City</label>
                <select
                  value={(inlineRules.states || [])[0] || ''}
                  onChange={(e) =>
                    setInlineRules((p) => ({
                      ...p,
                      states: e.target.value ? [e.target.value] : [],
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="">All States ({cities.length} cities)</option>
                  {states.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={respectFreqCap}
                  onChange={(e) => setRespectFreqCap(e.target.checked)}
                />
                Enforce Global Frequency Cap & Cooldown Protection
              </label>

              <button
                type="button"
                onClick={handleCalculateAudience}
                disabled={estimating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#005B63]/30 text-[#005B63] text-xs font-semibold hover:bg-[#005B63]/5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${estimating ? 'animate-spin' : ''}`} />
                {estimating ? 'Calculating...' : 'Recalculate Audience'}
              </button>
            </div>
          </div>

          {/* Live Audience Summary Card */}
          <div className="rounded-xl border border-[#005B63]/20 bg-[#005B63]/5 p-4">
            {estimate ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Eligible Customers</div>
                    <div className="text-xl font-extrabold text-[#005B63] flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      {estimate.eligible_customers_count}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active Target Devices</div>
                    <div className="text-xl font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-slate-500" />
                      {estimate.eligible_devices_count}
                      <span className="text-xs font-medium text-slate-500">
                        ({estimate.android_devices_count} Android • {estimate.ios_devices_count} iOS)
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  Auto-excluded: <strong>{estimate.opted_out_excluded_count}</strong> opted out •{' '}
                  <strong>{estimate.no_active_token_excluded_count}</strong> without active device tokens
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">Calculating eligible customers & devices...</div>
            )}
          </div>
        </div>
      )}

      {/* Step 3: Notification Content, Image & Deep Link + Live Preview */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notification Title * ({title.length}/120)
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Flat 20% Off Ultrasonic Scalers Today!"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notification Message * ({body.length}/1000)
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a clear message highlighting the offer, savings, or clinical equipment drop."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Optional Rich Banner Image URL (HTTPS)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tap Action Destination</label>
                <select
                  value={actionType}
                  onChange={(e) => {
                    setActionType(e.target.value as CampaignActionType);
                    setActionTarget('');
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="OFFERS">Special Offers Screen</option>
                  <option value="HOME">App Home</option>
                  <option value="PRODUCT">Specific Product</option>
                  <option value="CATEGORY">Product Category</option>
                  <option value="CUSTOM_URL">Custom Approved Route</option>
                </select>
              </div>

              {actionType === 'PRODUCT' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Select Product</label>
                  <select
                    value={actionTarget}
                    onChange={(e) => setActionTarget(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose a product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.slug || p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {actionType === 'CATEGORY' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Select Category</label>
                  <select
                    value={actionTarget}
                    onChange={(e) => setActionTarget(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose a category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug || c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {actionType === 'CUSTOM_URL' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Approved App Route</label>
                  <input
                    type="text"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="/combos or /special-offers"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          </div>

          <PushPhonePreview
            title={title}
            body={body}
            imageUrl={imageUrl}
            actionUrl={computedActionUrl}
            category={category}
          />
        </div>
      )}

      {/* Step 4: Delivery Schedule */}
      {step === 4 && (
        <div className="space-y-4 max-w-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScheduleMode('IMMEDIATE')}
              className={`p-4 rounded-xl border text-left transition ${
                scheduleMode === 'IMMEDIATE'
                  ? 'border-[#005B63] bg-[#005B63]/5 ring-2 ring-[#005B63]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
                <Send className="w-4 h-4 text-[#005B63]" /> Send Immediately
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Queue Celery workers immediately after final confirmation.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setScheduleMode('SCHEDULED')}
              className={`p-4 rounded-xl border text-left transition ${
                scheduleMode === 'SCHEDULED'
                  ? 'border-[#005B63] bg-[#005B63]/5 ring-2 ring-[#005B63]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
                <Clock className="w-4 h-4 text-[#005B63]" /> Schedule for Later
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Automatically dispatched by Celery Beat at your selected IST time.
              </p>
            </button>
          </div>

          {scheduleMode === 'SCHEDULED' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Scheduled Date & Time (Asia/Kolkata IST) *
              </label>
              <input
                type="datetime-local"
                value={scheduledDateTime}
                onChange={(e) => setScheduledDateTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          )}
        </div>
      )}

      {/* Step 5: Review & Confirm */}
      {step === 5 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
              <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Pre-Send Safety & Audience Summary
              </h4>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Campaign Name</span>
                <span className="font-semibold text-slate-800">{name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Category</span>
                <span className="font-semibold text-slate-800">{category}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Segment</span>
                <span className="font-semibold text-slate-800">
                  {selectedSegment?.name || 'All Eligible App Users'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Target Platforms</span>
                <span className="font-semibold text-slate-800">{targetPlatform}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Eligible Customers / Devices</span>
                <span className="font-bold text-[#005B63]">
                  {estimate?.eligible_customers_count ?? 0} users / {estimate?.eligible_devices_count ?? 0} devices
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Delivery Mode</span>
                <span className="font-semibold text-slate-800">
                  {scheduleMode === 'SCHEDULED' ? `Scheduled (${scheduledDateTime} IST)` : 'Immediate Async Queue'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Deep Link Target</span>
                <code className="font-mono text-slate-700">{computedActionUrl}</code>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitCampaign('draft')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Save as Draft
              </button>

              {scheduleMode === 'IMMEDIATE' ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmAction('send_now')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm & Send Now
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmAction('schedule')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50]"
                >
                  <Clock className="w-4 h-4" />
                  Confirm & Schedule Campaign
                </button>
              )}
            </div>
          </div>

          <PushPhonePreview
            title={title}
            body={body}
            imageUrl={imageUrl}
            actionUrl={computedActionUrl}
            category={category}
          />
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>

        {step < 5 && (
          <button
            type="button"
            onClick={() => {
              if (validateCurrentStep()) {
                setStep((s) => Math.min(5, s + 1));
              }
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50]"
          >
            Continue <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) {
            void submitCampaign(confirmAction);
          }
        }}
        loading={submitting}
        title={confirmAction === 'send_now' ? 'Dispatch Promotional Push Campaign?' : 'Schedule Promotional Push Campaign?'}
        message={
          confirmAction === 'send_now'
            ? `This will freeze the audience snapshot (${estimate?.eligible_customers_count ?? 0} customers / ${estimate?.eligible_devices_count ?? 0} Android & iOS devices) and start async Celery batch delivery immediately.`
            : `This will schedule "${name}" for ${scheduledDateTime} IST and freeze the audience snapshot.`
        }
        confirmLabel={confirmAction === 'send_now' ? 'Send Now' : 'Schedule Campaign'}
      />
    </div>
  );
};
