'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import {
  Sparkles,
  Search,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Save,
  Check,
  X,
  Sliders,
  Palette,
  Package,
  Layers,
  ExternalLink,
  RefreshCw,
  Star,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { adminService, newArrivalsService } from '../../services/adminService';
import type { NewArrivalSetting, NewArrivalProductItem, Category, Brand } from '../../types/admin';
import { useAdmin } from '../../contexts/AdminContext';
import { getAbsoluteImageUrl } from '@/lib/api';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';
import EmptyState from '../EmptyState';

const BG_PRESETS = [
  { label: 'Warm Light Yellow (Default)', value: '#FEF9E7' },
  { label: 'Soft Cream Yellow', value: '#FFFBEB' },
  { label: 'Subtle Light Teal', value: '#F4FBF9' },
  { label: 'Soft Mint', value: '#F0FDF4' },
  { label: 'Clean Slate Light', value: '#F8FAFC' },
  { label: 'Crisp Pure White', value: '#FFFFFF' },
  { label: 'Ice Cyan', value: '#ECFEFF' },
];

export default function NewArrivalsManager() {
  const { showToast } = useAdmin();

  // Settings State
  const [settings, setSettings] = useState<NewArrivalSetting>({
    id: '',
    title: 'New Arrivals',
    subtitle: 'Explore the latest additions to our dental catalogue.',
    is_active: true,
    bg_color: '#FEF9E7',
    show_badge: true,
    badge_text: 'NEW ARRIVAL',
    max_products: 12,
    view_all_url: '/new-arrivals',
  });

  // Products State
  const [items, setItems] = useState<NewArrivalProductItem[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  // UI States
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NewArrivalProductItem | null>(null);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(true);

  // Search & Filter in Add Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const [settingsRes, itemsRes, catsRes, brandsRes, productsRes] = await Promise.all([
        newArrivalsService.getSettings(),
        newArrivalsService.getProducts(),
        adminService.getCategories({ page_size: 100 }),
        adminService.getBrands({ page_size: 100 }),
        adminService.getProducts({ page_size: 200, status: 'active' }),
      ]);

      if (settingsRes.success && settingsRes.data) {
        setSettings(settingsRes.data);
      }
      if (itemsRes.success && itemsRes.data) {
        setItems(itemsRes.data);
      }
      if (catsRes.success && catsRes.data) {
        setCategories(catsRes.data);
      }
      if (brandsRes.success && brandsRes.data) {
        setBrands(brandsRes.data);
      }
      if (productsRes.success && productsRes.data) {
        setCatalogProducts(productsRes.data as any[]);
      }
    } catch (err: any) {
      showToast({ variant: 'error', title: 'Failed to load New Arrivals configuration' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Save section settings
  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await newArrivalsService.updateSettings(settings);
      if (res.success && res.data) {
        setSettings(res.data);
        showToast({ variant: 'success', title: 'New Arrivals settings saved successfully' });
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to save settings' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to save settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  // Move product up/down
  const moveItem = async (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === items.length - 1)
    ) {
      return;
    }

    const newItems = [...items];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;

    // Recalculate sort_order
    const reorderedList = newItems.map((item, idx) => ({
      ...item,
      sort_order: idx + 1,
    }));
    setItems(reorderedList);

    setReordering(true);
    try {
      const payload = reorderedList.map((item) => ({
        id: item.id,
        sort_order: item.sort_order,
      }));
      await newArrivalsService.reorderProducts(payload);
      showToast({ variant: 'success', title: 'Product display order updated' });
    } catch {
      showToast({ variant: 'error', title: 'Failed to save new order' });
      loadData();
    } finally {
      setReordering(false);
    }
  };

  // Toggle single product visibility
  const toggleItemActive = async (item: NewArrivalProductItem) => {
    try {
      const updatedStatus = !item.is_active;
      const res = await newArrivalsService.updateProduct(item.id, { is_active: updatedStatus });
      if (res.success) {
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, is_active: updatedStatus } : i))
        );
        showToast({
          variant: 'success',
          title: updatedStatus ? 'Product activated in New Arrivals' : 'Product hidden from New Arrivals',
        });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to toggle status' });
    }
  };

  // Delete / Remove product from New Arrivals
  const handleRemoveProduct = async () => {
    if (!deleteTarget) return;
    try {
      const res = await newArrivalsService.deleteProduct(deleteTarget.id);
      if (res.success) {
        setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
        showToast({
          variant: 'success',
          title: 'Product removed from New Arrivals (Catalog item preserved)',
        });
        setDeleteTarget(null);
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to remove product' });
    }
  };

  // Filter catalog products for modal
  const existingProductIds = useMemo(() => {
    return new Set(items.map((i) => i.product || i.product_id));
  }, [items]);

  const filteredCatalogProducts = useMemo(() => {
    return catalogProducts.filter((p) => {
      const matchQuery =
        !searchQuery ||
        p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.brand_name?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchCat =
        !selectedCategory ||
        p.category === selectedCategory ||
        p.category_name === selectedCategory ||
        p.category_slug === selectedCategory;

      const matchBrand =
        !selectedBrand ||
        p.brand === selectedBrand ||
        p.brand_name === selectedBrand;

      return matchQuery && matchCat && matchBrand;
    });
  }, [catalogProducts, searchQuery, selectedCategory, selectedBrand]);

  // Handle multi-select toggle
  const toggleSelectProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  // Add selected products to New Arrivals
  const handleAddSelectedProducts = async () => {
    if (selectedProductIds.length === 0) return;
    setIsSubmittingAdd(true);
    try {
      const res = await newArrivalsService.bulkAddProducts(selectedProductIds);
      if (res.success) {
        showToast({
          variant: 'success',
          title: `Added ${selectedProductIds.length} product(s) to New Arrivals`,
        });
        setSelectedProductIds([]);
        setShowAddModal(false);
        loadData();
      } else {
        showToast({ variant: 'error', title: res.message || 'Failed to add products' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to add products' });
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  if (loading) return <LoadingOverlay message="Loading New Arrivals..." />;

  return (
    <div className="space-y-6">
      {/* Top Banner / Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/60 flex items-center justify-center text-[#006670]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">New Arrivals Homepage Management</h3>
                <span
                  className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${settings.is_active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                >
                  {settings.is_active ? 'Live on Homepage' : 'Hidden from Homepage'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage the curated product carousel and section appearance inspired by top dental retail benchmarks.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              {showSettingsDrawer ? 'Hide Settings' : 'Section Settings'}
            </button>
            <button
              onClick={() => {
                setSelectedProductIds([]);
                setShowAddModal(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Products
            </button>
          </div>
        </div>
      </div>

      {/* Section Appearance Settings Form */}
      {showSettingsDrawer && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs transition-all">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#006670]" />
              <h4 className="text-sm font-bold text-slate-800">Section Appearance & Behavior Settings</h4>
            </div>
            <button
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#006670] text-white rounded-lg text-xs font-semibold hover:bg-[#004e56] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Heading */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section Heading
              </label>
              <input
                type="text"
                value={settings.title}
                onChange={(e) => setSettings({ ...settings, title: e.target.value })}
                placeholder="e.g. New Arrivals"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
            </div>

            {/* Subtitle */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section Subtitle
              </label>
              <input
                type="text"
                value={settings.subtitle}
                onChange={(e) => setSettings({ ...settings, subtitle: e.target.value })}
                placeholder="e.g. Explore the latest additions..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
            </div>

            {/* Max Products */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Max Visible Products
              </label>
              <input
                type="number"
                min="2"
                max="30"
                value={settings.max_products}
                onChange={(e) => setSettings({ ...settings, max_products: parseInt(e.target.value, 10) || 12 })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
            </div>

            {/* Badge Text */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Card Badge Label
              </label>
              <input
                type="text"
                value={settings.badge_text}
                onChange={(e) => setSettings({ ...settings, badge_text: e.target.value })}
                placeholder="e.g. NEW ARRIVAL"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
            </div>

            {/* Background Color */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section Background Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.bg_color || '#FEF9E7'}
                  onChange={(e) => setSettings({ ...settings, bg_color: e.target.value })}
                  className="w-8 h-8 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <select
                  value={settings.bg_color}
                  onChange={(e) => setSettings({ ...settings, bg_color: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                >
                  {BG_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label} ({p.value})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* View All URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                View All Link URL
              </label>
              <input
                type="text"
                value={settings.view_all_url}
                onChange={(e) => setSettings({ ...settings, view_all_url: e.target.value })}
                placeholder="/new-arrivals"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
            </div>

            {/* Toggles */}
            <div className="flex items-center gap-6 pt-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.is_active}
                  onChange={(e) => setSettings({ ...settings, is_active: e.target.checked })}
                  className="w-4 h-4 text-[#006670] rounded focus:ring-[#006670]"
                />
                <span className="text-xs font-semibold text-slate-800">Show Section on Homepage</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.show_badge}
                  onChange={(e) => setSettings({ ...settings, show_badge: e.target.checked })}
                  className="w-4 h-4 text-[#006670] rounded focus:ring-[#006670]"
                />
                <span className="text-xs font-semibold text-slate-800">Display NEW ARRIVAL Badge</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Selected Products Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Configured New Arrival Products ({items.length})
            </h4>
            <p className="text-xs text-slate-500">
              Products will appear in the carousel on the homepage in this exact order.
            </p>
          </div>
          <button
            onClick={() => {
              setSelectedProductIds([]);
              setShowAddModal(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#006670] border border-[#006670]/40 rounded-lg hover:bg-teal-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Select from Catalog
          </button>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-10 h-10 text-slate-300" />}
            title="No Products Selected Yet"
            description="Click 'Add Products' to search and pick products from your dental catalogue to feature in New Arrivals."
            action={
              <button
                onClick={() => setShowAddModal(true)}
                className="mt-4 px-4 py-2 bg-[#006670] text-white rounded-lg text-xs font-bold"
              >
                Add Products Now
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50">
                  <th className="py-2.5 px-3 w-14 text-center">Order</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Brand & Category</th>
                  <th className="py-2.5 px-3">Price & MRP</th>
                  <th className="py-2.5 px-3 text-center">Rating</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {items.map((item, idx) => {
                  const imageSrc = item.product_image
                    ? getAbsoluteImageUrl(item.product_image)
                    : null;
                  const price = item.pricing?.effective_price || item.pricing?.selling_price || 0;
                  const mrp = item.pricing?.mrp || 0;
                  const discount = item.pricing?.discount_percentage || (mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : null);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Order and Reorder Buttons */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className="font-bold text-slate-500 w-5 text-center">
                            {idx + 1}
                          </span>
                          <div className="flex flex-col">
                            <button
                              onClick={() => moveItem(idx, 'up')}
                              disabled={idx === 0 || reordering}
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move Up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => moveItem(idx, 'down')}
                              disabled={idx === items.length - 1 || reordering}
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                              title="Move Down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Product Info */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1 relative">
                            {imageSrc ? (
                              <img
                                src={imageSrc}
                                alt={item.product_name}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-300" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 line-clamp-1" title={item.product_name}>
                              {item.product_name}
                            </p>
                            <p className="text-[11px] text-slate-400">SKU: {item.product_sku || 'N/A'}</p>
                          </div>
                        </div>
                      </td>

                      {/* Brand & Category */}
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-700 rounded-md mr-1.5">
                          {item.brand_name || 'Brand'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {item.category_name || 'General'}
                        </span>
                      </td>

                      {/* Pricing */}
                      <td className="py-3 px-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-bold text-slate-900">
                            ₹{Number(price).toLocaleString('en-IN')}
                          </span>
                          {mrp > price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              ₹{Number(mrp).toLocaleString('en-IN')}
                            </span>
                          )}
                          {discount && discount > 0 && (
                            <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1 rounded">
                              {discount}% OFF
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Rating */}
                      <td className="py-3 px-3 text-center">
                        {item.average_rating ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            <Star className="w-3 h-3 fill-emerald-600 stroke-none" />
                            {item.average_rating} ({item.total_reviews || 0})
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      {/* Active Status Toggle */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => toggleItemActive(item)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${item.is_active
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                        >
                          {item.is_active ? (
                            <>
                              <Eye className="w-3 h-3" /> Active
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> Hidden
                            </>
                          )}
                        </button>
                      </td>

                      {/* Remove Action */}
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove from New Arrivals"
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

      {/* Add Products Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Select Products for New Arrivals
                </h3>
                <p className="text-xs text-slate-500">
                  Search catalog products and add them directly to the New Arrivals section.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="p-4 border-b border-slate-100 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by title, SKU, brand..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                />
              </div>

              {/* Category Filter */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {/* Brand Filter */}
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Catalog Products List */}
            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-100">
              {filteredCatalogProducts.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  No catalog products found matching your search.
                </div>
              ) : (
                filteredCatalogProducts.map((p) => {
                  const isAlreadyAdded = existingProductIds.has(p.id);
                  const isSelected = selectedProductIds.includes(p.id);
                  const img = p.primary_image || (p.images && p.images[0]?.image) || p.image;
                  const price = p.pricing?.selling_price || p.price || 0;

                  return (
                    <div
                      key={p.id}
                      onClick={() => !isAlreadyAdded && toggleSelectProduct(p.id)}
                      className={`py-3 px-3 flex items-center justify-between rounded-lg transition-colors ${isAlreadyAdded
                          ? 'opacity-50 cursor-not-allowed bg-slate-50'
                          : isSelected
                            ? 'bg-teal-50/70 border border-teal-200 cursor-pointer'
                            : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          disabled={isAlreadyAdded}
                          checked={isSelected || isAlreadyAdded}
                          onChange={() => !isAlreadyAdded && toggleSelectProduct(p.id)}
                          className="w-4 h-4 text-[#006670] rounded focus:ring-[#006670] pointer-events-none"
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
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>SKU: {p.sku || 'N/A'}</span>
                            {p.brand_name && <span>• {p.brand_name}</span>}
                            {p.category_name && <span>• {p.category_name}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-right">
                        <div>
                          <span className="font-bold text-slate-900 text-xs block">
                            ₹{Number(price).toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-semibold">
                            {p.status || 'Active'}
                          </span>
                        </div>
                        {isAlreadyAdded && (
                          <span className="text-[10px] font-bold bg-slate-200 text-slate-600 px-2 py-0.5 rounded">
                            Already In Section
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
              <span className="text-xs text-slate-500 font-medium">
                {selectedProductIds.length} product{selectedProductIds.length !== 1 ? 's' : ''} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddSelectedProducts}
                  disabled={selectedProductIds.length === 0 || isSubmittingAdd}
                  className="px-5 py-2 text-xs font-bold bg-[#006670] hover:bg-[#004e56] text-white rounded-lg disabled:opacity-50 transition-colors"
                >
                  {isSubmittingAdd ? 'Adding...' : `Add Selected (${selectedProductIds.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Dialog */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Remove Product from New Arrivals"
        message={`Are you sure you want to remove "${deleteTarget?.product_name}" from New Arrivals? Note: The product will remain intact in the main catalogue.`}
        confirmLabel="Remove"
        cancelLabel="Keep Product"
        variant="danger"
        onConfirm={handleRemoveProduct}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
