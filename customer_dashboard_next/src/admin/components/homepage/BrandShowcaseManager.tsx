import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Eye, EyeOff, X, Save, Award, ChevronUp, ChevronDown } from 'lucide-react';
import { homepageService, adminService } from '../../services/adminService';
import { useAdmin } from '../../contexts/AdminContext';
import type { HomepageBrand } from '../../types/admin';
import { BrandLogoGraphic } from '@/components/store/BrandLogoGraphic';
import ImageUploader from '../ImageUploader';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';
import EmptyState from '../EmptyState';

const BrandShowcaseManager: React.FC = () => {
  const { showToast } = useAdmin();
  const [items, setItems] = useState<HomepageBrand[]>([]);
  const [dropdown, setDropdown] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [importingAll, setImportingAll] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<HomepageBrand | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HomepageBrand | null>(null);
  const [form, setForm] = useState<{
    brand: string;
    is_visible: boolean;
    logoFile: File | null;
    clearLogo: boolean;
    currentLogoUrl: string | null;
  }>({
    brand: '',
    is_visible: true,
    logoFile: null,
    clearLogo: false,
    currentLogoUrl: null,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [bRes, ddRes] = await Promise.all([
        homepageService.getHomepageBrands(),
        adminService.getBrandsDropdown(),
      ]);
      if (bRes.success && bRes.data) setItems(bRes.data);
      if (ddRes.success && ddRes.data) setDropdown(ddRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!form.logoFile) {
      setLogoPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(form.logoFile);
    setLogoPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [form.logoFile]);

  const openCreate = () => {
    setEditItem(null);
    setForm({
      brand: '',
      is_visible: true,
      logoFile: null,
      clearLogo: false,
      currentLogoUrl: null,
    });
    setShowForm(true);
  };

  const openEdit = (item: HomepageBrand) => {
    setEditItem(item);
    setForm({
      brand: item.brand,
      is_visible: item.is_visible,
      logoFile: null,
      clearLogo: false,
      currentLogoUrl: item.logo_url || null,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.brand) {
      showToast({ variant: 'error', title: 'Please select a brand' });
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('brand', form.brand);
      fd.append('is_visible', String(form.is_visible));
      if (!editItem) {
        fd.append('sort_order', String(items.length + 1));
      }
      if (form.logoFile) {
        fd.append('logo_override', form.logoFile);
      } else if (form.clearLogo) {
        fd.append('logo_override', '__clear__');
      }

      const res = editItem
        ? await homepageService.updateHomepageBrand(editItem.id, fd)
        : await homepageService.createHomepageBrand(fd);

      if (res.success) {
        showToast({ variant: 'success', title: editItem ? 'Brand logo updated' : 'Brand logo added' });
        setShowForm(false);
        load();
      } else {
        showToast({ variant: 'error', title: res.message || 'Save failed' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await homepageService.deleteHomepageBrand(deleteTarget.id);
    showToast({ variant: 'success', title: 'Removed from homepage' });
    setDeleteTarget(null);
    load();
  };

  const toggleVisible = async (item: HomepageBrand) => {
    const fd = new FormData();
    fd.append('is_visible', String(!item.is_visible));
    await homepageService.updateHomepageBrand(item.id, fd);
    load();
  };

  const moveItem = async (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === items.length - 1)) {
      return;
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const payload = reordered.map((it, idx) => ({ id: it.id, sort_order: idx + 1 }));

    setReordering(true);
    try {
      await homepageService.reorderHomepageBrands(payload);
      setItems(reordered);
      showToast({ variant: 'success', title: 'Brand logo order updated' });
    } catch {
      showToast({ variant: 'error', title: 'Failed to reorder brand logos' });
    } finally {
      setReordering(false);
    }
  };

  const handleImportAllBrands = async () => {
    const missing = dropdown.filter((d) => !items.some((it) => it.brand === d.id));
    if (missing.length === 0) return;
    setImportingAll(true);
    try {
      let nextOrder = items.length;
      for (const b of missing) {
        nextOrder += 1;
        const fd = new FormData();
        fd.append('brand', b.id);
        fd.append('is_visible', 'true');
        fd.append('sort_order', String(nextOrder));
        await homepageService.createHomepageBrand(fd);
      }
      showToast({ variant: 'success', title: `Added ${missing.length} catalog brand logo(s)` });
      load();
    } catch {
      showToast({ variant: 'error', title: 'Failed to import catalog brands' });
    } finally {
      setImportingAll(false);
    }
  };

  if (loading) return <LoadingOverlay message="Loading brand logos…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Top Brands Logo Tiles</p>
          <p className="text-xs text-slate-500">
            {items.length} logo{items.length !== 1 ? 's' : ''} configured — cards show only logos on the homepage (no text names).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dropdown.some((d) => !items.some((it) => it.brand === d.id)) && (
            <button
              onClick={handleImportAllBrands}
              disabled={importingAll}
              className="px-3.5 py-2 bg-teal-50 text-[#006670] border border-teal-200 text-xs font-bold rounded-lg hover:bg-teal-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              {importingAll ? 'Adding...' : 'Import Catalog Brands'}
            </button>
          )}
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-[#006670] text-white text-sm font-semibold rounded-lg hover:bg-[#004e56] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Brand Logo
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Award className="w-10 h-10 text-slate-300" />}
          title="No brand logos configured"
          description="Add brands and upload their square logo images to feature them in the Top Brands section."
          action={
            <button
              onClick={openCreate}
              className="mt-4 px-4 py-2 bg-[#006670] text-white rounded-lg text-sm font-semibold hover:bg-[#004e56] transition-colors cursor-pointer"
            >
              Add Brand Logo
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={`group relative flex flex-col items-center bg-white rounded-2xl border p-3 shadow-2xs transition-all ${
                item.is_visible ? 'border-slate-200' : 'border-slate-200/60 opacity-60'
              }`}
            >
              {/* Logo-only square preview matching storefront Top Brands */}
              <div
                title={item.brand_name}
                className="w-full aspect-square rounded-xl bg-white border border-slate-100 flex items-center justify-center p-3 overflow-hidden"
              >
                <BrandLogoGraphic
                  name={item.brand_name}
                  slug={item.brand_slug}
                  logoUrl={item.logo_url}
                />
              </div>

              {/* Compact visibility & controls bar */}
              <div className="w-full flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0 || reordering}
                    onClick={() => moveItem(idx, 'up')}
                    title="Move left"
                    className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1 || reordering}
                    onClick={() => moveItem(idx, 'down')}
                    title="Move right"
                    className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleVisible(item)}
                    title={item.is_visible ? 'Hide logo' : 'Show logo'}
                    className={`p-1 rounded-lg hover:bg-slate-100 cursor-pointer ${
                      item.is_visible ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  >
                    {item.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    title="Upload / Replace Logo"
                    className="p-1 rounded-lg text-slate-500 hover:text-[#006670] hover:bg-slate-100 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    title="Remove from homepage"
                    className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editItem ? 'Edit Brand Logo' : 'Add Brand Logo'}
              </h3>
              <button
                onClick={() => setShowForm(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Brand *</label>
                <select
                  value={form.brand}
                  disabled={!!editItem}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#006670]/30 disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="">— Select a brand —</option>
                  {(editItem ? dropdown : dropdown.filter((d) => !items.some((it) => it.brand === d.id))).map(
                    (d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    )
                  )}
                </select>
                {!editItem && dropdown.filter((d) => !items.some((it) => it.brand === d.id)).length === 0 && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    All catalog brands are already showcased on the homepage.
                  </p>
                )}
              </div>

              <ImageUploader
                label="Brand Logo Image (Recommended square transparent PNG/SVG/WebP)"
                currentUrl={
                  logoPreviewUrl
                    ? logoPreviewUrl
                    : form.clearLogo
                      ? null
                      : form.currentLogoUrl
                }
                disableCrop={true}
                aspectRatio={1}
                onUpload={(file) => setForm((f) => ({ ...f, logoFile: file, clearLogo: false }))}
                onRemove={() =>
                  setForm((f) => ({ ...f, logoFile: null, clearLogo: true, currentLogoUrl: null }))
                }
              />

              <label className="flex items-center gap-3 cursor-pointer select-none">
                <div
                  onClick={() => setForm((f) => ({ ...f, is_visible: !f.is_visible }))}
                  className={`relative w-10 h-5 rounded-full transition-colors ${
                    form.is_visible ? 'bg-[#006670]' : 'bg-slate-300'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                      form.is_visible ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </div>
                <span className="text-sm font-medium text-slate-700">Visible on homepage</span>
              </label>
            </div>
            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-200">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 bg-[#006670] text-white text-sm font-semibold rounded-lg hover:bg-[#004e56] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Remove Brand Logo"
        message={`Remove "${deleteTarget?.brand_name}" logo from homepage?`}
        confirmLabel="Remove"
        variant="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default BrandShowcaseManager;
