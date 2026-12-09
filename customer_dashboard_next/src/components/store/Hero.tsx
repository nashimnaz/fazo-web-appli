'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Autoplay } from 'swiper/modules';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { api } from '../../lib/api';
import { UniversalBannerRenderer } from './banner/UniversalBannerRenderer';
import { PreservedBannerImage } from './banner/PreservedBannerImage';
import { WebinarBannerArtwork, type WebinarBannerData } from './WebinarEventsBanner';

import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

interface SlideData {
  id: string;
  title?: string;
  heading: string;
  subheading: string;
  cta_text: string;
  cta_link: string;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
  display_mode?: 'carousel' | 'standalone';
  standalone_placement?: 'hero' | 'promotional' | 'below_most_searched';
  visual_layout?: any;
}

interface PromoBannerData {
  title: string;
  subtitle: string;
  link_url?: string;
  is_active: boolean;
  bg_color?: string;
  tagline_color?: string;
  text_color?: string;
  border_color?: string;
  visual_layout?: any;
}

interface HeroProps {
  initialSlides?: SlideData[];
  initialPromoBanner?: PromoBannerData | null;
  standaloneHeroPromos?: WebinarBannerData[];
}

const Hero: React.FC<HeroProps> = ({ initialSlides, initialPromoBanner, standaloneHeroPromos = [] }) => {
  const [slides, setSlides] = useState<SlideData[]>(initialSlides || []);
  const [promoBanner, setPromoBanner] = useState<PromoBannerData | null>(initialPromoBanner || null);
  const [prevEl, setPrevEl] = useState<HTMLButtonElement | null>(null);
  const [nextEl, setNextEl] = useState<HTMLButtonElement | null>(null);
  const [paginationEl, setPaginationEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    // Fetch promo banner from API
    api.get('homepage/promo-banner/')
      .then(res => {
        const data = res.data?.data ?? res.data;
        if (data && typeof data === 'object') {
          setPromoBanner({
            title: data.title || '',
            subtitle: data.subtitle || '',
            link_url: data.link_url || '',
            is_active: Boolean(data.is_active),
            bg_color: data.bg_color || '#005F63',
            tagline_color: data.tagline_color || '#BFE8E8',
            text_color: data.text_color || '#FFFFFF',
            border_color: data.border_color || '#005F63',
            visual_layout: data.visual_layout,
          });
        }
      })
      .catch(() => { });

    if (initialSlides && initialSlides.length > 0) return;
    api.get('homepage/hero/', { params: { platform: 'website' } })
      .then(res => {
        const data = res.data?.data ?? res.data?.results ?? res.data ?? [];
        if (Array.isArray(data)) {
          setSlides(data);
        }
      })
      .catch(() => { });
  }, [initialSlides]);

  // Separate Carousel Hero Slides vs Standalone Hero Banners
  const carouselSlides = slides.filter((s) => s.display_mode !== 'standalone');
  const standaloneHeroSlides = slides.filter(
    (s) => s.display_mode === 'standalone' && (!s.standalone_placement || s.standalone_placement === 'hero')
  );

  // Provide static fallbacks only if both backend carousel and standalone hero slides are empty
  const hasAnyStandaloneHero = standaloneHeroSlides.length > 0 || standaloneHeroPromos.length > 0;
  const displaySlides = carouselSlides.length > 0
    ? carouselSlides
    : hasAnyStandaloneHero
    ? []
    : [
    {
      id: 'fallback-1',
      heading: 'Precision Performance Perfection',
      subheading: '',
      cta_text: 'Explore Products',
      cta_link: '#products',
      desktop_image_url: '/images/hero_ecommerce.png',
      mobile_image_url: '/images/hero_ecommerce.png'
    },
    {
      id: 'fallback-2',
      heading: 'Advanced dental solutions engineered for modern practices',
      subheading: '',
      cta_text: 'Explore Products',
      cta_link: '#products',
      desktop_image_url: '/images/hero1_ecommerce.png',
      mobile_image_url: '/images/hero1_ecommerce.png'
    }
  ];

  const renderPromoContent = () => (
    <>
      {promoBanner?.title && (
        <span
          className="text-[9px] md:text-[11px] font-bold tracking-widest uppercase mb-0.5 font-sans"
          style={{ color: promoBanner.tagline_color || '#BFE8E8' }}
        >
          {promoBanner.title}
        </span>
      )}
      {promoBanner?.subtitle && (
        <span
          className="text-[11px] md:text-[14px] font-extrabold tracking-wide uppercase font-sans"
          style={{ color: promoBanner.text_color || '#FFFFFF' }}
        >
          {promoBanner.subtitle}
        </span>
      )}
    </>
  );

  return (
    <div className="relative w-full bg-transparent pt-[112px] sm:pt-[118px] lg:pt-[148px] px-3 sm:px-6 lg:px-8 pb-1">
      <div className="relative max-w-[1320px] mx-auto w-full overflow-hidden rounded-2xl md:rounded-[20px] shadow-xs md:shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-[#E2E8F0] bg-white">
        {/* Optional Top Announcement / Promo Header Strip */}
        {promoBanner && promoBanner.is_active && (
          promoBanner.visual_layout?.enabled && promoBanner.visual_layout?.elements?.length > 0 ? (
            <UniversalBannerRenderer layout={promoBanner.visual_layout} />
          ) : (promoBanner.title?.trim() || promoBanner.subtitle?.trim()) ? (
            promoBanner.link_url ? (
              <a
                href={promoBanner.link_url}
                style={{
                  backgroundColor: promoBanner.bg_color || '#005F63',
                  borderColor: promoBanner.border_color || promoBanner.bg_color || '#005F63',
                }}
                className="w-full text-center py-2.5 px-4 flex flex-col items-center justify-center select-none border-b hover:brightness-105 transition-all group block"
              >
                {renderPromoContent()}
              </a>
            ) : (
              <div
                style={{
                  backgroundColor: promoBanner.bg_color || '#005F63',
                  borderColor: promoBanner.border_color || promoBanner.bg_color || '#005F63',
                }}
                className="w-full text-center py-2.5 px-4 flex flex-col items-center justify-center select-none border-b"
              >
                {renderPromoContent()}
              </div>
            )
          ) : null
        )}
        {/* Swiper Carousel Slider (carousel banners only) */}
        {displaySlides.length > 0 && (
        <>
        <Swiper
          key={`hero-swiper-${displaySlides.map((s) => s.id).join('-')}`}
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
          slidesPerView={1}
          spaceBetween={0}
          speed={600}
          watchOverflow={false}
          autoplay={
            displaySlides.length > 1
              ? {
                  delay: 5000,
                  disableOnInteraction: false,
                  pauseOnMouseEnter: true,
                }
              : false
          }
          loop={displaySlides.length > 1}
          className="w-full relative"
        >
          {displaySlides.map((slide, idx) => {
            const isSecondSlide = idx === 1;
            const slideDest = (slide.cta_link || '').trim();
            const isCleanArtworkClickable = Boolean(!slide.cta_text?.trim() && slideDest && slideDest !== '#');
            const slideVisual = (
              <PreservedBannerImage
                src={slide.desktop_image_url || '/images/hero_ecommerce.png'}
                mobileSrc={slide.mobile_image_url}
                alt={slide.heading || slide.title || 'FAAZO Hero Slide'}
                aspectRatio="responsive"
                priority={idx === 0}
                objectFit="cover"
                containerClassName="w-full aspect-[2048/902] sm:aspect-[2.7/1] md:aspect-[2.95/1] lg:aspect-[3.15/1] max-h-[420px] bg-slate-50"
              >
                    {/* Responsive Content Overlay (Mobile, Tablet & Desktop) - Rendered only when content exists */}
                    {(slide.heading || slide.subheading || slide.cta_text) && (
                      <div className="absolute inset-0 z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 md:px-12 lg:px-16 flex flex-col justify-between pt-5 pb-8 sm:pt-6 sm:pb-9 md:pt-8 md:pb-8 lg:pt-9 lg:pb-9 pointer-events-none">
                        <div className="text-left select-none pointer-events-auto max-w-[280px] sm:max-w-[380px] md:max-w-[480px] lg:max-w-[560px]">
                          {slide.heading && slide.heading.trim().length > 0 && (
                            <h1 className="text-[20px] sm:text-[26px] md:text-[32px] lg:text-[36px] font-black text-slate-800 tracking-tight leading-[1.12] mb-1.5 md:mb-2 flex flex-col font-display text-left">
                              {isSecondSlide ? (
                                <>
                                  <span>{slide.heading.split(' engineered ')[0] || slide.heading}</span>
                                  {slide.heading.includes(' engineered ') && (
                                    <>
                                      <span className="text-[#005F63]">engineered for</span>
                                      <span>{slide.heading.split(' engineered ')[1] || ''}</span>
                                    </>
                                  )}
                                </>
                              ) : (
                                <>
                                  <span>{slide.heading.split(' ')[0] || ''}</span>
                                  {slide.heading.split(' ')[1] && (
                                    <span className="text-[#005F63]">{slide.heading.split(' ')[1]}</span>
                                  )}
                                  {slide.heading.split(' ').length > 2 && (
                                    <span>{slide.heading.split(' ').slice(2).join(' ')}</span>
                                  )}
                                </>
                              )}
                            </h1>
                          )}

                          {slide.subheading && (
                            <p className="text-[12px] sm:text-[13px] md:text-sm text-slate-600 font-medium mb-2.5 md:mb-3 line-clamp-2 max-w-xs md:max-w-md">
                              {slide.subheading}
                            </p>
                          )}
                        </div>

                        {slide.cta_text && (
                          <div className="flex justify-start pointer-events-auto mt-auto pb-1 sm:pb-0">
                            <a
                              href={slide.cta_link || '#products'}
                              className="group inline-flex items-center gap-2 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-full bg-white/95 hover:bg-[#005F63] text-[#005F63] hover:text-white text-[11px] sm:text-xs md:text-sm font-extrabold shadow-[0_4px_16px_rgba(0,0,0,0.12)] hover:shadow-[0_6px_20px_rgba(0,95,99,0.3)] backdrop-blur-md border border-white/80 transition-all duration-300 cursor-pointer tracking-wide active:scale-95"
                            >
                              <span>{slide.cta_text}</span>
                              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}
              </PreservedBannerImage>
            );

            return (
              <SwiperSlide key={slide.id}>
                {slide.visual_layout?.enabled && slide.visual_layout?.elements?.length > 0 ? (
                  <UniversalBannerRenderer
                    layout={slide.visual_layout}
                    priority={idx === 0}
                    aspectRatio="3.15/1"
                    className="max-h-[420px]"
                  />
                ) : isCleanArtworkClickable ? (
                  /^https?:\/\//i.test(slideDest) ? (
                    <a href={slideDest} target="_blank" rel="noopener noreferrer" className="block w-full">
                      {slideVisual}
                    </a>
                  ) : (
                    <Link href={slideDest} className="block w-full">
                      {slideVisual}
                    </Link>
                  )
                ) : (
                  slideVisual
                )}
              </SwiperSlide>
            );
          })}

          {/* Circular Slider Navigation Controls - Dentalkart Style */}
          {displaySlides.length > 1 && (
            <>
              <button
                ref={setPrevEl}
                type="button"
                className="hero-swiper-prev absolute left-2 sm:left-3 md:left-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 md:w-9 md:h-9 rounded-full border border-slate-200/80 bg-white/95 backdrop-blur-xs flex items-center justify-center text-slate-700 hover:bg-[#005F63] hover:text-white hover:border-[#005F63] transition-all shadow-sm hover:shadow active:scale-95 cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-4 h-4 md:w-4.5 md:h-4.5 stroke-[2.2]" />
              </button>
              <button
                ref={setNextEl}
                type="button"
                className="hero-swiper-next absolute right-2 sm:right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 md:w-9 md:h-9 rounded-full border border-slate-200/80 bg-white/95 backdrop-blur-xs flex items-center justify-center text-slate-700 hover:bg-[#005F63] hover:text-white hover:border-[#005F63] transition-all shadow-sm hover:shadow active:scale-95 cursor-pointer"
                aria-label="Next slide"
              >
                <ChevronRight className="w-4 h-4 md:w-4.5 md:h-4.5 stroke-[2.2]" />
              </button>
            </>
          )}
        </Swiper>

        {/* Pagination bullets */}
        {displaySlides.length > 1 && (
          <div className="absolute bottom-2.5 left-0 right-0 z-20 flex justify-center pointer-events-none">
            <div ref={setPaginationEl} className="hero-swiper-pagination flex justify-center items-center gap-1.5 pointer-events-auto" />
          </div>
        )}
        </>
        )}
      </div>

      {/* Standalone Hero Banners (independent, non-rotating) */}
      {(standaloneHeroSlides.length > 0 || standaloneHeroPromos.length > 0) && (
        <div className="max-w-[1320px] mx-auto w-full mt-3 space-y-3">
          {standaloneHeroSlides.map((slide) => {
            const slideDest = (slide.cta_link || '').trim();
            const isCleanArtworkClickable = Boolean(!slide.cta_text?.trim() && slideDest && slideDest !== '#');
            const cardVisual = (
              <PreservedBannerImage
                src={slide.desktop_image_url || '/images/hero_ecommerce.png'}
                mobileSrc={slide.mobile_image_url}
                alt={slide.heading || slide.title || 'FAAZO Promotional Banner'}
                aspectRatio="responsive"
                objectFit="cover"
                containerClassName="w-full aspect-[2048/902] sm:aspect-[2.7/1] md:aspect-[2.95/1] lg:aspect-[3.15/1] max-h-[420px] bg-slate-50"
              >
                {(slide.heading || slide.subheading || slide.cta_text) && (
                  <div className="absolute inset-0 z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 md:px-12 lg:px-16 flex flex-col justify-between pt-5 pb-8 sm:pt-6 sm:pb-9 md:pt-8 md:pb-8 lg:pt-9 lg:pb-9 pointer-events-none">
                    <div className="text-left select-none pointer-events-auto max-w-[280px] sm:max-w-[380px] md:max-w-[480px] lg:max-w-[560px]">
                      {slide.heading?.trim() && (
                        <h2 className="text-[20px] sm:text-[26px] md:text-[32px] lg:text-[36px] font-black text-slate-800 tracking-tight leading-[1.12] mb-1.5 md:mb-2 font-display text-left">
                          {slide.heading}
                        </h2>
                      )}
                      {slide.subheading && (
                        <p className="text-[12px] sm:text-[13px] md:text-sm text-slate-600 font-medium mb-2.5 md:mb-3 line-clamp-2 max-w-xs md:max-w-md">
                          {slide.subheading}
                        </p>
                      )}
                    </div>
                    {slide.cta_text && (
                      <div className="flex justify-start pointer-events-auto mt-auto pb-1 sm:pb-0">
                        <a
                          href={slide.cta_link || '#products'}
                          className="group inline-flex items-center gap-2 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-full bg-white/95 hover:bg-[#005F63] text-[#005F63] hover:text-white text-[11px] sm:text-xs md:text-sm font-extrabold shadow-[0_4px_16px_rgba(0,0,0,0.12)] border border-white/80 transition-all duration-300 cursor-pointer tracking-wide"
                        >
                          <span>{slide.cta_text}</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </PreservedBannerImage>
            );

            return (
              <div
                key={`standalone-hero-${slide.id}`}
                className="w-full overflow-hidden rounded-2xl md:rounded-[20px] shadow-xs md:shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-[#E2E8F0] bg-white"
              >
                {slide.visual_layout?.enabled && slide.visual_layout?.elements?.length > 0 ? (
                  <UniversalBannerRenderer
                    layout={slide.visual_layout}
                    aspectRatio="3.15/1"
                    className="max-h-[420px]"
                  />
                ) : isCleanArtworkClickable ? (
                  /^https?:\/\//i.test(slideDest) ? (
                    <a href={slideDest} target="_blank" rel="noopener noreferrer" className="block w-full">
                      {cardVisual}
                    </a>
                  ) : (
                    <Link href={slideDest} className="block w-full">
                      {cardVisual}
                    </Link>
                  )
                ) : (
                  cardVisual
                )}
              </div>
            );
          })}

          {standaloneHeroPromos.map((promo) => (
            <div key={`standalone-hero-promo-${promo.id}`} className="w-full">
              <WebinarBannerArtwork banner={promo} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Hero;

