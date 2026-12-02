'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../../lib/api';
import { BrandLogoGraphic } from './BrandLogoGraphic';

export interface BrandShowcaseItem {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
}

interface BrandLogosProps {
  initialBrands?: BrandShowcaseItem[];
}

const OFFLINE_FALLBACK_BRANDS: BrandShowcaseItem[] = [
  { id: 'brand-waldent', name: 'Waldent', slug: 'waldent', logo_url: null },
  { id: 'brand-nsk', name: 'NSK', slug: 'nsk', logo_url: null },
  { id: 'brand-dentsply', name: 'Dentsply Sirona', slug: 'dentsply-sirona', logo_url: null },
  { id: 'brand-gc', name: 'GC Dental', slug: 'gc-dental', logo_url: null },
  { id: 'brand-woodpecker', name: 'Woodpecker', slug: 'woodpecker', logo_url: null },
  { id: 'brand-ivoclar', name: 'Ivoclar', slug: 'ivoclar', logo_url: null },
  { id: 'brand-coltene', name: 'Coltene', slug: 'coltene', logo_url: null },
  { id: 'brand-planmeca', name: 'Planmeca', slug: 'planmeca', logo_url: null },
  { id: 'brand-3m', name: '3M Oral Care', slug: '3m-oral-care', logo_url: null },
];

const BrandLogos: React.FC<BrandLogosProps> = ({ initialBrands = [] }) => {
  const [brands, setBrands] = useState<BrandShowcaseItem[]>(initialBrands);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 10);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
  }, []);

  const handleScroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollAmount = Math.max(280, Math.floor(el.clientWidth * 0.75));
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    if (initialBrands && initialBrands.length > 0) {
      setBrands(initialBrands);
    }
  }, [initialBrands]);

  useEffect(() => {
    let isMounted = true;

    async function fetchBrands() {
      try {
        const [hpRes, catalogRes] = await Promise.all([
          api.get('homepage/brands/').catch(() => null),
          api.get('brands/', { params: { page_size: 24 } }).catch(() => null),
        ]);

        const hpPayload = hpRes?.data?.data ?? hpRes?.data?.results ?? hpRes?.data ?? [];
        const hpRaw = Array.isArray(hpPayload) ? hpPayload : hpPayload?.results || [];

        const hpBrands: BrandShowcaseItem[] = Array.isArray(hpRaw)
          ? hpRaw
              .filter((b: any) => b && b.is_visible !== false)
              .map((b: any) => ({
                id: String(b.id || b.brand || b.brand_slug || b.brand_name),
                name: String(b.brand_name || b.name || '').trim(),
                slug: String(b.brand_slug || b.slug || '').trim(),
                logo_url: b.logo_url || null,
              }))
              .filter((b: BrandShowcaseItem) => b.name && b.slug)
          : [];

        const catalogPayload =
          catalogRes?.data?.data ?? catalogRes?.data?.results ?? catalogRes?.data ?? [];
        const catalogRaw = Array.isArray(catalogPayload)
          ? catalogPayload
          : catalogPayload?.results || [];

        const catalogBrands: BrandShowcaseItem[] = Array.isArray(catalogRaw)
          ? catalogRaw
              .filter((b: any) => b && b.is_active !== false)
              .map((b: any) => ({
                id: String(b.id || b.slug),
                name: String(b.name || '').trim(),
                slug: String(b.slug || '').trim(),
                logo_url: b.logo_url || b.logo || null,
              }))
              .filter((b: BrandShowcaseItem) => b.name && b.slug)
          : [];

        const seenSlugs = new Set<string>();
        const merged: BrandShowcaseItem[] = [];

        for (const brand of [...hpBrands, ...catalogBrands]) {
          const key = brand.slug.toLowerCase();
          if (!seenSlugs.has(key)) {
            seenSlugs.add(key);
            merged.push(brand);
          }
        }

        if (isMounted && merged.length > 0) {
          setBrands(merged);
        }
      } catch {
        // Fallback handles offline/unseeded environments gracefully
      }
    }

    fetchBrands();

    return () => {
      isMounted = false;
    };
  }, []);

  const displayBrands = brands.length > 0 ? brands : OFFLINE_FALLBACK_BRANDS;

  useEffect(() => {
    const raf = requestAnimationFrame(checkScroll);
    window.addEventListener('resize', checkScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', checkScroll);
    };
  }, [displayBrands, checkScroll]);

  return (
    <section className="w-full bg-white py-8 md:py-10 select-none" aria-label="Top Brands">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact Header matching Top Brands reference */}
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-1.5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight font-display">
              Top Brands
            </h2>
            <Sparkles className="w-4 h-4 text-slate-700 stroke-[1.8]" />
          </div>

          <Link
            href="/brands"
            className="group inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#006670] hover:text-[#004e56] transition-colors shrink-0"
          >
            <span>View All</span>
            <span className="text-[11px] font-extrabold tracking-tighter transition-transform group-hover:translate-x-0.5">
              &gt;&gt;
            </span>
          </Link>
        </div>

        {/* Horizontal Logo Tile Carousel */}
        <div className="relative group/carousel">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => handleScroll('left')}
              aria-label="Previous brands"
              className="flex absolute -left-3 sm:-left-4 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md items-center justify-center text-slate-700 hover:text-[#006670] hover:border-[#006670]/40 transition-all duration-150 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <div
            ref={scrollContainerRef}
            onScroll={checkScroll}
            className="flex gap-3 sm:gap-3.5 overflow-x-auto scrollbar-none py-1 scroll-smooth snap-x snap-mandatory"
          >
            {displayBrands.map((brand) => (
              <Link
                key={brand.id}
                href={`/brands/${brand.slug}`}
                title={brand.name}
                aria-label={brand.name}
                className="group flex-shrink-0 w-[112px] h-[112px] sm:w-[128px] sm:h-[128px] md:w-[136px] md:h-[136px] snap-start rounded-2xl bg-white border border-slate-200/90 hover:border-[#006670]/40 hover:shadow-md transition-all duration-200 p-4 flex items-center justify-center"
              >
                <BrandLogoGraphic
                  name={brand.name}
                  slug={brand.slug}
                  logoUrl={brand.logo_url}
                />
              </Link>
            ))}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => handleScroll('right')}
              aria-label="Next brands"
              className="flex absolute -right-3 sm:-right-4 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md items-center justify-center text-slate-700 hover:text-[#006670] hover:border-[#006670]/40 transition-all duration-150 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

export default BrandLogos;
