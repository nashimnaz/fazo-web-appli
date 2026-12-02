'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { getAbsoluteImageUrl } from '@/lib/api';

export interface ShopByBrandItem {
  id: string;
  brand: string;
  brand_name: string;
  brand_slug: string;
  brand_is_active?: boolean;
  product_count?: number;
  logo_url?: string | null;
  sort_order?: number;
  is_visible?: boolean;
}

interface ShopByBrandCardProps {
  item: ShopByBrandItem;
  showProductCount?: boolean;
  disableNavigation?: boolean;
}

/**
 * Minimal, uniform white brand card shared across Homepage Shop by Brand carousel,
 * /shop-by-brand directory page, and Admin Panel preview.
 * Preserves official logo proportions (object-contain) with clean text fallback if no logo exists.
 */
export const ShopByBrandCard: React.FC<ShopByBrandCardProps> = ({
  item,
  showProductCount = true,
  disableNavigation = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = item.logo_url && !imgFailed ? getAbsoluteImageUrl(item.logo_url) : '';
  const count = typeof item.product_count === 'number' ? item.product_count : null;

  const cardInner = (
    <div className="group/brand bg-white rounded-xl border border-slate-200/85 hover:border-[#006670]/45 transition-colors duration-200 h-[132px] sm:h-[140px] p-3.5 flex flex-col items-center justify-between text-center select-none overflow-hidden">
      <div className="w-full flex-1 flex items-center justify-center overflow-hidden">
        {logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoSrc}
            alt={item.brand_name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="max-h-14 max-w-full w-auto h-auto object-contain transition-transform duration-200 group-hover/brand:scale-[1.03]"
          />
        ) : (
          <span className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 px-1">
            {item.brand_name}
          </span>
        )}
      </div>

      <div className="w-full pt-1.5 shrink-0">
        {logoSrc && (
          <p className="text-[11px] sm:text-xs font-semibold text-slate-700 truncate group-hover/brand:text-[#006670] transition-colors">
            {item.brand_name}
          </p>
        )}
        {showProductCount && count !== null && count > 0 && (
          <p className="text-[10px] font-medium text-slate-500 mt-0.5">
            {count} {count === 1 ? 'Product' : 'Products'}
          </p>
        )}
      </div>
    </div>
  );

  if (disableNavigation || !item.brand_slug) {
    return cardInner;
  }

  return (
    <Link
      href={`/brands/${item.brand_slug}`}
      aria-label={`Browse ${item.brand_name} products`}
      className="block h-full"
    >
      {cardInner}
    </Link>
  );
};
