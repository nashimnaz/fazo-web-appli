'use client';

import { EmptyProductRating } from '@/components/store/EmptyProductRating';
import React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Heart, Star, ArrowDown, Package, ChevronRight as ChevronSmallRight } from 'lucide-react';
import { getAbsoluteImageUrl } from '@/lib/api';

export interface ShowcaseProductItem {
  id: string;
  product?: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku?: string;
  product_image?: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  } | null;
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  } | null;
  average_rating?: number | string;
  total_reviews?: number;
  hideRating?: boolean;
  custom_badge?: string;
  detailHref?: string;
  actionLabel?: string;
  disableImageZoom?: boolean;
}

interface ShowcaseProductCardProps {
  product: ShowcaseProductItem;
  showBadge?: boolean;
  defaultBadgeText?: string;
  showViewSimilar?: boolean;
  disableNavigation?: boolean;
  action?: { label: string; run: () => void };
  wishlist?: { selected: boolean; toggle: () => void };
  onCardClick?: (product: ShowcaseProductItem) => void;
}

/**
 * Shared product card component originally built for New Arrivals and reused
 * verbatim across Trending Products, View All listing pages, and Admin live previews.
 */
export const ShowcaseProductCard: React.FC<ShowcaseProductCardProps> = ({
  product: prod,
  showBadge = true,
  defaultBadgeText = '',
  showViewSimilar = true,
  disableNavigation = false,
  onCardClick,
  wishlist,
  action,
}) => {
  const router = useRouter();

  const imageSrc = prod.product_image ? getAbsoluteImageUrl(prod.product_image) : '';
  const price = prod.pricing?.effective_price || prod.pricing?.selling_price || 0;
  const mrp = prod.pricing?.mrp || 0;
  const discount =
    prod.pricing?.discount_percentage ||
    (mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : null);
  const rating = prod.average_rating ? parseFloat(String(prod.average_rating)) : 0;
  const reviews = prod.total_reviews ? parseInt(String(prod.total_reviews), 10) : 0;
  const badgeLabel = prod.custom_badge || defaultBadgeText;

  const handleCardClick = () => {
    if (onCardClick) {
      onCardClick(prod);
      return;
    }
    if (disableNavigation || (!prod.detailHref && !prod.product_slug)) return;
    router.push(prod.detailHref || `/products/${prod.product_slug}`);
  };

  const handleViewSimilar = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disableNavigation) return;
    if (action) {
      action.run();
    } else if (prod.detailHref) {
      router.push(prod.detailHref);
    } else if (prod.category_slug) {
      router.push(`/products/category/${prod.category_slug}`);
    } else if (prod.brand_name) {
      router.push(`/search?q=${encodeURIComponent(prod.brand_name)}`);
    } else {
      router.push('/search');
    }
  };

  return (
    <div
      onClick={handleCardClick}
      className="group/card bg-white rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_24px_rgba(0,102,112,0.12)] hover:border-[#006670]/40 transition-all duration-200 flex flex-col justify-between h-full overflow-hidden relative cursor-pointer select-none"
    >
      {/* Top Image Container */}
      <div className="relative w-full aspect-[5/4] bg-white flex items-center justify-center p-2 overflow-hidden border-b border-slate-100">
        {showBadge && badgeLabel && (
          <span className="absolute top-2 left-2 z-10 px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-white bg-[#007A87] rounded-sm shadow-xs">
            {badgeLabel}
          </span>
        )}

        {wishlist && (
          <button
            type="button"
            aria-label={wishlist.selected ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={wishlist.selected}
            disabled={disableNavigation}
            onClick={(event) => { event.stopPropagation(); wishlist.toggle(); }}
            className="absolute right-2 top-2 z-10 rounded-full bg-white p-1.5 text-slate-500 shadow-sm hover:text-rose-500"
          >
            <Heart className={`h-4 w-4 ${wishlist.selected ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
        )}
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={prod.product_name}
            loading="lazy"
            className={`w-full h-full object-contain ${prod.disableImageZoom ? '' : 'transition-transform duration-300 group-hover/card:scale-105'}`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
            <Package className="w-10 h-10 stroke-[1.5]" />
            <span className="text-[10px] font-bold text-slate-400 mt-1">FAAZO</span>
          </div>
        )}
      </div>

      {/* Product Details */}
      <div className="p-2.5 sm:p-3 flex flex-col flex-1 justify-between text-left">
        <div>
          {!prod.hideRating && (rating > 0 && reviews > 0 ? (
            <div className="mb-1 flex items-center">
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#137333] text-white text-[10px] sm:text-[11px] font-bold rounded">
                <Star className="w-2.5 h-2.5 fill-white stroke-none" />
                <span>{rating.toFixed(1)}</span>
                {reviews > 0 && <span className="opacity-90">({reviews})</span>}
              </span>
            </div>
          ) : <EmptyProductRating className="mb-1" />)}

          <h3
            className="text-xs sm:text-[13px] font-bold text-slate-900 tracking-tight line-clamp-2 leading-tight group-hover/card:text-[#006670] transition-colors"
            title={prod.product_name}
          >
            {prod.detailHref && !disableNavigation ? (
              <Link href={prod.detailHref} onClick={(event) => event.stopPropagation()}>{prod.product_name}</Link>
            ) : prod.product_name}
          </h3>

          {prod.short_description && (
            <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-tight">
              {prod.short_description}
            </p>
          )}
        </div>

        {/* Pricing and Bottom Action */}
        <div className="mt-2 pt-1.5 border-t border-slate-100/60">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[14px] sm:text-[15px] font-extrabold text-slate-900">
              ₹{Number(price).toLocaleString('en-IN')}
            </span>
            {mrp > price && (
              <span className="text-[11px] text-slate-400 line-through font-normal">
                ₹{Number(mrp).toLocaleString('en-IN')}
              </span>
            )}
          </div>

          {discount && discount > 0 ? (
            <div className="flex items-center gap-1 mt-0.5">
              <span className="inline-flex items-center text-[10px] font-bold text-sky-600 bg-sky-50 px-1 rounded">
                <ArrowDown className="w-2.5 h-2.5 stroke-[2.5]" />
                {discount}% off
              </span>
            </div>
          ) : null}

          {showViewSimilar && (
            <button
              disabled={disableNavigation}
              onClick={handleViewSimilar}
              className="w-full mt-1.5 py-1 px-2 bg-[#E6F4EA] hover:bg-[#D5EEDD] text-[#137333] text-[11px] font-bold rounded-md flex items-center justify-center gap-0.5 transition-colors cursor-pointer"
            >
              <span>{action?.label || prod.actionLabel || 'View Similar Products'}</span>
              <ChevronSmallRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
