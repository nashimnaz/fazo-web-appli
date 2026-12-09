'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';
import { ShowcaseProductCarousel } from '@/components/store/ShowcaseProductCarousel';

export type MostSearchedProductData = ShowcaseProductItem;

export interface MostSearchedSectionSettings {
  title?: string;
  subtitle?: string;
  is_active?: boolean;
  display_order?: number;
  bg_color?: string;
  show_badge?: boolean;
  badge_text?: string;
  max_products?: number;
  view_all_url?: string;
  selection_mode?: 'automatic' | 'manual' | 'hybrid';
}

interface MostSearchedProductsProps {
  initialProducts?: MostSearchedProductData[];
  settings?: MostSearchedSectionSettings;
  backendLoaded?: boolean;
  syncedBgColor?: string;
}

/**
 * Storefront 'Most Searched Products' carousel reusing the exact ShowcaseProductCarousel
 * and ShowcaseProductCard UI as New Arrivals and Trending Products, with matching background color.
 * Never fabricates products or search analytics — hides cleanly when no products qualify.
 */
export default function MostSearchedProducts({
  initialProducts = [],
  settings: initialSettings = {},
  backendLoaded = false,
  syncedBgColor,
}: MostSearchedProductsProps) {
  const { isAuthenticated, user } = useAuth();
  const [productsState, setProductsState] = useState<MostSearchedProductData[]>(initialProducts);
  const [settings, setSettings] = useState<MostSearchedSectionSettings>(initialSettings);

  useEffect(() => {
    if (backendLoaded) {
      setProductsState(initialProducts);
      setSettings(initialSettings);
    }
  }, [initialProducts, initialSettings, backendLoaded]);

  useEffect(() => {
    let active = true;
    api
      .get('homepage/most-searched/')
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data ?? res.data;
        if (payload && typeof payload === 'object') {
          if (payload.settings) setSettings(payload.settings);
          if (Array.isArray(payload.products)) setProductsState(payload.products);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.dealer_status]);

  if (settings.is_active === false) {
    return null;
  }

  const validProducts = productsState.filter(Boolean);
  if (validProducts.length === 0) {
    return null;
  }

  return (
    <ShowcaseProductCarousel
      sectionTitle={settings.title || 'Most Searched Products'}
      sectionSubtitle={settings.subtitle ?? 'Discover the dental products professionals are searching for.'}
      viewAllUrl={settings.view_all_url || '/most-searched'}
      bgColor={syncedBgColor || settings.bg_color || '#FEF9E7'}
      showBadge={settings.show_badge !== false}
      defaultBadgeText={settings.badge_text || 'MOST SEARCHED'}
      products={validProducts}
      ariaLabel="Most Searched Products"
    />
  );
}
