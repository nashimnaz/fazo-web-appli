"""
FAAZO – Authoritative Dealer & Storefront Price Resolution Service.

Single source of truth for resolving product prices across:
- Product listings, detail pages, search, categories, brands, wishlists
- Homepage curated sections & deals
- Shopping Cart, Checkout Preview, COD Order Placement, and Razorpay Payments

Precedence for an authenticated & approved dealer (`role == "dealer"` and `dealer_status == "approved"`):
  1. Active per-dealer × per-product override (`DealerProductPrice`, `is_active=True`).
  2. Active BrandDeal price (when `include_brand_deal=True` and lower than default dealer price,
     or when no dealer price exists).
  3. Default global `ProductPricing.dealer_price` (if configured).
  4. Standard retail `ProductPricing.effective_price` (`offer_price` if active else `selling_price`).

For anonymous visitors, regular customers, and pending/rejected dealers:
  - Always receives standard retail `effective_price` (or active `BrandDeal`).
  - `dealer_price` is strictly never exposed on public endpoints.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Optional, Tuple

from django.db.models import F

from apps.pricing.models import DealerProductPrice


def is_admin_user(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return bool(
        getattr(user, "role", None) == "admin"
        or getattr(user, "is_superuser", False)
        or getattr(user, "is_staff", False)
    )


def is_approved_dealer_user(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return (
        getattr(user, "role", None) == "dealer"
        and getattr(user, "dealer_status", None) == "approved"
    )


def get_dealer_price_map(user, request=None) -> dict[str, Decimal]:
    """
    Return `{product_id_str: Decimal(dealer_price)}` for an approved dealer.

    Caches per-request on `request._faazo_dealer_price_map` (keyed by user PK) so list
    serializers perform at most 1 DB query per request and NEVER share cache across users.
    """
    if not is_approved_dealer_user(user):
        return {}

    cache_user_key = str(user.pk)
    if request is not None:
        cached = getattr(request, "_faazo_dealer_price_map", None)
        cached_uid = getattr(request, "_faazo_dealer_price_uid", None)
        if isinstance(cached, dict) and cached_uid == cache_user_key:
            return cached

    rows = (
        DealerProductPrice.objects.filter(dealer=user, is_active=True)
        .values_list("product_id", "dealer_price")
    )
    mapping = {str(pid): Decimal(price) for pid, price in rows}

    if request is not None:
        request._faazo_dealer_price_map = mapping
        request._faazo_dealer_price_uid = cache_user_key

    return mapping


def resolve_dealer_price(pricing, user=None, request=None) -> Tuple[Optional[Decimal], bool]:
    """
    Return `(resolved_dealer_price, is_custom_per_dealer)` for the given `ProductPricing`.
    Returns `(None, False)` for non-approved dealers, customers, and anonymous requests.
    """
    if pricing is None or not is_approved_dealer_user(user):
        return None, False

    price_map = get_dealer_price_map(user, request=request)
    custom_price = price_map.get(str(pricing.product_id))
    if custom_price is not None:
        return custom_price, True

    if pricing.dealer_price is not None:
        return Decimal(pricing.dealer_price), False

    return None, False


def resolve_product_unit_price(
    product,
    user=None,
    request=None,
    include_brand_deal: bool = True,
) -> Decimal:
    """
    Resolve authoritative GST-inclusive unit price for a `Product`.
    """
    pricing = getattr(product, "pricing", None)
    if pricing is None:
        return Decimal("0.00")

    dealer_price, is_custom = resolve_dealer_price(pricing, user=user, request=request)

    # Explicit per-dealer × per-product pricing always wins for that dealer
    if is_custom and dealer_price is not None:
        return dealer_price

    if include_brand_deal:
        from apps.homepage.models import get_active_brand_deal_price

        deal_price = get_active_brand_deal_price(product)
        if deal_price is not None:
            deal_decimal = Decimal(str(deal_price))
            if dealer_price is not None:
                return min(deal_decimal, dealer_price)
            return deal_decimal

    if dealer_price is not None:
        return dealer_price

    return Decimal(pricing.effective_price)
