"""
FAAZO – Reusable Customer Segmentation Engine for Promotional Push Notifications.

Computes real-time eligible customer audiences and active device tokens from
PostgreSQL without hardcoding users or counts. Supports:
- 9 predefined dental commerce segments
- Advanced AND/OR rule combinations (dates, order counts/value, category/product
  interest, city/state location, Android/iOS platform, promotional consent)
- Strict opt-out exclusion (push_enabled & promotional_updates / new_arrivals_updates)
- Multi-device deduplication within a campaign
- Frozen audience snapshots upon campaign approval / dispatch
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any, Iterable

from django.contrib.auth import get_user_model
from django.db.models import (
    Case,
    Count,
    DecimalField,
    Exists,
    IntegerField,
    Max,
    OuterRef,
    Q,
    QuerySet,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from apps.cart.models import CartItem
from apps.categories.models import Category
from apps.notifications.campaign_models import (
    CampaignCategory,
    CampaignTargetPlatform,
    CustomerSegment,
    FilterLogic,
    PredefinedSegmentKey,
    SegmentType,
)
from apps.notifications.models import PushDeviceToken, PushPlatform
from apps.orders.models import Order, OrderStatus
from apps.wishlist.models import WishlistItem

User = get_user_model()

# Orders that count as completed/valid purchases (excludes pending_payment & cancelled)
COMPLETED_ORDER_STATUSES = (
    OrderStatus.PROCESSING,
    OrderStatus.PACKED,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
)

PREDEFINED_SEGMENT_DEFINITIONS: list[dict[str, str]] = [
    {
        "key": PredefinedSegmentKey.ALL_ELIGIBLE_APP_USERS,
        "name": "All Eligible App Users",
        "description": "Active app customers with an active push token who allow promotional notifications.",
    },
    {
        "key": PredefinedSegmentKey.NEW_CUSTOMERS,
        "name": "New Customers",
        "description": "Customers registered within the last 30 days.",
    },
    {
        "key": PredefinedSegmentKey.ACTIVE_CUSTOMERS,
        "name": "Active Customers",
        "description": "Customers with an order, login, or cart update in the last 30 days.",
    },
    {
        "key": PredefinedSegmentKey.REPEAT_CUSTOMERS,
        "name": "Repeat Customers",
        "description": "Customers with 2 or more completed/non-cancelled orders.",
    },
    {
        "key": PredefinedSegmentKey.HIGH_VALUE_CUSTOMERS,
        "name": "High-Value Customers",
        "description": "Customers whose completed order value is ₹15,000 or higher.",
    },
    {
        "key": PredefinedSegmentKey.INACTIVE_CUSTOMERS,
        "name": "Inactive Customers",
        "description": "Accounts older than 30 days with no login or order in the past 60 days.",
    },
    {
        "key": PredefinedSegmentKey.FIRST_TIME_BUYERS,
        "name": "First-Time Buyers",
        "description": "Customers who have completed exactly 1 order.",
    },
    {
        "key": PredefinedSegmentKey.NEVER_PURCHASED,
        "name": "Never Purchased",
        "description": "Registered app users with zero completed orders.",
    },
    {
        "key": PredefinedSegmentKey.ABANDONED_CART,
        "name": "Abandoned Cart Customers",
        "description": "Customers with active cart items idle for 2+ hours and no subsequent order.",
    },
]


@dataclass
class AudienceEstimate:
    eligible_customers_count: int
    eligible_devices_count: int
    android_devices_count: int
    ios_devices_count: int
    opted_out_excluded_count: int
    no_active_token_excluded_count: int
    user_ids: list[str]
    device_token_ids: list[str]
    sample_customers: list[dict[str, Any]]

    def to_snapshot(self) -> dict[str, Any]:
        return {
            "generated_at": timezone.now().isoformat(),
            "eligible_customers_count": self.eligible_customers_count,
            "eligible_devices_count": self.eligible_devices_count,
            "android_devices_count": self.android_devices_count,
            "ios_devices_count": self.ios_devices_count,
            "opted_out_excluded_count": self.opted_out_excluded_count,
            "no_active_token_excluded_count": self.no_active_token_excluded_count,
            "user_ids": self.user_ids,
            "device_token_ids": self.device_token_ids,
        }


def seed_predefined_segments() -> list[CustomerSegment]:
    """
    Idempotently ensure all 9 predefined CustomerSegment records exist without
    overwriting custom edits or deleting existing data.
    """
    segments: list[CustomerSegment] = []
    for item in PREDEFINED_SEGMENT_DEFINITIONS:
        seg, created = CustomerSegment.objects.get_or_create(
            predefined_key=item["key"],
            segment_type=SegmentType.PREDEFINED,
            defaults={
                "name": item["name"],
                "description": item["description"],
                "filter_logic": FilterLogic.AND,
                "filter_rules": {},
                "is_system": True,
                "is_active": True,
            },
        )
        segments.append(seg)
    return segments


def _parse_dt(value: Any, end_of_day: bool = False) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        dt = value
    else:
        raw = str(value).strip()
        dt = parse_datetime(raw)
        if dt is None:
            parsed_d = parse_date(raw)
            if parsed_d is None:
                return None
            dt = datetime.combine(parsed_d, time.max if end_of_day else time.min)
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def _parse_decimal(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None


def _parse_int(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _expand_category_ids(category_ids: Iterable[str]) -> list[str]:
    expanded: set[str] = set()
    raw_ids = [str(cid).strip() for cid in category_ids if str(cid).strip()]
    if not raw_ids:
        return []
    categories = Category.objects.filter(id__in=raw_ids)
    for cat in categories:
        for desc in cat.get_descendants(include_self=True):
            expanded.add(str(desc.id))
    for cid in raw_ids:
        expanded.add(cid)
    return list(expanded)


def _normalize_target_platforms(target_platform: str | None) -> list[str]:
    val = str(target_platform or CampaignTargetPlatform.ALL).strip().upper()
    if val == CampaignTargetPlatform.ANDROID:
        return [PushPlatform.ANDROID]
    if val == CampaignTargetPlatform.IOS:
        return [PushPlatform.IOS]
    return [PushPlatform.ANDROID, PushPlatform.IOS]


def _annotated_customer_queryset() -> QuerySet:
    """
    Base customer/user queryset annotated with real order metrics so both
    predefined segments and custom filters run cleanly in PostgreSQL.
    Excludes blocked/soft-deleted profiles and inactive users.
    """
    order_filter = Q(orders__status__in=COMPLETED_ORDER_STATUSES)
    return (
        User.objects.filter(is_active=True)
        .exclude(profile__is_blocked=True)
        .exclude(profile__is_deleted=True)
        .annotate(
            completed_orders_count=Coalesce(
                Count("orders", filter=order_filter, distinct=True),
                0,
                output_field=IntegerField(),
            ),
            completed_orders_value=Coalesce(
                Sum("orders__total_amount", filter=order_filter),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=14, decimal_places=2),
            ),
            last_purchase_at=Max("orders__created_at", filter=order_filter),
        )
    )


def _consent_q(category: str = CampaignCategory.OFFERS) -> Q:
    """
    Users who have NOT opted out of push notifications or the specific promotional category.
    Users without an explicit NotificationPreference row default to opted-in (model defaults are True).
    """
    base_push = Q(notification_preference__isnull=True) | Q(notification_preference__push_enabled=True)
    promo_opt_in = Q(notification_preference__isnull=True) | Q(
        notification_preference__promotional_updates=True
    )
    if category == CampaignCategory.NEW_ARRIVALS:
        new_arrivals_opt_in = Q(notification_preference__isnull=True) | Q(
            notification_preference__new_arrivals_updates=True
        )
        return base_push & promo_opt_in & new_arrivals_opt_in
    return base_push & promo_opt_in


def _build_predefined_q(predefined_key: str, rules: dict[str, Any] | None = None) -> Q:
    rules = rules or {}
    now = timezone.now()

    if predefined_key == PredefinedSegmentKey.ALL_ELIGIBLE_APP_USERS:
        return Q()

    if predefined_key == PredefinedSegmentKey.NEW_CUSTOMERS:
        days = _parse_int(rules.get("new_customer_days")) or 30
        return Q(date_joined__gte=now - timedelta(days=days))

    if predefined_key == PredefinedSegmentKey.ACTIVE_CUSTOMERS:
        days = _parse_int(rules.get("active_days")) or 30
        cutoff = now - timedelta(days=days)
        recent_cart = CartItem.objects.filter(
            cart__user_id=OuterRef("pk"),
            is_saved_for_later=False,
            updated_at__gte=cutoff,
        )
        return Q(last_login_at__gte=cutoff) | Q(last_purchase_at__gte=cutoff) | Exists(recent_cart)

    if predefined_key == PredefinedSegmentKey.REPEAT_CUSTOMERS:
        return Q(completed_orders_count__gte=2)

    if predefined_key == PredefinedSegmentKey.HIGH_VALUE_CUSTOMERS:
        threshold = _parse_decimal(rules.get("high_value_threshold")) or Decimal("15000.00")
        return Q(completed_orders_value__gte=threshold)

    if predefined_key == PredefinedSegmentKey.INACTIVE_CUSTOMERS:
        reg_days = _parse_int(rules.get("inactive_min_age_days")) or 30
        idle_days = _parse_int(rules.get("inactive_idle_days")) or 60
        reg_cutoff = now - timedelta(days=reg_days)
        idle_cutoff = now - timedelta(days=idle_days)
        return (
            Q(date_joined__lte=reg_cutoff)
            & (Q(last_login_at__isnull=True) | Q(last_login_at__lt=idle_cutoff))
            & (Q(last_purchase_at__isnull=True) | Q(last_purchase_at__lt=idle_cutoff))
        )

    if predefined_key == PredefinedSegmentKey.FIRST_TIME_BUYERS:
        return Q(completed_orders_count=1)

    if predefined_key == PredefinedSegmentKey.NEVER_PURCHASED:
        return Q(completed_orders_count=0)

    if predefined_key == PredefinedSegmentKey.ABANDONED_CART:
        idle_hours = _parse_int(rules.get("abandoned_hours")) or 2
        lookback_days = _parse_int(rules.get("abandoned_lookback_days")) or 30
        upper_cutoff = now - timedelta(hours=idle_hours)
        lower_cutoff = now - timedelta(days=lookback_days)
        abandoned_qs = CartItem.objects.filter(
            cart__user_id=OuterRef("pk"),
            is_saved_for_later=False,
            updated_at__lte=upper_cutoff,
            updated_at__gte=lower_cutoff,
        ).filter(
            ~Exists(
                Order.objects.filter(
                    user_id=OuterRef("cart__user_id"),
                    status__in=COMPLETED_ORDER_STATUSES,
                    created_at__gte=OuterRef("updated_at"),
                )
            )
        )
        return Exists(abandoned_qs)

    return Q()


def _build_rule_predicates(rules: dict[str, Any] | None) -> list[Q]:
    """
    Convert structured custom filter rules into a list of Django Q objects so
    they can be joined via AND or OR cleanly.
    """
    if not rules:
        return []

    predicates: list[Q] = []

    reg_after = _parse_dt(rules.get("registered_after"), end_of_day=False)
    if reg_after:
        predicates.append(Q(date_joined__gte=reg_after))

    reg_before = _parse_dt(rules.get("registered_before"), end_of_day=True)
    if reg_before:
        predicates.append(Q(date_joined__lte=reg_before))

    lp_after = _parse_dt(rules.get("last_purchase_after"), end_of_day=False)
    if lp_after:
        predicates.append(Q(last_purchase_at__gte=lp_after))

    lp_before = _parse_dt(rules.get("last_purchase_before"), end_of_day=True)
    if lp_before:
        predicates.append(Q(last_purchase_at__lte=lp_before))

    min_orders = _parse_int(rules.get("min_completed_orders"))
    if min_orders is not None:
        predicates.append(Q(completed_orders_count__gte=min_orders))

    max_orders = _parse_int(rules.get("max_completed_orders"))
    if max_orders is not None:
        predicates.append(Q(completed_orders_count__lte=max_orders))

    min_val = _parse_decimal(rules.get("min_completed_order_value"))
    if min_val is not None:
        predicates.append(Q(completed_orders_value__gte=min_val))

    max_val = _parse_decimal(rules.get("max_completed_order_value"))
    if max_val is not None:
        predicates.append(Q(completed_orders_value__lte=max_val))

    # Product interest: purchased OR currently in cart OR currently in wishlist
    product_ids = [str(pid).strip() for pid in (rules.get("product_ids") or []) if str(pid).strip()]
    if product_ids:
        ordered_prod = Order.objects.filter(
            user_id=OuterRef("pk"),
            status__in=COMPLETED_ORDER_STATUSES,
            items__product_id__in=product_ids,
        )
        cart_prod = CartItem.objects.filter(
            cart__user_id=OuterRef("pk"),
            is_saved_for_later=False,
            product_id__in=product_ids,
        )
        wish_prod = WishlistItem.objects.filter(
            wishlist__user_id=OuterRef("pk"),
            product_id__in=product_ids,
        )
        predicates.append(Exists(ordered_prod) | Exists(cart_prod) | Exists(wish_prod))

    # Category interest (expands descendant categories): ordered OR cart OR wishlist
    raw_cat_ids = [str(cid).strip() for cid in (rules.get("category_ids") or []) if str(cid).strip()]
    if raw_cat_ids:
        expanded_cats = _expand_category_ids(raw_cat_ids)
        ordered_cat = Order.objects.filter(
            user_id=OuterRef("pk"),
            status__in=COMPLETED_ORDER_STATUSES,
            items__product__category_id__in=expanded_cats,
        )
        cart_cat = CartItem.objects.filter(
            cart__user_id=OuterRef("pk"),
            is_saved_for_later=False,
            product__category_id__in=expanded_cats,
        )
        wish_cat = WishlistItem.objects.filter(
            wishlist__user_id=OuterRef("pk"),
            product__category_id__in=expanded_cats,
        )
        predicates.append(Exists(ordered_cat) | Exists(cart_cat) | Exists(wish_cat))

    # Location filters (Address OR Order shipping fields)
    states = [str(s).strip() for s in (rules.get("states") or []) if str(s).strip()]
    if states:
        state_q = Q()
        for st in states:
            state_q |= Q(addresses__state__iexact=st, addresses__is_deleted=False) | Q(
                orders__shipping_state__iexact=st
            )
        predicates.append(state_q)

    cities = [str(c).strip() for c in (rules.get("cities") or []) if str(c).strip()]
    if cities:
        city_q = Q()
        for ct in cities:
            city_q |= Q(addresses__city__iexact=ct, addresses__is_deleted=False) | Q(
                orders__shipping_city__iexact=ct
            )
        predicates.append(city_q)

    # Platform rule inside filter_rules
    rule_platform = str(rules.get("platform") or "").strip().lower()
    if rule_platform in (PushPlatform.ANDROID, PushPlatform.IOS):
        has_plat = PushDeviceToken.objects.filter(
            user_id=OuterRef("pk"),
            is_active=True,
            platform=rule_platform,
        )
        predicates.append(Exists(has_plat))

    # Explicit consent filter if requested inside rules
    consent_rule = str(rules.get("promotional_consent") or "").strip().lower()
    if consent_rule == "opted_in":
        predicates.append(_consent_q(CampaignCategory.OFFERS))
    elif consent_rule == "opted_out":
        predicates.append(~_consent_q(CampaignCategory.OFFERS))

    # Optional nested predefined_key inside custom inline rules
    nested_key = str(rules.get("predefined_key") or "").strip()
    if nested_key:
        predicates.append(_build_predefined_q(nested_key, rules))

    return predicates


def combine_predicates(predicates: list[Q], logic: str = FilterLogic.AND) -> Q:
    if not predicates:
        return Q()
    combined = predicates[0]
    use_or = str(logic).upper() == FilterLogic.OR
    for p in predicates[1:]:
        combined = (combined | p) if use_or else (combined & p)
    return combined


def evaluate_audience(
    *,
    segment: CustomerSegment | None = None,
    predefined_key: str = "",
    inline_filter_logic: str = FilterLogic.AND,
    inline_filter_rules: dict[str, Any] | None = None,
    target_platform: str = CampaignTargetPlatform.ALL,
    category: str = CampaignCategory.OFFERS,
    sample_limit: int = 10,
) -> AudienceEstimate:
    """
    Evaluate matching customers, enforce opt-out & active device token rules,
    deduplicate across multiple devices per user, and return exact counts + IDs.
    """
    base_qs = _annotated_customer_queryset()

    predicates: list[Q] = []
    if segment is not None:
        if segment.segment_type == SegmentType.PREDEFINED and segment.predefined_key:
            predicates.append(_build_predefined_q(segment.predefined_key, segment.filter_rules))
        seg_preds = _build_rule_predicates(segment.filter_rules)
        if seg_preds:
            predicates.append(combine_predicates(seg_preds, segment.filter_logic))

    if predefined_key:
        predicates.append(_build_predefined_q(predefined_key, inline_filter_rules))

    inline_preds = _build_rule_predicates(inline_filter_rules)
    effective_logic = inline_filter_logic or (segment.filter_logic if segment else FilterLogic.AND)

    if inline_preds:
        inline_q = combine_predicates(inline_preds, effective_logic)
        predicates.append(inline_q)

    matched_qs = base_qs.filter(combine_predicates(predicates, FilterLogic.AND)).distinct()
    matched_count = matched_qs.count()

    # Enforce opt-out exclusion for promotional notifications unless explicitly opted in
    consented_qs = matched_qs.filter(_consent_q(category)).distinct()
    consented_count = consented_qs.count()
    opted_out_excluded = max(0, matched_count - consented_count)

    platforms = _normalize_target_platforms(target_platform)
    active_token_subquery = PushDeviceToken.objects.filter(
        user_id=OuterRef("pk"),
        is_active=True,
        platform__in=platforms,
    ).exclude(token="")

    eligible_users_qs = consented_qs.filter(Exists(active_token_subquery)).distinct()
    eligible_user_ids = [str(uid) for uid in eligible_users_qs.values_list("id", flat=True)]
    eligible_customers_count = len(eligible_user_ids)
    no_active_token_excluded = max(0, consented_count - eligible_customers_count)

    # Deduplicate devices by unique active token string for eligible users
    devices_qs = (
        PushDeviceToken.objects.filter(
            user_id__in=eligible_user_ids,
            is_active=True,
            platform__in=platforms,
        )
        .exclude(token="")
        .order_by("user_id", "-last_seen_at")
    )

    seen_tokens: set[str] = set()
    device_token_ids: list[str] = []
    android_count = 0
    ios_count = 0

    for dev in devices_qs.only("id", "token", "platform"):
        if dev.token in seen_tokens:
            continue
        seen_tokens.add(dev.token)
        device_token_ids.append(str(dev.id))
        if dev.platform == PushPlatform.ANDROID:
            android_count += 1
        elif dev.platform == PushPlatform.IOS:
            ios_count += 1

    sample_customers: list[dict[str, Any]] = []
    for u in eligible_users_qs.order_by("-date_joined")[:sample_limit]:
        sample_customers.append(
            {
                "id": str(u.id),
                "full_name": u.full_name,
                "email": u.email,
                "role": u.role,
                "completed_orders_count": int(getattr(u, "completed_orders_count", 0) or 0),
                "completed_orders_value": float(getattr(u, "completed_orders_value", 0) or 0),
            }
        )

    return AudienceEstimate(
        eligible_customers_count=eligible_customers_count,
        eligible_devices_count=len(device_token_ids),
        android_devices_count=android_count,
        ios_devices_count=ios_count,
        opted_out_excluded_count=opted_out_excluded,
        no_active_token_excluded_count=no_active_token_excluded,
        user_ids=eligible_user_ids,
        device_token_ids=device_token_ids,
        sample_customers=sample_customers,
    )
