"""
FAAZO – Homepage CMS Django Admin

Registers all homepage models for Django's built-in admin as a backup
management interface alongside the custom React admin panel.
"""

from django.contrib import admin

from .models import (
    HeroSlide,
    HomepageCategory,
    HomepageBrand,
    BestSeller,
    FeaturedCollection,
    FeaturedCollectionItem,
    LimitedTimeOffer,
    ExploreSolution,
    Testimonial,
    RecommendedProduct,
    DailyOffer,
    DailyOfferProduct,
    UniversalBanner,
    NewArrivalSetting,
    NewArrivalProduct,
    WebinarBannerSetting,
    WebinarBanner,
    ProductActivityEvent,
    TrendingProductSetting,
    TrendingCuratedProduct,
    TrendingProductScore,
    SearchQueryLog,
    ProductSearchEvent,
    MostSearchedProductSetting,
    MostSearchedCuratedProduct,
    MostSearchedProductScore,
)


@admin.register(HeroSlide)
class HeroSlideAdmin(admin.ModelAdmin):
    list_display  = ["heading", "sort_order", "is_active", "created_at"]
    list_editable = ["sort_order", "is_active"]
    ordering      = ["sort_order"]


@admin.register(HomepageCategory)
class HomepageCategoryAdmin(admin.ModelAdmin):
    list_display  = ["display_title", "category", "icon_key", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    list_select_related = ["category"]
    ordering      = ["sort_order"]


@admin.register(HomepageBrand)
class HomepageBrandAdmin(admin.ModelAdmin):
    list_display  = ["brand", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    list_select_related = ["brand"]
    ordering      = ["sort_order"]


@admin.register(BestSeller)
class BestSellerAdmin(admin.ModelAdmin):
    list_display  = ["__str__", "product", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    list_select_related = ["product"]
    ordering      = ["sort_order"]


class FeaturedCollectionItemInline(admin.TabularInline):
    model = FeaturedCollectionItem
    extra = 1
    autocomplete_fields = ["product"]


@admin.register(FeaturedCollection)
class FeaturedCollectionAdmin(admin.ModelAdmin):
    list_display  = ["title", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    inlines       = [FeaturedCollectionItemInline]
    ordering      = ["sort_order"]


@admin.register(LimitedTimeOffer)
class LimitedTimeOfferAdmin(admin.ModelAdmin):
    list_display  = ["heading", "offer_text", "start_date", "end_date", "is_active", "sort_order"]
    list_editable = ["is_active", "sort_order"]
    ordering      = ["sort_order"]


@admin.register(ExploreSolution)
class ExploreSolutionAdmin(admin.ModelAdmin):
    list_display  = ["display_heading", "category", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    list_select_related = ["category"]
    ordering      = ["sort_order"]


@admin.register(Testimonial)
class TestimonialAdmin(admin.ModelAdmin):
    list_display  = ["customer_name", "clinic_name", "rating", "sort_order", "is_active"]
    list_editable = ["sort_order", "is_active"]
    ordering      = ["sort_order"]


@admin.register(RecommendedProduct)
class RecommendedProductAdmin(admin.ModelAdmin):
    list_display  = ["product", "sort_order", "is_visible"]
    list_editable = ["sort_order", "is_visible"]
    list_select_related = ["product"]
    ordering      = ["sort_order"]


class DailyOfferProductInline(admin.TabularInline):
    model = DailyOfferProduct
    extra = 1
    autocomplete_fields = ["product"]


@admin.register(DailyOffer)
class DailyOfferAdmin(admin.ModelAdmin):
    list_display = ["title", "badge_text", "status", "is_active", "countdown_enabled", "start_date", "end_date", "sort_order"]
    list_editable = ["status", "is_active", "sort_order"]
    inlines = [DailyOfferProductInline]
    ordering = ["sort_order"]


@admin.register(UniversalBanner)
class UniversalBannerAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "banner_type", "is_active", "sort_order", "updated_at"]
    list_editable = ["is_active", "sort_order"]
    prepopulated_fields = {"slug": ("name",)}
    ordering = ["sort_order", "-updated_at"]


@admin.register(NewArrivalSetting)
class NewArrivalSettingAdmin(admin.ModelAdmin):
    list_display = ["title", "is_active", "show_badge", "badge_text", "max_products", "updated_at"]
    list_editable = ["is_active", "show_badge", "max_products"]


@admin.register(NewArrivalProduct)
class NewArrivalProductAdmin(admin.ModelAdmin):
    list_display = ["product", "custom_badge", "sort_order", "is_active", "created_at"]
    list_editable = ["sort_order", "is_active"]
    autocomplete_fields = ["product"]
    ordering = ["sort_order", "created_at"]


@admin.register(WebinarBannerSetting)
class WebinarBannerSettingAdmin(admin.ModelAdmin):
    list_display = ["id", "is_section_enabled", "updated_at"]
    list_editable = ["is_section_enabled"]


@admin.register(WebinarBanner)
class WebinarBannerAdmin(admin.ModelAdmin):
    list_display = ["id", "status", "is_active", "sort_order", "destination_url", "created_at"]
    list_editable = ["status", "is_active", "sort_order"]
    ordering = ["sort_order", "created_at"]


@admin.register(TrendingProductSetting)
class TrendingProductSettingAdmin(admin.ModelAdmin):
    list_display = ["title", "selection_mode", "is_active", "display_order", "show_badge", "max_products", "last_refreshed_at"]
    list_editable = ["selection_mode", "is_active", "display_order", "show_badge", "max_products"]


@admin.register(TrendingCuratedProduct)
class TrendingCuratedProductAdmin(admin.ModelAdmin):
    list_display = ["product", "rule_type", "sort_order", "is_active", "custom_badge", "created_at"]
    list_filter = ["rule_type", "is_active"]
    list_editable = ["sort_order", "is_active"]
    autocomplete_fields = ["product"]
    ordering = ["rule_type", "sort_order", "created_at"]


@admin.register(TrendingProductScore)
class TrendingProductScoreAdmin(admin.ModelAdmin):
    list_display = ["rank", "product", "score", "purchase_count", "order_count", "cart_add_count", "view_count", "wishlist_count", "calculated_at"]
    ordering = ["rank", "-score"]


@admin.register(ProductActivityEvent)
class ProductActivityEventAdmin(admin.ModelAdmin):
    list_display = ["product", "event_type", "user", "quantity", "created_at"]
    list_filter = ["event_type", "created_at"]
    ordering = ["-created_at"]


@admin.register(MostSearchedProductSetting)
class MostSearchedProductSettingAdmin(admin.ModelAdmin):
    list_display = ["title", "selection_mode", "is_active", "display_order", "show_badge", "max_products", "last_refreshed_at"]
    list_editable = ["selection_mode", "is_active", "display_order", "show_badge", "max_products"]


@admin.register(MostSearchedCuratedProduct)
class MostSearchedCuratedProductAdmin(admin.ModelAdmin):
    list_display = ["product", "rule_type", "sort_order", "is_active", "custom_badge", "created_at"]
    list_filter = ["rule_type", "is_active"]
    list_editable = ["sort_order", "is_active"]
    autocomplete_fields = ["product"]
    ordering = ["rule_type", "sort_order", "created_at"]


@admin.register(MostSearchedProductScore)
class MostSearchedProductScoreAdmin(admin.ModelAdmin):
    list_display = ["rank", "product", "score", "impression_count", "search_click_count", "search_visit_count", "distinct_query_count", "calculated_at"]
    ordering = ["rank", "-score"]


@admin.register(ProductSearchEvent)
class ProductSearchEventAdmin(admin.ModelAdmin):
    list_display = ["product", "event_type", "normalized_query", "result_rank", "created_at"]
    list_filter = ["event_type", "created_at"]
    ordering = ["-created_at"]


@admin.register(SearchQueryLog)
class SearchQueryLogAdmin(admin.ModelAdmin):
    list_display = ["normalized_query", "matched_count", "is_product_search", "source", "created_at"]
    list_filter = ["is_product_search", "source", "created_at"]
    ordering = ["-created_at"]




