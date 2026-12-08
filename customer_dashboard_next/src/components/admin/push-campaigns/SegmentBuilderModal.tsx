'use client';

import React, { useEffect, useState } from 'react';
import { Users, Smartphone, RefreshCw } from 'lucide-react';
import AdminModal from '@/admin/components/AdminModal';
import {
  pushCampaignsService,
  type AudienceEstimateResult,
  type CustomerSegmentItem,
  type FilterLogic,
  type SegmentFilterRules,
} from '@/admin/services/pushCampaignsService';
import { useToast } from '@/admin/components/Toast';

interface SegmentBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSegment?: CustomerSegmentItem | null;
  categories: Array<{ id: string; name: string }>;
  products: Array<{ id: string; name: string; sku?: string }>;
  states: string[];
  cities: string[];
  onSaved: (seg: CustomerSegmentItem) => void;
}

export const SegmentBuilderModal: React.FC<SegmentBuilderModalProps> = ({
  isOpen,
  onClose,
  initialSegment,
  categories,
  products,
  states,
  cities,
  onSaved,
}) => {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [filterLogic, setFilterLogic] = useState<FilterLogic>('AND');
  const [rules, setRules] = useState<SegmentFilterRules>({});
  const [estimate, setEstimate] = useState<AudienceEstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialSegment) {
      setName(initialSegment.name || '');
      setDescription(initialSegment.description || '');
      setFilterLogic(initialSegment.filter_logic || 'AND');
      setRules(initialSegment.filter_rules || {});
    } else {
      setName('');
      setDescription('');
      setFilterLogic('AND');
      setRules({});
    }
    setEstimate(null);
  }, [isOpen, initialSegment]);

  const handleEstimate = async () => {
    setEstimating(true);
    try {
      const res = await pushCampaignsService.previewAudience({
        predefined_key: initialSegment?.predefined_key || undefined,
        filter_logic: filterLogic,
        filter_rules: rules,
      });
      setEstimate(res);
    } catch (err: any) {
      toast.error('Estimate Failed', err?.response?.data?.message || err?.message || 'Unable to evaluate audience.');
    } finally {
      setEstimating(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Validation Error', 'Please enter a segment name.');
      return;
    }
    setSaving(true);
    try {
      let saved: CustomerSegmentItem;
      if (initialSegment) {
        saved = await pushCampaignsService.updateSegment(initialSegment.id, {
          name: name.trim(),
          description: description.trim(),
          filter_logic: filterLogic,
          filter_rules: rules,
        });
      } else {
        saved = await pushCampaignsService.createSegment({
          name: name.trim(),
          description: description.trim(),
          filter_logic: filterLogic,
          filter_rules: rules,
        });
      }
      toast.success('Segment Saved', `"${saved.name}" saved successfully.`);
      onSaved(saved);
      onClose();
    } catch (err: any) {
      toast.error('Save Failed', err?.response?.data?.message || err?.message || 'Unable to save segment.');
    } finally {
      setSaving(false);
    }
  };

  const toggleMulti = (field: 'category_ids' | 'product_ids' | 'states' | 'cities', val: string) => {
    setRules((prev) => {
      const curr = Array.isArray(prev[field]) ? [...(prev[field] as string[])] : [];
      const exists = curr.includes(val);
      return {
        ...prev,
        [field]: exists ? curr.filter((x) => x !== val) : [...curr, val],
      };
    });
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title={initialSegment ? `Edit Segment: ${initialSegment.name}` : 'Create Custom Customer Segment'}
      size="xl"
      footer={
        <>
          <button
            type="button"
            onClick={handleEstimate}
            disabled={estimating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#005B63]/30 text-[#005B63] text-xs font-semibold hover:bg-[#005B63]/5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${estimating ? 'animate-spin' : ''}`} />
            {estimating ? 'Calculating...' : 'Estimate Audience'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#005B63] text-white text-xs font-semibold hover:bg-[#004a50] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Segment'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Segment Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maharashtra High-Value Endodontics Buyers"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#005B63]/20"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rule Combination Logic</label>
            <select
              value={filterLogic}
              onChange={(e) => setFilterLogic(e.target.value as FilterLogic)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#005B63]/20"
            >
              <option value="AND">Match ALL rules (AND)</option>
              <option value="OR">Match ANY rule (OR)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe who belongs in this audience segment"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Registered From</label>
            <input
              type="date"
              value={rules.registered_after || ''}
              onChange={(e) => setRules((p) => ({ ...p, registered_after: e.target.value || undefined }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Registered To</label>
            <input
              type="date"
              value={rules.registered_before || ''}
              onChange={(e) => setRules((p) => ({ ...p, registered_before: e.target.value || undefined }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Last Purchase From</label>
            <input
              type="date"
              value={rules.last_purchase_after || ''}
              onChange={(e) => setRules((p) => ({ ...p, last_purchase_after: e.target.value || undefined }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Last Purchase To</label>
            <input
              type="date"
              value={rules.last_purchase_before || ''}
              onChange={(e) => setRules((p) => ({ ...p, last_purchase_before: e.target.value || undefined }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Completed Orders</label>
            <input
              type="number"
              min={0}
              value={rules.min_completed_orders ?? ''}
              onChange={(e) =>
                setRules((p) => ({
                  ...p,
                  min_completed_orders: e.target.value === '' ? undefined : Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Max Completed Orders</label>
            <input
              type="number"
              min={0}
              value={rules.max_completed_orders ?? ''}
              onChange={(e) =>
                setRules((p) => ({
                  ...p,
                  max_completed_orders: e.target.value === '' ? undefined : Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Order Value (INR)</label>
            <input
              type="number"
              min={0}
              value={rules.min_completed_order_value ?? ''}
              onChange={(e) =>
                setRules((p) => ({
                  ...p,
                  min_completed_order_value: e.target.value === '' ? undefined : Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Device Platform</label>
            <select
              value={rules.platform || ''}
              onChange={(e) => setRules((p) => ({ ...p, platform: (e.target.value || undefined) as any }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
            >
              <option value="">All Platforms (Android & iOS)</option>
              <option value="android">Android Only</option>
              <option value="ios">iOS / iPhone Only</option>
            </select>
          </div>
        </div>

        {/* Category & Location Multi-Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Category Interest (Bought / Cart / Wishlist)
            </label>
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
              {categories.length === 0 ? (
                <p className="text-[11px] text-slate-400">No categories loaded.</p>
              ) : (
                categories.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(rules.category_ids || []).includes(cat.id)}
                      onChange={() => toggleMulti('category_ids', cat.id)}
                    />
                    <span className="truncate">{cat.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Customer State (Address / Orders)
            </label>
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
              {states.length === 0 ? (
                <p className="text-[11px] text-slate-400">No state records available yet.</p>
              ) : (
                states.map((st) => (
                  <label key={st} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(rules.states || []).includes(st)}
                      onChange={() => toggleMulti('states', st)}
                    />
                    <span className="truncate">{st}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Product Interest (Optional)
            </label>
            <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
              {products.length === 0 ? (
                <p className="text-[11px] text-slate-400">No products loaded.</p>
              ) : (
                products.slice(0, 60).map((prod) => (
                  <label key={prod.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(rules.product_ids || []).includes(prod.id)}
                      onChange={() => toggleMulti('product_ids', prod.id)}
                    />
                    <span className="truncate">{prod.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Customer City (Optional)
            </label>
            <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
              {cities.length === 0 ? (
                <p className="text-[11px] text-slate-400">No city records available yet.</p>
              ) : (
                cities.map((ct) => (
                  <label key={ct} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(rules.cities || []).includes(ct)}
                      onChange={() => toggleMulti('cities', ct)}
                    />
                    <span className="truncate">{ct}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {estimate && (
          <div className="rounded-xl bg-[#005B63]/5 border border-[#005B63]/20 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#005B63]">
                <Users className="w-4 h-4" />
                {estimate.eligible_customers_count} Eligible Customers
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                <Smartphone className="w-4 h-4 text-slate-500" />
                {estimate.eligible_devices_count} Devices ({estimate.android_devices_count} Android / {estimate.ios_devices_count} iOS)
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Excluded: {estimate.opted_out_excluded_count} opted out, {estimate.no_active_token_excluded_count} without push tokens
            </span>
          </div>
        )}
      </div>
    </AdminModal>
  );
};
