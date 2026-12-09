'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Autoplay } from 'swiper/modules';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PreservedBannerImage } from '@/components/store/banner/PreservedBannerImage';
import { api } from '@/lib/api';

import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

export interface WebinarBannerData {
  id: string;
  title?: string;
  desktop_image_url?: string | null;
  mobile_image_url?: string | null;
  destination_url?: string | null;
  display_mode?: 'carousel' | 'standalone';
  placement?: 'carousel' | 'after_daily_offers' | 'after_brands' | 'below' | 'before_footer' | 'hero';
  target_platform?: 'both' | 'website' | 'app';
  status?: 'draft' | 'published';
  is_active?: boolean;
  sort_order?: number;
}

export interface WebinarBannerCompositeData {
  is_section_enabled?: boolean;
  banners?: WebinarBannerData[];
}

/**
 * Shared image-only renderer used by both the public homepage and Admin preview.
 * Preserves full original artwork without cropping, stretching, zoom, or HTML overlays.
 */
export const WebinarBannerArtwork: React.FC<{
  banner: WebinarBannerData;
  viewportMode?: 'responsive' | 'desktop' | 'mobile';
  priority?: boolean;
  disableNavigation?: boolean;
}> = ({
  banner,
  viewportMode = 'responsive',
  priority = false,
  disableNavigation = false,
}) => {
  const desktopSrc = banner.desktop_image_url || '';
  const mobileSrc = banner.mobile_image_url || '';
  const primarySrc = desktopSrc || mobileSrc;
  const alt = desktopSrc === '/images/faazo-clinical-equipment-banner.webp'
    ? 'Equip your dental practice. Explore clinical equipment.'
    : 'Upcoming Webinar & Event Banner';

  if (!primarySrc) return null;

  const hasDistinctMobile = Boolean(mobileSrc && desktopSrc && mobileSrc !== desktopSrc);

  const renderArtwork = () => {
    if (viewportMode === 'mobile') {
      const mSrc = mobileSrc || desktopSrc;
      const isDedicatedMobile = Boolean(mobileSrc);
      return (
        <PreservedBannerImage
          key={`mobile-${mSrc}`}
          src={mSrc}
          alt={banner.title || alt}
          aspectRatio="2048/902"
          aspectRatioFallback="2048/902"
          backgroundColor={isDedicatedMobile ? undefined : '#E2F4EF'}
          objectFit={isDedicatedMobile ? 'cover' : 'contain'}
          priority={priority}
          containerClassName="rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
        />
      );
    }

    if (viewportMode === 'desktop') {
      const dSrc = desktopSrc || mobileSrc;
      return (
        <PreservedBannerImage
          key={`desktop-${dSrc}`}
          src={dSrc}
          alt={banner.title || alt}
          aspectRatio="45/10"
          aspectRatioFallback="45/10"
          objectFit="contain"
          priority={priority}
          containerClassName="rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
        />
      );
    }

    if (hasDistinctMobile) {
      return (
        <>
          <div className="hidden sm:block w-full">
            <PreservedBannerImage
              key={`resp-desk-${desktopSrc}`}
              src={desktopSrc}
              alt={banner.title || alt}
              aspectRatio="45/10"
              aspectRatioFallback="45/10"
              objectFit="contain"
              priority={priority}
              containerClassName="rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
            />
          </div>
          <div className="block sm:hidden w-full">
            <PreservedBannerImage
              key={`resp-mob-${mobileSrc}`}
              src={mobileSrc}
              alt={banner.title || alt}
              aspectRatio="2048/902"
              aspectRatioFallback="2048/902"
              objectFit="cover"
              priority={priority}
              containerClassName="rounded-xl overflow-hidden shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
            />
          </div>
        </>
      );
    }

    return (
      <PreservedBannerImage
        key={`resp-single-${primarySrc}`}
        src={primarySrc}
        alt={banner.title || alt}
        aspectRatio="responsive"
        aspectRatioFallback="45/10"
        objectFit={mobileSrc ? 'cover' : 'contain'}
        priority={priority}
        containerClassName="aspect-[2048/902] sm:aspect-[45/10] max-sm:bg-[#E2F4EF]! rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
      />
    );
  };

  const destination = (banner.destination_url || '').trim();
  const content = renderArtwork();

  if (!destination || disableNavigation) {
    return <div className="w-full">{content}</div>;
  }

  const isExternal = /^https?:\/\//i.test(destination);
  if (isExternal) {
    return (
      <a
        href={destination}
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full transition-opacity hover:opacity-95"
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={destination} className="block w-full transition-opacity hover:opacity-95">
      {content}
    </Link>
  );
};

interface WebinarBannerDataOptions {
  initialData?: WebinarBannerCompositeData | null;
  backendLoaded?: boolean;
  fallbackDesktopImageUrl?: string;
}

const DEFAULT_OFFLINE_FALLBACK_IMAGE = '/images/hero1_ecommerce.png';

export function useWebinarBanners({
  initialData,
  backendLoaded = false,
  fallbackDesktopImageUrl,
}: WebinarBannerDataOptions): WebinarBannerData[] {
  const [data, setData] = useState<WebinarBannerCompositeData | null>(initialData || null);
  const [hasBackendResponse, setHasBackendResponse] = useState<boolean>(backendLoaded);

  useEffect(() => {
    if (backendLoaded) {
      setData(initialData || null);
      setHasBackendResponse(true);
    }
  }, [initialData, backendLoaded]);

  useEffect(() => {
    let active = true;
    api
      .get('homepage/webinar-banners/', { params: { platform: 'website' } })
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data ?? res.data;
        if (payload && typeof payload === 'object') {
          setHasBackendResponse(true);
          setData(payload);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (hasBackendResponse && (!data || data.is_section_enabled === false)) {
    return [];
  }

  const validBanners = (data?.banners || []).filter(
    (b) => b && (b.desktop_image_url || b.mobile_image_url)
  );

  // If backend responded and has no published banners, strictly hide section.
  // Only show offline preview if backend is unreachable/un-migrated.
  const offlineFallbackBanner: WebinarBannerData = {
    id: 'webinar-offline-fallback',
    desktop_image_url: fallbackDesktopImageUrl || DEFAULT_OFFLINE_FALLBACK_IMAGE,
    mobile_image_url: null,
    destination_url: '',
    status: 'published',
    is_active: true,
  };
  return hasBackendResponse || validBanners.length > 0 ? validBanners : [offlineFallbackBanner];
}

export default function WebinarEventsBanner({ banners }: { banners: WebinarBannerData[] }) {
  const [prevEl, setPrevEl] = useState<HTMLButtonElement | null>(null);
  const [nextEl, setNextEl] = useState<HTMLButtonElement | null>(null);
  const [paginationEl, setPaginationEl] = useState<HTMLDivElement | null>(null);

  if (banners.length === 0) {
    return null;
  }

  return (
    <section
      className="w-full py-5 sm:py-7 bg-white"
      aria-label="Upcoming Webinars and Events"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        {banners.length === 1 ? (
          <WebinarBannerArtwork banner={banners[0]} />
        ) : (
          <div className="relative group">
            <Swiper
              key={`webinar-swiper-${banners.map((b) => b.id).join('-')}`}
              modules={[Navigation, Pagination, Autoplay]}
              navigation={{
                prevEl,
                nextEl,
              }}
              pagination={{
                clickable: true,
                el: paginationEl,
              }}
              onBeforeInit={(swiper) => {
                if (swiper.params.navigation && typeof swiper.params.navigation !== 'boolean') {
                  swiper.params.navigation.prevEl = prevEl;
                  swiper.params.navigation.nextEl = nextEl;
                }
                if (swiper.params.pagination && typeof swiper.params.pagination !== 'boolean') {
                  swiper.params.pagination.el = paginationEl;
                }
              }}
              autoplay={{
                delay: 4800,
                disableOnInteraction: false,
                pauseOnMouseEnter: true,
              }}
              loop={banners.length > 1}
              slidesPerView={1}
              spaceBetween={0}
              speed={550}
              watchOverflow={false}
              className="rounded-xl sm:rounded-2xl overflow-hidden"
            >
              {banners.map((banner) => (
                <SwiperSlide key={banner.id}>
                  <WebinarBannerArtwork banner={banner} />
                </SwiperSlide>
              ))}
            </Swiper>

            <button
              ref={setPrevEl}
              type="button"
              className="flex absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 hover:bg-[#005F63] text-slate-800 hover:text-white border border-slate-200/80 shadow-md items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
              aria-label="Previous promotional banner"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              ref={setNextEl}
              type="button"
              className="flex absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 hover:bg-[#005F63] text-slate-800 hover:text-white border border-slate-200/80 shadow-md items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
              aria-label="Next promotional banner"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <div className="mt-2.5 flex justify-center">
              <div ref={setPaginationEl} className="flex items-center justify-center gap-1.5" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function BelowMostSearchedBanners({ banners }: { banners: WebinarBannerData[] }) {
  if (banners.length === 0) return null;

  return (
    <section className="w-full bg-white py-5 sm:py-7" aria-label="Promotional banners">
      <div className="mx-auto max-w-[1320px] space-y-4 px-4 sm:space-y-6 sm:px-6 lg:px-8">
        {banners.map((banner) => (
          <WebinarBannerArtwork key={banner.id} banner={banner} />
        ))}
      </div>
    </section>
  );
}

export function StandalonePromoBanners({
  banners,
  ariaLabel = 'Standalone promotional banners',
}: {
  banners: WebinarBannerData[];
  ariaLabel?: string;
}) {
  if (banners.length === 0) return null;

  return (
    <section className="w-full bg-white py-4 sm:py-6" aria-label={ariaLabel}>
      <div className="mx-auto max-w-[1320px] space-y-4 px-4 sm:space-y-5 sm:px-6 lg:px-8">
        {banners.map((banner) => (
          <WebinarBannerArtwork key={banner.id} banner={banner} />
        ))}
      </div>
    </section>
  );
}
