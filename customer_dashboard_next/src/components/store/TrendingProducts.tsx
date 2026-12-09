'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';
import { ShowcaseProductCarousel } from '@/components/store/ShowcaseProductCarousel';

export type TrendingProductData = ShowcaseProductItem;

export interface TrendingSectionSettings {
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

interface TrendingProductsProps {
  initialProducts?: TrendingProductData[];
  settings?: TrendingSectionSettings;
  backendLoaded?: boolean;
}

/**
 * Storefront Trending Products carousel reusing the exact New Arrivals section & card UI.
 * Never fabricates dummy products or popularity metrics — hides cleanly when no products qualify.
 */
export default function TrendingProducts({
  initialProducts = [],
  settings: initialSettings = {},
  backendLoaded = false,
}: TrendingProductsProps) {
  const { isAuthenticated, user } = useAuth();
  const [productsState, setProductsState] = useState<TrendingProductData[]>(initialProducts);
  const [settings, setSettings] = useState<TrendingSectionSettings>(initialSettings);

  useEffect(() => {
    if (backendLoaded) {
      setProductsState(initialProducts);
      setSettings(initialSettings);
    }
  }, [initialProducts, initialSettings, backendLoaded]);

  useEffect(() => {
    let active = true;
    api
      .get('homepage/trending/')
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
      sectionTitle={settings.title || 'Trending Products'}
      sectionSubtitle={settings.subtitle ?? 'Discover what dental professionals are shopping for.'}
      viewAllUrl={settings.view_all_url || '/trending'}
      bgColor={settings.bg_color || '#FEF9E7'}
      showBadge={settings.show_badge !== false}
      defaultBadgeText={settings.badge_text || 'TRENDING'}
      products={validProducts}
      ariaLabel="Trending Products"
    />
  );
}
