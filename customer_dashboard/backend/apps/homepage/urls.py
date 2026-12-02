"""
FAAZO – Homepage CMS URL Configuration

All routes live under /api/v1/ via the root urls.py.

Public endpoints (AllowAny GET):
  /api/v1/homepage/hero/
  /api/v1/homepage/categories/
  /api/v1/homepage/brands/
  /api/v1/homepage/best-sellers/
  /api/v1/homepage/featured-collections/
  /api/v1/homepage/offers/
  /api/v1/homepage/explore-solutions/
  /api/v1/homepage/testimonials/
  /api/v1/homepage/recommended/

Admin CRUD (IsAdmin):
  POST/PATCH/DELETE on any of the above
  PATCH /api/v1/homepage/<section>/reorder/
  Full collection item CRUD: /api/v1/homepage/collection-items/
"""

from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .custom_sections import CustomSectionAdminViewSet, CustomSectionCollection, CustomSectionsHomepage
from .combo_views import HomepageComboAdminView, HomepageComboView

from .views import (
    HeroSlideViewSet,
    HomepageCategoryViewSet,
    HomepageBrandViewSet,
    BestSellerViewSet,
    FeaturedCollectionViewSet,
    FeaturedCollectionItemViewSet,
    LimitedTimeOfferViewSet,
    ExploreSolutionViewSet,
    TestimonialViewSet,
    RecommendedProductViewSet,
    SpecialOffersPageContentView,
    HomepagePromoBannerView,
    DailyOfferViewSet,
    BrandDealViewSet,
    BrandDealProductViewSet,
    UniversalBannerViewSet,
    NewArrivalSettingView,
    NewArrivalProductViewSet,
    NewArrivalCompositeView,
    WebinarBannerSettingView,
    WebinarBannerViewSet,
    WebinarBannerCompositeView,
    TrendingProductSettingView,
    TrendingCuratedProductViewSet,
    TrendingProductCompositeView,
    TrendingProductViewAllView,
    TrendingProductAdminPreviewView,
    TrendingProductRefreshView,
    TrendingProductScoresView,
    TrendingActivityTrackView,
    ShopByBrandSettingView,
    ShopByBrandCompositeView,
    ShopByBrandViewAllView,
    ShopByBrandAdminPreviewView,
    MostSearchedProductSettingView,
    MostSearchedCuratedProductViewSet,
    MostSearchedProductCompositeView,
    MostSearchedProductViewAllView,
    MostSearchedProductAdminPreviewView,
    MostSearchedProductRefreshView,
    MostSearchedProductAnalyticsView,
    MostSearchedActivityTrackView,
)

router = DefaultRouter()
router.register(r"homepage/hero",                 HeroSlideViewSet,              basename="homepage-hero")
router.register(r"homepage/categories",           HomepageCategoryViewSet,       basename="homepage-categories")
router.register(r"homepage/brands",               HomepageBrandViewSet,          basename="homepage-brands")
router.register(r"homepage/best-sellers",         BestSellerViewSet,             basename="homepage-best-sellers")
router.register(r"homepage/featured-collections", FeaturedCollectionViewSet,     basename="homepage-featured-collections")
router.register(r"homepage/daily-offers",         DailyOfferViewSet,             basename="homepage-daily-offers")
router.register(r"homepage/brand-deals",          BrandDealViewSet,              basename="homepage-brand-deals")
router.register(r"homepage/brand-deal-products",  BrandDealProductViewSet,       basename="homepage-brand-deal-products")
router.register(r"homepage/collection-items",     FeaturedCollectionItemViewSet, basename="homepage-collection-items")
router.register(r"homepage/offers",               LimitedTimeOfferViewSet,       basename="homepage-offers")
router.register(r"homepage/explore-solutions",    ExploreSolutionViewSet,        basename="homepage-explore-solutions")
router.register(r"homepage/testimonials",         TestimonialViewSet,            basename="homepage-testimonials")
router.register(r"homepage/recommended",          RecommendedProductViewSet,     basename="homepage-recommended")
router.register(r"homepage/universal-banners",    UniversalBannerViewSet,        basename="homepage-universal-banners")
router.register(r"homepage/new-arrivals/products", NewArrivalProductViewSet,     basename="homepage-new-arrivals-products")
router.register(r"homepage/webinar-banners/items", WebinarBannerViewSet,         basename="homepage-webinar-banner-items")
router.register(r"homepage/trending/items",        TrendingCuratedProductViewSet, basename="homepage-trending-items")
router.register(r"homepage/most-searched/items",   MostSearchedCuratedProductViewSet, basename="homepage-most-searched-items")

router.register(r"homepage/custom-product-sections/manage", CustomSectionAdminViewSet, basename="custom-product-section-admin")

urlpatterns = [
    path("homepage/custom-product-sections/", CustomSectionsHomepage.as_view(), name="custom-product-sections"),
    path("homepage/custom-product-sections/by-slug/<slug:slug>/", CustomSectionCollection.as_view(), name="custom-product-section-collection"),
    path("homepage/combo-deals/", HomepageComboView.as_view(), name="homepage-combo-deals"),
    path("homepage/combo-deals/settings/", HomepageComboAdminView.as_view(), name="homepage-combo-settings"),
    path("homepage/promo-banner/", HomepagePromoBannerView.as_view(), name="homepage-promo-banner"),
    path("homepage/offers-page-content/", SpecialOffersPageContentView.as_view(), name="homepage-offers-page-content"),
    path("homepage/new-arrivals/", NewArrivalCompositeView.as_view(), name="homepage-new-arrivals-composite"),
    path("homepage/new-arrivals/settings/", NewArrivalSettingView.as_view(), name="homepage-new-arrivals-settings"),
    path("homepage/webinar-banners/", WebinarBannerCompositeView.as_view(), name="homepage-webinar-banners-composite"),
    path("homepage/webinar-banners/settings/", WebinarBannerSettingView.as_view(), name="homepage-webinar-banners-settings"),
    path("homepage/trending/", TrendingProductCompositeView.as_view(), name="homepage-trending-composite"),
    path("homepage/trending/all/", TrendingProductViewAllView.as_view(), name="homepage-trending-all"),
    path("homepage/trending/settings/", TrendingProductSettingView.as_view(), name="homepage-trending-settings"),
    path("homepage/trending/preview/", TrendingProductAdminPreviewView.as_view(), name="homepage-trending-preview"),
    path("homepage/trending/refresh/", TrendingProductRefreshView.as_view(), name="homepage-trending-refresh"),
    path("homepage/trending/scores/", TrendingProductScoresView.as_view(), name="homepage-trending-scores"),
    path("homepage/trending/track/", TrendingActivityTrackView.as_view(), name="homepage-trending-track"),
    path("homepage/most-searched/", MostSearchedProductCompositeView.as_view(), name="homepage-most-searched-composite"),
    path("homepage/most-searched/all/", MostSearchedProductViewAllView.as_view(), name="homepage-most-searched-all"),
    path("homepage/most-searched/settings/", MostSearchedProductSettingView.as_view(), name="homepage-most-searched-settings"),
    path("homepage/most-searched/preview/", MostSearchedProductAdminPreviewView.as_view(), name="homepage-most-searched-preview"),
    path("homepage/most-searched/refresh/", MostSearchedProductRefreshView.as_view(), name="homepage-most-searched-refresh"),
    path("homepage/most-searched/analytics/", MostSearchedProductAnalyticsView.as_view(), name="homepage-most-searched-analytics"),
    path("homepage/most-searched/track/", MostSearchedActivityTrackView.as_view(), name="homepage-most-searched-track"),
    path("homepage/shop-by-brand/", ShopByBrandCompositeView.as_view(), name="homepage-shop-by-brand-composite"),
    path("homepage/shop-by-brand/all/", ShopByBrandViewAllView.as_view(), name="homepage-shop-by-brand-all"),
    path("homepage/shop-by-brand/settings/", ShopByBrandSettingView.as_view(), name="homepage-shop-by-brand-settings"),
    path("homepage/shop-by-brand/preview/", ShopByBrandAdminPreviewView.as_view(), name="homepage-shop-by-brand-preview"),
    path("", include(router.urls)),
]
