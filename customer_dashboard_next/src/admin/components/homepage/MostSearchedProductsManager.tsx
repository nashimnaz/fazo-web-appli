'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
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
  Package,
  RefreshCw,
  Pin,
  Sparkles,
  ExternalLink,
  BarChart3,
  AlertCircle,
} from 'lucide-react';
import { adminService, mostSearchedProductsService } from '../../services/adminService';
import type {
  MostSearchedProductSetting,
  MostSearchedCuratedProductItem,
  MostSearchedAnalyticsResponse,
  MostSearchedPreviewProductItem,
  MostSearchedRuleType,
  MostSearchedSelectionMode,
  Category,
  Brand,
} from '../../types/admin';
import { useAdmin } from '../../contexts/AdminContext';
import { getAbsoluteImageUrl } from '@/lib/api';
import { ShowcaseProductCard } from '@/components/store/ShowcaseProductCard';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';

const DISPLAY_ORDER_OPTIONS = [
  { value: 0, label: '0 — Above Best Sellers' },
  { value: 1, label: '1 — Directly below Trending Products (Default)' },
  { value: 2, label: '2 — Above Recommended' },
  { value: 3, label: '3 — After Recommended Section' },
];

export default function MostSearchedProductsManager() {
  const { showToast } = useAdmin();

  const [settings, setSettings] = useState<MostSearchedProductSetting>({
    id: '',
    title: 'Most Searched Products',
    subtitle: 'Discover the dental products professionals are searching for.',
    is_active: true,
    display_order: 1,
    bg_color: '#FEF9E7',
    show_badge: true,
    badge_text: 'MOST SEARCHED',
    max_products: 12,
    view_all_url: '/most-searched',
    selection_mode: 'automatic',
    activity_window_days: 30,
    min_search_threshold: 1,
    refresh_interval_minutes: 60,
    max_pinned_products: 6,
    weight_impressions: 30,
    weight_clicks: 45,
    weight_visits: 25,
    exclude_out_of_stock: true,
    last_refreshed_at: null,
  });

  const [allRules, setAllRules] = useState<MostSearchedCuratedProductItem[]>([]);
  const [analytics, setAnalytics] = useState<MostSearchedAnalyticsResponse>({
    last_refreshed_at: null,
    activity_window_days: 30,
    total_search_events: 0,
    total_search_queries: 0,
    insufficient_data: true,
    scores: [],
    top_queries: [],
  });
  const [previewProducts, setPreviewProducts] = useState<MostSearchedPreviewProductItem[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [refreshingScores, setRefreshingScores] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Selector Modal state shared across manual / pinned / excluded
  const [pickerRuleType, setPickerRuleType] = useState<MostSearchedRuleType | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MostSearchedCuratedProductItem | null>(null);

  const loadPreviewAndAnalytics = async () => {
    const [previewRes, analyticsRes] = await Promise.all([
      mostSearchedProductsService.getPreview(),
      mostSearchedProductsService.getAnalytics(),
    ]);
    if (previewRes.success && previewRes.data) {
      if (previewRes.data.settings) setSettings(previewRes.data.settings);
      setPreviewProducts(previewRes.data.products || []);
    }
    if (analyticsRes.success && analyticsRes.data) {
      setAnalytics(analyticsRes.data);
    }
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [settingsRes, itemsRes, previewRes, analyticsRes, catsRes, brandsRes, productsRes] =
        await Promise.all([
          mostSearchedProductsService.getSettings(),
          mostSearchedProductsService.getItems(),
          mostSearchedProductsService.getPreview(),
          mostSearchedProductsService.getAnalytics(),
          adminService.getCategories({ page_size: 100 }),
          adminService.getBrands({ page_size: 100 }),
          adminService.getProducts({ page_size: 200 }),
        ]);

      if (settingsRes.success && settingsRes.data) setSettings(settingsRes.data);
      if (itemsRes.success && itemsRes.data) setAllRules(itemsRes.data);
      if (previewRes.success && previewRes.data) {
        setPreviewProducts(previewRes.data.products || []);
      }
      if (analyticsRes.success && analyticsRes.data) {
        setAnalytics(analyticsRes.data);
      }
      if (catsRes.success && catsRes.data) {
        const rawCats: any = catsRes.data;
        setCategories(Array.isArray(rawCats) ? rawCats : rawCats?.results || []);
      }
      if (brandsRes.success && brandsRes.data) {
        const rawBrands: any = brandsRes.data;
        setBrands(Array.isArray(rawBrands) ? rawBrands : rawBrands?.results || []);
      }
      if (productsRes.success && productsRes.data) {
        const rawProds: any = productsRes.data;
        setCatalogProducts(Array.isArray(rawProds) ? rawProds : rawProds?.results || []);
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to load Most Searched Products configuration' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const manualItems = useMemo(
    () => allRules.filter((r) => r.rule_type === 'manual'),
    [allRules]
  );
  const pinnedItems = useMemo(
    () => allRules.filter((r) => r.rule_type === 'pinned'),
    [allRules]
  );
  const excludedItems = useMemo(
    () => allRules.filter((r) => r.rule_type === 'excluded'),
    [allRules]
  );

  const handleSaveSettings = async (overrideSettings?: Partial<MostSearchedProductSetting>) => {
    setSavingSettings(true);
    const payload = overrideSettings ? { ...settings, ...overrideSettings } : settings;
    try {
      const res = await mostSearchedProductsService.updateSettings({
        title: payload.title,
        subtitle: payload.subtitle,
        is_active: payload.is_active,
        display_order: payload.display_order,
        show_badge: payload.show_badge,
        badge_text: payload.badge_text,
        max_products: payload.max_products,
        view_all_url: payload.view_all_url,
        selection_mode: payload.selection_mode,
        activity_window_days: payload.activity_window_days,
        min_search_threshold: payload.min_search_threshold,
        refresh_interval_minutes: payload.refresh_interval_minutes,
        max_pinned_products: payload.max_pinned_products,
        weight_impressions: payload.weight_impressions,
        weight_clicks: payload.weight_clicks,
        weight_visits: payload.weight_visits,
        exclude_out_of_stock: payload.exclude_out_of_stock,
      });
      if (res.success && res.data) {
        setSettings(res.data);
        await loadPreviewAndAnalytics();
        showToast({ variant: 'success', title: 'Most Searched settings saved & published' });
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to save settings' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to save settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRefreshScores = async () => {
    setRefreshingScores(true);
    try {
      const res = await mostSearchedProductsService.refreshRankings();
      if (res.success && res.data) {
        if (res.data.settings) setSettings(res.data.settings);
        setPreviewProducts(res.data.products || []);
        const analyticsRes = await mostSearchedProductsService.getAnalytics();
        if (analyticsRes.success && analyticsRes.data) {
          setAnalytics(analyticsRes.data);
        }
        showToast({
          variant: 'success',
          title: `Search rankings recalculated (${res.data.ranked_count} eligible products scored)`,
        });
      } else {
        showToast({ variant: 'error', title: res.message || 'Refresh failed' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to recalculate search rankings' });
    } finally {
      setRefreshingScores(false);
    }
  };

  const moveRuleItem = async (
    list: MostSearchedCuratedProductItem[],
    index: number,
    direction: 'up' | 'down'
  ) => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === list.length - 1)
    ) {
      return;
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const payload = reordered.map((item, idx) => ({ id: item.id, sort_order: idx + 1 }));
    setReordering(true);
    try {
      await mostSearchedProductsService.reorderItems(payload);
      const itemsRes = await mostSearchedProductsService.getItems();
      if (itemsRes.success && itemsRes.data) setAllRules(itemsRes.data);
      await loadPreviewAndAnalytics();
      showToast({ variant: 'success', title: 'Order updated' });
    } catch {
      showToast({ variant: 'error', title: 'Failed to reorder items' });
    } finally {
      setReordering(false);
    }
  };

  const toggleRuleActive = async (item: MostSearchedCuratedProductItem) => {
    try {
      const res = await mostSearchedProductsService.updateItem(item.id, { is_active: !item.is_active });
      if (res.success) {
        setAllRules((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, is_active: !r.is_active } : r))
        );
        await loadPreviewAndAnalytics();
        showToast({
          variant: 'success',
          title: item.is_active ? 'Product hidden from rule' : 'Product enabled',
        });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to update status' });
    }
  };

  const handleDeleteRuleItem = async () => {
    if (!deleteTarget) return;
    try {
      await mostSearchedProductsService.deleteItem(deleteTarget.id);
      setAllRules((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      await loadPreviewAndAnalytics();
      showToast({
        variant: 'success',
        title: `Removed "${deleteTarget.product_name}" from rule (catalogue untouched)`,
      });
    } catch {
      showToast({ variant: 'error', title: 'Failed to remove item' });
    } finally {
      setDeleteTarget(null);
    }
  };

  const openPickerModal = (ruleType: MostSearchedRuleType) => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedBrand('');
    setSelectedProductIds([]);
    setPickerRuleType(ruleType);
  };

  const existingIdsForPicker = useMemo(() => {
    if (!pickerRuleType) return new Set<string>();
    return new Set(allRules.filter((r) => r.rule_type === pickerRuleType).map((r) => r.product));
  }, [allRules, pickerRuleType]);

  const filteredCatalog = useMemo(() => {
    return catalogProducts.filter((p) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const match =
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.brand_name?.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (selectedCategory && String(p.category || p.category_id || '') !== String(selectedCategory)) {
        return false;
      }
      if (selectedBrand && p.brand_name?.toLowerCase() !== selectedBrand.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [catalogProducts, searchQuery, selectedCategory, selectedBrand]);

  const handleConfirmPickerAdd = async () => {
    if (!pickerRuleType || selectedProductIds.length === 0) return;
    setIsSubmittingAdd(true);
    try {
      const res = await mostSearchedProductsService.bulkAddItems(selectedProductIds, pickerRuleType);
      if (res.success) {
        showToast({ variant: 'success', title: `Updated Most Searched ${pickerRuleType} list` });
        setPickerRuleType(null);
        const itemsRes = await mostSearchedProductsService.getItems();
        if (itemsRes.success && itemsRes.data) setAllRules(itemsRes.data);
        await loadPreviewAndAnalytics();
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to add selected products' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to add selected products' });
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const weightSum =
    Number(settings.weight_impressions || 0) +
    Number(settings.weight_clicks || 0) +
    Number(settings.weight_visits || 0);

  const renderCuratedRuleTable = (
    list: MostSearchedCuratedProductItem[],
    ruleType: MostSearchedRuleType,
    heading: string,
    emptyText: string,
    allowReorder: boolean = true
  ) => (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{heading}</h3>
          <p className="text-[11px] text-slate-500">
            {list.length} product{list.length !== 1 ? 's' : ''} configured
          </p>
        </div>
        <button
          onClick={() => openPickerModal(ruleType)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Products
        </button>
      </div>

      {list.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold uppercase text-slate-500">
                {allowReorder && <th className="py-2.5 px-4 w-20">Order</th>}
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-3">Price</th>
                <th className="py-2.5 px-3">Stock</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {list.map((item, idx) => {
                const effPrice = item.pricing?.effective_price || item.pricing?.selling_price || 0;
                const stockStatus = item.inventory?.stock_status || 'in_stock';
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    {allowReorder && (
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-slate-400 w-4">{idx + 1}</span>
                          <div className="flex flex-col">
                            <button
                              disabled={idx === 0 || reordering}
                              onClick={() => moveRuleItem(list, idx, 'up')}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={idx === list.length - 1 || reordering}
                              onClick={() => moveRuleItem(list, idx, 'down')}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>
                    )}
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
                          {item.product_image ? (
                            <img
                              src={getAbsoluteImageUrl(item.product_image)}
                              alt={item.product_name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 line-clamp-1">{item.product_name}</p>
                          <p className="text-[11px] text-slate-400">
                            SKU: {item.product_sku || 'N/A'} {item.brand_name ? `• ${item.brand_name}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      ₹{Number(effPrice).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          stockStatus === 'out_of_stock'
                            ? 'bg-red-50 text-red-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {stockStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        onClick={() => toggleRuleActive(item)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          item.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.is_active ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {item.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        title="Remove from list"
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
  );

  if (loading) return <LoadingOverlay message="Loading Most Searched Products manager..." />;

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <Search className="w-5 h-5 text-[#006670]" />
            <h2 className="text-lg font-bold text-slate-900">Most Searched Products Management</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Configure search-driven product rankings, manual selections, or hybrid rules directly below Trending Products.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {settings.selection_mode !== 'manual' && (
            <button
              onClick={handleRefreshScores}
              disabled={refreshingScores}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#006670] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingScores ? 'animate-spin' : ''}`} />
              {refreshingScores ? 'Recalculating...' : 'Refresh Rankings'}
            </button>
          )}
          <a
            href={settings.view_all_url || '/most-searched'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Public Page
          </a>
          <button
            onClick={() => handleSaveSettings()}
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving...' : 'Save & Publish Changes'}
          </button>
        </div>
      </div>

      {/* Section A: Section Settings */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#006670]" />
            <h3 className="text-sm font-bold text-slate-900">Section Settings & Visibility</h3>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.is_active}
              onChange={(e) => setSettings({ ...settings, is_active: e.target.checked })}
              className="w-4 h-4 accent-[#006670] rounded"
            />
            <span className="text-xs font-bold text-slate-700">
              Section {settings.is_active ? 'Visible on Homepage' : 'Hidden on Homepage'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Section Title</label>
            <input
              type="text"
              value={settings.title}
              onChange={(e) => setSettings({ ...settings, title: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Section Subtitle</label>
            <input
              type="text"
              value={settings.subtitle}
              onChange={(e) => setSettings({ ...settings, subtitle: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Display Order on Homepage</label>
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

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Max Products on Homepage</label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.max_products}
              onChange={(e) => setSettings({ ...settings, max_products: Number(e.target.value) || 12 })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">View All Destination</label>
            <input
              type="text"
              value={settings.view_all_url}
              onChange={(e) => setSettings({ ...settings, view_all_url: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Most Searched Badge</label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 shrink-0">
                <input
                  type="checkbox"
                  checked={settings.show_badge}
                  onChange={(e) => setSettings({ ...settings, show_badge: e.target.checked })}
                  className="w-4 h-4 accent-[#006670] rounded"
                />
                Show
              </label>
              <input
                type="text"
                value={settings.badge_text}
                disabled={!settings.show_badge}
                onChange={(e) => setSettings({ ...settings, badge_text: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-end pb-1">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
              <span
                className="w-4 h-4 rounded-full border border-slate-300 shrink-0"
                style={{ backgroundColor: settings.bg_color || '#FEF9E7' }}
              />
              <span>
                Background colour automatically matches <strong>Trending Products</strong> ({settings.bg_color || '#FEF9E7'})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section B: Selection Mode Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Product Selection Mode</h3>
            <p className="text-[11px] text-slate-500">
              Choose Automatic search ranking, fully Manual curation, or Hybrid pinned/excluded overrides.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(['automatic', 'manual', 'hybrid'] as MostSearchedSelectionMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSettings({ ...settings, selection_mode: mode })}
                className={`px-3.5 py-1.5 rounded-md text-xs font-bold capitalize transition-colors cursor-pointer ${
                  settings.selection_mode === mode
                    ? 'bg-[#006670] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Automatic / Hybrid Algorithm Parameters */}
        {settings.selection_mode !== 'manual' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Search Activity Period (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={settings.activity_window_days}
                  onChange={(e) =>
                    setSettings({ ...settings, activity_window_days: Number(e.target.value) || 30 })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Minimum Search Threshold
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={settings.min_search_threshold}
                  onChange={(e) =>
                    setSettings({ ...settings, min_search_threshold: Number(e.target.value) || 1 })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Refresh Frequency (Minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={10080}
                  value={settings.refresh_interval_minutes}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      refresh_interval_minutes: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              {settings.selection_mode === 'hybrid' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Max Pinned Products
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={settings.max_pinned_products}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        max_pinned_products: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/70 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Configurable Search Ranking Weights
                </span>
                <span className="text-[11px] font-bold text-[#006670] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                  Weight Sum: {weightSum} (normalized automatically)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Search Result Appearances (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.weight_impressions}
                    onChange={(e) =>
                      setSettings({ ...settings, weight_impressions: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Clicks From Search Results (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.weight_clicks}
                    onChange={(e) =>
                      setSettings({ ...settings, weight_clicks: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Post-Search Visits / Selections (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.weight_visits}
                    onChange={(e) =>
                      setSettings({ ...settings, weight_visits: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.exclude_out_of_stock}
                    onChange={(e) =>
                      setSettings({ ...settings, exclude_out_of_stock: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#006670] rounded"
                  />
                  Exclude Out-of-Stock Products from Automatic Rankings
                </label>
                {settings.last_refreshed_at && (
                  <span className="text-[11px] text-slate-500">
                    Last updated: {new Date(settings.last_refreshed_at).toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mode-Specific Curation Tables */}
      {settings.selection_mode === 'manual' &&
        renderCuratedRuleTable(
          manualItems,
          'manual',
          'Manual Selected Products',
          'No manual products selected yet. Click "Add Products" to curate items for Most Searched Products.'
        )}

      {settings.selection_mode === 'hybrid' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div>
            {renderCuratedRuleTable(
              pinnedItems,
              'pinned',
              `Pinned Priority Products (Max ${settings.max_pinned_products})`,
              'No pinned products yet. Pinned items appear first; remaining slots fill from search rankings.'
            )}
          </div>
          <div>
            {renderCuratedRuleTable(
              excludedItems,
              'excluded',
              'Excluded Products',
              'No excluded products. Excluded items are hidden from Automatic and Hybrid results.',
              false
            )}
          </div>
        </div>
      )}

      {/* Search Analytics View */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#006670]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Search Analytics</h3>
              <p className="text-[11px] text-slate-500">
                Genuine customer search frequency and search-result clicks over the last {analytics.activity_window_days} days.
                {analytics.last_refreshed_at && (
                  <> • Last updated {new Date(analytics.last_refreshed_at).toLocaleString('en-IN')}</>
                )}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-slate-600">
            {analytics.total_search_queries} tracked search{analytics.total_search_queries !== 1 ? 'es' : ''} •{' '}
            {analytics.scores.length} ranked product{analytics.scores.length !== 1 ? 's' : ''}
          </span>
        </div>

        {analytics.top_queries.length > 0 && (
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-500 mr-1">Top Search Terms:</span>
            {analytics.top_queries.map((tq) => (
              <span
                key={tq.query}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <span>{tq.query}</span>
                <span className="text-[10px] font-bold text-[#006670] bg-teal-50 px-1.5 rounded-full">
                  {tq.search_count}
                </span>
              </span>
            ))}
          </div>
        )}

        {analytics.insufficient_data || analytics.scores.length === 0 ? (
          <div className="p-8 text-center">
            <AlertCircle className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-700">Insufficient search data</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-md mx-auto">
              No genuine customer search activity meets the current threshold in the last {analytics.activity_window_days} days yet. Search metrics populate automatically as customers search and click products.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Rank</th>
                  <th className="py-2.5 px-4">Product Name</th>
                  <th className="py-2.5 px-3 text-right">Search Frequency</th>
                  <th className="py-2.5 px-3 text-right">Clicks From Search</th>
                  <th className="py-2.5 px-3 text-right">CTR</th>
                  <th className="py-2.5 px-3 text-right">Post-Search Visits</th>
                  <th className="py-2.5 px-3 text-right">Unique Queries</th>
                  <th className="py-2.5 px-4 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {analytics.scores.slice(0, 25).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-extrabold text-[#006670]">#{s.rank}</td>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-800">{s.product_name}</p>
                      <p className="text-[10px] text-slate-400">{s.product_sku}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">{s.impression_count}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{s.search_click_count}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{s.click_through_rate}%</td>
                    <td className="py-2.5 px-3 text-right">{s.search_visit_count}</td>
                    <td className="py-2.5 px-3 text-right">{s.distinct_query_count}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                      {Number(s.score).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Preview Using Shared ShowcaseProductCard */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Live Section Preview (Shared Product Card)</h3>
            <p className="text-[11px] text-slate-500">
              Mode: <strong className="uppercase">{settings.selection_mode}</strong> • Visibility:{' '}
              <strong>{settings.is_active ? 'Visible' : 'Hidden on Storefront'}</strong> • Badge:{' '}
              <strong>{settings.show_badge ? settings.badge_text || 'MOST SEARCHED' : 'Hidden'}</strong>
            </p>
          </div>
          <span className="text-[11px] font-bold text-slate-600">
            Showing {previewProducts.length} resolved item(s)
          </span>
        </div>

        <div className="p-6 transition-colors" style={{ backgroundColor: settings.bg_color || '#FEF9E7' }}>
          <div className="mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
              <h4 className="text-xl font-black text-slate-900 tracking-tight">
                {settings.title || 'Most Searched Products'}
              </h4>
            </div>
            {settings.subtitle && (
              <p className="text-xs text-slate-500 font-medium mt-0.5 pl-4.5">{settings.subtitle}</p>
            )}
          </div>

          {previewProducts.length === 0 ? (
            <div className="p-8 bg-white/80 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
              No products resolved for the current mode yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {previewProducts.slice(0, 6).map((prod, idx) => (
                <div key={`${prod.id}-${idx}`} className="flex flex-col gap-1.5">
                  <ShowcaseProductCard
                    product={prod}
                    showBadge={settings.show_badge}
                    defaultBadgeText={settings.badge_text || 'MOST SEARCHED'}
                    disableNavigation
                  />
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-500">
                    {prod.source === 'pinned' && (
                      <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                        <Pin className="w-2.5 h-2.5" /> Pinned
                      </span>
                    )}
                    {prod.source === 'manual' && (
                      <span className="inline-flex items-center gap-0.5 text-[#006670] bg-teal-50 px-1.5 py-0.5 rounded">
                        <Sparkles className="w-2.5 h-2.5" /> Manual
                      </span>
                    )}
                    {prod.source === 'automatic' && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                        #{prod.search_rank || idx + 1} Search Auto
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Product Selector Modal */}
      {pickerRuleType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900 capitalize">
                  Add Products —{' '}
                  {pickerRuleType === 'pinned'
                    ? 'Pin to Top (Hybrid)'
                    : pickerRuleType === 'excluded'
                      ? 'Exclude from Most Searched'
                      : 'Manual Selection'}
                </h3>
                <p className="text-xs text-slate-500">
                  Search catalogue products by name, SKU, category, or brand.
                </p>
              </div>
              <button
                onClick={() => setPickerRuleType(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by name, SKU, brand..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-100">
              {filteredCatalog.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">No matching products found.</div>
              ) : (
                filteredCatalog.map((p) => {
                  const alreadyInRule = existingIdsForPicker.has(p.id);
                  const isSelected = selectedProductIds.includes(p.id);
                  const img = p.primary_image || (p.images && p.images[0]?.image) || p.image;
                  const price = p.pricing?.effective_price || p.pricing?.selling_price || p.price || 0;
                  const pubStatus = p.status || 'active';

                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (alreadyInRule) return;
                        setSelectedProductIds((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        );
                      }}
                      className={`py-3 px-3 flex items-center justify-between rounded-lg transition-colors ${
                        alreadyInRule
                          ? 'opacity-50 cursor-not-allowed bg-slate-50'
                          : isSelected
                            ? 'bg-teal-50/70 border border-teal-200 cursor-pointer'
                            : 'hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          disabled={alreadyInRule}
                          checked={isSelected || alreadyInRule}
                          readOnly
                          className="w-4 h-4 accent-[#006670] rounded pointer-events-none"
                        />
                        <div className="w-10 h-10 rounded bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
                          {img ? (
                            <img
                              src={getAbsoluteImageUrl(img)}
                              alt={p.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-xs line-clamp-1">{p.name}</p>
                          <p className="text-[11px] text-slate-400">
                            SKU: {p.sku || 'N/A'} {p.brand_name ? `• ${p.brand_name}` : ''}{' '}
                            {p.category_name ? `• ${p.category_name}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900 text-xs block">
                          ₹{Number(price).toLocaleString('en-IN')}
                        </span>
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            pubStatus === 'active' ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {pubStatus}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
              <span className="text-xs text-slate-500 font-medium">
                {selectedProductIds.length} product{selectedProductIds.length !== 1 ? 's' : ''} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPickerRuleType(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 rounded-lg hover:bg-slate-200/60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmPickerAdd}
                  disabled={selectedProductIds.length === 0 || isSubmittingAdd}
                  className="px-5 py-2 text-xs font-bold bg-[#006670] hover:bg-[#004e56] text-white rounded-lg disabled:opacity-50"
                >
                  {isSubmittingAdd ? 'Saving...' : `Add Selected (${selectedProductIds.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Remove Product from Most Searched Rule"
        message={`Remove "${deleteTarget?.product_name}" from Most Searched Products? The product will remain intact in the main catalogue.`}
        confirmLabel="Remove"
        cancelLabel="Keep"
        variant="danger"
        onConfirm={handleDeleteRuleItem}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
