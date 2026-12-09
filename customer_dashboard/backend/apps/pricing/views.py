"""
FAAZO – Pricing Views (Phase 6A)

Endpoints:
  GET    /api/v1/products/{slug}/pricing/   → retrieve pricing
  PATCH  /api/v1/products/{slug}/pricing/   → update pricing (admin)

Auto-creates a ProductPricing record if one does not exist.
"""

from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.views import APIView

from apps.common.permissions import IsAdmin
from apps.common.responses import success_response, error_response
from apps.common.viewsets import BaseModelViewSet
from apps.products.models import Product

from .models import DealerProductPrice, ProductPricing
from .serializers import DealerProductPriceSerializer, ProductPricingSerializer


class ProductPricingView(APIView):
    """
    Retrieve or update pricing for a single product.

    - GET  — Public (any user can see selling price / effective price).
             Dealer price is stripped at serializer level for non-dealers.
    - PATCH — Admin only.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated(), IsAdmin()]

    def _get_product(self, slug):
        try:
            return Product.all_objects.select_related("pricing").get(slug=slug)
        except Product.DoesNotExist:
            return None

    def _get_or_create_pricing(self, product):
        """Return existing pricing or create a blank one."""
        pricing, _ = ProductPricing.objects.get_or_create(product=product)
        return pricing

    def get(self, request, slug):
        product = self._get_product(slug)
        if not product:
            return error_response("Product not found.", status_code=status.HTTP_404_NOT_FOUND)

        pricing = self._get_or_create_pricing(product)
        serializer = ProductPricingSerializer(pricing, context={"request": request})
        return success_response(data=serializer.data)

    def patch(self, request, slug):
        product = self._get_product(slug)
        if not product:
            return error_response("Product not found.", status_code=status.HTTP_404_NOT_FOUND)

        pricing = self._get_or_create_pricing(product)
        serializer = ProductPricingSerializer(pricing, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        return success_response(data=serializer.data, message="Pricing updated.")


class DealerProductPriceViewSet(BaseModelViewSet):
    """
    Admin-only CRUD for dealer-specific × product-specific custom pricing.

    Endpoints:
      GET    /api/v1/pricing/dealer-prices/
      POST   /api/v1/pricing/dealer-prices/
      GET    /api/v1/pricing/dealer-prices/{id}/
      PATCH  /api/v1/pricing/dealer-prices/{id}/
      DELETE /api/v1/pricing/dealer-prices/{id}/
      PATCH  /api/v1/pricing/dealer-prices/{id}/toggle-active/
    """

    serializer_class = DealerProductPriceSerializer
    permission_classes = [IsAuthenticated, IsAdmin]
    ordering = ["-updated_at"]

    def get_queryset(self):
        qs = DealerProductPrice.objects.select_related(
            "dealer",
            "dealer__dealer_application",
            "product",
            "product__pricing",
        )
        dealer_id = (self.request.query_params.get("dealer") or "").strip()
        if dealer_id:
            qs = qs.filter(dealer_id=dealer_id)

        product_id = (self.request.query_params.get("product") or "").strip()
        if product_id:
            qs = qs.filter(product_id=product_id)

        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "1", "True"):
            qs = qs.filter(is_active=True)
        elif is_active in ("false", "0", "False"):
            qs = qs.filter(is_active=False)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(dealer__full_name__icontains=search)
                | Q(dealer__email__icontains=search)
                | Q(dealer__dealer_application__company_name__icontains=search)
                | Q(product__name__icontains=search)
                | Q(product__sku__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        return serializer.save(created_by=self.request.user, updated_by=self.request.user)

    def perform_update(self, serializer):
        return serializer.save(updated_by=self.request.user)

    @action(detail=True, methods=["patch"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        entry = self.get_object()
        entry.is_active = not entry.is_active
        entry.updated_by = request.user
        entry.save(update_fields=["is_active", "updated_by", "updated_at"])
        serializer = self.get_serializer(entry)
        return success_response(
            data=serializer.data,
            message=f"Dealer pricing {'activated' if entry.is_active else 'deactivated'}.",
        )
