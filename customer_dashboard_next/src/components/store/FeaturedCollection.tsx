'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { api, getAbsoluteImageUrl } from '@/lib/api';
import { getFontFamilyCss } from '@/lib/bannerFonts';

export interface FeaturedCollectionData {
  id: string;
  title: string;
  description: string;
  image?: string | null;
  image_url?: string | null;
  mobile_image?: string | null;
  mobile_image_url?: string | null;
  banner_layout?: 'split' | 'background' | 'solid';
  content_width?: 'small' | 'medium' | 'large' | 'full' | 'narrow' | 'wide';
  horizontal_alignment?: 'left' | 'center' | 'right';
  vertical_alignment?: 'top' | 'center' | 'bottom';
  badge_text?: string;
  offer_text?: string;
  secondary_text?: string;
  font_family?: string;
  cta_text?: string;
  cta_action_type?: string;
  cta_target_id?: string;
  cta_url?: string;
  cta_style?: 'filled' | 'outline' | 'ghost';
  cta_open_in_new_tab?: boolean;
  heading_size?: 'medium' | 'large' | 'xlarge' | 'jumbo' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  heading_weight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold' | 'black';
  heading_color?: string;
  description_color?: string;
  badge_color?: string;
  badge_bg_color?: string;
  cta_bg_color?: string;
  cta_text_color?: string;
  cta_border_color?: string;
  bg_color?: string;
  image_position?: 'left' | 'right' | 'center';
  image_fit?: 'cover' | 'contain';
  overlay_gradient?: 'none' | 'left' | 'right' | 'top' | 'bottom' | 'radial' | 'dark' | 'light' | 'teal';
  overlay_opacity?: number;
  is_visible?: boolean;
  sort_order?: number;
  start_date?: string | null;
  end_date?: string | null;
  items?: any[];
}

interface FeaturedCollectionProps {
  initialCollections?: FeaturedCollectionData[];
}

const FeaturedCollection: React.FC<FeaturedCollectionProps> = ({ initialCollections }) => {
  const getVisibleList = (list?: FeaturedCollectionData[]) => {
    if (!Array.isArray(list)) return [];
    return list.filter((c) => c.is_visible !== false);
  };

  const [collections, setCollections] = useState<FeaturedCollectionData[]>(() => getVisibleList(initialCollections));
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [hasLoaded, setHasLoaded] = useState<boolean>(initialCollections !== undefined);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchCollections = () => {
    api.get('homepage/featured-collections/')
      .then(res => {
        const data = res.data?.data ?? res.data?.results ?? res.data ?? [];
        const visible = getVisibleList(data);
        setCollections(visible);
        setHasLoaded(true);
      })
      .catch(() => {
        setHasLoaded(true);
      });
  };

  useEffect(() => {
    fetchCollections();
    const handleUpdate = () => fetchCollections();
    window.addEventListener('featured-collections-updated', handleUpdate);
    return () => window.removeEventListener('featured-collections-updated', handleUpdate);
  }, []);

  // Carousel auto-play timer (cycles every 3s if more than 1 banner and not paused)
  useEffect(() => {
    if (collections.length <= 1 || isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setActiveIndex(prev => (prev + 1) % collections.length);
    }, 3000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [collections.length, isPaused]);

  if (hasLoaded && collections.length === 0) {
    return null;
  }

  const activeCollection: FeaturedCollectionData = collections[activeIndex] || collections[0] || {
    id: 'default',
    title: 'Advanced Solutions for Every Practice',
    description: 'Engineered for precision. Designed for comfort. Built to elevate patient care.',
  };

  const goToPrev = () => {
    setActiveIndex(prev => (prev === 0 ? collections.length - 1 : prev - 1));
  };

  const goToNext = () => {
    setActiveIndex(prev => (prev + 1) % collections.length);
  };

  // Layout & Alignment resolution
  const layout = activeCollection.banner_layout || 'split';
  const imgPos = activeCollection.image_position === 'left' ? 'left' : 'right';
  const imgFit = activeCollection.image_fit || 'contain';
  const hAlign = (activeCollection.horizontal_alignment === 'center' || activeCollection.horizontal_alignment === 'right')
    ? activeCollection.horizontal_alignment
    : 'left';
  const vAlign = (activeCollection.vertical_alignment === 'top' || activeCollection.vertical_alignment === 'bottom')
    ? activeCollection.vertical_alignment
    : 'center';

  const headingSizeKey = activeCollection.heading_size;
  const headingSizeClass = {
    sm: 'text-2xl sm:text-3xl lg:text-4xl',
    md: 'text-3xl sm:text-4xl lg:text-5xl',
    medium: 'text-3xl sm:text-4xl lg:text-5xl',
    lg: 'text-4xl sm:text-5xl lg:text-6xl',
    large: 'text-4xl sm:text-5xl lg:text-6xl',
    xl: 'text-5xl sm:text-6xl lg:text-7xl',
    xlarge: 'text-5xl sm:text-6xl lg:text-7xl',
    '2xl': 'text-6xl sm:text-7xl lg:text-8xl',
    jumbo: 'text-6xl sm:text-7xl lg:text-8xl',
  }[headingSizeKey || 'lg'] || 'text-4xl sm:text-5xl lg:text-6xl';

  const headingWeightKey = activeCollection.heading_weight;
  const headingWeightClass = {
    normal: 'font-normal',
    medium: 'font-medium',
    semibold: 'font-semibold',
    bold: 'font-bold',
    extrabold: 'font-black',
    black: 'font-black',
  }[headingWeightKey || 'black'] || 'font-black';

  const rawWidth = activeCollection.content_width;
  const contentWidthClass = {
    narrow: 'max-w-xl',
    small: 'max-w-xl',
    medium: 'max-w-2xl',
    wide: 'max-w-4xl',
    large: 'max-w-4xl',
    full: 'max-w-full',
  }[rawWidth || 'medium'] || 'max-w-2xl';

  const verticalAlignClass = {
    top: 'justify-start pt-10 sm:pt-14 pb-20',
    center: 'justify-center py-12 sm:py-16',
    bottom: 'justify-end pt-20 pb-10 sm:pb-14',
  }[vAlign];

  const rawDesktop = activeCollection.image_url || activeCollection.image;
  const desktopImage = rawDesktop ? getAbsoluteImageUrl(rawDesktop) : '/images/hero_equipment.png';
  const rawMobile = activeCollection.mobile_image_url || activeCollection.mobile_image;
  const mobileImage = rawMobile ? getAbsoluteImageUrl(rawMobile) : null;

  // Background gradient overlay for full-background mode
  const getOverlayStyle = () => {
    const opacity = (activeCollection.overlay_opacity ?? 40) / 100;
    const type = activeCollection.overlay_gradient || 'left';
    switch (type) {
      case 'left':
        return `linear-gradient(to right, rgba(0,0,0,${Math.min(0.95, opacity * 1.5)}) 0%, rgba(0,0,0,${opacity}) 55%, rgba(0,0,0,0.05) 100%)`;
      case 'right':
        return `linear-gradient(to left, rgba(0,0,0,${Math.min(0.95, opacity * 1.5)}) 0%, rgba(0,0,0,${opacity}) 55%, rgba(0,0,0,0.05) 100%)`;
      case 'top':
        return `linear-gradient(to bottom, rgba(0,0,0,${Math.min(0.95, opacity * 1.5)}) 0%, rgba(0,0,0,${opacity}) 55%, rgba(0,0,0,0.05) 100%)`;
      case 'bottom':
        return `linear-gradient(to top, rgba(0,0,0,${Math.min(0.95, opacity * 1.5)}) 0%, rgba(0,0,0,${opacity}) 55%, rgba(0,0,0,0.05) 100%)`;
      case 'dark':
        return `rgba(0,0,0,${opacity})`;
      case 'radial':
        return `radial-gradient(circle at center, rgba(0,0,0,${opacity * 0.4}) 0%, rgba(0,0,0,${Math.min(0.95, opacity * 1.4)}) 100%)`;
      case 'teal':
        return `linear-gradient(135deg, rgba(0,102,112,${opacity}) 0%, rgba(15,23,42,${Math.min(0.95, opacity * 1.4)}) 100%)`;
      case 'none':
      default:
        return 'transparent';
    }
  };

  // CTA button style builder
  const renderCtaButton = () => {
    const ctaText = activeCollection.cta_text?.trim();
    if (!ctaText) return null;
    const ctaUrl = activeCollection.cta_url || '/offers';
    const ctaStyle = activeCollection.cta_style || 'filled';
    const targetBlank = activeCollection.cta_open_in_new_tab;

    const customBg = activeCollection.cta_bg_color;
    const customText = activeCollection.cta_text_color;
    const customBorder = activeCollection.cta_border_color;

    let baseClasses = 'group inline-flex items-center gap-3 px-8 py-4 rounded-full font-bold text-sm sm:text-base transition-all duration-300 transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer select-none';

    let inlineStyle: React.CSSProperties = {};

    if (ctaStyle === 'filled') {
      baseClasses += ' shadow-lg hover:shadow-xl';
      inlineStyle = {
        backgroundColor: customBg || '#006670',
        color: customText || '#FFFFFF',
      };
    } else if (ctaStyle === 'outline') {
      baseClasses += ' border-2 backdrop-blur-sm hover:bg-white/10';
      inlineStyle = {
        borderColor: customBorder || '#006670',
        color: customText || customBorder || '#006670',
      };
    } else {
      // ghost
      baseClasses += ' hover:underline px-2 py-2';
      inlineStyle = {
        color: customText || '#006670',
      };
    }

    return (
      <Link
        href={ctaUrl}
        target={targetBlank ? '_blank' : undefined}
        rel={targetBlank ? 'noopener noreferrer' : undefined}
        className={baseClasses}
        style={inlineStyle}
      >
        <span>{ctaText}</span>
        {targetBlank ? (
          <ExternalLink className="w-4 h-4 transition-transform group-hover:scale-110" />
        ) : (
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1.5" />
        )}
      </Link>
    );
  };

  const hasContent = Boolean(
    activeCollection.title?.trim() ||
    activeCollection.description?.trim() ||
    activeCollection.cta_text?.trim() ||
    activeCollection.badge_text?.trim() ||
    activeCollection.offer_text?.trim()
  );

  return (
    <section
      id="featured-collection-banner"
      aria-label="Promotional Banner"
      className="w-full relative overflow-hidden select-none"
      style={{
        backgroundColor: activeCollection.bg_color || '#E8F5F4',
        fontFamily: getFontFamilyCss(activeCollection.font_family),
      }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* ─────────────────────────────────────────────────────────────
          LAYOUT OPTION 1: PURE GRAPHIC ARTWORK (NO TEXT OVERLAYS)
          Guarantees 100% flush fit from left to right with 0 side borders.
          Fitting / padding is allowed strictly at the top and bottom.
      ───────────────────────────────────────────────────────────── */}
      {!hasContent ? (
        <div className="w-full relative flex items-center justify-center overflow-hidden">
          {activeCollection.cta_url ? (
            <Link
              href={activeCollection.cta_url}
              target={activeCollection.cta_open_in_new_tab ? '_blank' : undefined}
              rel={activeCollection.cta_open_in_new_tab ? 'noopener noreferrer' : undefined}
              className="w-full block cursor-pointer select-none"
            >
              <picture className="w-full flex items-center justify-center" style={{ width: '100%', minWidth: '100%' }}>
                {mobileImage && mobileImage !== desktopImage && (
                  <source media="(max-width: 768px)" srcSet={mobileImage} />
                )}
                <img
                  src={desktopImage}
                  alt="FAAZO Promotional Banner"
                  className="w-full h-auto object-contain object-center block"
                  style={{ width: '100%', minWidth: '100%', maxWidth: '100%', display: 'block' }}
                />
              </picture>
            </Link>
          ) : (
            <picture className="w-full flex items-center justify-center" style={{ width: '100%', minWidth: '100%' }}>
              {mobileImage && mobileImage !== desktopImage && (
                <source media="(max-width: 768px)" srcSet={mobileImage} />
              )}
              <img
                src={desktopImage}
                alt="FAAZO Promotional Banner"
                className="w-full h-auto object-contain object-center block"
                style={{ width: '100%', minWidth: '100%', maxWidth: '100%', display: 'block' }}
              />
            </picture>
          )}
        </div>
      ) : layout === 'split' ? (
        /* ─────────────────────────────────────────────────────────────
            LAYOUT OPTION 2: SPLIT IMAGE + CONTENT
        ───────────────────────────────────────────────────────────── */
        <div className="w-full min-h-[460px] lg:min-h-[540px] grid grid-cols-1 lg:grid-cols-12 items-stretch relative">
          {/* Ambient Background Mesh */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40 mix-blend-multiply"
            style={{
              backgroundImage: 'radial-gradient(at 15% 15%, rgba(0, 102, 112, 0.12) 0px, transparent 60%), radial-gradient(at 85% 85%, rgba(13, 148, 136, 0.1) 0px, transparent 60%)',
            }}
          />

          {/* Content Column */}
          <div
            className={`w-full flex flex-col ${verticalAlignClass} ${hAlign === 'center' ? 'text-center items-center' : hAlign === 'right' ? 'text-right items-end' : 'text-left items-start'
              } px-6 sm:px-12 lg:px-16 xl:px-20 z-10 lg:col-span-6 ${imgPos === 'left' ? 'order-1 lg:order-2' : 'order-1 lg:order-1'
              }`}
          >
            <div
              className={`w-full flex flex-col ${contentWidthClass} ${hAlign === 'center' ? 'items-center text-center mx-auto' : hAlign === 'right' ? 'items-end text-right ml-auto' : 'items-start text-left mr-auto'
                }`}
            >
              {/* Badge & Offer Pill row */}
              <div
                className={`flex flex-wrap items-center gap-2.5 mb-4 ${hAlign === 'center' ? 'justify-center' : hAlign === 'right' ? 'justify-end' : 'justify-start'
                  }`}
              >
                {activeCollection.badge_text ? (
                  <div
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black tracking-wider uppercase"
                    style={{
                      backgroundColor: activeCollection.badge_bg_color || 'rgba(0, 102, 112, 0.12)',
                      color: activeCollection.badge_color || '#006670',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{activeCollection.badge_text}</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#006670]/10 border border-[#006670]/20 text-[#006670] text-xs font-black tracking-wider uppercase">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>FEATURED COLLECTION</span>
                  </div>
                )}

                {activeCollection.offer_text && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-extrabold tracking-wide uppercase shadow-sm">
                    {activeCollection.offer_text}
                  </span>
                )}
              </div>

              {/* Main Headline */}
              {activeCollection.title && (
                <h2
                  className={`${headingSizeClass} ${headingWeightClass} tracking-tight font-display mb-4 leading-[1.08] break-words ${hAlign === 'center' ? 'text-center' : hAlign === 'right' ? 'text-right' : 'text-left'
                    }`}
                  style={{ color: activeCollection.heading_color || '#0F172A' }}
                >
                  {activeCollection.title}
                </h2>
              )}

              {/* Description */}
              {activeCollection.description && (
                <p
                  className={`text-base sm:text-lg mb-8 leading-relaxed font-normal opacity-90 ${hAlign === 'center' ? 'text-center mx-auto' : hAlign === 'right' ? 'text-right ml-auto' : 'text-left mr-auto'
                    }`}
                  style={{ color: activeCollection.description_color || '#334155' }}
                >
                  {activeCollection.description}
                </p>
              )}

              {/* Call to Action */}
              <div
                className={`flex flex-col gap-2 ${hAlign === 'center' ? 'items-center' : hAlign === 'right' ? 'items-end' : 'items-start'
                  }`}
              >
                {renderCtaButton()}
                {activeCollection.secondary_text && (
                  <span className="text-xs text-slate-500 font-medium pl-1 mt-1">
                    {activeCollection.secondary_text}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Visual Column */}
          <div
            className={`w-full relative min-h-[340px] sm:min-h-[420px] lg:min-h-full flex items-center justify-center overflow-hidden lg:col-span-6 ${imgPos === 'left' ? 'order-2 lg:order-1' : 'order-2 lg:order-2'
              }`}
          >
            <picture className="w-full flex items-center justify-center" style={{ width: '100%', minWidth: '100%' }}>
              {mobileImage && mobileImage !== desktopImage && (
                <source media="(max-width: 768px)" srcSet={mobileImage} />
              )}
              <img
                src={desktopImage}
                alt={activeCollection.title || 'Featured Collection'}
                className="w-full h-auto object-contain object-center block"
                style={{ width: '100%', minWidth: '100%', maxWidth: '100%', display: 'block' }}
              />
            </picture>
          </div>
        </div>
      ) : (
        /* ─────────────────────────────────────────────────────────────
            LAYOUT OPTION 3: FULL BACKGROUND IMAGE WITH TEXT OVERLAY
            Image spans 100% width flush to left & right with 0 side borders.
        ───────────────────────────────────────────────────────────── */
        <div className="w-full min-h-[440px] sm:min-h-[500px] lg:min-h-[560px] relative flex flex-col justify-center overflow-hidden">
          {/* Full bleed background picture */}
          <div className="absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden pointer-events-none">
            <picture className="w-full flex items-center justify-center" style={{ width: '100%', minWidth: '100%' }}>
              {mobileImage && mobileImage !== desktopImage && (
                <source media="(max-width: 768px)" srcSet={mobileImage} />
              )}
              <img
                src={desktopImage}
                alt={activeCollection.title || 'Featured Collection'}
                className="w-full h-auto object-contain object-center block"
                style={{ width: '100%', minWidth: '100%', maxWidth: '100%', display: 'block' }}
              />
            </picture>
          </div>

          {/* Configurable Overlay Gradient */}
          <div
            className="absolute inset-0 pointer-events-none z-[1]"
            style={{ background: getOverlayStyle() }}
          />

          {/* Content Wrapper */}
          <div className={`w-full h-full min-h-[480px] sm:min-h-[540px] lg:min-h-[600px] relative z-10 px-6 sm:px-12 lg:px-20 flex flex-col ${verticalAlignClass}`}>
            <div
              className={`w-full flex flex-col ${contentWidthClass} ${hAlign === 'center' ? 'text-center items-center mx-auto' : hAlign === 'right' ? 'text-right items-end ml-auto' : 'text-left items-start mr-auto'
                }`}
            >
              {/* Badge & Offer Pill */}
              <div
                className={`flex flex-wrap items-center gap-2.5 mb-4 ${hAlign === 'center' ? 'justify-center' : hAlign === 'right' ? 'justify-end' : 'justify-start'
                  }`}
              >
                {activeCollection.badge_text ? (
                  <div
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black tracking-wider uppercase backdrop-blur-md"
                    style={{
                      backgroundColor: activeCollection.badge_bg_color || 'rgba(255, 255, 255, 0.2)',
                      color: activeCollection.badge_color || '#FFFFFF',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{activeCollection.badge_text}</span>
                  </div>
                ) : null}

                {activeCollection.offer_text && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-extrabold tracking-wide uppercase shadow-md">
                    {activeCollection.offer_text}
                  </span>
                )}
              </div>

              {/* Main Headline */}
              {activeCollection.title && activeCollection.title.trim().length > 0 && (
                <h2
                  className={`${headingSizeClass} ${headingWeightClass} tracking-tight font-display mb-4 leading-[1.08] break-words drop-shadow-sm ${hAlign === 'center' ? 'text-center' : hAlign === 'right' ? 'text-right' : 'text-left'
                    }`}
                  style={{ color: activeCollection.heading_color || '#FFFFFF' }}
                >
                  {activeCollection.title}
                </h2>
              )}

              {/* Description */}
              {activeCollection.description && activeCollection.description.trim().length > 0 && (
                <p
                  className={`text-base sm:text-lg mb-8 leading-relaxed font-normal opacity-95 drop-shadow-sm ${hAlign === 'center' ? 'text-center mx-auto' : hAlign === 'right' ? 'text-right ml-auto' : 'text-left mr-auto'
                    }`}
                  style={{ color: activeCollection.description_color || '#F1F5F9' }}
                >
                  {activeCollection.description}
                </p>
              )}

              {/* CTA */}
              {(activeCollection.cta_text?.trim() || activeCollection.secondary_text?.trim()) && (
                <div
                  className={`flex flex-col gap-2 ${hAlign === 'center' ? 'items-center' : hAlign === 'right' ? 'items-end' : 'items-start'
                    }`}
                >
                  {renderCtaButton()}
                  {activeCollection.secondary_text && (
                    <span className="text-xs text-white/80 font-medium pl-1 mt-1 drop-shadow-sm">
                      {activeCollection.secondary_text}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          LAYOUT OPTION C: SOLID / GRADIENT MINIMAL
      ───────────────────────────────────────────────────────────── */}
      {layout === 'solid' && (
        <div className="w-full min-h-[420px] sm:min-h-[480px] relative flex flex-col justify-stretch px-6 sm:px-12 lg:px-20">
          <div className={`w-full h-full min-h-[420px] sm:min-h-[480px] flex flex-col ${verticalAlignClass} z-10`}>
            <div
              className={`w-full flex flex-col ${contentWidthClass} ${hAlign === 'center' ? 'text-center items-center mx-auto' : hAlign === 'right' ? 'text-right items-end ml-auto' : 'text-left items-start mr-auto'
                }`}
            >
              {/* Badges */}
              <div
                className={`flex flex-wrap items-center gap-2.5 mb-5 ${hAlign === 'center' ? 'justify-center' : hAlign === 'right' ? 'justify-end' : 'justify-start'
                  }`}
              >
                {activeCollection.badge_text && (
                  <div
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black tracking-wider uppercase"
                    style={{
                      backgroundColor: activeCollection.badge_bg_color || 'rgba(0, 102, 112, 0.12)',
                      color: activeCollection.badge_color || '#006670',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{activeCollection.badge_text}</span>
                  </div>
                )}
                {activeCollection.offer_text && (
                  <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-amber-500 text-white text-xs font-extrabold tracking-wide uppercase shadow-sm">
                    {activeCollection.offer_text}
                  </span>
                )}
              </div>

              {/* Headline */}
              {activeCollection.title && activeCollection.title.trim().length > 0 && (
                <h2
                  className={`${headingSizeClass} ${headingWeightClass} tracking-tight font-display mb-4 leading-[1.08] break-words ${hAlign === 'center' ? 'text-center' : hAlign === 'right' ? 'text-right' : 'text-left'
                    }`}
                  style={{ color: activeCollection.heading_color || '#0F172A' }}
                >
                  {activeCollection.title}
                </h2>
              )}

              {/* Description */}
              {activeCollection.description && (
                <p
                  className={`text-base sm:text-lg mb-8 leading-relaxed font-normal opacity-90 ${hAlign === 'center' ? 'text-center mx-auto' : hAlign === 'right' ? 'text-right ml-auto' : 'text-left mr-auto'
                    }`}
                  style={{ color: activeCollection.description_color || '#334155' }}
                >
                  {activeCollection.description}
                </p>
              )}

              {/* CTA */}
              {(activeCollection.cta_text?.trim() || activeCollection.secondary_text?.trim()) && (
                <div
                  className={`flex flex-col gap-2 ${hAlign === 'center' ? 'items-center' : hAlign === 'right' ? 'items-end' : 'items-start'
                    }`}
                >
                  {renderCtaButton()}
                  {activeCollection.secondary_text && (
                    <span className="text-xs text-slate-500 font-medium pl-1 mt-1">
                      {activeCollection.secondary_text}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MULTI-BANNER CAROUSEL CONTROLS (Only when > 1 banner)
      ───────────────────────────────────────────────────────────── */}
      {collections.length > 1 && (
        <>
          {/* Previous Slide Button */}
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Previous Banner"
            className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 hover:bg-white text-slate-800 shadow-md hover:shadow-lg flex items-center justify-center transition-all duration-200 z-20 backdrop-blur-sm group cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6 transition-transform group-hover:-translate-x-0.5" />
          </button>

          {/* Next Slide Button */}
          <button
            type="button"
            onClick={goToNext}
            aria-label="Next Banner"
            className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 hover:bg-white text-slate-800 shadow-md hover:shadow-lg flex items-center justify-center transition-all duration-200 z-20 backdrop-blur-sm group cursor-pointer"
          >
            <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-0.5" />
          </button>

          {/* Pagination Indicators / Dots */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20 bg-black/20 hover:bg-black/30 backdrop-blur-md px-3.5 py-1.5 rounded-full transition-colors">
            {collections.map((coll, idx) => (
              <button
                key={coll.id || idx}
                onClick={() => setActiveIndex(idx)}
                aria-label={`Go to slide ${idx + 1}: ${coll.title}`}
                className={`transition-all duration-300 rounded-full cursor-pointer ${idx === activeIndex
                  ? 'w-7 h-2 bg-white shadow-sm'
                  : 'w-2 h-2 bg-white/50 hover:bg-white/80'
                  }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default FeaturedCollection;
