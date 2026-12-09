'use client';

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Save,
  X,
  Monitor,
  Smartphone,
  Image as ImageIcon,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { webinarBannersService } from '../../services/adminService';
import { useAdmin } from '../../contexts/AdminContext';
import type { BannerDisplayMode, BannerTargetPlatform, WebinarBannerItem } from '../../types/admin';
import { getAbsoluteImageUrl } from '@/lib/api';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';
import EmptyState from '../EmptyState';
import ImageUploader from '../ImageUploader';
import { WebinarBannerArtwork } from '@/components/store/WebinarEventsBanner';
import {
  formatDateTimeLocal,
  inspectImageUrlDimensions,
  validateMobileBannerFile,
  type ImageDimensionInfo,
} from '../../utils/bannerImageValidation';

const BLANK_FORM = {
  title: '',
  desktop_image: null as File | string | null,
  mobile_image: null as File | string | null,
  destination_url: '',
  sort_order: 0,
  display_mode: 'carousel' as BannerDisplayMode,
  placement: 'carousel' as WebinarBannerItem['placement'],
  target_platform: 'both' as BannerTargetPlatform,
  start_date: '',
  end_date: '',
  is_active: true,
  status: 'published' as 'draft' | 'published',
};

export default function WebinarBannersManager() {
  const { showToast } = useAdmin();

  const [sectionEnabled, setSectionEnabled] = useState(true);
  const [savingSection, setSavingSection] = useState(false);

  const [banners, setBanners] = useState<WebinarBannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<WebinarBannerItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebinarBannerItem | null>(null);

  const [form, setForm] = useState({ ...BLANK_FORM });
  const [desktopCleared, setDesktopCleared] = useState(false);
  const [mobileCleared, setMobileCleared] = useState(false);
  const [desktopPreviewUrl, setDesktopPreviewUrl] = useState<string | null>(null);
  const [mobilePreviewUrl, setMobilePreviewUrl] = useState<string | null>(null);
  const [mobileDims, setMobileDims] = useState<ImageDimensionInfo | null>(null);
  const [mobileValidationError, setMobileValidationError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  const load = async () => {
    setLoading(true);
    try {
      const [settingRes, listRes] = await Promise.all([
        webinarBannersService.getSettings(),
        webinarBannersService.getBanners(),
      ]);

      if (settingRes?.success && settingRes.data) {
        setSectionEnabled(settingRes.data.is_section_enabled);
      }
      if (listRes?.data) {
        const list = Array.isArray(listRes.data)
          ? listRes.data
          : Array.isArray((listRes.data as any)?.results)
          ? (listRes.data as any).results
          : [];
        setBanners(list);
      } else {
        setBanners([]);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const detail =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        err?.message ||
        'Network or server error';
      console.error('Failed to load Webinars & Events banners:', status, err?.response?.data || err);
      showToast({
        variant: 'error',
        title: 'Failed to load Webinars & Events banners',
        message: status ? `HTTP ${status}: ${detail}` : String(detail),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Revoke temporary blob object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (desktopPreviewUrl && desktopPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(desktopPreviewUrl);
      }
    };
  }, [desktopPreviewUrl]);

  useEffect(() => {
    return () => {
      if (mobilePreviewUrl && mobilePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(mobilePreviewUrl);
      }
    };
  }, [mobilePreviewUrl]);

  const handleToggleSectionEnabled = async () => {
    const nextState = !sectionEnabled;
    setSavingSection(true);
    try {
      const res = await webinarBannersService.updateSettings({ is_section_enabled: nextState });
      if (res.success) {
        setSectionEnabled(nextState);
        showToast({
          variant: 'success',
          title: nextState
            ? 'Webinars & Events section enabled on homepage'
            : 'Webinars & Events section hidden from homepage',
        });
      } else {
        showToast({ variant: 'error', title: 'Failed to update section visibility' });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to update section visibility' });
    } finally {
      setSavingSection(false);
    }
  };

  const openCreate = () => {
    setEditItem(null);
    setDesktopCleared(false);
    setMobileCleared(false);
    setDesktopPreviewUrl(null);
    setMobilePreviewUrl(null);
    setMobileDims(null);
    setMobileValidationError(null);
    setForm({
      ...BLANK_FORM,
      sort_order: banners.length + 1,
    });
    setShowForm(true);
  };

  const openEdit = (item: WebinarBannerItem) => {
    setEditItem(item);
    setDesktopCleared(false);
    setMobileCleared(false);
    const deskUrl = item.desktop_image_url ? getAbsoluteImageUrl(item.desktop_image_url) : null;
    const mobUrl = item.mobile_image_url ? getAbsoluteImageUrl(item.mobile_image_url) : null;
    setDesktopPreviewUrl(deskUrl);
    setMobilePreviewUrl(mobUrl);
    setMobileDims(null);
    setMobileValidationError(null);
    if (mobUrl) {
      inspectImageUrlDimensions(mobUrl).then((dims) => setMobileDims(dims));
    }
    setForm({
      title: item.title || '',
      desktop_image: item.desktop_image_url || null,
      mobile_image: item.mobile_image_url || null,
      destination_url: item.destination_url || '',
      sort_order: item.sort_order ?? 0,
      display_mode: item.display_mode || 'carousel',
      placement: item.placement || 'carousel',
      target_platform: item.target_platform || 'both',
      start_date: formatDateTimeLocal(item.start_date),
      end_date: formatDateTimeLocal(item.end_date),
      is_active: item.is_active,
      status: item.status || 'published',
    });
    setShowForm(true);
  };

  const handleDesktopUpload = (file: File) => {
    setDesktopCleared(false);
    setForm((prev) => ({ ...prev, desktop_image: file }));
    setDesktopPreviewUrl(URL.createObjectURL(file));
  };

  const handleDesktopRemove = () => {
    setDesktopCleared(true);
    setForm((prev) => ({ ...prev, desktop_image: null }));
    setDesktopPreviewUrl(null);
  };

  const handleMobileUpload = async (file: File) => {
    const check = await validateMobileBannerFile(file);
    setMobileDims(check.dimensions || null);
    if (!check.valid) {
      setMobileValidationError(check.error || 'Invalid mobile banner image.');
      showToast({
        variant: 'error',
        title: 'Invalid mobile banner ratio',
        message: check.error || 'Mobile banner must match 2.27:1 (2048 × 902 px).',
      });
      return;
    }
    setMobileValidationError(null);
    setMobileCleared(false);
    setForm((prev) => ({ ...prev, mobile_image: file }));
    setMobilePreviewUrl(URL.createObjectURL(file));
  };

  const handleMobileRemove = () => {
    setMobileCleared(true);
    setMobileDims(null);
    setMobileValidationError(null);
    setForm((prev) => ({ ...prev, mobile_image: null }));
    setMobilePreviewUrl(null);
  };

  const handleSaveBanner = async (publishStatus: 'draft' | 'published') => {
    const hasDesktop = Boolean(form.desktop_image) && !desktopCleared;
    const hasMobile = Boolean(form.mobile_image) && !mobileCleared;

    if (!hasDesktop && !hasMobile) {
      showToast({
        variant: 'error',
        title: 'Desktop banner image is required',
        message: 'Upload at least a desktop banner image or a 2.27:1 mobile banner image.',
      });
      return;
    }

    if (mobileValidationError) {
      showToast({
        variant: 'error',
        title: 'Fix mobile image validation',
        message: mobileValidationError,
      });
      return;
    }

    if (form.start_date && form.end_date && new Date(form.end_date) < new Date(form.start_date)) {
      showToast({
        variant: 'error',
        title: 'Invalid schedule window',
        message: 'End date must be on or after start date.',
      });
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('destination_url', form.destination_url.trim());
      fd.append('sort_order', String(form.sort_order));
      fd.append('display_mode', form.display_mode);
      fd.append('placement', form.placement);
      fd.append('target_platform', form.target_platform);
      fd.append('start_date', form.start_date ? new Date(form.start_date).toISOString() : '');
      fd.append('end_date', form.end_date ? new Date(form.end_date).toISOString() : '');
      fd.append('is_active', String(form.is_active));
      fd.append('status', publishStatus);

      if (form.desktop_image instanceof File) {
        fd.append('desktop_image', form.desktop_image);
      } else if (desktopCleared) {
        fd.append('desktop_image', '__clear__');
      }

      if (form.mobile_image instanceof File) {
        fd.append('mobile_image', form.mobile_image);
      } else if (mobileCleared) {
        fd.append('mobile_image', '__clear__');
      }

      const res = editItem
        ? await webinarBannersService.updateBanner(editItem.id, fd)
        : await webinarBannersService.createBanner(fd);

      if (res && res.success !== false) {
        showToast({
          variant: 'success',
          title:
            publishStatus === 'published'
              ? 'Banner saved & published'
              : 'Banner saved as draft',
        });
        setShowForm(false);
        load();
      } else {
        showToast({ variant: 'error', title: res?.message || 'Failed to save banner' });
      }
    } catch (err: any) {
      const errStatus = err?.response?.status;
      if (errStatus === 401 || errStatus === 403) {
        showToast({ variant: 'error', title: 'Session expired', message: 'Please log in as admin again.' });
        return;
      }
      const errData = err?.response?.data;
      let errMsg = err?.message || 'Save failed';
      if (errStatus === 413) {
        errMsg = 'Image file size is too large for server.';
      } else if (errData?.error?.details && Array.isArray(errData.error.details) && errData.error.details.length > 0) {
        const d = errData.error.details[0];
        errMsg = d?.field ? `${d.field}: ${d.issue || d.message}` : (d?.issue || d?.message || errData.error.message || errMsg);
      } else if (errData?.error?.message) {
        errMsg = errData.error.message;
      } else if (errData?.message && errData.message !== 'An error occurred.') {
        errMsg = errData.message;
      } else if (errData?.detail) {
        errMsg = errData.detail;
      } else if (errData && typeof errData === 'object') {
        const flat = Object.entries(errData)
          .filter(([k]) => !['success', 'data'].includes(k))
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v[0] : v}`);
        if (flat.length > 0) errMsg = flat.join(' | ');
      }
      showToast({
        variant: 'error',
        title: 'Save failed',
        message: errMsg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItemActive = async (item: WebinarBannerItem) => {
    try {
      const next = !item.is_active;
      const res = await webinarBannersService.updateBanner(item.id, { is_active: next });
      if (res.success) {
        setBanners((prev) => prev.map((b) => (b.id === item.id ? { ...b, is_active: next } : b)));
        showToast({
          variant: 'success',
          title: next ? 'Banner enabled' : 'Banner disabled',
        });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to toggle banner status' });
    }
  };

  const handleToggleItemStatus = async (item: WebinarBannerItem) => {
    try {
      const nextStatus = item.status === 'published' ? 'draft' : 'published';
      const res = await webinarBannersService.updateBanner(item.id, { status: nextStatus });
      if (res.success) {
        setBanners((prev) =>
          prev.map((b) => (b.id === item.id ? { ...b, status: nextStatus } : b))
        );
        showToast({
          variant: 'success',
          title: nextStatus === 'published' ? 'Banner published' : 'Banner moved to draft',
        });
      }
    } catch {
      showToast({ variant: 'error', title: 'Failed to change publication status' });
    }
  };

  const moveBanner = async (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === banners.length - 1)
    ) {
      return;
    }

    const nextList = [...banners];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    [nextList[index], nextList[targetIdx]] = [nextList[targetIdx], nextList[index]];

    const reordered = nextList.map((b, idx) => ({ ...b, sort_order: idx + 1 }));
    setBanners(reordered);

    setReordering(true);
    try {
      await webinarBannersService.reorderBanners(
        reordered.map((b) => ({ id: b.id, sort_order: b.sort_order }))
      );
      showToast({ variant: 'success', title: 'Banner display order updated' });
    } catch {
      showToast({ variant: 'error', title: 'Failed to update display order' });
      load();
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await webinarBannersService.deleteBanner(deleteTarget.id);
      if (res.success) {
        setBanners((prev) => prev.filter((b) => b.id !== deleteTarget.id));
        showToast({ variant: 'success', title: 'Banner deleted' });
        setDeleteTarget(null);
      }
    } catch {
      showToast({ variant: 'error', title: 'Delete failed' });
    }
  };

  if (loading) return <LoadingOverlay message="Loading Webinars & Events banners…" />;

  return (
    <div className="space-y-6">
      {/* Header & Section Toggle Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/60 flex items-center justify-center text-[#006670]">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">Webinars & Events Banner</h3>
                <span
                  className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                    sectionEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {sectionEnabled ? 'Section Enabled' : 'Section Disabled'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Image-only promotional banners rendered directly below New Arrivals without cropping or HTML text overlays.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSectionEnabled}
              disabled={savingSection}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                sectionEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {sectionEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {sectionEnabled ? 'Enabled on Homepage' : 'Hidden on Homepage'}
            </button>

            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Banner Image
            </button>
          </div>
        </div>
      </div>

      {/* Banners List */}
      {banners.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="w-10 h-10 text-slate-300" />}
          title="No Webinar or Event Banners Uploaded"
          description="Upload a pre-designed desktop banner (recommended 3.13:1 / 1917×612 px) and an optional mobile banner."
          action={
            <button
              onClick={openCreate}
              className="mt-4 px-4 py-2 bg-[#006670] text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Upload First Banner
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {banners.map((banner, idx) => (
            <div
              key={banner.id}
              className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4"
            >
              {/* Top Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <span className="text-xs font-bold text-slate-600">#{idx + 1}</span>
                    <button
                      onClick={() => moveBanner(idx, 'up')}
                      disabled={idx === 0 || reordering}
                      className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                      title="Move Up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveBanner(idx, 'down')}
                      disabled={idx === banners.length - 1 || reordering}
                      className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                      title="Move Down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => handleToggleItemStatus(banner)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                      banner.status === 'published'
                        ? 'bg-teal-50 text-[#006670] border-teal-200 hover:bg-teal-100'
                        : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                    }`}
                    title="Click to toggle Draft / Published"
                  >
                    {banner.status === 'published' ? 'Published' : 'Draft'}
                  </button>

                  <button
                    onClick={() => handleToggleItemActive(banner)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      banner.is_active
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                  >
                    {banner.is_active ? (
                      <>
                        <Eye className="w-3 h-3" /> Enabled
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Disabled
                      </>
                    )}
                  </button>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      banner.display_mode === 'standalone'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}
                  >
                    {banner.display_mode === 'standalone' ? 'Standalone Banner' : 'Carousel Banner'}
                  </span>

                  <span className="text-xs font-medium text-slate-700">
                    {banner.title ? `${banner.title} · ` : ''}
                    {banner.placement === 'after_daily_offers'
                      ? 'After Daily Offers'
                      : banner.placement === 'after_brands'
                      ? 'After Shop by Brands'
                      : banner.placement === 'below'
                      ? 'Below Most Searched'
                      : banner.placement === 'before_footer'
                      ? 'Near Bottom (Before Footer)'
                      : banner.placement === 'hero'
                      ? 'Homepage Hero'
                      : 'Promotional Section'}
                  </span>

                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600 uppercase">
                    {banner.target_platform === 'website'
                      ? 'Web Only'
                      : banner.target_platform === 'app'
                      ? 'App Only'
                      : 'Web & App'}
                  </span>

                  {banner.destination_url && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-50 px-2 py-1 rounded-md border border-slate-200/70">
                      <ExternalLink className="w-3 h-3 text-[#006670]" />
                      {banner.destination_url}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEdit(banner)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Replace / Edit
                  </button>
                  <button
                    onClick={() => setDeleteTarget(banner)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    title="Delete Banner"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Exact Storefront Preview Using PreservedBannerImage */}
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
                <div className="lg:col-span-3 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Monitor className="w-3.5 h-3.5" /> Desktop Banner Preview (Complete Original Ratio)
                  </span>
                  <div className="border border-slate-200/80 rounded-xl p-1.5 bg-slate-50/40">
                    <WebinarBannerArtwork
                      banner={banner}
                      viewportMode="desktop"
                      disableNavigation
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" /> Mobile Preview
                  </span>
                  <div className="border border-slate-200/80 rounded-xl p-1.5 bg-slate-50/40 max-w-[240px]">
                    <WebinarBannerArtwork
                      banner={banner}
                      viewportMode="mobile"
                      disableNavigation
                    />
                    {!banner.mobile_image_url && (
                      <p className="text-[10px] text-slate-400 text-center mt-1.5">
                        Auto-scaled from desktop image
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload / Replace Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editItem ? 'Edit / Replace Webinar Banner' : 'Upload Webinar & Event Banner'}
                </h3>
                <p className="text-xs text-slate-500">
                  Image-only upload. No text or buttons are overlaid on top of your artwork.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Banner Title / Internal Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Banner Title / Internal Name
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Q4 Clinical Dental Expo or Winter Offer Banner"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                />
              </div>

              {/* Image Uploaders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <ImageUploader
                    label="Desktop Banner Image (Recommended ~4.5:1 / 1800 × 400 px)"
                    currentUrl={desktopPreviewUrl}
                    onUpload={handleDesktopUpload}
                    onRemove={desktopPreviewUrl ? handleDesktopRemove : undefined}
                    aspectRatio={4.5}
                    disableCrop={true}
                  />
                </div>

                <div className="space-y-2">
                  <ImageUploader
                    label="Mobile Banner Image (2.27:1 · Recommended 2048 × 902 px)"
                    currentUrl={mobilePreviewUrl}
                    onUpload={handleMobileUpload}
                    onRemove={mobilePreviewUrl ? handleMobileRemove : undefined}
                    aspectRatio={2048 / 902}
                    disableCrop={true}
                  />
                  {mobileDims && (
                    <p className="text-[11px] font-medium text-[#006670]">
                      Detected: {mobileDims.width} × {mobileDims.height} px (Ratio {mobileDims.ratio.toFixed(2)}:1)
                    </p>
                  )}
                  {mobileValidationError && (
                    <p className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      {mobileValidationError}
                    </p>
                  )}
                  {!mobilePreviewUrl && !mobileValidationError && (
                    <p className="text-[11px] text-slate-400">
                      Upload 2.27:1 artwork (e.g. 2048 × 902 px). If omitted, mobile renders proportionally in a 2.27:1 frame.
                    </p>
                  )}
                </div>
              </div>

              {/* Banner Display Mode */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Banner Display Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, display_mode: 'carousel' }))}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      form.display_mode === 'carousel'
                        ? 'border-[#006670] bg-teal-50/60 ring-1 ring-[#006670]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Option A — Carousel Banner</div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Appears inside the promotional carousel with auto-slide, manual controls, and ordering.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, display_mode: 'standalone' }))}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      form.display_mode === 'standalone'
                        ? 'border-[#006670] bg-teal-50/60 ring-1 ring-[#006670]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Option B — Standalone Banner</div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Renders independently in the selected placement without rotating inside the carousel.
                    </p>
                  </button>
                </div>
              </div>

              {/* Placement, Platform, Destination & Scheduling */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700">
                  {form.display_mode === 'standalone' ? 'Standalone Placement' : 'Section Placement'}
                  <select
                    value={form.placement}
                    onChange={(e) => setForm({ ...form, placement: e.target.value as WebinarBannerItem['placement'] })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="carousel">Promotional Section (After New Arrivals)</option>
                    <option value="below">Below Most Searched Products</option>
                    {form.display_mode === 'standalone' && (
                      <>
                        <option value="hero">Homepage Hero Area</option>
                        <option value="after_daily_offers">After Daily Offers</option>
                        <option value="after_brands">After Shop by Brands</option>
                        <option value="before_footer">Near Bottom (After Recommended)</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Target Platform
                  <select
                    value={form.target_platform}
                    onChange={(e) => setForm({ ...form, target_platform: e.target.value as BannerTargetPlatform })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="both">Website &amp; Mobile App</option>
                    <option value="website">Website Only</option>
                    <option value="app">Mobile App Only</option>
                  </select>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm({ ...form, sort_order: parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Destination URL or App Deep Link (makes full banner clickable)
                  </label>
                  <input
                    type="text"
                    value={form.destination_url}
                    onChange={(e) => setForm({ ...form, destination_url: e.target.value })}
                    placeholder="e.g. /offers, /products/category/implants, or https://..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date &amp; Time (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date &amp; Time (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="w-4 h-4 text-[#006670] rounded focus:ring-[#006670]"
                  />
                  <span className="text-xs font-semibold text-slate-800">Enable this banner</span>
                </label>
              </div>

              {/* Live Rendering Preview (Exact storefront logic) */}
              {(desktopPreviewUrl || mobilePreviewUrl) && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Live Rendering Preview (Matches Public Homepage)
                    </span>
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setPreviewMode('desktop')}
                        className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          previewMode === 'desktop'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" /> Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('mobile')}
                        className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          previewMode === 'mobile'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" /> Mobile
                      </button>
                    </div>
                  </div>

                  <div
                    className={`border border-slate-200 rounded-xl p-3 bg-slate-50 ${
                      previewMode === 'mobile' ? 'max-w-[360px] mx-auto' : 'w-full'
                    }`}
                  >
                    <WebinarBannerArtwork
                      banner={{
                        id: editItem?.id || 'preview',
                        desktop_image_url: desktopPreviewUrl,
                        mobile_image_url: mobilePreviewUrl,
                        destination_url: form.destination_url,
                      }}
                      viewportMode={previewMode}
                      disableNavigation
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveBanner('draft')}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving…' : 'Save as Draft'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveBanner('published')}
                  className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#006670] hover:bg-[#004e56] text-white rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Publishing…' : 'Save & Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Webinar Banner"
        message="Are you sure you want to remove this webinar banner image? This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
