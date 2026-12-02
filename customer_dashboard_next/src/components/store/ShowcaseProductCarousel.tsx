'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Autoplay } from 'swiper/modules';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ShowcaseProductCard, ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';

import 'swiper/css';
import 'swiper/css/navigation';

export interface ShowcaseCarouselSectionProps {
  sectionTitle: string;
  sectionSubtitle?: string;
  viewAllUrl?: string;
  viewAllLabel?: string;
  disableNavigation?: boolean;
  actionFor?: (product: ShowcaseProductItem) => { label: string; run: () => void };
  wishlistFor?: (product: ShowcaseProductItem) => { selected: boolean; toggle: () => void };
  bgColor?: string;
  showBadge?: boolean;
  defaultBadgeText?: string;
  products: ShowcaseProductItem[];
  emptyMessage?: string;
  ariaLabel?: string;
}

/**
 * Shared showcase carousel shell matching the exact layout, typography,
 * breakpoints, navigation arrows, and ShowcaseProductCard of New Arrivals.
 */
export const ShowcaseProductCarousel: React.FC<ShowcaseCarouselSectionProps> = ({
  sectionTitle,
  sectionSubtitle,
  viewAllUrl = '/new-arrivals',
  viewAllLabel = 'View All',
  disableNavigation = false,
  wishlistFor,
  actionFor,
  bgColor = '#FEF9E7',
  showBadge = true,
  defaultBadgeText = '',
  products,
  emptyMessage,
  ariaLabel,
}) => {
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const hasProducts = products.length > 0;
  if (!hasProducts && !emptyMessage) {
    return null;
  }

  return (
    <section
      className="w-full py-10 sm:py-12 relative overflow-hidden transition-colors"
      style={{ backgroundColor: bgColor }}
      aria-label={ariaLabel || sectionTitle}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
              <h2 className="text-2xl sm:text-[28px] lg:text-[32px] font-black text-slate-900 tracking-tight font-display">
                {sectionTitle}
              </h2>
            </div>
            {sectionSubtitle && (
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 pl-4.5">
                {sectionSubtitle}
              </p>
            )}
          </div>

          {/* Right Header Navigation & View All */}
          <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
            {viewAllUrl && (
              <Link
                href={viewAllUrl}
                className="group inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#006670] hover:text-[#004e56] transition-colors"
              >
                <span>{viewAllLabel}</span>
                <span className="text-[11px] font-extrabold tracking-tighter transition-transform group-hover:translate-x-0.5">
                  &gt;&gt;
                </span>
              </Link>
            )}

            {hasProducts && <div className="flex items-center gap-1.5">
              <button
                ref={prevRef}
                className="w-8 h-8 rounded-full bg-white border border-slate-200/80 shadow-2xs hover:bg-slate-50 hover:border-slate-300 text-slate-700 flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                ref={nextRef}
                className="w-8 h-8 rounded-full bg-white border border-slate-200/80 shadow-2xs hover:bg-slate-50 hover:border-slate-300 text-slate-700 flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Next slide"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>}
          </div>
        </div>

        {/* Product Carousel */}
        {hasProducts ? <div className="relative">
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
              delay: 5000,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }}
            spaceBetween={14}
            breakpoints={{
              0: { slidesPerView: 1.8, spaceBetween: 10 },
              480: { slidesPerView: 2.3, spaceBetween: 12 },
              640: { slidesPerView: 3.2, spaceBetween: 14 },
              768: { slidesPerView: 3.8, spaceBetween: 14 },
              1024: { slidesPerView: 4.8, spaceBetween: 16 },
              1280: { slidesPerView: 5.8, spaceBetween: 16 },
            }}
            className="!overflow-visible"
          >
            {products.map((prod, idx) => (
              <SwiperSlide key={`${prod.id}-${idx}`} className="h-auto">
                <ShowcaseProductCard
                  product={prod}
                  disableNavigation={disableNavigation}
                  wishlist={wishlistFor?.(prod)}
                  action={actionFor?.(prod)}
                  showBadge={showBadge}
                  defaultBadgeText={defaultBadgeText}
                />
              </SwiperSlide>
            ))}
          </Swiper>
        </div> : <p className="pl-4 text-sm text-slate-500">{emptyMessage}</p>}
      </div>
    </section>
  );
};
