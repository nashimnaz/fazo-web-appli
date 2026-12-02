'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Award,
  Search,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Save,
  X,
  Sliders,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { adminService, shopByBrandService } from '../../services/adminService';
import type { HomepageBrand, ShopByBrandSetting, Brand } from '../../types/admin';
import { useAdmin } from '../../contexts/AdminContext';
import { getAbsoluteImageUrl } from '@/lib/api';
import { ShopByBrandCard } from '@/components/store/ShopByBrandCard';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';

const DISPLAY_ORDER_OPTIONS = [
  { value: 0, label: '0 — Above Best Sellers' },
  { value: 1, label: '1 — Directly below Trending Products (Default)' },
  { value: 2, label: '2 — Above Recommended' },
  { value: 3, label: '3 — After Recommended' },
];

export default function ShopByBrandManager() {
  const { showToast } = useAdmin();

  const [settings, setSettings] = useState<ShopByBrandSetting>({
    id: '',
    title: 'Shop by Brand',
    is_active: true,
    max_brands: 14,
    display_order: 1,
    view_all_url: '/shop-by-brand',
    show_product_count: true,
    bg_color: '#FAFAF7',
  });

  const [selectedBrands, setSelectedBrands] = useState<HomepageBrand[]>([]);
  const [previewBrands, setPreviewBrands] = useState<HomepageBrand[]>([]);
  const [catalogBrands, setCatalogBrands] = useState<Brand[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [reordering, setReordering] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [brandSearch, setBrandSearch] = useState('');
  const [pickedBrandIds, setPickedBrandIds] = useState<string[]>([]);
  const [submittingAdd, setSubmittingAdd] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<HomepageBrand | null>(null);

  const refreshPreview = async () => {
    const res = await shopByBrandService.getPreview();
    if (res.success && res.data) {
      if (res.data.settings) setSettings(res.data.settings);
      setPreviewBrands(res.data.brands || []);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [setRes, selRes, prevRes, catRes] = await Promise.all([
        shopByBrandService.getSettings(),
        shopByBrandService.getSelectedBrands(),
        shopByBrandService.getPreview(),
        adminService.getBrands({ page_size: 200 }),
      ]);
      if (setRes.success && setRes.data) setSettings(setRes.data);
      if (selRes.success && selRes.data) {
        setSelectedBrands(Array.isArray(selRes.data) ? selRes.data : []);
      }
      if (prevRes.success && prevRes.data) setPreviewBrands(prevRes.data.brands || []);
      if (catRes.success && catRes.data) {
        const rawCats: any = catRes.data;
        setCatalogBrands(Array.isArray(rawCats) ? rawCats : rawCats?.results || []);
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to load Shop by Brand configuration' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await shopByBrandService.updateSettings({
        title: settings.title,
        is_active: settings.is_active,
        max_brands: settings.max_brands,
        display_order: settings.display_order,
        view_all_url: settings.view_all_url,
        show_product_count: settings.show_product_count,
      });
      if (res.success && res.data) {
        setSettings(res.data);
        await refreshPreview();
        showToast({ variant: 'success', title: 'Shop by Brand settings saved & published' });
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to save settings' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to save settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  const moveBrand = async (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === selectedBrands.length - 1)
    ) {
      return;
    }
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const reordered = [...selectedBrands];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const payload = reordered.map((b, i) => ({ id: b.id, sort_order: i + 1 }));
    setReordering(true);
    try {
      await shopByBrandService.reorderBrands(payload);
      setSelectedBrands(reordered);
      await refreshPreview();
      showToast({ variant: 'success', title: 'Brand order updated' });
    } catch {
      showToast({ variant: 'error', title: 'Failed to reorder brands' });
    } finally {
      setReordering(false);
    }
  };

  const toggleBrandVisible = async (item: HomepageBrand) => {
    try {
      const res = await shopByBrandService.updateBrand(item.id, { is_visible: !item.is_visible });
      if (res.success) {
        setSelectedBrands((prev) =>
          prev.map((b) => (b.id === item.id ? { ...b, is_visible: !b.is_visible } : b))
        );
        await refreshPreview();
        showToast({
          variant: 'success',
          title: item.is_visible ? 'Brand hidden from section' : 'Brand enabled',
        });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to update visibility' });
    }
  };

  const handleRemoveBrand = async () => {
    if (!deleteTarget) return;
    try {
      await shopByBrandService.removeBrand(deleteTarget.id);
      setSelectedBrands((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      await refreshPreview();
      showToast({
        variant: 'success',
        title: `Removed "${deleteTarget.brand_name}" from Shop by Brand (catalogue untouched)`,
      });
    } catch {
      showToast({ variant: 'error', title: 'Failed to remove brand' });
    } finally {
      setDeleteTarget(null);
    }
  };

  const existingBrandIds = useMemo(
    () => new Set(selectedBrands.map((b) => b.brand)),
    [selectedBrands]
  );

  const filteredCatalogBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    return catalogBrands.filter((b) => (q ? b.name.toLowerCase().includes(q) : true));
  }, [catalogBrands, brandSearch]);

  const handleConfirmAddBrands = async () => {
    if (pickedBrandIds.length === 0) return;
    setSubmittingAdd(true);
    try {
      const res = await shopByBrandService.bulkAddBrands(pickedBrandIds);
      if (res.success) {
        showToast({ variant: 'success', title: 'Selected brands added to Shop by Brand' });
        setShowAddModal(false);
        const selRes = await shopByBrandService.getSelectedBrands();
        if (selRes.success && selRes.data) setSelectedBrands(selRes.data);
        await refreshPreview();
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to add brands' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to add brands' });
    } finally {
      setSubmittingAdd(false);
    }
  };

  if (loading) return <LoadingOverlay message="Loading Shop by Brand manager..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#006670]" />
            <h2 className="text-lg font-bold text-slate-900">Shop by Brand Management</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Select, reorder, and configure catalogue brands displayed directly below Trending Products.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={settings.view_all_url || '/shop-by-brand'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Public Page
          </a>
          <button
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving...' : 'Save & Publish Changes'}
          </button>
        </div>
      </div>

      {/* Section Settings */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#006670]" />
            <h3 className="text-sm font-bold text-slate-900">Section Settings</h3>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.is_active}
              onChange={(e) => setSettings({ ...settings, is_active: e.target.checked })}
              className="w-4 h-4 accent-[#006670] rounded"
            />
            <span className="text-xs font-bold text-slate-700">
              Section {settings.is_active ? 'Visible' : 'Hidden'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Section Title
            </label>
            <input
              type="text"
              value={settings.title}
              onChange={(e) => setSettings({ ...settings, title: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Maximum Displayed Brands
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.max_brands}
              onChange={(e) =>
                setSettings({ ...settings, max_brands: Number(e.target.value) || 14 })
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Display Order
            </label>
            <select
              value={settings.display_order}
              onChange={(e) => setSettings({ ...settings, display_order: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            >
              {DISPLAY_ORDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              View All Destination URL
            </label>
            <input
              type="text"
              value={settings.view_all_url}
              onChange={(e) => setSettings({ ...settings, view_all_url: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.show_product_count}
                onChange={(e) =>
                  setSettings({ ...settings, show_product_count: e.target.checked })
                }
                className="w-4 h-4 accent-[#006670] rounded"
              />
              Show Active Product Count on Cards
            </label>
          </div>
        </div>
      </div>

      {/* Selected Brands Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Selected Homepage Brands</h3>
            <p className="text-[11px] text-slate-500">
              Only active brands with at least 1 active published product appear on the public homepage.
            </p>
          </div>
          <button
            onClick={() => {
              setBrandSearch('');
              setPickedBrandIds([]);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Select Catalogue Brands
          </button>
        </div>

        {selectedBrands.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No brands selected yet. Click &ldquo;Select Catalogue Brands&rdquo; to choose from your product catalogue.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-4 w-20">Order</th>
                  <th className="py-2.5 px-4">Brand</th>
                  <th className="py-2.5 px-3 text-center">Active Products</th>
                  <th className="py-2.5 px-3 text-center">Catalogue Status</th>
                  <th className="py-2.5 px-3 text-center">Homepage Visibility</th>
                  <th className="py-2.5 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {selectedBrands.map((item, idx) => {
                  const count = item.product_count ?? 0;
                  const isActiveBrand = item.brand_is_active !== false;
                  const logoUrl = item.logo_url ? getAbsoluteImageUrl(item.logo_url) : '';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-slate-400 w-4">{idx + 1}</span>
                          <div className="flex flex-col">
                            <button
                              disabled={idx === 0 || reordering}
                              onClick={() => moveBrand(idx, 'up')}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={idx === selectedBrands.length - 1 || reordering}
                              onClick={() => moveBrand(idx, 'down')}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                            {logoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={logoUrl}
                                alt={item.brand_name}
                                className="max-w-full max-h-full object-contain"
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-slate-600 truncate">
                                {item.brand_name}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{item.brand_name}</p>
                            <p className="text-[11px] text-slate-400">/{item.brand_slug}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        {count > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                            {count} Active
                          </span>
                        ) : (
                          <span
                            title="Hidden on public homepage until this brand has active published products"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold text-[11px]"
                          >
                            <AlertCircle className="w-3 h-3" />0 Products
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            isActiveBrand
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isActiveBrand ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => toggleBrandVisible(item)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            item.is_visible
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {item.is_visible ? (
                            <>
                              <Eye className="w-3 h-3" /> Visible
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> Hidden
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                          title="Remove from homepage"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Preview using Shared ShopByBrandCard on #FAFAF7 */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Live Section Preview (#FAFAF7 Off-White)</h3>
            <p className="text-[11px] text-slate-500">
              Visibility: <strong>{settings.is_active ? 'Visible' : 'Hidden'}</strong> • Showing{' '}
              {previewBrands.length} eligible brand(s)
            </p>
          </div>
        </div>

        <div className="p-6" style={{ backgroundColor: settings.bg_color || '#FAFAF7' }}>
          <div className="flex items-center gap-2 mb-4">
            <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
            <h4 className="text-xl font-black text-slate-900 tracking-tight">
              {settings.title || 'Shop by Brand'}
            </h4>
          </div>

          {previewBrands.length === 0 ? (
            <div className="p-8 bg-white rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
              No eligible brands (must be selected, visible, active, and have at least 1 active published product).
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
              {previewBrands.slice(0, 6).map((b) => (
                <ShopByBrandCard
                  key={b.id}
                  item={b}
                  showProductCount={settings.show_product_count}
                  disableNavigation
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Searchable Catalogue Brand Selector Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">Select Catalogue Brands</h3>
                <p className="text-xs text-slate-500">
                  Search existing catalogue brands and add them to the homepage Shop by Brand section.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search brands by name..."
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-100">
              {filteredCatalogBrands.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  No matching brands found in catalogue.
                </div>
              ) : (
                filteredCatalogBrands.map((b) => {
                  const alreadySelected = existingBrandIds.has(b.id);
                  const isPicked = pickedBrandIds.includes(b.id);
                  const logoUrl = b.logo_url || b.logo;
                  const prodCount = b.product_count ?? 0;

                  return (
                    <div
                      key={b.id}
                      onClick={() => {
                        if (alreadySelected) return;
                        setPickedBrandIds((prev) =>
                          prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                        );
                      }}
                      className={`py-3 px-3 flex items-center justify-between rounded-lg transition-colors ${
                        alreadySelected
                          ? 'opacity-50 cursor-not-allowed bg-slate-50'
                          : isPicked
                            ? 'bg-teal-50/70 border border-teal-200 cursor-pointer'
                            : 'hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          disabled={alreadySelected}
                          checked={isPicked || alreadySelected}
                          readOnly
                          className="w-4 h-4 accent-[#006670] rounded pointer-events-none"
                        />
                        <div className="w-12 h-10 rounded bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                          {logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={getAbsoluteImageUrl(logoUrl)}
                              alt={b.name}
                              className="max-w-full max-h-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-slate-500 truncate">
                              {b.name}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-xs">{b.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {prodCount} active product{prodCount !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            b.is_active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {b.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {alreadySelected && (
                          <span className="text-[10px] font-bold bg-slate-200 text-slate-600 px-2 py-0.5 rounded">
                            Added
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
              <span className="text-xs text-slate-500 font-medium">
                {pickedBrandIds.length} brand{pickedBrandIds.length !== 1 ? 's' : ''} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 rounded-lg hover:bg-slate-200/60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmAddBrands}
                  disabled={pickedBrandIds.length === 0 || submittingAdd}
                  className="px-5 py-2 text-xs font-bold bg-[#006670] hover:bg-[#004e56] text-white rounded-lg disabled:opacity-50"
                >
                  {submittingAdd ? 'Adding...' : `Add Selected (${pickedBrandIds.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Remove Brand from Shop by Brand"
        message={`Remove "${deleteTarget?.brand_name}" from Homepage Shop by Brand? The brand and all of its products remain intact in the catalogue.`}
        confirmLabel="Remove"
        cancelLabel="Keep Brand"
        variant="danger"
        onConfirm={handleRemoveBrand}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
