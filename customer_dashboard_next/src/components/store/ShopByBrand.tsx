'use client';

import React, { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Autoplay } from 'swiper/modules';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { ShopByBrandCard, ShopByBrandItem } from '@/components/store/ShopByBrandCard';

import 'swiper/css';
import 'swiper/css/navigation';

export interface ShopByBrandSectionSettings {
  title?: string;
  is_active?: boolean;
  max_brands?: number;
  display_order?: number;
  view_all_url?: string;
  show_product_count?: boolean;
  bg_color?: string;
}

interface ShopByBrandProps {
  initialBrands?: ShopByBrandItem[];
  settings?: ShopByBrandSectionSettings;
  backendLoaded?: boolean;
}

/**
 * Homepage 'Shop by Brand' carousel positioned directly below Trending Products.
 * Shares carousel navigation & typography structure with Trending Products / New Arrivals
 * and never renders dummy brands or fabricated logos.
 */
export default function ShopByBrand({
  initialBrands = [],
  settings: initialSettings = {},
  backendLoaded = false,
}: ShopByBrandProps) {
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const [brandsState, setBrandsState] = useState<ShopByBrandItem[]>(initialBrands);
  const [settings, setSettings] = useState<ShopByBrandSectionSettings>(initialSettings);

  useEffect(() => {
    if (backendLoaded) {
      setBrandsState(initialBrands);
      setSettings(initialSettings);
    }
  }, [initialBrands, initialSettings, backendLoaded]);

  useEffect(() => {
    let active = true;
    api
      .get('homepage/shop-by-brand/')
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data ?? res.data;
        if (payload && typeof payload === 'object') {
          if (payload.settings) setSettings(payload.settings);
          if (Array.isArray(payload.brands)) setBrandsState(payload.brands);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (settings.is_active === false) {
    return null;
  }

  const validBrands = brandsState.filter((b) => b && b.brand_slug && b.brand_name);
  if (validBrands.length === 0) {
    return null;
  }

  const sectionTitle = settings.title || 'Shop by Brand';
  const viewAllUrl = settings.view_all_url || '/shop-by-brand';
  const showProductCount = settings.show_product_count !== false;
  const bgColor = settings.bg_color || '#FAFAF7';

  return (
    <section
      className="w-full py-10 sm:py-12 relative overflow-hidden transition-colors"
      style={{ backgroundColor: bgColor }}
      aria-label={sectionTitle}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Row matching Trending Products */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
            <h2 className="text-2xl sm:text-[28px] lg:text-[32px] font-black text-slate-900 tracking-tight font-display">
              {sectionTitle}
            </h2>
          </div>

          <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
            {viewAllUrl && (
              <Link
                href={viewAllUrl}
                className="group inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#006670] hover:text-[#004e56] transition-colors"
              >
                <span>View All</span>
                <span className="text-[11px] font-extrabold tracking-tighter transition-transform group-hover:translate-x-0.5">
                  &gt;&gt;
                </span>
              </Link>
            )}

            <div className="flex items-center gap-1.5">
              <button
                ref={prevRef}
                className="w-8 h-8 rounded-full bg-white border border-slate-200/80 shadow-2xs hover:bg-slate-50 hover:border-slate-300 text-slate-700 flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Previous brands"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                ref={nextRef}
                className="w-8 h-8 rounded-full bg-white border border-slate-200/80 shadow-2xs hover:bg-slate-50 hover:border-slate-300 text-slate-700 flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Next brands"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Brand Carousel */}
        <div className="relative">
          <Swiper
            modules={[Navigation, Autoplay]}
            navigation={{
              prevEl: prevRef.current,
              nextEl: nextRef.current,
            }}
            onBeforeInit={(swiper) => {
              if (swiper.params.navigation && typeof swiper.params.navigation !== 'boolean') {
                swiper.params.navigation.prevEl = prevRef.current;
                swiper.params.navigation.nextEl = nextRef.current;
              }
            }}
            autoplay={{
              delay: 5500,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }}
            spaceBetween={14}
            breakpoints={{
              0: { slidesPerView: 2.3, spaceBetween: 10 },
              480: { slidesPerView: 3.1, spaceBetween: 12 },
              640: { slidesPerView: 4.2, spaceBetween: 14 },
              768: { slidesPerView: 4.8, spaceBetween: 14 },
              1024: { slidesPerView: 6.2, spaceBetween: 16 },
              1280: { slidesPerView: 6.8, spaceBetween: 16 },
            }}
            className="!overflow-visible"
          >
            {validBrands.map((brandItem, idx) => (
              <SwiperSlide key={`${brandItem.id}-${idx}`} className="h-auto">
                <ShopByBrandCard item={brandItem} showProductCount={showProductCount} />
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      </div>
    </section>
  );
}
