import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { serverFetch } from '../../lib/server-api';
import type { CustomSection } from '@/components/store/CustomProductSections';
import type { HomepageSpecialOffer } from '@/components/store/HomepageSpecialOffers';
import type { HomepageComboSection } from '@/components/store/HomepageComboDeals';
import HomeClient from './components/HomeClient';

// Dynamic homepage CMS rendering (0s revalidation so Admin changes show instantly)
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'FAAZO Dental Solutions | Premium B2B Clinical Equipment & Supplies',
  description: 'Shop authentic clinical dental equipment, materials, compressors, handpieces, and 3D scanners on FAAZO. Exclusive doctor pricing, manufacturer warranties, and free delivery across India.',
  alternates: {
    canonical: process.env.NEXT_PUBLIC_FRONTEND_URL || 'http://localhost:3000',
  },
};

export default async function HomePage() {
  // Fetch homepage data in parallel on the server side for maximum performance and SEO
  const [
    heroRes,
    promoRes,
    categoriesRes,
    homepageBrandsRes,
    catalogBrandsRes,
    bestsellersRes,
    recommendedRes,
    combosRes,
    homepageCombosRes,
    customSectionsRes,
    homepageOffersRes,
    solutionsRes,
    dailyOffersRes,
    newArrivalsRes,
    trendingRes,
    mostSearchedRes,
    webinarBannersRes,
  ] = await Promise.all([
    serverFetch<any[]>('homepage/hero/', { revalidate, params: { platform: 'website' } }),
    serverFetch<any>('homepage/promo-banner/', { revalidate }),
    serverFetch<any[]>('homepage/categories/', { revalidate }),
    serverFetch<any[]>('homepage/brands/', { revalidate }),
    serverFetch<any[]>('brands/', { revalidate, params: { page_size: 24 } }),
    serverFetch<any[]>('homepage/best-sellers/', { revalidate }),
    serverFetch<any[]>('homepage/recommended/', { revalidate }),
    serverFetch<any[]>('combos/', { revalidate, params: { is_featured: true } }),
    serverFetch<HomepageComboSection>('homepage/combo-deals/', { revalidate }),
    serverFetch<CustomSection[]>('homepage/custom-product-sections/', { revalidate }),
    serverFetch<HomepageSpecialOffer[]>('homepage/offers/', { revalidate, params: { placement: 'homepage' } }),
    serverFetch<any[]>('solutions/', { revalidate, params: { homepage: 'true', limit: 12 } }),
    serverFetch<any[]>('homepage/daily-offers/', { revalidate }),
    serverFetch<any>('homepage/new-arrivals/', { revalidate }),
    serverFetch<any>('homepage/trending/', { revalidate }),
    serverFetch<any>('homepage/most-searched/', { revalidate }),
    serverFetch<any>('homepage/webinar-banners/', { revalidate, params: { platform: 'website' } }),
  ]);

  const initialSlides = heroRes.data || [];
  const initialPromoBanner = promoRes.data || null;

  let initialCategories = Array.isArray(categoriesRes.data) ? categoriesRes.data : ((categoriesRes.data as any)?.results || []);
  if (initialCategories.length === 0) {
    const catFallbackRes = await serverFetch<any[]>('categories/', { revalidate, params: { parent__isnull: true } });
    const catFallbackData = Array.isArray(catFallbackRes.data) ? catFallbackRes.data : ((catFallbackRes.data as any)?.results || []);
    if (catFallbackData.length > 0) {
      initialCategories = catFallbackData;
    }
  }

  const hpBrandsList = Array.isArray(homepageBrandsRes.data) ? homepageBrandsRes.data : [];
  const catBrandsList = Array.isArray(catalogBrandsRes.data)
    ? catalogBrandsRes.data
    : ((catalogBrandsRes.data as any)?.results || []);
  const seenBrandSlugs = new Set<string>();
  const initialBrands = [...hpBrandsList, ...catBrandsList]
    .filter((b: any) => b && b.is_visible !== false && b.is_active !== false)
    .map((b: any) => ({
      id: String(b.id || b.brand || b.brand_slug || b.slug || b.brand_name || b.name),
      name: String(b.brand_name || b.name || '').trim(),
      slug: String(b.brand_slug || b.slug || '').trim(),
      logo_url: b.logo_url || b.logo || null,
    }))
    .filter((b: any) => {
      if (!b.name || !b.slug) return false;
      const k = b.slug.toLowerCase();
      if (seenBrandSlugs.has(k)) return false;
      seenBrandSlugs.add(k);
      return true;
    });
  let initialBestSellers = Array.isArray(bestsellersRes.data) ? bestsellersRes.data : ((bestsellersRes.data as any)?.results || []);
  if (initialBestSellers.length === 0) {
    const prodFallbackRes = await serverFetch<any[]>('products/', { revalidate, params: { page_size: 10 } });
    const prodFallbackData = Array.isArray(prodFallbackRes.data) ? prodFallbackRes.data : ((prodFallbackRes.data as any)?.results || []);
    if (prodFallbackData.length > 0) {
      initialBestSellers = prodFallbackData;
    }
  }
  const initialRecommended = recommendedRes.data || [];
  const initialCombos = combosRes.data || [];
  const initialSolutions = solutionsRes.data || [];
  const initialDailyOffers = dailyOffersRes.data || [];
  const initialNewArrivals = newArrivalsRes.success && newArrivalsRes.data ? newArrivalsRes.data : null;
  const initialTrendingProducts = trendingRes.success && trendingRes.data ? trendingRes.data : null;
  const initialMostSearchedProducts = mostSearchedRes.success && mostSearchedRes.data ? mostSearchedRes.data : null;
  const initialWebinarBanners = webinarBannersRes.success && webinarBannersRes.data ? webinarBannersRes.data : null;
  const hasMatchedWebinarAsset = fs.existsSync(
    path.join(process.cwd(), 'public', 'images', 'faazo_webinar_banner_4_5.jpg')
  );

  return (
    <HomeClient
      initialSlides={initialSlides}
      initialPromoBanner={initialPromoBanner}
      initialCategories={initialCategories}
      initialBrands={initialBrands}
      initialBestSellers={initialBestSellers}
      initialRecommended={initialRecommended}
      initialCombos={initialCombos}
      homepageComboSection={homepageCombosRes.data}
      homepageOffers={homepageOffersRes.data ?? []}
      customSections={customSectionsRes.data ?? []}
      initialSolutions={initialSolutions}
      initialDailyOffers={initialDailyOffers}
      initialNewArrivals={initialNewArrivals}
      initialTrendingProducts={initialTrendingProducts}
      initialMostSearchedProducts={initialMostSearchedProducts}
      initialWebinarBanners={initialWebinarBanners}
      fallbackWebinarImageUrl={
        hasMatchedWebinarAsset ? '/images/faazo_webinar_banner_4_5.jpg' : '/images/hero1_ecommerce.png'
      }
    />
  );
}
