'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';
import { ShowcaseProductCarousel } from '@/components/store/ShowcaseProductCarousel';

export type NewArrivalProductData = ShowcaseProductItem;

export interface NewArrivalSectionSettings {
  title?: string;
  subtitle?: string;
  is_active?: boolean;
  bg_color?: string;
  show_badge?: boolean;
  badge_text?: string;
  max_products?: number;
  view_all_url?: string;
}

interface NewArrivalsProps {
  initialProducts?: NewArrivalProductData[];
  settings?: NewArrivalSectionSettings;
  backendLoaded?: boolean;
}

const OFFLINE_FALLBACK_PRODUCTS: NewArrivalProductData[] = [
  {
    id: 'na-fallback-1',
    product_slug: 'waldent-endopro-cordless-endomotor',
    product_name: 'Waldent EndoPro Cordless Endomotor',
    short_description: 'Cordless endodontic motor providing precise root canal preparation with torque auto-reverse.',
    product_image: '/images/classy_implant_motor.jpg',
    brand_name: 'Waldent',
    category_slug: 'endodontic-equipment',
    pricing: { mrp: 30000, selling_price: 12405, effective_price: 12405, discount_percentage: 59 },
  },
  {
    id: 'na-fallback-2',
    product_slug: 'woodpecker-smart-pex-apex-locator-minimotor',
    product_name: 'Woodpecker Smart-Pex Apex Locator + MiniMotor',
    short_description: 'Smart-Pex apex locator integrated with brushless minimotor for accurate working length control.',
    product_image: '/images/bestseller_locator.png',
    brand_name: 'Woodpecker',
    category_slug: 'endodontic-equipment',
    pricing: { mrp: 78200, selling_price: 26240, effective_price: 26240, discount_percentage: 66 },
  },
  {
    id: 'na-fallback-3',
    product_slug: 'nsk-fx-plus-arv-airotor-handpiece-standard-head',
    product_name: 'NSK FX Plus ARV Airotor Handpiece Standard Head',
    short_description: 'High-speed air turbine handpiece with anti-retraction valve and ceramic ball bearings.',
    product_image: '/images/nsk_timax_z95l.png',
    brand_name: 'NSK',
    category_slug: 'dental-handpieces',
    pricing: { mrp: 20000, selling_price: 11995, effective_price: 11995, discount_percentage: 40 },
  },
  {
    id: 'na-fallback-4',
    product_slug: 'woodpecker-iled-plus-cordless-curing-light',
    product_name: 'Woodpecker iLED Plus Cordless Curing Light',
    short_description: '1-second cure broadband LED light curing unit up to 2500 mW/cm2 clinical output.',
    product_image: '/images/woodpecker_curing_studio.png',
    brand_name: 'Woodpecker',
    category_slug: 'led-curing-lights',
    pricing: { mrp: 14500, selling_price: 7890, effective_price: 7890, discount_percentage: 46 },
  },
  {
    id: 'na-fallback-5',
    product_slug: 'woodpecker-uds-p-led-ultrasonic-piezo-scaler',
    product_name: 'Woodpecker UDS-P LED Ultrasonic Piezo Scaler',
    short_description: 'Detachable autoclavable piezo handpiece with scaling, perio, and endo clinical modes.',
    product_image: '/images/woodpecker_scaler_studio.png',
    brand_name: 'Woodpecker',
    category_slug: 'ultrasonic-scalers',
    pricing: { mrp: 18500, selling_price: 9450, effective_price: 9450, discount_percentage: 49 },
  },
  {
    id: 'na-fallback-6',
    product_slug: 'nsk-prophy-mate-neo-air-polishing-system',
    product_name: 'NSK Prophy-Mate Neo Air Polishing System',
    short_description: 'Lightweight ergonomic air polishing handpiece for rapid biofilm and stain removal.',
    product_image: '/images/nsk_prophy_studio.png',
    brand_name: 'NSK',
    category_slug: 'ultrasonic-scalers',
    pricing: { mrp: 32000, selling_price: 21900, effective_price: 21900, discount_percentage: 32 },
  },
];

export default function NewArrivals({
  initialProducts = [],
  settings: initialSettings = {},
  backendLoaded = false,
}: NewArrivalsProps) {
  const { isAuthenticated, user } = useAuth();
  const [productsState, setProductsState] = useState<NewArrivalProductData[]>(initialProducts);
  const [settings, setSettings] = useState<NewArrivalSectionSettings>(initialSettings);
  const [hasBackendResponse, setHasBackendResponse] = useState<boolean>(backendLoaded);

  useEffect(() => {
    if (backendLoaded) {
      setProductsState(initialProducts);
      setSettings(initialSettings);
      setHasBackendResponse(true);
    }
  }, [initialProducts, initialSettings, backendLoaded]);

  useEffect(() => {
    let active = true;
    api
      .get('homepage/new-arrivals/')
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data ?? res.data;
        if (payload && typeof payload === 'object') {
          setHasBackendResponse(true);
          if (payload.settings) setSettings(payload.settings);
          if (Array.isArray(payload.products)) setProductsState(payload.products);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.dealer_status]);

  // If section is explicitly toggled inactive from backend, do not render on storefront
  if (settings.is_active === false) {
    return null;
  }

  // Filter valid products; fall back to offline preview only when backend is unreachable
  const validProducts = productsState.filter(Boolean);
  const products = hasBackendResponse ? validProducts : (validProducts.length > 0 ? validProducts : OFFLINE_FALLBACK_PRODUCTS);
  if (products.length === 0) {
    return null;
  }

  return (
    <ShowcaseProductCarousel
      sectionTitle={settings.title || 'New Arrivals'}
      sectionSubtitle={settings.subtitle || 'Explore the latest additions to our dental catalogue.'}
      viewAllUrl={settings.view_all_url || '/new-arrivals'}
      bgColor={settings.bg_color || '#FEF9E7'}
      showBadge={settings.show_badge !== false}
      defaultBadgeText={settings.badge_text || 'NEW ARRIVAL'}
      products={products}
      ariaLabel="New Arrivals"
    />
  );
}
