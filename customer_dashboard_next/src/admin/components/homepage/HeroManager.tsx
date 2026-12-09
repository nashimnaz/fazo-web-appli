import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, GripVertical, Eye, EyeOff, X, Save, Monitor, Image as ImageIcon, Megaphone, Sparkles, ExternalLink, Check, Palette, RotateCcw, Move } from 'lucide-react';
import { homepageService } from '../../services/adminService';
import { useAdmin } from '../../contexts/AdminContext';
import type { BannerDisplayMode, BannerTargetPlatform, HeroSlide, HomepagePromoBanner } from '../../types/admin';
import { getAbsoluteImageUrl } from '@/lib/api';
import LoadingOverlay from '../LoadingOverlay';
import ConfirmDialog from '../ConfirmDialog';
import EmptyState from '../EmptyState';
import ImageUploader, { optimizeImageForUpload } from '../ImageUploader';
import { UniversalBannerEditorModal } from '../banner-editor/UniversalBannerEditorModal';
import type { UniversalBannerLayout } from '../banner-editor/types';
import {
  formatDateTimeLocal,
  inspectImageUrlDimensions,
  validateMobileBannerFile,
  type ImageDimensionInfo,
} from '../../utils/bannerImageValidation';

// ─────────────────────────────────────────────────────────────────────────────
// HeroManager – CRUD for homepage promo banner & hero slides
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_BANNER_COLORS = {
  bg_color: '#005F63',
  tagline_color: '#BFE8E8',
  text_color: '#FFFFFF',
  border_color: '#005F63',
};

const normalizeHex = (val: string) => {
  let cleaned = val.trim();
  if (cleaned && !cleaned.startsWith('#')) {
    cleaned = '#' + cleaned;
  }
  return cleaned;
};

const getValidPickerHex = (val: string | undefined, fallback: string) => {
  if (val && /^#[0-9A-Fa-f]{6}$/.test(val)) return val;
  return fallback;
};

const BLANK_FORM = {
  title: '',
  heading: '',
  subheading: '',
  cta_text: 'Explore Products',
  cta_link: '#products',
  display_mode: 'carousel' as BannerDisplayMode,
  standalone_placement: 'hero' as NonNullable<HeroSlide['standalone_placement']>,
  target_platform: 'both' as BannerTargetPlatform,
  start_date: '',
  end_date: '',
  sort_order: 0,
  is_active: true,
  desktop_image: null as File | string | null,
  mobile_image: null as File | string | null,
};

const HeroManager: React.FC = () => {
  const { showToast } = useAdmin();
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editSlide, setEditSlide] = useState<HeroSlide | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HeroSlide | null>(null);
  const [form, setForm] = useState({ ...BLANK_FORM });
  const [desktopImageCleared, setDesktopImageCleared] = useState(false);
  const [mobileImageCleared, setMobileImageCleared] = useState(false);
  const [mobileDims, setMobileDims] = useState<ImageDimensionInfo | null>(null);
  const [mobileValidationError, setMobileValidationError] = useState<string | null>(null);

  // Promo Banner state
  const [promoForm, setPromoForm] = useState({
    title: 'FAAZO SUPER DEALS ARE LIVE:',
    subtitle: 'UP TO 50% OFF + EXTRA 10% OFF ON PREMIUM DENTAL BRANDS',
    link_url: '',
    is_active: true,
    bg_color: DEFAULT_BANNER_COLORS.bg_color,
    tagline_color: DEFAULT_BANNER_COLORS.tagline_color,
    text_color: DEFAULT_BANNER_COLORS.text_color,
    border_color: DEFAULT_BANNER_COLORS.border_color,
  });
  const [savingPromo, setSavingPromo] = useState(false);
  const [promoSaved, setPromoSaved] = useState(false);
  const [visualEditorSlide, setVisualEditorSlide] = useState<HeroSlide | null>(null);
  const [visualEditorPromo, setVisualEditorPromo] = useState<HomepagePromoBanner | null>(null);

  const handleSaveSlideVisualLayout = async (layout: UniversalBannerLayout) => {
    if (!visualEditorSlide) return;
    try {
      const res = await homepageService.updateHeroSlide(visualEditorSlide.id, {
        visual_layout: layout,
      });
      if (res.success) {
        showToast({ variant: 'success', title: 'Layout Published', message: 'Hero slide layout updated successfully.' });
        load();
      } else {
        showToast({ variant: 'error', title: 'Failed to Save', message: 'Could not update visual layout.' });
      }
    } catch (err: any) {
      showToast({ variant: 'error', title: 'Error', message: err?.message || 'Server error' });
    }
  };

  const handleSavePromoVisualLayout = async (layout: UniversalBannerLayout) => {
    try {
      const res = await homepageService.updatePromoBanner({
        visual_layout: layout,
      });
      if (res.success) {
        showToast({ variant: 'success', title: 'Layout Published', message: 'Promo banner layout updated successfully.' });
        load();
      } else {
        showToast({ variant: 'error', title: 'Failed to Save', message: 'Could not update visual layout.' });
      }
    } catch (err: any) {
      showToast({ variant: 'error', title: 'Error', message: err?.message || 'Server error' });
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const [heroRes, promoRes] = await Promise.all([
        homepageService.getHeroSlides().catch((err) => {
          console.error('Failed to load hero slides:', err);
          return { success: false, data: [] };
        }),
        homepageService.getPromoBanner().catch((err) => {
          console.error('Failed to load promo banner:', err);
          return { success: false, data: null };
        }),
      ]);
      if (heroRes?.data) {
        const slidesList = Array.isArray(heroRes.data)
          ? heroRes.data
          : Array.isArray((heroRes.data as any)?.results)
            ? (heroRes.data as any).results
            : [];
        setSlides(slidesList);
      } else {
        setSlides([]);
      }
      if (promoRes?.success && promoRes?.data) {
        setPromoForm({
          title: promoRes.data.title || '',
          subtitle: promoRes.data.subtitle || '',
          link_url: promoRes.data.link_url || '',
          is_active: promoRes.data.is_active !== undefined ? promoRes.data.is_active : true,
          bg_color: promoRes.data.bg_color || DEFAULT_BANNER_COLORS.bg_color,
          tagline_color: promoRes.data.tagline_color || DEFAULT_BANNER_COLORS.tagline_color,
          text_color: promoRes.data.text_color || DEFAULT_BANNER_COLORS.text_color,
          border_color: promoRes.data.border_color || DEFAULT_BANNER_COLORS.border_color,
        });
      }
    } catch (err) {
      console.error('Error loading hero manager data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleResetColors = () => {
    setPromoSaved(false);
    setPromoForm(prev => ({
      ...prev,
      bg_color: DEFAULT_BANNER_COLORS.bg_color,
      tagline_color: DEFAULT_BANNER_COLORS.tagline_color,
      text_color: DEFAULT_BANNER_COLORS.text_color,
      border_color: DEFAULT_BANNER_COLORS.border_color,
    }));
    showToast({ variant: 'info', title: 'Colors reset', message: 'Restored default banner colors.' });
  };

  const handleSavePromo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingPromo(true);
    setPromoSaved(false);
    try {
      const res = await homepageService.updatePromoBanner(promoForm);
      if (res && res.success !== false) {
        setPromoSaved(true);
        setTimeout(() => setPromoSaved(false), 3500);
        showToast({ variant: 'success', title: 'Promo banner updated', message: 'Homepage top announcement is now live.' });
      } else {
        showToast({ variant: 'error', title: 'Update failed', message: res?.message || 'Please try again.' });
      }
    } catch (err: any) {
      console.error('Promo banner save error:', err);
      const errData = err?.response?.data;
      let errorMsg = 'Failed to save announcement banner.';
      if (errData) {
        if (typeof errData === 'string') {
          errorMsg = errData;
        } else if (errData.message && errData.message !== 'An error occurred.') {
          errorMsg = errData.message;
        } else if (errData.detail) {
          errorMsg = errData.detail;
        } else if (typeof errData === 'object') {
          const meaningful = Object.entries(errData)
            .filter(([k]) => k !== 'success' && k !== 'data')
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`);
          if (meaningful.length > 0) {
            errorMsg = meaningful.join(' | ');
          }
        }
      } else if (err?.message) {
        errorMsg = err.message;
      }
      showToast({ variant: 'error', title: 'Update failed', message: errorMsg });
    } finally {
      setSavingPromo(false);
    }
  };

  const openCreate = () => {
    setEditSlide(null);
    setForm({ ...BLANK_FORM, sort_order: slides.length });
    setDesktopImageCleared(false);
    setMobileImageCleared(false);
    setMobileDims(null);
    setMobileValidationError(null);
    setShowForm(true);
  };

  const openEdit = (slide: HeroSlide) => {
    setEditSlide(slide);
    setForm({
      title: slide.title || '',
      heading: slide.heading,
      subheading: slide.subheading,
      cta_text: slide.cta_text,
      cta_link: slide.cta_link,
      display_mode: slide.display_mode || 'carousel',
      standalone_placement: slide.standalone_placement || 'hero',
      target_platform: slide.target_platform || 'both',
      start_date: formatDateTimeLocal(slide.start_date),
      end_date: formatDateTimeLocal(slide.end_date),
      sort_order: slide.sort_order ?? 0,
      is_active: slide.is_active,
      desktop_image: slide.desktop_image_url || null,
      mobile_image: slide.mobile_image_url || null,
    });
    setDesktopImageCleared(false);
    setMobileImageCleared(false);
    setMobileDims(null);
    setMobileValidationError(null);
    if (slide.mobile_image_url) {
      inspectImageUrlDimensions(getAbsoluteImageUrl(slide.mobile_image_url)).then((dims) => setMobileDims(dims));
    }
    setShowForm(true);
  };

  const handleMobileSlideUpload = async (file: File) => {
    const check = await validateMobileBannerFile(file);
    setMobileDims(check.dimensions || null);
    if (!check.valid) {
      setMobileValidationError(check.error || 'Invalid mobile banner image.');
      showToast({
        variant: 'error',
        title: 'Invalid mobile banner ratio',
        message: check.error || 'Mobile banner must follow a 2.27:1 aspect ratio (2048 × 902 px).',
      });
      return;
    }
    setMobileValidationError(null);
    setForm((f) => ({ ...f, mobile_image: file }));
    setMobileImageCleared(false);
  };

  const handleSave = async () => {
    if (mobileValidationError) {
      showToast({ variant: 'error', title: 'Invalid mobile banner image', message: mobileValidationError });
      return;
    }
    if (form.start_date && form.end_date && new Date(form.end_date) < new Date(form.start_date)) {
      showToast({ variant: 'error', title: 'Invalid schedule', message: 'End date must be on or after start date.' });
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('heading', form.heading);
      fd.append('subheading', form.subheading);
      fd.append('cta_text', form.cta_text);
      fd.append('cta_link', form.cta_link);
      fd.append('display_mode', form.display_mode);
      fd.append('standalone_placement', form.standalone_placement);
      fd.append('target_platform', form.target_platform);
      fd.append('start_date', form.start_date ? new Date(form.start_date).toISOString() : '');
      fd.append('end_date', form.end_date ? new Date(form.end_date).toISOString() : '');
      fd.append('sort_order', String(form.sort_order));
      fd.append('is_active', String(form.is_active));
      if (form.desktop_image instanceof File) {
        const safeDesk = await optimizeImageForUpload(form.desktop_image);
        fd.append('desktop_image', safeDesk);
      } else if (desktopImageCleared) {
        fd.append('desktop_image', '__clear__'); // Explicitly clear image
      }

      if (form.mobile_image instanceof File) {
        const safeMob = await optimizeImageForUpload(form.mobile_image);
        fd.append('mobile_image', safeMob);
      } else if (mobileImageCleared) {
        fd.append('mobile_image', '__clear__'); // Explicitly clear image
      }

      const res = editSlide
        ? await homepageService.updateHeroSlide(editSlide.id, fd)
        : await homepageService.createHeroSlide(fd);

      if (res && res.success !== false) {
        showToast({ variant: 'success', title: editSlide ? 'Slide updated' : 'Slide created' });
        setShowForm(false);
        load();
      } else {
        const errorMsg = res?.message || 'Save failed. Please check your inputs.';
        showToast({ variant: 'error', title: 'Save failed', message: errorMsg });
      }
    } catch (err: any) {
      console.error('Slide save error:', err);
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        showToast({ variant: 'error', title: 'Session Expired', message: 'Admin session expired. Please log in again.' });
        setTimeout(() => { window.location.href = '/admin/login'; }, 1500);
        return;
      }
      if (status === 413 || (typeof err?.response?.data === 'string' && err.response.data.includes('413'))) {
        showToast({ variant: 'error', title: 'Save failed', message: 'Image file size is too large for server.' });
        return;
      }

      const errData = err?.response?.data;
      let errorMsg = 'Save failed';
      if (errData) {
        if (typeof errData === 'string') {
          errorMsg = errData.includes('413')
            ? 'Image file size is too large for server.'
            : errData.includes('<')
              ? `Server returned HTTP ${status || '500'}. Please try again.`
              : errData;
        } else if (errData.error?.message) {
          errorMsg = errData.error.message;
          if (Array.isArray(errData.error.details) && errData.error.details.length > 0) {
            const firstDetail = errData.error.details[0];
            const issue = firstDetail?.issue || firstDetail?.message || '';
            const field = firstDetail?.field || '';
            errorMsg = field ? `${field}: ${issue}` : (issue || errorMsg);
          }
        } else if (errData.message && errData.message !== 'An error occurred.') {
          errorMsg = errData.message;
        } else if (errData.detail) {
          errorMsg = errData.detail;
        } else if (typeof errData === 'object') {
          const meaningful = Object.entries(errData)
            .filter(([k]) => k !== 'success' && k !== 'data')
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`);
          if (meaningful.length > 0) {
            errorMsg = meaningful.join(' | ');
          }
        }
      } else if (err?.message) {
        errorMsg = err.message;
      }
      if (errorMsg === 'Save failed') {
        errorMsg = status ? `Server returned HTTP ${status}` : 'Unable to save slide. Please check your inputs and try again.';
      }
      showToast({ variant: 'error', title: 'Save failed', message: errorMsg });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await homepageService.deleteHeroSlide(deleteTarget.id);
      showToast({ variant: 'success', title: 'Slide deleted' });
      setDeleteTarget(null);
      load();
    } catch {
      showToast({ variant: 'error', title: 'Delete failed' });
    }
  };

  const toggleActive = async (slide: HeroSlide) => {
    const fd = new FormData();
    fd.append('is_active', String(!slide.is_active));
    await homepageService.updateHeroSlide(slide.id, fd);
    load();
  };

  if (loading) return <LoadingOverlay message="Loading hero & banner settings…" />;

  return (
    <div className="space-y-8">
      {/* ── Top Promo / Announcement Banner Section ── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#006670]/10 flex items-center justify-center text-[#006670]">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">Top Announcement Header Strip</h2>
                <span className="text-[11px] font-bold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-md border border-slate-300">
                  Optional
                </span>
              </div>
              <p className="text-xs text-slate-500">Optional announcement banner displayed directly above the hero carousel. Uncheck to hide it and show only the clean hero carousel.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Quick Toggle */}
            <label className="flex items-center gap-2.5 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs hover:border-[#006670]/40 transition-all select-none">
              <input
                type="checkbox"
                checked={promoForm.is_active}
                onChange={(e) => {
                  setPromoSaved(false);
                  setPromoForm(prev => ({ ...prev, is_active: e.target.checked }));
                }}
                className="w-4 h-4 text-[#006670] rounded border-slate-300 focus:ring-[#006670] cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-700">
                {promoForm.is_active ? 'Header Enabled' : 'Header Disabled'}
              </span>
            </label>

            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${promoForm.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${promoForm.is_active ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              {promoForm.is_active ? 'Live on Storefront' : 'Hidden (Clean Hero)'}
            </span>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Live Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Live Storefront Preview
              </span>
              <div className="flex items-center gap-3">
                <span className="text-slate-400 font-normal hidden sm:inline">Real-time preview of headline & offer</span>
                <button
                  type="button"
                  onClick={() => setVisualEditorPromo(promoForm as any)}
                  className="flex items-center gap-1 text-[#005F63] hover:text-[#004D50] hover:bg-teal-50 px-2.5 py-1 rounded-md border border-teal-200 text-xs font-bold transition-all shadow-2xs"
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Visual Layout Studio</span>
                </button>
              </div>
            </div>

            <div
              style={{
                backgroundColor: promoForm.bg_color || DEFAULT_BANNER_COLORS.bg_color,
                borderColor: promoForm.border_color || promoForm.bg_color || DEFAULT_BANNER_COLORS.border_color,
              }}
              className={`w-full text-center py-3 px-4 flex flex-col items-center justify-center rounded-xl border shadow-inner transition-all duration-200 ${!promoForm.is_active ? 'opacity-40 grayscale-[50%]' : ''}`}
            >
              <span
                className="text-[10px] md:text-[11px] font-bold tracking-widest uppercase mb-0.5 font-sans"
                style={{ color: promoForm.tagline_color || DEFAULT_BANNER_COLORS.tagline_color }}
              >
                {promoForm.title || '(Optional tagline: leave blank for none)'}
              </span>
              <span
                className="text-[12px] md:text-[14px] font-extrabold tracking-wide uppercase font-sans"
                style={{ color: promoForm.text_color || DEFAULT_BANNER_COLORS.text_color }}
              >
                {promoForm.subtitle || '(Optional offer message: leave blank for none)'}
              </span>
            </div>
            {!promoForm.is_active && (
              <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-center justify-between text-xs text-amber-800">
                <div className="flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <span><strong>Top Header Strip is Optional & Currently Hidden.</strong> The storefront will display only the clean hero carousel without this top strip.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPromoForm(prev => ({ ...prev, is_active: true }))}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] transition-colors shrink-0 cursor-pointer"
                >
                  Enable Header
                </button>
              </div>
            )}
          </div>

          {/* Form Fields */}
          <form onSubmit={handleSavePromo} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Top Tagline / Accent Text (Optional)
                </label>
                <input
                  type="text"
                  value={promoForm.title}
                  onChange={(e) => {
                    setPromoSaved(false);
                    setPromoForm(prev => ({ ...prev, title: e.target.value }));
                  }}
                  placeholder="e.g. FAAZO SUPER DEALS ARE LIVE: (or leave empty)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670] transition-all"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">Displayed in small capital letters above the main offer.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Main Offer / Subtitle (Optional)
                </label>
                <input
                  type="text"
                  value={promoForm.subtitle}
                  onChange={(e) => {
                    setPromoSaved(false);
                    setPromoForm(prev => ({ ...prev, subtitle: e.target.value }));
                  }}
                  placeholder="e.g. UP TO 50% OFF (or leave empty)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670] transition-all font-medium"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">Main promotional message in bold capital letters.</span>
              </div>
            </div>

            {/* ── Banner Appearance / Colors Section ── */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#006670]" />
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Banner Appearance & Colors</span>
                </div>
                <button
                  type="button"
                  onClick={handleResetColors}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#006670] hover:underline font-medium transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to Default Colors
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
                {/* Background Color */}
                <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">Background Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={getValidPickerHex(promoForm.bg_color, DEFAULT_BANNER_COLORS.bg_color)}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, bg_color: e.target.value }));
                      }}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white shrink-0"
                    />
                    <input
                      type="text"
                      value={promoForm.bg_color}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, bg_color: normalizeHex(e.target.value) }));
                      }}
                      placeholder="#005F63"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-medium text-slate-800 uppercase focus:outline-none focus:ring-1 focus:ring-[#006670]"
                    />
                  </div>
                </div>

                {/* Tagline Color */}
                <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">Tagline / Accent Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={getValidPickerHex(promoForm.tagline_color, DEFAULT_BANNER_COLORS.tagline_color)}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, tagline_color: e.target.value }));
                      }}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white shrink-0"
                    />
                    <input
                      type="text"
                      value={promoForm.tagline_color}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, tagline_color: normalizeHex(e.target.value) }));
                      }}
                      placeholder="#BFE8E8"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-medium text-slate-800 uppercase focus:outline-none focus:ring-1 focus:ring-[#006670]"
                    />
                  </div>
                </div>

                {/* Main Text Color */}
                <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">Main Offer Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={getValidPickerHex(promoForm.text_color, DEFAULT_BANNER_COLORS.text_color)}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, text_color: e.target.value }));
                      }}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white shrink-0"
                    />
                    <input
                      type="text"
                      value={promoForm.text_color}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, text_color: normalizeHex(e.target.value) }));
                      }}
                      placeholder="#FFFFFF"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-medium text-slate-800 uppercase focus:outline-none focus:ring-1 focus:ring-[#006670]"
                    />
                  </div>
                </div>

                {/* Border Color */}
                <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">Optional Border Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={getValidPickerHex(promoForm.border_color, DEFAULT_BANNER_COLORS.border_color)}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, border_color: e.target.value }));
                      }}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white shrink-0"
                    />
                    <input
                      type="text"
                      value={promoForm.border_color}
                      onChange={(e) => {
                        setPromoSaved(false);
                        setPromoForm(prev => ({ ...prev, border_color: normalizeHex(e.target.value) }));
                      }}
                      placeholder="#005F63"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-medium text-slate-800 uppercase focus:outline-none focus:ring-1 focus:ring-[#006670]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Click URL / Destination (Optional)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={promoForm.link_url}
                    onChange={(e) => {
                      setPromoSaved(false);
                      setPromoForm(prev => ({ ...prev, link_url: e.target.value }));
                    }}
                    placeholder="e.g. /products or /special-offers"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670] transition-all"
                  />
                  <ExternalLink className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">Optional link: clicking the announcement will redirect users here.</span>
              </div>

              <div className="flex items-center justify-between pt-4 md:pt-0">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={promoForm.is_active}
                    onChange={(e) => {
                      setPromoSaved(false);
                      setPromoForm(prev => ({ ...prev, is_active: e.target.checked }));
                    }}
                    className="w-4 h-4 text-[#006670] rounded border-slate-300 focus:ring-[#006670]"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Enable Promo Banner</span>
                    <span className="text-[11px] text-slate-500">Uncheck to hide the top strip without deleting the copy</span>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={savingPromo}
                  className={`flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl transition-all shadow-sm disabled:opacity-50 ${promoSaved
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-400/30'
                    : 'bg-[#006670] hover:bg-[#004e56] text-white'
                    }`}
                >
                  {savingPromo ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : promoSaved ? (
                    <>
                      <Check className="w-4 h-4 text-white stroke-[2.5]" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Banner</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* ── Hero Slides Section ── */}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-800">Hero Carousel Slides</h2>
            <p className="text-xs text-slate-500">Manage background slides, typography, and call-to-actions on the main carousel.</p>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-[#006670] text-white text-sm font-semibold rounded-lg hover:bg-[#004e56] transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Slide
          </button>
        </div>

        {/* Slides List */}
        {(!Array.isArray(slides) || slides.length === 0) ? (
          <EmptyState
            icon={<ImageIcon className="w-10 h-10 text-slate-300" />}
            title="No hero slides"
            description="Add your first hero slide to display on the homepage carousel."
            action={
              <button onClick={openCreate} className="px-4 py-2 bg-[#006670] text-white rounded-lg text-sm font-semibold hover:bg-[#004e56]">
                Add Slide
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {slides.filter(Boolean).map((slide) => (
              <div
                key={slide.id}
                className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200 group"
              >
                <GripVertical className="w-4 h-4 text-slate-300 flex-shrink-0" />

                {/* Desktop preview */}
                <div className="w-24 h-[30px] bg-slate-100 rounded-md overflow-hidden flex-shrink-0 flex items-center justify-center border border-slate-200">
                  {slide.desktop_image_url || (slide as any).desktop_image ? (
                    <img src={getAbsoluteImageUrl(slide.desktop_image_url || (slide as any).desktop_image)} alt={slide.heading} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Monitor className="w-4 h-4 text-slate-400" />
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        slide.display_mode === 'standalone'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {slide.display_mode === 'standalone' ? 'Standalone' : 'Carousel'}
                    </span>
                    {slide.display_mode === 'standalone' && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 text-slate-700">
                        {slide.standalone_placement === 'below_most_searched'
                          ? 'Below Most Searched'
                          : slide.standalone_placement === 'promotional'
                          ? 'Promotional Section'
                          : 'Homepage Hero'}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200/60 text-slate-600 uppercase">
                      {slide.target_platform === 'website'
                        ? 'Web Only'
                        : slide.target_platform === 'app'
                        ? 'App Only'
                        : 'Web & App'}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-800 text-sm truncate">
                    {slide.title || slide.heading || '(no heading)'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{slide.subheading}</p>
                  <p className="text-xs text-[#006670] mt-0.5">{slide.cta_text} → {slide.cta_link}</p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setVisualEditorSlide(slide)}
                    className="px-2.5 py-1 text-xs font-bold text-[#005F63] bg-teal-50 hover:bg-teal-100 rounded-lg border border-teal-200 transition-all flex items-center gap-1 cursor-pointer"
                    title="Open Universal Visual Drag-and-Drop Positioning Studio"
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span>Visual Layout</span>
                  </button>
                  <button
                    onClick={() => toggleActive(slide)}
                    className={`p-1.5 rounded-lg transition-colors ${slide.is_active ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'}`}
                    title={slide.is_active ? 'Hide' : 'Show'}
                  >
                    {slide.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => openEdit(slide)}
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(slide)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Slide Form Panel */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-800">
                {editSlide ? 'Edit Banner Slide' : 'Add Banner Slide'}
              </h3>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Internal Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Banner Title / Internal Name</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Homepage Clinical Offer Banner"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670]"
                />
              </div>

              {/* Images */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Desktop Image */}
                <ImageUploader
                  label="Desktop Image (3.15:1)"
                  aspectRatio={3.15 / 1}
                  currentUrl={form.desktop_image instanceof File ? URL.createObjectURL(form.desktop_image) : (form.desktop_image ? getAbsoluteImageUrl(form.desktop_image) : null)}
                  onUpload={(file) => { setForm(f => ({ ...f, desktop_image: file })); setDesktopImageCleared(false); }}
                  onRemove={() => { setForm(f => ({ ...f, desktop_image: null })); setDesktopImageCleared(true); }}
                />

                {/* Mobile Image */}
                <div className="space-y-1.5">
                  <ImageUploader
                    label="Mobile Image (2.27:1 · 2048 × 902 px)"
                    aspectRatio={2048 / 902}
                    disableCrop={true}
                    currentUrl={form.mobile_image instanceof File ? URL.createObjectURL(form.mobile_image) : (form.mobile_image ? getAbsoluteImageUrl(form.mobile_image) : null)}
                    onUpload={handleMobileSlideUpload}
                    onRemove={() => {
                      setForm(f => ({ ...f, mobile_image: null }));
                      setMobileImageCleared(true);
                      setMobileDims(null);
                      setMobileValidationError(null);
                    }}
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
                </div>
              </div>

              {/* Banner Display Mode */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">Banner Display Mode</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, display_mode: 'carousel' }))}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      form.display_mode === 'carousel'
                        ? 'border-[#006670] bg-teal-50/60 ring-1 ring-[#006670]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Option A — Carousel Banner</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">Slides inside the homepage hero carousel.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, display_mode: 'standalone' }))}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      form.display_mode === 'standalone'
                        ? 'border-[#006670] bg-teal-50/60 ring-1 ring-[#006670]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Option B — Standalone Banner</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">Renders independently in a storefront placement.</p>
                  </button>
                </div>
              </div>

              {/* Placement, Target Platform, Order & Scheduling */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {form.display_mode === 'standalone' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Standalone Placement</label>
                    <select
                      value={form.standalone_placement}
                      onChange={e => setForm(f => ({ ...f, standalone_placement: e.target.value as any }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#006670]/30"
                    >
                      <option value="hero">Homepage Hero Area</option>
                      <option value="promotional">Promotional Section</option>
                      <option value="below_most_searched">Below Most Searched</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Target Platform</label>
                  <select
                    value={form.target_platform}
                    onChange={e => setForm(f => ({ ...f, target_platform: e.target.value as BannerTargetPlatform }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#006670]/30"
                  >
                    <option value="both">Website &amp; Mobile App</option>
                    <option value="website">Website Only</option>
                    <option value="app">Mobile App Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Display Order</label>
                  <input
                    type="number"
                    min="0"
                    value={form.sort_order}
                    onChange={e => setForm(f => ({ ...f, sort_order: parseInt(e.target.value, 10) || 0 }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#006670]/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Start Date (Optional)</label>
                  <input
                    type="datetime-local"
                    value={form.start_date}
                    onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#006670]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">End Date (Optional)</label>
                  <input
                    type="datetime-local"
                    value={form.end_date}
                    onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#006670]/30"
                  />
                </div>
              </div>

              {/* Heading */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Heading (Optional)</label>
                <input
                  type="text"
                  value={form.heading}
                  onChange={e => setForm(f => ({ ...f, heading: e.target.value }))}
                  placeholder="e.g. Precision Performance Perfection (leave blank for clean artwork)"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670]"
                />
              </div>

              {/* Subheading */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Sub Heading (Optional)</label>
                <input
                  type="text"
                  value={form.subheading}
                  onChange={e => setForm(f => ({ ...f, subheading: e.target.value }))}
                  placeholder="Supporting text (or leave blank)"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670]"
                />
              </div>

              {/* CTA */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">CTA Button Text (Optional)</label>
                  <input
                    type="text"
                    value={form.cta_text}
                    onChange={e => setForm(f => ({ ...f, cta_text: e.target.value }))}
                    placeholder="Leave blank for no button"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">CTA Link</label>
                  <input
                    type="text"
                    value={form.cta_link}
                    onChange={e => setForm(f => ({ ...f, cta_link: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#006670]/30 focus:border-[#006670]"
                  />
                </div>
              </div>

              {/* Active */}
              <label className="flex items-center gap-3 cursor-pointer">
                <div
                  onClick={() => setForm(f => ({ ...f, is_active: !f.is_active }))}
                  className={`relative w-10 h-5 rounded-full transition-colors ${form.is_active ? 'bg-[#006670]' : 'bg-slate-300'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_active ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-sm font-medium text-slate-700">Active (visible on homepage)</span>
              </label>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-200">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 bg-[#006670] text-white text-sm font-semibold rounded-lg hover:bg-[#004e56] disabled:opacity-50 transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving…' : 'Save Slide'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Slide"
        message={`Delete "${deleteTarget?.heading || 'this slide'}"? This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Universal Visual Editor for Hero Slide */}
      <UniversalBannerEditorModal
        isOpen={visualEditorSlide !== null}
        bannerTitle={visualEditorSlide?.heading || 'Hero Banner Slide'}
        bannerType="hero"
        initialLayout={visualEditorSlide?.visual_layout}
        bannerRawData={visualEditorSlide || {}}
        onClose={() => setVisualEditorSlide(null)}
        onSave={handleSaveSlideVisualLayout}
      />

      {/* Universal Visual Editor for Announcement Promo Banner */}
      <UniversalBannerEditorModal
        isOpen={visualEditorPromo !== null}
        bannerTitle={visualEditorPromo?.title || 'Homepage Top Promo Banner'}
        bannerType="promo_strip"
        initialLayout={visualEditorPromo?.visual_layout}
        bannerRawData={visualEditorPromo || {}}
        onClose={() => setVisualEditorPromo(null)}
        onSave={handleSavePromoVisualLayout}
      />
    </div>
  );
};

export default HeroManager;
