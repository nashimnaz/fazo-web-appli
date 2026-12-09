'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/contexts/StoreContext';
import { useAuth } from '@/hooks/useAuth';
import { api, getAbsoluteImageUrl } from '@/lib/api';
import dynamic from 'next/dynamic';
import Hero from '@/components/store/Hero';
import CategoryList from '@/components/store/CategoryList';
import BrandLogos from '@/components/store/BrandLogos';
const BestSellers = dynamic(() => import('@/components/store/BestSellers'), { ssr: true });
import WhyChooseBanner from '@/components/store/WhyChooseBanner';
const FeaturedCombos = dynamic(() => import('@/components/store/FeaturedCombos'), { ssr: true });
const ExploreSolutions = dynamic(() => import('@/components/store/ExploreSolutions'), { ssr: true });
const Testimonials = dynamic(() => import('@/components/store/Testimonials'), { ssr: true });
const Recommended = dynamic(() => import('@/components/store/Recommended'), { ssr: true });
import ProfessionalsChoice from '@/components/store/ProfessionalsChoice';
import DailyOffersSection from '@/components/store/daily-offers/DailyOffersSection';
import NewArrivals from '@/components/store/NewArrivals';
import TrendingProducts from '@/components/store/TrendingProducts';
import HomepageComboDeals, { type HomepageComboSection } from '@/components/store/HomepageComboDeals';
import HomepageSpecialOffers, { type HomepageSpecialOffer } from '@/components/store/HomepageSpecialOffers';
import { CustomProductSections, type CustomSection } from '@/components/store/CustomProductSections';
import MostSearchedProducts from '@/components/store/MostSearchedProducts';
import WebinarEventsBanner, {
  BelowMostSearchedBanners,
  StandalonePromoBanners,
  useWebinarBanners,
  type WebinarBannerData,
} from '@/components/store/WebinarEventsBanner';

interface HomeClientProps {
  initialSlides: any[];
  initialPromoBanner?: any;
  initialCategories: any[];
  initialBrands?: any[];
  initialBestSellers: any[];
  initialRecommended: any[];
  initialCombos: any[];
  homepageComboSection?: HomepageComboSection | null;
  homepageOffers: HomepageSpecialOffer[];
  customSections: CustomSection[];
  initialSolutions?: any[];
  initialDailyOffers?: any[];
  initialNewArrivals?: {
    settings?: any;
    products?: any[];
  } | null;
  initialTrendingProducts?: {
    settings?: any;
    products?: any[];
  } | null;
  initialMostSearchedProducts?: {
    settings?: any;
    products?: any[];
  } | null;
  initialWebinarBanners?: {
    is_section_enabled?: boolean;
    banners?: any[];
  } | null;
  fallbackWebinarImageUrl?: string;
}

export default function HomeClient({
  initialSlides,
  initialPromoBanner,
  initialCategories,
  initialBrands,
  initialBestSellers,
  initialRecommended,
  initialCombos,
  homepageComboSection,
  homepageOffers,
  customSections,
  initialSolutions,
  initialDailyOffers,
  initialNewArrivals,
  initialTrendingProducts,
  initialMostSearchedProducts,
  initialWebinarBanners,
  fallbackWebinarImageUrl,
}: HomeClientProps) {
  const router = useRouter();
  const store = useStore();
  const { user, isAuthenticated } = useAuth();
  const [liveComboSection, setLiveComboSection] = useState<HomepageComboSection | null | undefined>(homepageComboSection);
  const [liveHomepageOffers, setLiveHomepageOffers] = useState<HomepageSpecialOffer[]>(homepageOffers);
  const [liveCustomSections, setLiveCustomSections] = useState<CustomSection[]>(customSections);

  useEffect(() => {
    setLiveComboSection(homepageComboSection);
  }, [homepageComboSection]);

  useEffect(() => {
    setLiveHomepageOffers(homepageOffers);
  }, [homepageOffers]);

  useEffect(() => {
    setLiveCustomSections(customSections);
  }, [customSections]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('homepage/combo-deals/').catch(() => null),
      api.get('homepage/offers/?placement=homepage').catch(() => null),
      api.get('homepage/custom-product-sections/').catch(() => null),
    ]).then(([comboRes, offersRes, customRes]) => {
      if (!active) return;
      if (comboRes?.data) {
        const comboData = comboRes.data?.data ?? comboRes.data;
        if (comboData && typeof comboData === 'object') {
          setLiveComboSection(comboData);
        }
      }
      if (offersRes?.data) {
        const offersData = offersRes.data?.data ?? offersRes.data;
        if (Array.isArray(offersData)) {
          setLiveHomepageOffers(offersData);
        }
      }
      if (customRes?.data) {
        const customData = customRes.data?.data ?? customRes.data;
        if (Array.isArray(customData)) {
          setLiveCustomSections(customData);
        }
      }
    });
    return () => { active = false; };
  }, [isAuthenticated, user?.id, user?.dealer_status]);

  const webinarBanners = useWebinarBanners({
    initialData: initialWebinarBanners,
    backendLoaded: Boolean(initialWebinarBanners),
    fallbackDesktopImageUrl: fallbackWebinarImageUrl,
  });

  const safeSlides = Array.isArray(initialSlides) ? initialSlides : (initialSlides as any)?.data || [];

  // Map standalone HeroSlide entries targeted to non-hero placements into standalone banner items
  const heroStandalonePromotional: WebinarBannerData[] = safeSlides
    .filter((s: any) => s && s.is_active !== false && s.display_mode === 'standalone' && s.standalone_placement === 'promotional')
    .map((s: any) => ({
      id: `hero-promo-${s.id}`,
      title: s.title || s.heading,
      desktop_image_url: s.desktop_image_url,
      mobile_image_url: s.mobile_image_url,
      destination_url: s.cta_link || '',
      display_mode: 'standalone',
      placement: 'carousel',
      sort_order: s.sort_order ?? 0,
    }));

  const heroStandaloneBelow: WebinarBannerData[] = safeSlides
    .filter((s: any) => s && s.is_active !== false && s.display_mode === 'standalone' && s.standalone_placement === 'below_most_searched')
    .map((s: any) => ({
      id: `hero-below-${s.id}`,
      title: s.title || s.heading,
      desktop_image_url: s.desktop_image_url,
      mobile_image_url: s.mobile_image_url,
      destination_url: s.cta_link || '',
      display_mode: 'standalone',
      placement: 'below',
      sort_order: s.sort_order ?? 0,
    }));

  // Respect display_mode strictly:
  // - Carousel banners rotate slide-by-slide inside a single slider slot
  // - Standalone banners render individually across distinct areas of the homepage
  const standaloneHeroPromos = webinarBanners.filter(
    (b) => b.display_mode === 'standalone' && b.placement === 'hero'
  );
  const afterDailyOffersBanners = webinarBanners.filter(
    (b) => b.display_mode === 'standalone' && b.placement === 'after_daily_offers'
  );
  const carouselBanners = webinarBanners.filter(
    (banner) =>
      banner.display_mode !== 'standalone' &&
      banner.placement !== 'below' &&
      banner.placement !== 'hero'
  );
  const standalonePromotionalBanners = [
    ...webinarBanners.filter(
      (b) => b.display_mode === 'standalone' && (!b.placement || b.placement === 'carousel')
    ),
    ...heroStandalonePromotional,
  ];
  const afterBrandsBanners = webinarBanners.filter(
    (b) => b.display_mode === 'standalone' && b.placement === 'after_brands'
  );
  const belowCarouselBanners = webinarBanners.filter(
    (b) => b.display_mode !== 'standalone' && b.placement === 'below'
  );
  const belowMostSearchedBanners = [
    ...webinarBanners.filter((b) => b.display_mode === 'standalone' && b.placement === 'below'),
    ...heroStandaloneBelow,
  ];
  const beforeFooterBanners = webinarBanners.filter(
    (b) => b.display_mode === 'standalone' && b.placement === 'before_footer'
  );

  const handleProductClick = (slug: string) => {
    router.push(`/products/${slug}`);
  };

  const handleCategoryClick = (categoryName: string) => {
    // Map category name to lower slug
    const slug = categoryName.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-');
    router.push(`/products/category/${slug}`);
  };

  const handleViewChange = (view: string) => {
    if (view === 'portfolio') router.push('/search');
    else if (view === 'combo-deals') router.push('/combo-deals');
  };

  const handleComboClick = (slug: string) => {
    router.push(`/combo-deals/${slug}`);
  };

  // Safeguards ensuring array inputs even if backend returns pagination envelopes or errors
  const safeCategories = Array.isArray(initialCategories)
    ? initialCategories
    : (initialCategories as any)?.data || (initialCategories as any)?.results || [];
  const safeBestSellers = Array.isArray(initialBestSellers)
    ? initialBestSellers
    : (initialBestSellers as any)?.data || (initialBestSellers as any)?.results || [];
  const safeRecommended = Array.isArray(initialRecommended)
    ? initialRecommended
    : (initialRecommended as any)?.data || (initialRecommended as any)?.results || [];
  const safeCombos = Array.isArray(initialCombos) ? initialCombos : (initialCombos as any)?.data || [];
  const safeSolutions = Array.isArray(initialSolutions) ? initialSolutions : (initialSolutions as any)?.data || [];
  const safeDailyOffers = Array.isArray(initialDailyOffers) ? initialDailyOffers : (initialDailyOffers as any)?.data || [];

  // Maps either HomepageCategory rows or catalogue Category rows to CategoryList props format
  const mappedCategories = safeCategories.map((c: any) => {
    if (!c) return null;
    const slug = c.category_slug ?? c.slug ?? c.category ?? String(c.id || '');
    const getCategoryFallbackImage = (sSlug: string): string => {
      const s = String(sSlug || '').toLowerCase();
      if (s.includes('handpiece')) return '/images/category_handpieces.png';
      if (s.includes('camera') || s.includes('scan') || s.includes('imaging') || s.includes('x-ray')) return '/images/category_imaging.png';
      if (s.includes('instrument')) return '/images/category_instruments.png';
      if (s.includes('compressor') || s.includes('suction') || s.includes('equipment')) return '/images/category_equipment.png';
      if (s.includes('chair') || s.includes('seating') || s.includes('stool')) return '/images/category_chairs.png';
      return '/images/category_materials.png';
    };
    return {
      id: slug,
      title: c.display_title || c.category_name || c.name || c.title || 'Category',
      image: getAbsoluteImageUrl(c.card_image_url || c.image) || getCategoryFallbackImage(slug),
    };
  }).filter(Boolean);

  const mappedBestSellers = safeBestSellers.map((b: any) => {
    if (!b) return null;
    const price = b.pricing ? parseFloat(b.pricing.effective_price || b.pricing.selling_price || '0') : 0;
    const rawRating = b.average_rating ?? b.avg_rating ?? b.rating;
    const rating = rawRating !== undefined && rawRating !== null ? parseFloat(String(rawRating)) : 0;
    const rawReviews = b.total_reviews ?? b.reviews_count ?? b.review_count ?? b.reviews;
    const reviews = rawReviews !== undefined && rawReviews !== null ? parseInt(String(rawReviews), 10) : 0;
    return {
      id: b.product_slug ?? b.slug ?? b.product,
      title: b.display_heading || b.product_name || b.name || 'Featured Product',
      subtitle: b.display_short_description || b.short_description || '',
      price: price,
      rating: rating,
      reviews: reviews,
      image: getAbsoluteImageUrl(b.display_image_url || b.primary_image) || '/images/nsk_handpiece_portrait.png',
    };
  }).filter(Boolean);

  const mappedRecommended = safeRecommended.map((item: any) => {
    if (!item) return null;
    const price = item.pricing ? parseFloat(item.pricing.effective_price || item.pricing.selling_price || '0') : (item.price ? parseFloat(item.price) : 0);
    const mrp = item.pricing ? parseFloat(item.pricing.mrp || '0') : (item.originalPrice || item.original_price ? parseFloat(item.originalPrice || item.original_price) : undefined);
    const discountPct = item.pricing?.discount_percentage;
    const discountStr = discountPct && discountPct > 0
      ? `${Math.round(discountPct)}% OFF`
      : (mrp && mrp > price ? `${Math.round(((mrp - price) / mrp) * 100)}% OFF` : '');

    const rating = item.average_rating || item.avg_rating || item.rating ? parseFloat(item.average_rating || item.avg_rating || item.rating) : undefined;
    const reviews = item.total_reviews || item.reviews_count || item.review_count || item.reviews ? parseInt(item.total_reviews || item.reviews_count || item.review_count || item.reviews) : undefined;

    return {
      id: item.product_slug ?? item.slug ?? item.product ?? String(item.id),
      title: item.product_name ?? item.name ?? '',
      manufacturer: item.brand_name || 'Brand',
      category: item.category_name,
      rating: rating && rating > 0 ? rating : undefined,
      reviews: reviews && reviews > 0 ? reviews : undefined,
      price: price,
      originalPrice: mrp && mrp > price ? mrp : undefined,
      image: getAbsoluteImageUrl(item.primary_image || (item.images && item.images[0]?.image) || item.image || ''),
      discount: discountStr,
    };
  }).filter(Boolean);

  const trendingDisplayOrder = initialTrendingProducts?.settings?.display_order ?? 2;
  const trendingBgColor = initialTrendingProducts?.settings?.bg_color || '#FEF9E7';
  const mostSearchedDisplayOrder = initialMostSearchedProducts?.settings?.display_order ?? 1;

  const renderMostSearchedSection = () => (
    <>
      <MostSearchedProducts
        initialProducts={initialMostSearchedProducts ? initialMostSearchedProducts.products : undefined}
        settings={initialMostSearchedProducts ? initialMostSearchedProducts.settings : undefined}
        backendLoaded={Boolean(initialMostSearchedProducts)}
        syncedBgColor={trendingBgColor}
      />
      <WebinarEventsBanner banners={belowCarouselBanners} />
      <BelowMostSearchedBanners banners={belowMostSearchedBanners} />
      {liveComboSection?.enabled && <HomepageComboDeals combos={liveComboSection.combos} />}
      <HomepageSpecialOffers offers={liveHomepageOffers} />
      <CustomProductSections sections={liveCustomSections} placement="showcases" />
    </>
  );

  const renderTrendingSection = () => (
    <>
      <TrendingProducts
        initialProducts={initialTrendingProducts ? initialTrendingProducts.products : undefined}
        settings={initialTrendingProducts ? initialTrendingProducts.settings : undefined}
        backendLoaded={Boolean(initialTrendingProducts)}
      />
      {mostSearchedDisplayOrder === 1 && renderMostSearchedSection()}
    </>
  );

  return (
    <>
      <Hero
        initialSlides={safeSlides}
        initialPromoBanner={initialPromoBanner}
        standaloneHeroPromos={standaloneHeroPromos}
      />
      <CategoryList onCategoryClick={handleCategoryClick} initialCategories={mappedCategories} />
      <WhyChooseBanner />
      <DailyOffersSection initialOffers={safeDailyOffers} />
      <StandalonePromoBanners banners={afterDailyOffersBanners} ariaLabel="Featured offer banner" />
      <CustomProductSections sections={liveCustomSections} placement="daily-offers" />
      {mostSearchedDisplayOrder <= 0 && renderMostSearchedSection()}
      {trendingDisplayOrder <= 0 && renderTrendingSection()}
      <BestSellers
        onProductClick={handleProductClick}
        onOpenLoginModal={store.openLoginModal}
        setCartItems={store.setCartItems}
        wishlistItems={store.wishlistItems}
        setWishlistItems={store.setWishlistItems}
        showToast={store.showToast}
        initialProducts={mappedBestSellers}
      />
      <NewArrivals
        initialProducts={initialNewArrivals ? initialNewArrivals.products : undefined}
        settings={initialNewArrivals ? initialNewArrivals.settings : undefined}
        backendLoaded={Boolean(initialNewArrivals)}
      />
      <CustomProductSections sections={liveCustomSections} placement="new-arrivals" />
      <WebinarEventsBanner banners={carouselBanners} />
      <StandalonePromoBanners banners={standalonePromotionalBanners} />
      {trendingDisplayOrder === 1 && renderTrendingSection()}
      <BrandLogos initialBrands={initialBrands} />
      <StandalonePromoBanners banners={afterBrandsBanners} ariaLabel="Brand showcase banner" />
      <FeaturedCombos
        onComboClick={handleComboClick}
        setCurrentView={handleViewChange}
        setCartItems={store.setCartItems}
        wishlistItems={store.wishlistItems}
        setWishlistItems={store.setWishlistItems}
        showToast={store.showToast}
        onOpenLoginModal={store.openLoginModal}
        initialCombos={safeCombos}
      />
      <ExploreSolutions initialSolutions={safeSolutions} />
      {trendingDisplayOrder === 2 && renderTrendingSection()}
      <Testimonials />
      {mostSearchedDisplayOrder === 2 && renderMostSearchedSection()}
      <Recommended
        onProductClick={handleProductClick}
        onOpenLoginModal={store.openLoginModal}
        setCartItems={store.setCartItems}
        wishlistItems={store.wishlistItems}
        setWishlistItems={store.setWishlistItems}
        showToast={store.showToast}
        initialProducts={mappedRecommended}
      />
      {trendingDisplayOrder >= 3 && renderTrendingSection()}
      {mostSearchedDisplayOrder >= 3 && renderMostSearchedSection()}
      <CustomProductSections sections={liveCustomSections} placement="end" />
      <StandalonePromoBanners banners={beforeFooterBanners} ariaLabel="Bottom promotional banner" />
      <ProfessionalsChoice />
    </>
  );
}
