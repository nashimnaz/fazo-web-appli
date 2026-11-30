import type { Metadata } from 'next';
import { serverFetch } from '../../lib/server-api';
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
    bestsellersRes,
    recommendedRes,
    combosRes,
    collectionsRes,
    solutionsRes,
    dailyOffersRes,
    brandDealsRes,
  ] = await Promise.all([
    serverFetch<any[]>('homepage/hero/', { revalidate }),
    serverFetch<any>('homepage/promo-banner/', { revalidate }),
    serverFetch<any[]>('homepage/categories/', { revalidate }),
    serverFetch<any[]>('homepage/best-sellers/', { revalidate }),
    serverFetch<any[]>('homepage/recommended/', { revalidate }),
    serverFetch<any[]>('combos/', { revalidate, params: { is_featured: true } }),
    serverFetch<any[]>('homepage/featured-collections/', { revalidate }),
    serverFetch<any[]>('solutions/', { revalidate, params: { homepage: 'true', limit: 12 } }),
    serverFetch<any[]>('homepage/daily-offers/', { revalidate }),
    serverFetch<any[]>('homepage/brand-deals/', { revalidate }),
  ]);

  const initialSlides = heroRes.data || [];
  const initialPromoBanner = promoRes.data || null;
  const initialCategories = categoriesRes.data || [];
  const initialBestSellers = bestsellersRes.data || [];
  const initialRecommended = recommendedRes.data || [];
  const initialCombos = combosRes.data || [];
  const initialCollections = collectionsRes.data || [];
  const initialSolutions = solutionsRes.data || [];
  const initialDailyOffers = dailyOffersRes.data || [];
  const initialBrandDeals = brandDealsRes.data || [];

  return (
    <HomeClient
      initialSlides={initialSlides}
      initialPromoBanner={initialPromoBanner}
      initialCategories={initialCategories}
      initialBestSellers={initialBestSellers}
      initialRecommended={initialRecommended}
      initialCombos={initialCombos}
      initialCollections={initialCollections}
      initialSolutions={initialSolutions}
      initialDailyOffers={initialDailyOffers}
      initialBrandDeals={initialBrandDeals}
    />
  );
}
