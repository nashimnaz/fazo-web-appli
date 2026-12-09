'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, Sparkles, TrendingUp, Search, Package } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { ShowcaseProductCard, ShowcaseProductItem } from './ShowcaseProductCard';
import ListingToolbar, { curatedSortOptions } from './listing/ListingToolbar';
import ActiveFilterChips, { ActiveChipItem } from './listing/ActiveFilterChips';
import ListingFilterSidebar, { FilterItemOption } from './listing/ListingFilterSidebar';
import ListingFilterDrawer from './listing/ListingFilterDrawer';
import ListingPagination from './listing/ListingPagination';

interface CuratedCollectionListingClientProps {
  endpoint: string;
  basePath: string;
  breadcrumbLabel: string;
  pillLabel: string;
  pillIcon?: 'sparkles' | 'trending' | 'search';
  defaultTitle: string;
  defaultSubtitle: string;
  defaultBadgeText: string;
  itemName: string;
  emptyTitle: string;
  initialCollection?: {
    settings: { title: string; subtitle: string; background_color: string };
    products: ShowcaseProductItem[];
  };
}

export default function CuratedCollectionListingClient({
  endpoint,
  basePath,
  breadcrumbLabel,
  pillLabel,
  pillIcon = 'sparkles',
  defaultTitle,
  defaultSubtitle,
  defaultBadgeText,
  itemName,
  emptyTitle,
  initialCollection,
}: CuratedCollectionListingClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAuth();

  const urlCategory = searchParams.get('category') || '';
  const urlBrand = searchParams.get('brand') || '';
  const urlMinPrice = searchParams.get('min_price') || '';
  const urlMaxPrice = searchParams.get('max_price') || '';
  const urlMinRating = searchParams.get('min_rating') || '';
  const urlInStock = searchParams.get('in_stock') === 'true';
  const urlOrdering = searchParams.get('ordering') || 'default';
  const urlPage = parseInt(searchParams.get('page') || '1', 10) || 1;

  const selectedBrandsArray = useMemo(() => {
    return urlBrand ? urlBrand.split(',').filter(Boolean) : [];
  }, [urlBrand]);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const [settings, setSettings] = useState<any>(initialCollection?.settings ?? {
    title: defaultTitle,
    subtitle: defaultSubtitle,
    badge_text: defaultBadgeText,
    show_badge: true,
  });
  const [allProducts, setAllProducts] = useState<(ShowcaseProductItem & { sort_order?: number; created_at?: string })[]>(initialCollection?.products ?? []);
  const [categoriesList, setCategoriesList] = useState<FilterItemOption[]>([]);
  const [brandsList, setBrandsList] = useState<FilterItemOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(!initialCollection);
    const shouldFetchCollection = !initialCollection || isAuthenticated;
    Promise.all([
      shouldFetchCollection
        ? api.get(endpoint).catch(() => ({ data: { data: initialCollection || {} } }))
        : Promise.resolve({ data: { data: initialCollection } }),
      api.get('categories/?page_size=200').catch(() => ({ data: { data: [] } })),
      api.get('brands/?page_size=100').catch(() => ({ data: { data: [] } })),
    ])
      .then(([collectionRes, catRes, brandRes]) => {
        if (!active) return;
        const colData = collectionRes.data?.data || collectionRes.data || {};
        if (colData.settings) {
          setSettings(colData.settings);
        }
        const prods = colData.products || [];
        setAllProducts(Array.isArray(prods) ? prods : []);

        const cats = catRes.data?.data ?? (Array.isArray(catRes.data) ? catRes.data : []);
        const brands = brandRes.data?.data ?? (Array.isArray(brandRes.data) ? brandRes.data : []);

        setCategoriesList(cats.map((c: any) => ({ id: c.id, slug: c.slug, name: c.name })));
        setBrandsList(brands.map((b: any) => ({ id: b.id, slug: b.slug, name: b.name })));
      })
      .catch((err) => {
        console.warn(`Failed to load ${itemName} listing:`, err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [endpoint, initialCollection, itemName, isAuthenticated, user?.id, user?.dealer_status]);

  const filteredProducts = useMemo(() => {
    let result = [...allProducts];

    if (urlCategory) {
      result = result.filter(
        (p) =>
          p.category_slug === urlCategory ||
          p.category_name?.toLowerCase() === urlCategory.toLowerCase()
      );
    }

    if (selectedBrandsArray.length > 0) {
      result = result.filter((p) =>
        selectedBrandsArray.some(
          (b) => b.toLowerCase() === (p.brand_name || '').toLowerCase()
        )
      );
    }

    if (urlMinPrice) {
      const min = parseFloat(urlMinPrice);
      if (!isNaN(min)) {
        result = result.filter((p) => {
          const price = p.pricing?.effective_price || p.pricing?.selling_price || 0;
          return Number(price) >= min;
        });
      }
    }
    if (urlMaxPrice) {
      const max = parseFloat(urlMaxPrice);
      if (!isNaN(max)) {
        result = result.filter((p) => {
          const price = p.pricing?.effective_price || p.pricing?.selling_price || 0;
          return Number(price) <= max;
        });
      }
    }

    if (urlInStock) {
      result = result.filter(
        (p) =>
          !p.inventory ||
          (p.inventory.stock_status !== 'out_of_stock' &&
            (p.inventory.available_stock ?? p.inventory.current_stock ?? 1) > 0)
      );
    }

    if (urlMinRating) {
      const minR = parseFloat(urlMinRating);
      if (!isNaN(minR)) {
        result = result.filter((p) => Number(p.average_rating || 0) >= minR);
      }
    }

    switch (urlOrdering) {
      case 'price_asc':
        result.sort((a, b) => {
          const pa = Number(a.pricing?.effective_price || a.pricing?.selling_price || 0);
          const pb = Number(b.pricing?.effective_price || b.pricing?.selling_price || 0);
          return pa - pb;
        });
        break;
      case 'price_desc':
        result.sort((a, b) => {
          const pa = Number(a.pricing?.effective_price || a.pricing?.selling_price || 0);
          const pb = Number(b.pricing?.effective_price || b.pricing?.selling_price || 0);
          return pb - pa;
        });
        break;
      case 'rating_desc':
        result.sort((a, b) => Number(b.average_rating || 0) - Number(a.average_rating || 0));
        break;
      case 'newest':
        result.sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
        break;
      case 'default':
      default:
        // Preserve backend ranking / curated order by default
        if (result.every((item) => typeof item.sort_order === 'number')) {
          result.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        }
        break;
    }

    return result;
  }, [allProducts, urlCategory, selectedBrandsArray, urlMinPrice, urlMaxPrice, urlInStock, urlMinRating, urlOrdering]);

  const pageSize = 24;
  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (urlPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, urlPage, pageSize]);

  const updateQueryParam = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === '') {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  };

  const handleToggleBrand = (brandSlug: string) => {
    const nextBrands = selectedBrandsArray.includes(brandSlug)
      ? selectedBrandsArray.filter((b) => b !== brandSlug)
      : [...selectedBrandsArray, brandSlug];
    updateQueryParam({ brand: nextBrands.length > 0 ? nextBrands.join(',') : null, page: '1' });
  };

  const activeChips: ActiveChipItem[] = useMemo(() => {
    const chips: ActiveChipItem[] = [];
    if (urlCategory) {
      const match = categoriesList.find((c) => c.slug === urlCategory);
      chips.push({
        id: 'category',
        label: `Category: ${match?.name || urlCategory}`,
        onRemove: () => updateQueryParam({ category: null, page: '1' }),
      });
    }
    selectedBrandsArray.forEach((bSlug) => {
      const match = brandsList.find((b) => b.slug === bSlug || b.name === bSlug);
      chips.push({
        id: `brand-${bSlug}`,
        label: `Brand: ${match?.name || bSlug}`,
        onRemove: () => handleToggleBrand(bSlug),
      });
    });
    if (urlMinPrice || urlMaxPrice) {
      chips.push({
        id: 'price',
        label: `Price: ₹${urlMinPrice || '0'} – ₹${urlMaxPrice || 'Any'}`,
        onRemove: () => updateQueryParam({ min_price: null, max_price: null, page: '1' }),
      });
    }
    if (urlInStock) {
      chips.push({
        id: 'in_stock',
        label: 'In Stock Only',
        onRemove: () => updateQueryParam({ in_stock: null, page: '1' }),
      });
    }
    if (urlMinRating) {
      chips.push({
        id: 'rating',
        label: `Rating: ${urlMinRating}★ & above`,
        onRemove: () => updateQueryParam({ min_rating: null, page: '1' }),
      });
    }
    return chips;
  }, [urlCategory, selectedBrandsArray, urlMinPrice, urlMaxPrice, urlInStock, urlMinRating, categoriesList, brandsList]);

  const handleClearAllFilters = () => {
    router.push(basePath);
  };

  const BadgeIcon = pillIcon === 'trending' ? TrendingUp : pillIcon === 'search' ? Search : Sparkles;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 pt-[108px] lg:pt-[144px] select-none text-left font-sans text-slate-800" style={initialCollection ? { backgroundColor: initialCollection.settings.background_color } : undefined}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        {/* Breadcrumb Strip */}
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500 mb-4 sm:mb-6">
          <Link href="/" className="hover:text-[#006670] transition-colors font-medium">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-slate-900">{breadcrumbLabel}</span>
        </nav>

        {/* Header Banner */}
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 bg-teal-50 text-[#006670] border border-teal-200 text-[11px] font-extrabold uppercase tracking-wider rounded-full flex items-center gap-1.5">
              <BadgeIcon className="w-3.5 h-3.5 text-[#006670]" />
              {pillLabel}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight font-display">
            {settings.title || defaultTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            {settings.subtitle || defaultSubtitle}
          </p>
        </div>

        {/* Main Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 lg:gap-8">
          <ListingFilterSidebar
            categories={categoriesList}
            selectedCategory={urlCategory}
            onSelectCategory={(slug: string | null) => updateQueryParam({ category: slug, page: '1' })}
            brands={brandsList}
            selectedBrands={selectedBrandsArray}
            onToggleBrand={handleToggleBrand}
            minPrice={urlMinPrice}
            maxPrice={urlMaxPrice}
            onPriceChange={(min: string | null, max: string | null) =>
              updateQueryParam({ min_price: min, max_price: max, page: '1' })
            }
            minRating={urlMinRating}
            onRatingChange={(rating: string | null) => updateQueryParam({ min_rating: rating, page: '1' })}
            inStockOnly={urlInStock}
            onToggleInStock={() => updateQueryParam({ in_stock: urlInStock ? null : 'true', page: '1' })}
            hasActiveFilters={activeChips.length > 0}
            onClearAll={handleClearAllFilters}
          />

          <ListingFilterDrawer
            isOpen={isMobileDrawerOpen}
            onClose={() => setIsMobileDrawerOpen(false)}
            categories={categoriesList}
            selectedCategory={urlCategory}
            onSelectCategory={(slug: string | null) => updateQueryParam({ category: slug, page: '1' })}
            brands={brandsList}
            selectedBrands={selectedBrandsArray}
            onToggleBrand={handleToggleBrand}
            minPrice={urlMinPrice}
            maxPrice={urlMaxPrice}
            onPriceChange={(min: string | null, max: string | null) =>
              updateQueryParam({ min_price: min, max_price: max, page: '1' })
            }
            minRating={urlMinRating}
            onRatingChange={(rating: string | null) => updateQueryParam({ min_rating: rating, page: '1' })}
            inStockOnly={urlInStock}
            onToggleInStock={() => updateQueryParam({ in_stock: urlInStock ? null : 'true', page: '1' })}
            hasActiveFilters={activeChips.length > 0}
            onClearAll={handleClearAllFilters}
          />

          <main className="lg:col-span-3 flex flex-col">
            <ListingToolbar
              totalCount={filteredProducts.length}
              itemName={itemName}
              isLoading={loading}
              onOpenMobileFilters={() => setIsMobileDrawerOpen(true)}
              activeFiltersCount={activeChips.length}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              sortValue={urlOrdering}
              onSortChange={(val: string) => updateQueryParam({ ordering: val, page: '1' })}
              sortOptions={curatedSortOptions}
            />

            {activeChips.length > 0 && (
              <div className="mt-3">
                <ActiveFilterChips chips={activeChips} onClearAll={handleClearAllFilters} />
              </div>
            )}

            <div className="mt-6">
              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {[...Array(6)].map((_, i) => (
                    <div
                      key={i}
                      className="bg-white rounded-xl border border-slate-200 p-4 h-72 animate-pulse flex flex-col justify-between"
                    >
                      <div className="w-full h-36 bg-slate-100 rounded-lg" />
                      <div className="space-y-2 mt-4">
                        <div className="h-4 bg-slate-100 rounded w-3/4" />
                        <div className="h-3 bg-slate-100 rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                  <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-800">{emptyTitle}</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    {activeChips.length > 0
                      ? 'Try adjusting your filters or search criteria to view available products.'
                      : 'No qualifying products are currently available in this section.'}
                  </p>
                  {activeChips.length > 0 && (
                    <button
                      onClick={handleClearAllFilters}
                      className="mt-4 px-4 py-2 bg-[#006670] text-white text-xs font-bold rounded-lg hover:bg-[#004e56] transition-colors cursor-pointer"
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={`grid gap-4 ${
                    viewMode === 'grid' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1'
                  }`}
                >
                  {paginatedProducts.map((prod, idx) => (
                    <ShowcaseProductCard
                      key={`${prod.id}-${idx}`}
                      product={prod}
                      showBadge={settings.show_badge !== false}
                      defaultBadgeText={settings.badge_text || defaultBadgeText}
                      showViewSimilar={false}
                    />
                  ))}
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="mt-8">
                <ListingPagination
                  currentPage={urlPage}
                  totalPages={totalPages}
                  totalCount={filteredProducts.length}
                  pageSize={pageSize}
                  onPageChange={(page) => updateQueryParam({ page: String(page) })}
                  itemName={itemName}
                />
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
