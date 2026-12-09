"""
FAAZO – Homepage CMS Views

Pattern:
  - Public GET endpoints (AllowAny) for storefront consumption
  - Admin CRUD (IsAdmin + IsAuthenticated) for all sections
  - Shared /reorder/ action on each viewset
"""

from django.db import models
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.viewsets import BaseModelViewSet
from apps.common.permissions import IsAdmin
from apps.common.responses import success_response, error_response

from .models import (
    HomepagePromoBanner,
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
    SpecialOffersPageContent,
    DailyOffer,
    DailyOfferProduct,
    BrandDeal,
    BrandDealProduct,
    BrandDealStatus,
    UniversalBanner,
    NewArrivalSetting,
    NewArrivalProduct,
    WebinarBannerSetting,
    WebinarBanner,
    ProductActivityEvent,
    TrendingProductSetting,
    TrendingCuratedProduct,
    TrendingProductScore,
    ShopByBrandSetting,
    ProductSearchEvent,
    SearchQueryLog,
    MostSearchedProductSetting,
    MostSearchedCuratedProduct,
    MostSearchedProductScore,
)
from .serializers import (
    HomepagePromoBannerSerializer,
    HeroSlideReadSerializer, HeroSlideWriteSerializer,
    HomepageCategoryReadSerializer, HomepageCategoryWriteSerializer,
    HomepageBrandReadSerializer, HomepageBrandWriteSerializer,
    BestSellerReadSerializer, BestSellerWriteSerializer,
    FeaturedCollectionReadSerializer, FeaturedCollectionWriteSerializer,
    FeaturedCollectionItemReadSerializer, FeaturedCollectionItemWriteSerializer,
    LimitedTimeOfferReadSerializer, LimitedTimeOfferWriteSerializer,
    ExploreSolutionReadSerializer, ExploreSolutionWriteSerializer,
    TestimonialReadSerializer, TestimonialWriteSerializer,
    RecommendedProductReadSerializer, RecommendedProductWriteSerializer,
    ReorderSerializer,
    SpecialOffersPageContentSerializer,
    DailyOfferReadSerializer, DailyOfferWriteSerializer,
    DailyOfferProductReadSerializer, DailyOfferProductWriteSerializer,
    BrandDealReadSerializer, BrandDealWriteSerializer,
    BrandDealProductReadSerializer, BrandDealProductWriteSerializer,
    UniversalBannerReadSerializer, UniversalBannerWriteSerializer,
    NewArrivalSettingSerializer,
    NewArrivalProductReadSerializer, NewArrivalProductWriteSerializer,
    WebinarBannerSettingSerializer,
    WebinarBannerReadSerializer, WebinarBannerWriteSerializer,
    TrendingPublicSettingSerializer,
    TrendingProductSettingSerializer,
    TrendingCuratedProductReadSerializer,
    TrendingCuratedProductWriteSerializer,
    TrendingProductScoreAdminSerializer,
    serialize_trending_entry,
    ShopByBrandSettingSerializer,
    ShopByBrandPublicSettingSerializer,
    MostSearchedPublicSettingSerializer,
    MostSearchedProductSettingSerializer,
    MostSearchedCuratedProductReadSerializer,
    MostSearchedCuratedProductWriteSerializer,
    MostSearchedProductScoreAdminSerializer,
    serialize_most_searched_entry,
)


# ── Mixin: shared reorder action ──────────────────────────────────────────────

class ReorderMixin:
    """
    Adds a PATCH /reorder/ action that accepts [{id, sort_order}] and bulk-updates.
    Also ensures MultiPartParser, FormParser, and JSONParser are enabled on all viewsets.
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @action(detail=False, methods=["patch"], url_path="reorder",
            permission_classes=[IsAuthenticated, IsAdmin])
    def reorder(self, request):
        serializer = ReorderSerializer(data=request.data, many=True)
        if not serializer.is_valid():
            return error_response(serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

        model = self.get_queryset().model
        for item in serializer.validated_data:
            model.objects.filter(pk=item["id"]).update(sort_order=item["sort_order"])

        return success_response(message="Sort order updated.")


# ============================================================
# 1. Hero Slides
# ============================================================

def _filter_public_banner_qs(qs, request):
    """Apply active schedule window and optional platform filter for storefront queries."""
    now = timezone.now()
    qs = qs.filter(
        (models.Q(start_date__isnull=True) | models.Q(start_date__lte=now))
        & (models.Q(end_date__isnull=True) | models.Q(end_date__gte=now))
    )
    platform = (request.query_params.get("platform") or "").strip().lower()
    if platform in ("website", "app"):
        qs = qs.filter(target_platform__in=["both", platform])
    return qs


class HeroSlideViewSet(ReorderMixin, BaseModelViewSet):
    """
    list/retrieve: public
    create/update/delete/reorder: admin only
    """
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = HeroSlide.objects.all()
        if not (self.request.user.is_authenticated and
                IsAdmin._is_admin(self.request.user)):
            qs = _filter_public_banner_qs(qs.filter(is_active=True), self.request)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return HeroSlideWriteSerializer
        return HeroSlideReadSerializer


# ============================================================
# 2. Homepage Categories
# ============================================================

class HomepageCategoryViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = HomepageCategory.objects.select_related("category")
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_visible=True, category__is_active=True)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return HomepageCategoryWriteSerializer
        return HomepageCategoryReadSerializer


# ============================================================
# 3. Homepage Brands
# ============================================================

class HomepageBrandViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = (
            HomepageBrand.objects.select_related("brand")
            .annotate(
                product_count=models.Count(
                    "brand__products",
                    filter=models.Q(brand__products__status="active", brand__products__is_deleted=False),
                    distinct=True,
                )
            )
            .order_by("sort_order", "created_at")
        )
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_visible=True, brand__is_active=True, brand__is_deleted=False, product_count__gt=0)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return HomepageBrandWriteSerializer
        return HomepageBrandReadSerializer

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated, IsAdmin])
    def bulk_add(self, request):
        """
        Add multiple catalogue brands to Shop by Brand at once without duplicating.
        Accepts: { brand_ids: ["uuid1", "uuid2", ...] }
        """
        brand_ids = request.data.get("brand_ids", [])
        if not isinstance(brand_ids, list) or not brand_ids:
            return error_response(message="A list of 'brand_ids' is required.", status_code=status.HTTP_400_BAD_REQUEST)

        max_order = HomepageBrand.objects.aggregate(models.Max("sort_order"))["sort_order__max"] or 0
        added_count = 0
        for bid in brand_ids:
            if not HomepageBrand.objects.filter(brand_id=bid).exists():
                max_order += 1
                HomepageBrand.objects.create(
                    brand_id=bid,
                    sort_order=max_order,
                    is_visible=True,
                )
                added_count += 1

        return success_response(message=f"Added {added_count} brand(s) to Shop by Brand.")


# ============================================================
# 4. Best Sellers
# ============================================================

class BestSellerViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = BestSeller.objects.select_related(
            "product", "product__brand", "product__category"
        ).prefetch_related("product__images")
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_visible=True, product__status="active", product__is_deleted=False)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return BestSellerWriteSerializer
        return BestSellerReadSerializer


# ============================================================
# 5. Featured Collections
# ============================================================

class FeaturedCollectionViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "-updated_at"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = FeaturedCollection.objects.prefetch_related(
            "items__product__images"
        )
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            from django.utils import timezone
            now = timezone.now()
            qs = qs.filter(
                is_visible=True
            ).filter(
                models.Q(start_date__isnull=True) | models.Q(start_date__lte=now),
                models.Q(end_date__isnull=True) | models.Q(end_date__gte=now),
            )
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return FeaturedCollectionWriteSerializer
        return FeaturedCollectionReadSerializer

    @action(detail=True, methods=["post"], url_path="duplicate")
    def duplicate(self, request, pk=None):
        original = self.get_object()
        cloned = FeaturedCollection.objects.create(
            title=f"{original.title} (Copy)",
            description=original.description,
            image=original.image,
            mobile_image=original.mobile_image,
            banner_layout=original.banner_layout,
            content_width=original.content_width,
            horizontal_alignment=original.horizontal_alignment,
            vertical_alignment=original.vertical_alignment,
            badge_text=original.badge_text,
            offer_text=original.offer_text,
            secondary_text=original.secondary_text,
            cta_text=original.cta_text,
            cta_action_type=original.cta_action_type,
            cta_target_id=original.cta_target_id,
            cta_url=original.cta_url,
            cta_style=original.cta_style,
            cta_open_in_new_tab=original.cta_open_in_new_tab,
            heading_size=original.heading_size,
            heading_weight=original.heading_weight,
            heading_color=original.heading_color,
            description_color=original.description_color,
            badge_color=original.badge_color,
            badge_bg_color=original.badge_bg_color,
            cta_bg_color=original.cta_bg_color,
            cta_text_color=original.cta_text_color,
            cta_border_color=original.cta_border_color,
            bg_color=original.bg_color,
            image_position=original.image_position,
            image_fit=original.image_fit,
            overlay_gradient=original.overlay_gradient,
            overlay_opacity=original.overlay_opacity,
            sort_order=original.sort_order + 1,
            is_visible=False,
        )
        serializer = FeaturedCollectionReadSerializer(cloned, context={"request": request})
        return Response({"success": True, "message": "Banner duplicated successfully.", "data": serializer.data})


class FeaturedCollectionItemViewSet(BaseModelViewSet):
    """Nested under collections for admin item management."""
    ordering = ["sort_order"]

    def get_queryset(self):
        return FeaturedCollectionItem.objects.select_related(
            "product", "collection"
        ).prefetch_related("product__images")

    def get_permissions(self):
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return FeaturedCollectionItemWriteSerializer
        return FeaturedCollectionItemReadSerializer


# ============================================================
# 6. Limited Time Offers
# ============================================================

class LimitedTimeOfferViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "-created_at"]

    def get_queryset(self):
        qs = LimitedTimeOffer.objects.all()
        if self.action == "list" and self.request.query_params.get("placement") == "homepage":
            now = timezone.now()
            return qs.filter(
                is_active=True,
                product__status="active",
                product__is_deleted=False,
                product__pricing__isnull=False,
            ).filter(
                models.Q(start_date__isnull=True) | models.Q(start_date__lte=now),
                models.Q(end_date__isnull=True) | models.Q(end_date__gt=now),
                models.Q(product__inventory__allow_backorders=True)
                | models.Q(product__inventory__current_stock__gt=models.F("product__inventory__reserved_stock")),
            ).select_related(
                "product", "product__brand", "product__category", "product__pricing", "product__inventory",
            ).prefetch_related(
                models.Prefetch("product__images", to_attr="homepage_offer_images"),
            )
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_active=True)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return LimitedTimeOfferWriteSerializer
        return LimitedTimeOfferReadSerializer

    def perform_create(self, serializer):
        instance = serializer.save()
        if instance.is_featured:
            LimitedTimeOffer.objects.exclude(id=instance.id).update(is_featured=False)

    def perform_update(self, serializer):
        instance = serializer.save()
        if instance.is_featured:
            LimitedTimeOffer.objects.exclude(id=instance.id).update(is_featured=False)



# ============================================================
# 7. Explore Solutions
# ============================================================

class ExploreSolutionViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = ExploreSolution.objects.select_related("category")
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_visible=True, category__is_active=True)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return ExploreSolutionWriteSerializer
        return ExploreSolutionReadSerializer


# ============================================================
# 8. Testimonials
# ============================================================

class TestimonialViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = Testimonial.objects.all()
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_active=True)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return TestimonialWriteSerializer
        return TestimonialReadSerializer


# ============================================================
# 9. Recommended Products
# ============================================================

class RecommendedProductViewSet(ReorderMixin, BaseModelViewSet):
    ordering = ["sort_order", "-created_at"]

    def get_queryset(self):
        qs = RecommendedProduct.objects.select_related(
            "product", "product__brand", "product__category", "product__pricing", "product__inventory"
        ).prefetch_related("product__images")
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_visible=True, product__status="active", product__is_deleted=False)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return RecommendedProductWriteSerializer
        return RecommendedProductReadSerializer


# ============================================================
# 10. Special Offers Page Content (CMS Singleton)
# ============================================================

class SpecialOffersPageContentView(APIView):
    """
    GET: Public (AllowAny) - retrieves the singleton Special Offers page hero copy.
    PUT/PATCH: Admin only (IsAuthenticated, IsAdmin) - updates the page hero copy.
    """
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        content = SpecialOffersPageContent.get_instance()
        serializer = SpecialOffersPageContentSerializer(content, context={"request": request})
        return success_response(data=serializer.data)

    def patch(self, request):
        content = SpecialOffersPageContent.get_instance()
        serializer = SpecialOffersPageContentSerializer(content, data=request.data, partial=True, context={"request": request})
        if serializer.is_valid():
            serializer.save()
            return success_response(data=serializer.data, message="Special offers page content updated successfully.")
        return error_response(message="Invalid data provided.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        return self.patch(request)


# ============================================================
# 11. Homepage Promo Banner (CMS Singleton)
# ============================================================

class HomepagePromoBannerView(APIView):
    """
    GET: Public (AllowAny) - retrieves the singleton Promo / Announcement Banner copy & status.
    PUT/PATCH: Admin only (IsAuthenticated, IsAdmin) - updates the banner.
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        banner = HomepagePromoBanner.get_instance()
        serializer = HomepagePromoBannerSerializer(banner, context={"request": request})
        return success_response(data=serializer.data)

    def patch(self, request):
        banner = HomepagePromoBanner.get_instance()
        serializer = HomepagePromoBannerSerializer(banner, data=request.data, partial=True, context={"request": request})
        if serializer.is_valid():
            serializer.save()
            return success_response(data=serializer.data, message="Homepage promo banner updated successfully.")
        return error_response(message="Invalid data provided.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        return self.patch(request)


# ============================================================
# 12. Daily Offers / Hot Deals
# ============================================================

class DailyOfferViewSet(ReorderMixin, BaseModelViewSet):
    """
    ViewSet for Daily Offers / Hot Deals.
    Public GET list/retrieve filters for active, scheduled/live offers.
    Admin CRUD allows creating, editing, reordering, and duplicating offers.
    """
    ordering = ["sort_order", "-updated_at"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = DailyOffer.objects.prefetch_related(
            "items__product__images",
            "items__product__pricing",
            "items__product__brand",
            "items__product__category",
        )
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            from django.utils import timezone
            now = timezone.now()
            qs = qs.filter(
                is_active=True,
                status="live",
            ).filter(
                models.Q(start_date__isnull=True) | models.Q(start_date__lte=now),
                models.Q(end_date__isnull=True) | models.Q(end_date__gte=now),
            )
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return DailyOfferWriteSerializer
        return DailyOfferReadSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return success_response(data=serializer.data)

    def create(self, request, *args, **kwargs):
        write_serializer = self.get_serializer(data=request.data)
        write_serializer.is_valid(raise_exception=True)
        instance = write_serializer.save()
        read_serializer = DailyOfferReadSerializer(instance, context={"request": request})
        return success_response(data=read_serializer.data, message="Daily offer created successfully.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        write_serializer = self.get_serializer(instance, data=request.data, partial=partial)
        write_serializer.is_valid(raise_exception=True)
        instance = write_serializer.save()
        read_serializer = DailyOfferReadSerializer(instance, context={"request": request})
        return success_response(data=read_serializer.data, message="Daily offer updated successfully.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return success_response(message="Daily offer deleted successfully.")

    @action(detail=True, methods=["post"], url_path="duplicate")
    def duplicate(self, request, pk=None):
        original = self.get_object()
        cloned = DailyOffer.objects.create(
            title=f"{original.title} (Copy)",
            badge_text=original.badge_text,
            subheading=original.subheading,
            offer_text=original.offer_text,
            secondary_text=original.secondary_text,
            offer_type=original.offer_type,
            desktop_image=original.desktop_image,
            mobile_image=original.mobile_image,
            image_position=original.image_position,
            image_fit=original.image_fit,
            overlay_gradient=original.overlay_gradient,
            overlay_opacity=original.overlay_opacity,
            horizontal_alignment=original.horizontal_alignment,
            vertical_alignment=original.vertical_alignment,
            content_width=original.content_width,
            theme=original.theme,
            bg_color=original.bg_color,
            bg_gradient=original.bg_gradient,
            heading_color=original.heading_color,
            description_color=original.description_color,
            badge_bg_color=original.badge_bg_color,
            badge_text_color=original.badge_text_color,
            offer_color=original.offer_color,
            cta_bg_color=original.cta_bg_color,
            cta_text_color=original.cta_text_color,
            cta_border_color=original.cta_border_color,
            countdown_bg_color=original.countdown_bg_color,
            countdown_text_color=original.countdown_text_color,
            product_badge_color=original.product_badge_color,
            countdown_enabled=original.countdown_enabled,
            start_date=original.start_date,
            end_date=original.end_date,
            cta_text=original.cta_text,
            cta_action_type=original.cta_action_type,
            cta_target_id=original.cta_target_id,
            cta_url=original.cta_url,
            status="draft",
            is_active=False,
            sort_order=original.sort_order + 1,
        )
        for item in original.items.all():
            DailyOfferProduct.objects.create(
                daily_offer=cloned,
                product=item.product,
                deal_price=item.deal_price,
                badge_override=item.badge_override,
                sort_order=item.sort_order,
            )
        serializer = DailyOfferReadSerializer(cloned, context={"request": request})
        return success_response(data=serializer.data, message="Daily offer duplicated successfully.")


# ============================================================
# 8. Brand Deals
# ============================================================

class BrandDealViewSet(ReorderMixin, BaseModelViewSet):
    """
    CRUD + Storefront endpoints for Brand Deal campaigns.

    GET  /api/v1/homepage/brand-deals/           → Public list (active + homepage eligible)
    GET  /api/v1/homepage/brand-deals/<id>/      → Public / Admin detail
    GET  /api/v1/homepage/brand-deals/by-slug/<slug>/ → Public campaign landing page by slug
    POST /api/v1/homepage/brand-deals/           → Admin create
    PATCH/DELETE /api/v1/homepage/brand-deals/<id>/ → Admin update / delete
    POST /api/v1/homepage/brand-deals/<id>/duplicate/ → Admin clone
    PATCH /api/v1/homepage/brand-deals/reorder/   → Admin reorder
    """
    queryset = BrandDeal.objects.all().select_related("brand").prefetch_related(
        "deal_products__product",
        "deal_products__product__pricing",
        "deal_products__product__images",
        "deal_products__product__category",
        "deal_products__product__brand",
    )
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "by_slug"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return BrandDealWriteSerializer
        return BrandDealReadSerializer

    def list(self, request, *args, **kwargs):
        is_admin = bool(request.user and request.user.is_authenticated and IsAdmin._is_admin(request.user))
        if is_admin and request.query_params.get("all") == "true":
            qs = self.queryset
        elif is_admin and not request.query_params.get("public_only"):
            qs = self.queryset
        else:
            # Public storefront view: must be valid and enabled for homepage
            qs = [d for d in self.queryset if d.is_homepage_eligible]
            serializer = BrandDealReadSerializer(qs, many=True, context={"request": request})
            return success_response(data=serializer.data)

        serializer = BrandDealReadSerializer(qs, many=True, context={"request": request})
        return success_response(data=serializer.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = BrandDealReadSerializer(instance, context={"request": request})
        return success_response(data=serializer.data)

    @action(detail=False, methods=["get"], url_path=r"by-slug/(?P<slug>[-\w]+)")
    def by_slug(self, request, slug=None):
        instance = BrandDeal.objects.filter(slug=slug).select_related("brand").prefetch_related(
            "deal_products__product",
            "deal_products__product__pricing",
            "deal_products__product__images",
            "deal_products__product__category",
            "deal_products__product__brand",
        ).first()
        if not instance:
            return error_response(f"Brand deal campaign '{slug}' not found.", status_code=status.HTTP_404_NOT_FOUND)

        is_admin = bool(request.user and request.user.is_authenticated and IsAdmin._is_admin(request.user))
        if not is_admin and not instance.is_currently_valid:
            return error_response("This brand deal campaign is currently unavailable or has expired.", status_code=status.HTTP_404_NOT_FOUND)

        serializer = BrandDealReadSerializer(instance, context={"request": request})
        return success_response(data=serializer.data)

    def create(self, request, *args, **kwargs):
        write_serializer = self.get_serializer(data=request.data)
        write_serializer.is_valid(raise_exception=True)
        instance = write_serializer.save()
        read_serializer = BrandDealReadSerializer(instance, context={"request": request})
        return success_response(
            data=read_serializer.data,
            message="Brand deal campaign created successfully.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        write_serializer = self.get_serializer(instance, data=request.data, partial=partial)
        write_serializer.is_valid(raise_exception=True)
        instance = write_serializer.save()
        read_serializer = BrandDealReadSerializer(instance, context={"request": request})
        return success_response(data=read_serializer.data, message="Brand deal campaign updated successfully.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return success_response(message="Brand deal campaign deleted successfully.")

    @action(detail=True, methods=["post"], url_path="duplicate")
    def duplicate(self, request, pk=None):
        original = self.get_object()
        import uuid
        cloned = BrandDeal.objects.create(
            brand=original.brand,
            name=f"{original.name} (Copy)",
            slug=f"{original.slug}-copy-{uuid.uuid4().hex[:4]}",
            title=original.title,
            subtitle=original.subtitle,
            description=original.description,
            promotional_tag=original.promotional_tag,
            offer_text=original.offer_text,
            cta_text=original.cta_text,
            bg_color=original.bg_color,
            text_color=original.text_color,
            accent_color=original.accent_color,
            desktop_image=original.desktop_image,
            mobile_image=original.mobile_image,
            show_on_homepage=original.show_on_homepage,
            status=BrandDealStatus.DRAFT,
            start_datetime=original.start_datetime,
            end_datetime=original.end_datetime,
            is_active=False,
            sort_order=original.sort_order + 1,
            is_all_brand_products=original.is_all_brand_products,
        )
        for item in original.deal_products.all():
            BrandDealProduct.objects.create(
                brand_deal=cloned,
                product=item.product,
                deal_price=item.deal_price,
                discount_percentage=item.discount_percentage,
                is_active=item.is_active,
                sort_order=item.sort_order,
            )
        serializer = BrandDealReadSerializer(cloned, context={"request": request})
        return success_response(data=serializer.data, message="Brand deal campaign duplicated successfully.")


class BrandDealProductViewSet(BaseModelViewSet):
    """
    CRUD on individual items within Brand Deals.
    """
    queryset = BrandDealProduct.objects.all().select_related("brand_deal", "product", "product__pricing")
    permission_classes = [IsAuthenticated, IsAdmin]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return BrandDealProductWriteSerializer
        return BrandDealProductReadSerializer


class UniversalBannerViewSet(ReorderMixin, BaseModelViewSet):
    """
    CRUD ViewSet for Universal Promotional Banners with drag-and-drop visual layout.
    Public GET list/retrieve filters for active banners.
    Admin CRUD allows creating, editing, reordering, and saving visual layout configurations.
    """
    ordering = ["sort_order", "-updated_at"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = UniversalBanner.objects.all()
        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(is_active=True)
        return qs

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return UniversalBannerWriteSerializer
        return UniversalBannerReadSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]


# ============================================================
# 11. New Arrivals Views
# ============================================================

class NewArrivalSettingView(APIView):
    """
    Settings for the New Arrivals section.
    GET is public. PATCH/PUT is restricted to Admin.
    """
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        setting = NewArrivalSetting.get_settings()
        serializer = NewArrivalSettingSerializer(setting)
        return success_response(data=serializer.data)

    def patch(self, request):
        setting = NewArrivalSetting.get_settings()
        serializer = NewArrivalSettingSerializer(setting, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return success_response(data=serializer.data, message="New Arrivals settings updated.")
        return error_response(message="Invalid data", errors=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        return self.patch(request)


class NewArrivalProductViewSet(ReorderMixin, BaseModelViewSet):
    """
    CRUD and reordering for products featured in the New Arrivals section.
    """
    ordering = ["sort_order", "created_at"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        qs = NewArrivalProduct.objects.select_related(
            "product",
            "product__brand",
            "product__category",
            "product__pricing",
            "product__inventory",
        ).prefetch_related("product__images")

        if not (self.request.user.is_authenticated and
                getattr(self.request.user, "role", None) == "admin"):
            qs = qs.filter(
                is_active=True,
                product__status="active",
                product__is_deleted=False,
            )
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return NewArrivalProductWriteSerializer
        return NewArrivalProductReadSerializer

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated, IsAdmin])
    def bulk_add(self, request):
        """
        Add multiple products to New Arrivals at once.
        Accepts: { product_ids: ["uuid1", "uuid2", ...] }
        """
        product_ids = request.data.get("product_ids", [])
        if not isinstance(product_ids, list) or not product_ids:
            return error_response(message="A list of 'product_ids' is required.", status_code=status.HTTP_400_BAD_REQUEST)

        max_order = NewArrivalProduct.objects.aggregate(models.Max("sort_order"))["sort_order__max"] or 0
        added_count = 0

        for pid in product_ids:
            if not NewArrivalProduct.objects.filter(product_id=pid).exists():
                max_order += 1
                NewArrivalProduct.objects.create(
                    product_id=pid,
                    sort_order=max_order,
                    is_active=True,
                )
                added_count += 1

        return success_response(message=f"Added {added_count} product(s) to New Arrivals.")


class NewArrivalCompositeView(APIView):
    """
    Consolidated public endpoint returning both settings and eligible products
    in a single call for high-performance homepage rendering.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        setting = NewArrivalSetting.get_settings()
        setting_data = NewArrivalSettingSerializer(setting).data

        if not setting.is_active and not (request.user.is_authenticated and getattr(request.user, "role", None) == "admin"):
            return success_response(data={"settings": setting_data, "products": []})

        qs = NewArrivalProduct.objects.filter(
            is_active=True,
            product__status="active",
            product__is_deleted=False,
        ).select_related(
            "product",
            "product__brand",
            "product__category",
            "product__pricing",
            "product__inventory",
        ).prefetch_related("product__images").order_by("sort_order", "created_at")

        if setting.max_products and setting.max_products > 0:
            qs = qs[:setting.max_products]

        serializer = NewArrivalProductReadSerializer(qs, many=True, context={"request": request})
        return success_response(data={
            "settings": setting_data,
            "products": serializer.data,
        })


# ============================================================
# 12. Webinars & Events Image-Only Banner Views
# ============================================================

class WebinarBannerSettingView(APIView):
    """
    Section-level enable/disable setting for Webinars & Events Banner.
    GET is public; PATCH/PUT restricted to Admin.
    """
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        setting = WebinarBannerSetting.get_settings()
        return success_response(data=WebinarBannerSettingSerializer(setting).data)

    def patch(self, request):
        setting = WebinarBannerSetting.get_settings()
        serializer = WebinarBannerSettingSerializer(setting, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return success_response(data=serializer.data, message="Webinar banner section settings updated.")
        return error_response(message="Invalid data", errors=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        return self.patch(request)


class WebinarBannerViewSet(ReorderMixin, BaseModelViewSet):
    """
    Image-only CRUD & reorder viewset for Webinars & Events banners.
    Public GET returns only enabled & published banners with at least one uploaded image.
    """
    ordering = ["sort_order", "created_at"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = WebinarBanner.objects.all()
        is_admin = (
            self.request.user.is_authenticated
            and IsAdmin._is_admin(self.request.user)
        )
        if not is_admin:
            if not WebinarBannerSetting.get_settings().is_section_enabled:
                return WebinarBanner.objects.none()
            qs = _filter_public_banner_qs(
                qs.filter(is_active=True, status="published").filter(
                    (models.Q(desktop_image__isnull=False) & ~models.Q(desktop_image=""))
                    | (models.Q(mobile_image__isnull=False) & ~models.Q(mobile_image=""))
                ),
                self.request,
            )
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return WebinarBannerWriteSerializer
        return WebinarBannerReadSerializer


class WebinarBannerCompositeView(APIView):
    """
    Consolidated public endpoint returning section_enabled and published/active banners.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        setting = WebinarBannerSetting.get_settings()
        if not setting.is_section_enabled:
            return success_response(data={
                "is_section_enabled": False,
                "banners": [],
            })

        qs = _filter_public_banner_qs(
            WebinarBanner.objects.filter(
                is_active=True,
                status="published",
            ).filter(
                (models.Q(desktop_image__isnull=False) & ~models.Q(desktop_image=""))
                | (models.Q(mobile_image__isnull=False) & ~models.Q(mobile_image=""))
            ),
            request,
        ).order_by("sort_order", "created_at")

        serializer = WebinarBannerReadSerializer(qs, many=True, context={"request": request})
        return success_response(data={
            "is_section_enabled": True,
            "banners": serializer.data,
        })


# ============================================================
# 13. Trending Products Views
# ============================================================

class TrendingProductSettingView(APIView):
    """
    Configuration endpoint for Trending Products.
    GET returns full config to admins (or slim public settings to public callers);
    PATCH/PUT restricted strictly to Admin.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        setting = TrendingProductSetting.get_settings()
        is_admin = request.user.is_authenticated and IsAdmin._is_admin(request.user)
        serializer_cls = TrendingProductSettingSerializer if is_admin else TrendingPublicSettingSerializer
        return success_response(data=serializer_cls(setting).data)

    def patch(self, request):
        setting = TrendingProductSetting.get_settings()
        prev_config = (
            setting.selection_mode,
            setting.activity_window_days,
            setting.min_activity_threshold,
            setting.weight_purchases,
            setting.weight_cart,
            setting.weight_views,
            setting.weight_wishlist,
            setting.exclude_out_of_stock,
        )
        serializer = TrendingProductSettingSerializer(setting, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(message="Invalid data", errors=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

        updated = serializer.save()
        new_config = (
            updated.selection_mode,
            updated.activity_window_days,
            updated.min_activity_threshold,
            updated.weight_purchases,
            updated.weight_cart,
            updated.weight_views,
            updated.weight_wishlist,
            updated.exclude_out_of_stock,
        )
        if new_config != prev_config and updated.selection_mode in (
            TrendingProductSetting.MODE_AUTOMATIC,
            TrendingProductSetting.MODE_HYBRID,
        ):
            from .trending_service import calculate_trending_scores
            calculate_trending_scores(updated)

        return success_response(
            data=TrendingProductSettingSerializer(updated).data,
            message="Trending Products settings updated successfully.",
        )

    def put(self, request):
        return self.patch(request)


class TrendingCuratedProductViewSet(ReorderMixin, BaseModelViewSet):
    """
    Admin CRUD & ordering for Trending curation rules (manual, pinned, excluded).
    Deleting here never deletes the underlying catalog Product.
    """
    permission_classes = [IsAuthenticated, IsAdmin]
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = (
            TrendingCuratedProduct.objects.select_related(
                "product", "product__brand", "product__category", "product__pricing", "product__inventory"
            )
            .prefetch_related("product__images")
            .order_by("sort_order", "created_at")
        )
        rule_type = self.request.query_params.get("rule_type")
        if rule_type in (
            TrendingCuratedProduct.RULE_MANUAL,
            TrendingCuratedProduct.RULE_PINNED,
            TrendingCuratedProduct.RULE_EXCLUDED,
        ):
            qs = qs.filter(rule_type=rule_type)
        return qs

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return TrendingCuratedProductWriteSerializer
        return TrendingCuratedProductReadSerializer

    @staticmethod
    def _enforce_pin_exclusion_exclusivity(product_id, rule_type: str):
        if rule_type == TrendingCuratedProduct.RULE_PINNED:
            TrendingCuratedProduct.objects.filter(
                product_id=product_id, rule_type=TrendingCuratedProduct.RULE_EXCLUDED
            ).delete()
        elif rule_type == TrendingCuratedProduct.RULE_EXCLUDED:
            TrendingCuratedProduct.objects.filter(
                product_id=product_id, rule_type=TrendingCuratedProduct.RULE_PINNED
            ).delete()

    def perform_create(self, serializer):
        rule_type = serializer.validated_data.get("rule_type", TrendingCuratedProduct.RULE_MANUAL)
        product = serializer.validated_data.get("product")
        if product:
            self._enforce_pin_exclusion_exclusivity(product.id, rule_type)
        serializer.save()

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated, IsAdmin])
    def bulk_add(self, request):
        """
        Add multiple products under a rule_type ('manual', 'pinned', 'excluded').
        Accepts: { product_ids: ["uuid1", ...], rule_type: "manual" }
        """
        product_ids = request.data.get("product_ids", [])
        rule_type = request.data.get("rule_type", TrendingCuratedProduct.RULE_MANUAL)
        valid_rules = {
            TrendingCuratedProduct.RULE_MANUAL,
            TrendingCuratedProduct.RULE_PINNED,
            TrendingCuratedProduct.RULE_EXCLUDED,
        }
        if rule_type not in valid_rules:
            return error_response(message="Invalid rule_type.", status_code=status.HTTP_400_BAD_REQUEST)
        if not isinstance(product_ids, list) or not product_ids:
            return error_response(message="A list of 'product_ids' is required.", status_code=status.HTTP_400_BAD_REQUEST)

        max_order = (
            TrendingCuratedProduct.objects.filter(rule_type=rule_type).aggregate(models.Max("sort_order"))["sort_order__max"]
            or 0
        )
        added_count = 0
        for pid in product_ids:
            self._enforce_pin_exclusion_exclusivity(pid, rule_type)
            if not TrendingCuratedProduct.objects.filter(product_id=pid, rule_type=rule_type).exists():
                max_order += 1
                TrendingCuratedProduct.objects.create(
                    product_id=pid,
                    rule_type=rule_type,
                    sort_order=max_order,
                    is_active=True,
                )
                added_count += 1

        return success_response(message=f"Added {added_count} product(s) to Trending ({rule_type}).")


class TrendingProductCompositeView(APIView):
    """
    Public homepage endpoint returning slim section settings and eligible Trending Products
    strictly in resolved display/ranking order (without exposing internal analytics).
    """
    permission_classes = [AllowAny]

    def get(self, request):
        from .trending_service import get_resolved_trending_entries

        setting = TrendingProductSetting.get_settings()
        setting_data = TrendingPublicSettingSerializer(setting).data

        if not setting.is_active:
            return success_response(data={"settings": setting_data, "products": []})

        entries = get_resolved_trending_entries(setting, limit=setting.max_products or 12, preview=False)
        products_data = [serialize_trending_entry(entry, request=request, include_admin_meta=False) for entry in entries]
        return success_response(data={"settings": setting_data, "products": products_data})


class TrendingProductViewAllView(APIView):
    """
    Dedicated View All listing endpoint returning the full resolved Trending Products sequence
    while preserving default ranking order and public eligibility rules.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        from .trending_service import get_resolved_trending_entries

        setting = TrendingProductSetting.get_settings()
        setting_data = TrendingPublicSettingSerializer(setting).data

        if not setting.is_active:
            return success_response(data={"settings": setting_data, "products": []})

        entries = get_resolved_trending_entries(setting, limit=200, preview=False)
        products_data = [serialize_trending_entry(entry, request=request, include_admin_meta=False) for entry in entries]
        return success_response(data={"settings": setting_data, "products": products_data})


class TrendingProductAdminPreviewView(APIView):
    """Admin preview returning current configured Trending Products regardless of visibility state."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        from .trending_service import get_resolved_trending_entries

        setting = TrendingProductSetting.get_settings()
        entries = get_resolved_trending_entries(setting, limit=setting.max_products or 12, preview=True)
        products_data = [serialize_trending_entry(entry, request=request, include_admin_meta=True) for entry in entries]
        return success_response(data={
            "settings": TrendingProductSettingSerializer(setting).data,
            "products": products_data,
        })


class TrendingProductRefreshView(APIView):
    """Admin action to immediately recalculate Trending scores from live DB signals."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request):
        from .trending_service import calculate_trending_scores, get_resolved_trending_entries

        setting = TrendingProductSetting.get_settings()
        scores = calculate_trending_scores(setting)
        entries = get_resolved_trending_entries(setting, limit=setting.max_products or 12, preview=True)
        products_data = [serialize_trending_entry(entry, request=request, include_admin_meta=True) for entry in entries]

        return success_response(
            data={
                "ranked_count": len(scores),
                "last_refreshed_at": setting.last_refreshed_at,
                "settings": TrendingProductSettingSerializer(setting).data,
                "products": products_data,
            },
            message=f"Trending rankings recalculated ({len(scores)} eligible product(s) scored).",
        )


class TrendingProductScoresView(APIView):
    """Admin-only view of computed ranking scores and underlying real activity counts."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        from .trending_service import ensure_scores_fresh

        setting = ensure_scores_fresh()
        qs = (
            TrendingProductScore.objects.select_related(
                "product", "product__brand", "product__category", "product__pricing", "product__inventory"
            )
            .prefetch_related("product__images")
            .order_by("rank", "-score")[:100]
        )
        serializer = TrendingProductScoreAdminSerializer(qs, many=True, context={"request": request})
        return success_response(data={
            "last_refreshed_at": setting.last_refreshed_at,
            "scores": serializer.data,
        })


class TrendingActivityTrackView(APIView):
    """
    Lightweight, bot-filtered, actor-deduplicated engagement collector for customer
    product views, guest/client cart additions, and wishlist additions.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        import uuid as _uuid
        from apps.products.models import Product, ProductStatus
        from .trending_service import record_product_activity

        product_ref = (request.data.get("product_id") or "").strip()
        event_type = (request.data.get("event_type") or "").strip()
        try:
            quantity = max(1, int(request.data.get("quantity", 1)))
        except (ValueError, TypeError):
            quantity = 1

        if not product_ref or event_type not in (
            ProductActivityEvent.EVENT_VIEW,
            ProductActivityEvent.EVENT_CART_ADD,
            ProductActivityEvent.EVENT_WISHLIST_ADD,
        ):
            return error_response(message="Valid 'product_id' and 'event_type' are required.", status_code=status.HTTP_400_BAD_REQUEST)

        product = None
        try:
            _uuid.UUID(product_ref)
            product = Product.objects.filter(id=product_ref, status=ProductStatus.ACTIVE, is_deleted=False).first()
        except ValueError:
            product = Product.objects.filter(slug=product_ref, status=ProductStatus.ACTIVE, is_deleted=False).first()

        if not product:
            return error_response(message="Product not found.", status_code=status.HTTP_404_NOT_FOUND)

        recorded = record_product_activity(product, event_type, request=request, quantity=quantity)
        return success_response(data={"recorded": recorded})


# ============================================================
# 14. Shop by Brand Views
# ============================================================

def _eligible_homepage_brands_qs():
    return (
        HomepageBrand.objects.select_related("brand")
        .annotate(
            product_count=models.Count(
                "brand__products",
                filter=models.Q(brand__products__status="active", brand__products__is_deleted=False),
                distinct=True,
            )
        )
        .filter(
            is_visible=True,
            brand__is_active=True,
            brand__is_deleted=False,
            product_count__gt=0,
        )
        .order_by("sort_order", "created_at")
    )


class ShopByBrandSettingView(APIView):
    """
    Configuration endpoint for the homepage 'Shop by Brand' section.
    GET returns public or admin settings; PATCH/PUT requires Admin.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        setting = ShopByBrandSetting.get_settings()
        is_admin = request.user.is_authenticated and IsAdmin._is_admin(request.user)
        cls = ShopByBrandSettingSerializer if is_admin else ShopByBrandPublicSettingSerializer
        return success_response(data=cls(setting).data)

    def patch(self, request):
        setting = ShopByBrandSetting.get_settings()
        serializer = ShopByBrandSettingSerializer(setting, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(message="Invalid data", errors=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return success_response(data=serializer.data, message="Shop by Brand settings updated successfully.")

    def put(self, request):
        return self.patch(request)


def _fallback_eligible_catalogue_brands(request, limit: int | None = None) -> list[dict]:
    """
    Return serialized active catalogue brands with active non-deleted products when
    HomepageBrand has not yet been curated with eligible product-bearing brands.
    """
    from apps.brands.models import Brand
    from apps.brands.serializers import BrandListSerializer

    fallback_qs = (
        Brand.objects.filter(is_active=True, is_deleted=False)
        .annotate(
            product_count=models.Count(
                "products",
                filter=models.Q(products__status="active", products__is_deleted=False),
                distinct=True,
            )
        )
        .filter(product_count__gt=0)
        .prefetch_related("homepage_showcases")
        .order_by("display_order", "name")
    )
    if limit and limit > 0:
        fallback_qs = fallback_qs[:limit]

    raw_brands = BrandListSerializer(fallback_qs, many=True, context={"request": request}).data
    return [
        {
            "id": b["id"],
            "brand": b["id"],
            "brand_name": b["name"],
            "brand_slug": b["slug"],
            "brand_is_active": b["is_active"],
            "product_count": b["product_count"],
            "logo_url": b["logo_url"],
            "sort_order": b.get("display_order", 0),
            "is_visible": True,
        }
        for b in raw_brands
    ]


def _has_curated_eligible_brands() -> bool:
    """Return True if any HomepageBrand row points to an active brand with active products."""
    return (
        HomepageBrand.objects.annotate(
            product_count=models.Count(
                "brand__products",
                filter=models.Q(brand__products__status="active", brand__products__is_deleted=False),
                distinct=True,
            )
        )
        .filter(brand__is_active=True, brand__is_deleted=False, product_count__gt=0)
        .exists()
    )


class ShopByBrandCompositeView(APIView):
    """
    Consolidated public homepage endpoint returning section settings and eligible selected
    brands (only active brands with active published products) up to max_brands.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        setting = ShopByBrandSetting.get_settings()
        setting_data = ShopByBrandPublicSettingSerializer(setting).data
        if not setting.is_active:
            return success_response(data={"settings": setting_data, "brands": []})

        curated_qs = _eligible_homepage_brands_qs()
        if curated_qs.exists():
            qs = curated_qs[: setting.max_brands] if (setting.max_brands and setting.max_brands > 0) else curated_qs
            serializer = HomepageBrandReadSerializer(qs, many=True, context={"request": request})
            return success_response(data={"settings": setting_data, "brands": serializer.data})

        if _has_curated_eligible_brands():
            return success_response(data={"settings": setting_data, "brands": []})

        # Fallback only when no HomepageBrand rows with eligible products exist yet
        mapped = _fallback_eligible_catalogue_brands(request, limit=setting.max_brands)
        return success_response(data={"settings": setting_data, "brands": mapped})


class ShopByBrandViewAllView(APIView):
    """
    Public endpoint for the dedicated Shop by Brand directory page (/shop-by-brand).
    Returns all eligible selected brands (or eligible catalogue brands if none curated yet).
    """
    permission_classes = [AllowAny]

    def get(self, request):
        setting = ShopByBrandSetting.get_settings()
        setting_data = ShopByBrandPublicSettingSerializer(setting).data
        if not setting.is_active:
            return success_response(data={"settings": setting_data, "brands": []})

        curated_qs = _eligible_homepage_brands_qs()
        if curated_qs.exists():
            data = HomepageBrandReadSerializer(curated_qs, many=True, context={"request": request}).data
            return success_response(data={"settings": setting_data, "brands": data})

        if _has_curated_eligible_brands():
            return success_response(data={"settings": setting_data, "brands": []})

        mapped = _fallback_eligible_catalogue_brands(request)
        return success_response(data={"settings": setting_data, "brands": mapped})


class ShopByBrandAdminPreviewView(APIView):
    """Admin-only preview endpoint returning full settings & eligible selected brands."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        setting = ShopByBrandSetting.get_settings()
        curated_qs = _eligible_homepage_brands_qs()
        if curated_qs.exists():
            qs = curated_qs[: setting.max_brands] if (setting.max_brands and setting.max_brands > 0) else curated_qs
            brands_data = HomepageBrandReadSerializer(qs, many=True, context={"request": request}).data
        elif _has_curated_eligible_brands():
            brands_data = []
        else:
            brands_data = _fallback_eligible_catalogue_brands(request, limit=setting.max_brands)

        return success_response(data={
            "settings": ShopByBrandSettingSerializer(setting).data,
            "brands": brands_data,
        })


# ============================================================
# 15. Most Searched Products Views
# ============================================================

def _synced_most_searched_bg_color(setting: MostSearchedProductSetting) -> str:
    """Ensure Most Searched Products always uses the exact same background colour as Trending Products."""
    trending_setting = TrendingProductSetting.objects.first()
    if trending_setting and trending_setting.bg_color:
        return trending_setting.bg_color
    return setting.bg_color or "#FEF9E7"


class MostSearchedProductSettingView(APIView):
    """
    Configuration endpoint for Most Searched Products.
    GET returns full config to admins or slim public config otherwise;
    PATCH/PUT restricted strictly to Admin.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def get(self, request):
        setting = MostSearchedProductSetting.get_settings()
        is_admin = request.user.is_authenticated and IsAdmin._is_admin(request.user)
        cls = MostSearchedProductSettingSerializer if is_admin else MostSearchedPublicSettingSerializer
        data = cls(setting).data
        data["bg_color"] = _synced_most_searched_bg_color(setting)
        return success_response(data=data)

    def patch(self, request):
        setting = MostSearchedProductSetting.get_settings()
        prev_config = (
            setting.selection_mode,
            setting.activity_window_days,
            setting.min_search_threshold,
            setting.weight_impressions,
            setting.weight_clicks,
            setting.weight_visits,
            setting.exclude_out_of_stock,
        )
        serializer = MostSearchedProductSettingSerializer(setting, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(message="Invalid data", errors=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)

        updated = serializer.save()
        new_config = (
            updated.selection_mode,
            updated.activity_window_days,
            updated.min_search_threshold,
            updated.weight_impressions,
            updated.weight_clicks,
            updated.weight_visits,
            updated.exclude_out_of_stock,
        )
        if new_config != prev_config and updated.selection_mode in (
            MostSearchedProductSetting.MODE_AUTOMATIC,
            MostSearchedProductSetting.MODE_HYBRID,
        ):
            from .most_searched_service import calculate_most_searched_scores
            calculate_most_searched_scores(updated)

        data = MostSearchedProductSettingSerializer(updated).data
        data["bg_color"] = _synced_most_searched_bg_color(updated)
        return success_response(
            data=data,
            message="Most Searched Products settings updated successfully.",
        )

    def put(self, request):
        return self.patch(request)


class MostSearchedCuratedProductViewSet(ReorderMixin, BaseModelViewSet):
    """
    Admin CRUD & ordering for Most Searched curation rules (manual, pinned, excluded).
    Deleting here never deletes underlying catalog Products.
    """
    permission_classes = [IsAuthenticated, IsAdmin]
    ordering = ["sort_order", "created_at"]

    def get_queryset(self):
        qs = (
            MostSearchedCuratedProduct.objects.select_related(
                "product", "product__brand", "product__category", "product__pricing", "product__inventory"
            )
            .prefetch_related("product__images")
            .order_by("sort_order", "created_at")
        )
        rule_type = self.request.query_params.get("rule_type")
        if rule_type in (
            MostSearchedCuratedProduct.RULE_MANUAL,
            MostSearchedCuratedProduct.RULE_PINNED,
            MostSearchedCuratedProduct.RULE_EXCLUDED,
        ):
            qs = qs.filter(rule_type=rule_type)
        return qs

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return MostSearchedCuratedProductWriteSerializer
        return MostSearchedCuratedProductReadSerializer

    @staticmethod
    def _enforce_pin_exclusion_exclusivity(product_id, rule_type: str):
        if rule_type == MostSearchedCuratedProduct.RULE_PINNED:
            MostSearchedCuratedProduct.objects.filter(
                product_id=product_id, rule_type=MostSearchedCuratedProduct.RULE_EXCLUDED
            ).delete()
        elif rule_type == MostSearchedCuratedProduct.RULE_EXCLUDED:
            MostSearchedCuratedProduct.objects.filter(
                product_id=product_id, rule_type=MostSearchedCuratedProduct.RULE_PINNED
            ).delete()

    def perform_create(self, serializer):
        rule_type = serializer.validated_data.get("rule_type", MostSearchedCuratedProduct.RULE_MANUAL)
        product = serializer.validated_data.get("product")
        if product:
            self._enforce_pin_exclusion_exclusivity(product.id, rule_type)
        serializer.save()

    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated, IsAdmin])
    def bulk_add(self, request):
        """
        Add multiple products under a rule_type ('manual', 'pinned', 'excluded').
        Accepts: { product_ids: ["uuid1", ...], rule_type: "manual" }
        """
        product_ids = request.data.get("product_ids", [])
        rule_type = request.data.get("rule_type", MostSearchedCuratedProduct.RULE_MANUAL)
        valid_rules = {
            MostSearchedCuratedProduct.RULE_MANUAL,
            MostSearchedCuratedProduct.RULE_PINNED,
            MostSearchedCuratedProduct.RULE_EXCLUDED,
        }
        if rule_type not in valid_rules:
            return error_response(message="Invalid rule_type.", status_code=status.HTTP_400_BAD_REQUEST)
        if not isinstance(product_ids, list) or not product_ids:
            return error_response(message="A list of 'product_ids' is required.", status_code=status.HTTP_400_BAD_REQUEST)

        max_order = (
            MostSearchedCuratedProduct.objects.filter(rule_type=rule_type).aggregate(models.Max("sort_order"))["sort_order__max"]
            or 0
        )
        added_count = 0
        for pid in product_ids:
            self._enforce_pin_exclusion_exclusivity(pid, rule_type)
            if not MostSearchedCuratedProduct.objects.filter(product_id=pid, rule_type=rule_type).exists():
                max_order += 1
                MostSearchedCuratedProduct.objects.create(
                    product_id=pid,
                    rule_type=rule_type,
                    sort_order=max_order,
                    is_active=True,
                )
                added_count += 1

        return success_response(message=f"Added {added_count} product(s) to Most Searched ({rule_type}).")


class MostSearchedProductCompositeView(APIView):
    """
    Consolidated public homepage endpoint returning slim section settings
    (with background color synced to Trending Products) and eligible products.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        from .most_searched_service import get_resolved_most_searched_entries

        setting = MostSearchedProductSetting.get_settings()
        setting_data = MostSearchedPublicSettingSerializer(setting).data
        setting_data["bg_color"] = _synced_most_searched_bg_color(setting)

        if not setting.is_active:
            return success_response(data={"settings": setting_data, "products": []})

        entries = get_resolved_most_searched_entries(setting, limit=setting.max_products or 12, preview=False)
        products_data = [serialize_most_searched_entry(entry, request=request, include_admin_meta=False) for entry in entries]
        return success_response(data={"settings": setting_data, "products": products_data})


class MostSearchedProductViewAllView(APIView):
    """Public listing endpoint for /most-searched View All page preserving ranking order."""
    permission_classes = [AllowAny]

    def get(self, request):
        from .most_searched_service import get_resolved_most_searched_entries

        setting = MostSearchedProductSetting.get_settings()
        setting_data = MostSearchedPublicSettingSerializer(setting).data
        setting_data["bg_color"] = _synced_most_searched_bg_color(setting)

        if not setting.is_active:
            return success_response(data={"settings": setting_data, "products": []})

        entries = get_resolved_most_searched_entries(setting, limit=200, preview=False)
        products_data = [serialize_most_searched_entry(entry, request=request, include_admin_meta=False) for entry in entries]
        return success_response(data={"settings": setting_data, "products": products_data})


class MostSearchedProductAdminPreviewView(APIView):
    """Admin-only preview returning resolved Most Searched products even when section is hidden."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        from .most_searched_service import get_resolved_most_searched_entries

        setting = MostSearchedProductSetting.get_settings()
        entries = get_resolved_most_searched_entries(setting, limit=setting.max_products or 12, preview=True)
        products_data = [serialize_most_searched_entry(entry, request=request, include_admin_meta=True) for entry in entries]
        setting_data = MostSearchedProductSettingSerializer(setting).data
        setting_data["bg_color"] = _synced_most_searched_bg_color(setting)
        return success_response(data={
            "settings": setting_data,
            "products": products_data,
        })


class MostSearchedProductRefreshView(APIView):
    """Admin action to immediately recalculate Most Searched scores from real search telemetry."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request):
        from .most_searched_service import (
            calculate_most_searched_scores,
            get_resolved_most_searched_entries,
        )

        setting = MostSearchedProductSetting.get_settings()
        scores = calculate_most_searched_scores(setting)
        entries = get_resolved_most_searched_entries(setting, limit=setting.max_products or 12, preview=True)
        products_data = [serialize_most_searched_entry(entry, request=request, include_admin_meta=True) for entry in entries]
        setting_data = MostSearchedProductSettingSerializer(setting).data
        setting_data["bg_color"] = _synced_most_searched_bg_color(setting)

        return success_response(
            data={
                "ranked_count": len(scores),
                "last_refreshed_at": setting.last_refreshed_at,
                "settings": setting_data,
                "products": products_data,
            },
            message=f"Most Searched rankings recalculated ({len(scores)} eligible product(s) scored).",
        )


class MostSearchedProductAnalyticsView(APIView):
    """
    Admin-only search analytics endpoint returning genuine search frequency,
    clicks from search, post-search visits, and top search terms.
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        from datetime import timedelta
        from django.utils import timezone
        from .most_searched_service import (
            ensure_most_searched_scores_fresh,
            get_top_search_queries_summary,
        )

        setting = ensure_most_searched_scores_fresh()
        qs = (
            MostSearchedProductScore.objects.select_related(
                "product", "product__brand", "product__category", "product__pricing", "product__inventory"
            )
            .prefetch_related("product__images")
            .order_by("rank", "-score")[:100]
        )
        scores_data = MostSearchedProductScoreAdminSerializer(qs, many=True, context={"request": request}).data
        top_queries = get_top_search_queries_summary(window_days=setting.activity_window_days, limit=15)

        cutoff = timezone.now() - timedelta(days=max(1, int(setting.activity_window_days or 30)))
        total_search_events = ProductSearchEvent.objects.filter(created_at__gte=cutoff).count()
        total_search_queries = SearchQueryLog.objects.filter(is_product_search=True, created_at__gte=cutoff).count()

        return success_response(data={
            "last_refreshed_at": setting.last_refreshed_at,
            "activity_window_days": setting.activity_window_days,
            "total_search_events": total_search_events,
            "total_search_queries": total_search_queries,
            "insufficient_data": len(scores_data) == 0 and total_search_events == 0,
            "scores": scores_data,
            "top_queries": top_queries,
        })


class MostSearchedActivityTrackView(APIView):
    """
    Bot-filtered, actor-deduplicated collector for search-result product clicks
    ('search_click') and post-search product detail visits ('search_visit').
    """
    permission_classes = [AllowAny]

    def post(self, request):
        import uuid as _uuid
        from apps.products.models import Product, ProductStatus
        from .most_searched_service import record_product_search_interaction

        product_ref = str(request.data.get("product_id") or "").strip()
        event_type = str(request.data.get("event_type") or "").strip()
        query = str(request.data.get("query") or "").strip()
        result_rank = request.data.get("result_rank", 0)

        if not product_ref or event_type not in (
            ProductSearchEvent.EVENT_CLICK,
            ProductSearchEvent.EVENT_VISIT,
        ):
            return error_response(
                message="Valid 'product_id' and 'event_type' ('search_click' or 'search_visit') are required.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        product = None
        try:
            _uuid.UUID(product_ref)
            product = Product.objects.filter(id=product_ref, status=ProductStatus.ACTIVE, is_deleted=False).first()
        except ValueError:
            product = Product.objects.filter(slug=product_ref, status=ProductStatus.ACTIVE, is_deleted=False).first()

        if not product:
            return error_response(message="Product not found.", status_code=status.HTTP_404_NOT_FOUND)

        recorded = record_product_search_interaction(
            product,
            event_type,
            query=query,
            result_rank=result_rank,
            request=request,
        )
        return success_response(data={"recorded": recorded})






