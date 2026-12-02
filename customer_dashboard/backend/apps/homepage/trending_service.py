"""
FAAZO – Trending Products Ranking & Activity Tracking Service

Computes genuinely data-driven product trending rankings using real customer
activity signals:
  - Recent purchases, order frequency, and sales velocity growth (Order / OrderItem)
  - Add-to-cart activity (CartItem + deduplicated ProductActivityEvent cart_add)
  - Product detail views (bot-filtered, actor-deduplicated ProductActivityEvent view)
  - Wishlist additions (WishlistItem + deduplicated ProductActivityEvent wishlist_add)

Supports three admin selection modes:
  1. automatic: weighted log-normalized score over configurable activity window
  2. manual: admin-curated & ordered products
  3. hybrid: pinned products in admin order + excluded filter + automatic fill
"""

import hashlib
import logging
import math
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.utils import timezone

from apps.cart.models import CartItem
from apps.homepage.models import (
    ProductActivityEvent,
    TrendingCuratedProduct,
    TrendingProductScore,
    TrendingProductSetting,
)
from apps.orders.models import OrderItem
from apps.products.models import Product, ProductStatus
from apps.wishlist.models import WishlistItem

logger = logging.getLogger("faazo.homepage")

VALID_ORDER_STATUSES = ("processing", "packed", "shipped", "delivered")

BOT_USER_AGENT_TOKENS = (
    "bot",
    "crawl",
    "spider",
    "slurp",
    "bingpreview",
    "facebookexternalhit",
    "headless",
    "lighthouse",
    "pingdom",
    "uptime",
    "curl/",
    "wget/",
    "python-requests",
    "python-urllib",
    "go-http-client",
    "undici",
    "node",
    "next.js",
)

DEDUP_COOLDOWN_MINUTES = {
    ProductActivityEvent.EVENT_VIEW: 30,
    ProductActivityEvent.EVENT_CART_ADD: 15,
    ProductActivityEvent.EVENT_WISHLIST_ADD: 15,
}


def is_bot_request(request) -> bool:
    """Detect crawlers, monitoring probes, or server-side metadata pre-fetches."""
    if request is None:
        return False
    meta = getattr(request, "META", {}) or {}
    if meta.get("HTTP_X_SSR_PREFETCH") == "1":
        return True
    ua = (meta.get("HTTP_USER_AGENT") or "").strip().lower()
    if not ua:
        return False
    return any(token in ua for token in BOT_USER_AGENT_TOKENS)


def _hash_actor(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def build_actor_hash(request=None, user=None) -> str:
    """Generate an anonymized deterministic actor key for duplicate suppression."""
    resolved_user = user
    if resolved_user is None and request is not None:
        req_user = getattr(request, "user", None)
        if req_user and getattr(req_user, "is_authenticated", False):
            resolved_user = req_user

    if resolved_user and getattr(resolved_user, "is_authenticated", False):
        return _hash_actor(f"user:{resolved_user.id}")

    if request is not None:
        meta = getattr(request, "META", {}) or {}
        visitor_id = (meta.get("HTTP_X_VISITOR_ID") or "").strip()
        if visitor_id:
            return _hash_actor(f"visitor:{visitor_id}")
        xff = (meta.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
        ip = xff or meta.get("REMOTE_ADDR") or "unknown"
        ua = meta.get("HTTP_USER_AGENT") or ""
        return _hash_actor(f"anon:{ip}:{ua[:80]}")

    return _hash_actor("anon:internal")


def record_product_activity(
    product,
    event_type: str,
    *,
    request=None,
    user=None,
    quantity: int = 1,
) -> bool:
    """
    Persist a genuine, bot-filtered, actor-deduplicated product engagement event.
    Returns True if a new event row was recorded, False if ignored/deduplicated.
    """
    if product is None or getattr(product, "is_deleted", False):
        return False
    if getattr(product, "status", None) != ProductStatus.ACTIVE:
        return False
    if event_type not in DEDUP_COOLDOWN_MINUTES:
        return False
    if is_bot_request(request):
        return False

    try:
        resolved_user = user
        if resolved_user is None and request is not None:
            req_user = getattr(request, "user", None)
            if req_user and getattr(req_user, "is_authenticated", False):
                resolved_user = req_user
        elif resolved_user is not None and not getattr(resolved_user, "is_authenticated", False):
            resolved_user = None

        actor_hash = build_actor_hash(request=request, user=resolved_user)
        cooldown_mins = DEDUP_COOLDOWN_MINUTES[event_type]
        cutoff = timezone.now() - timedelta(minutes=cooldown_mins)

        if ProductActivityEvent.objects.filter(
            product=product,
            event_type=event_type,
            actor_hash=actor_hash,
            created_at__gte=cutoff,
        ).exists():
            return False

        ProductActivityEvent.objects.create(
            product=product,
            user=resolved_user,
            event_type=event_type,
            actor_hash=actor_hash,
            quantity=max(1, int(quantity or 1)),
        )
        # If no cached scores exist yet or this product isn't ranked yet, clear staleness
        # timer so the next homepage fetch reflects genuine new activity immediately.
        if not TrendingProductScore.objects.filter(product=product).exists():
            TrendingProductSetting.objects.filter(last_refreshed_at__isnull=False).update(
                last_refreshed_at=None
            )
        return True
    except Exception as exc:
        logger.warning("Failed to record product activity (%s): %s", event_type, exc)
        return False


def eligible_products_queryset(*, exclude_out_of_stock: bool = True):
    """
    Consistent storefront product eligibility matching FAAZO ProductFilterSet rules:
    only non-deleted ACTIVE products (and optionally in-stock / backorder-allowed).
    """
    qs = (
        Product.objects.filter(status=ProductStatus.ACTIVE, is_deleted=False)
        .select_related("brand", "category", "pricing", "inventory")
        .prefetch_related("images")
    )
    if exclude_out_of_stock:
        qs = qs.filter(
            Q(inventory__allow_backorders=True)
            | Q(inventory__current_stock__gt=F("inventory__reserved_stock"))
            | Q(inventory__isnull=True)
        )
    return qs


def calculate_trending_scores(setting: TrendingProductSetting | None = None) -> list[TrendingProductScore]:
    """
    Compute weighted normalized trending scores from real database activity and
    persist the ranked snapshot to TrendingProductScore.
    """
    if setting is None:
        setting = TrendingProductSetting.get_settings()

    now = timezone.now()
    window_days = max(1, int(setting.activity_window_days or 30))
    cutoff = now - timedelta(days=window_days)
    half_cutoff = now - timedelta(days=max(1, window_days // 2))

    # 1. Orders & sales velocity within window
    purchase_units_map: dict = defaultdict(int)
    order_count_map: dict = defaultdict(int)
    recent_units_map: dict = defaultdict(int)
    prior_units_map: dict = defaultdict(int)

    order_rows = (
        OrderItem.objects.filter(
            order__status__in=VALID_ORDER_STATUSES,
            order__created_at__gte=cutoff,
            product__status=ProductStatus.ACTIVE,
            product__is_deleted=False,
        )
        .values("product_id")
        .annotate(
            total_units=Sum("quantity"),
            distinct_orders=Count("order_id", distinct=True),
            recent_units=Sum("quantity", filter=Q(order__created_at__gte=half_cutoff)),
            prior_units=Sum("quantity", filter=Q(order__created_at__lt=half_cutoff)),
        )
    )
    for row in order_rows:
        pid = row["product_id"]
        purchase_units_map[pid] = int(row["total_units"] or 0)
        order_count_map[pid] = int(row["distinct_orders"] or 0)
        recent_units_map[pid] = int(row["recent_units"] or 0)
        prior_units_map[pid] = int(row["prior_units"] or 0)

    # 2. Add-to-cart signals (union of active CartItem actors & cart_add events)
    cart_actors_map: dict = defaultdict(set)
    for pid, uid in CartItem.objects.filter(
        is_saved_for_later=False,
        updated_at__gte=cutoff,
        product__status=ProductStatus.ACTIVE,
        product__is_deleted=False,
    ).values_list("product_id", "cart__user_id"):
        cart_actors_map[pid].add(_hash_actor(f"user:{uid}"))

    for pid, actor in ProductActivityEvent.objects.filter(
        event_type=ProductActivityEvent.EVENT_CART_ADD,
        created_at__gte=cutoff,
        product__status=ProductStatus.ACTIVE,
        product__is_deleted=False,
    ).values_list("product_id", "actor_hash"):
        cart_actors_map[pid].add(actor)

    # 3. Wishlist signals (union of WishlistItem actors & wishlist_add events)
    wishlist_actors_map: dict = defaultdict(set)
    for pid, uid in WishlistItem.objects.filter(
        created_at__gte=cutoff,
        product__status=ProductStatus.ACTIVE,
        product__is_deleted=False,
    ).values_list("product_id", "wishlist__user_id"):
        wishlist_actors_map[pid].add(_hash_actor(f"user:{uid}"))

    for pid, actor in ProductActivityEvent.objects.filter(
        event_type=ProductActivityEvent.EVENT_WISHLIST_ADD,
        created_at__gte=cutoff,
        product__status=ProductStatus.ACTIVE,
        product__is_deleted=False,
    ).values_list("product_id", "actor_hash"):
        wishlist_actors_map[pid].add(actor)

    # 4. Product view signals (bot-filtered & actor-deduplicated at ingestion)
    view_count_map: dict = defaultdict(int)
    for row in (
        ProductActivityEvent.objects.filter(
            event_type=ProductActivityEvent.EVENT_VIEW,
            created_at__gte=cutoff,
            product__status=ProductStatus.ACTIVE,
            product__is_deleted=False,
        )
        .values("product_id")
        .annotate(views=Count("id"))
    ):
        view_count_map[row["product_id"]] = int(row["views"] or 0)

    candidate_ids = (
        set(purchase_units_map.keys())
        | set(cart_actors_map.keys())
        | set(wishlist_actors_map.keys())
        | set(view_count_map.keys())
    )

    if not candidate_ids:
        with transaction.atomic():
            TrendingProductScore.objects.all().delete()
            setting.last_refreshed_at = now
            setting.save(update_fields=["last_refreshed_at", "updated_at"])
        return []

    eligible_products = list(
        eligible_products_queryset(exclude_out_of_stock=setting.exclude_out_of_stock).filter(
            id__in=candidate_ids
        )
    )

    min_threshold = max(1, int(setting.min_activity_threshold or 0))
    metrics = []
    for prod in eligible_products:
        pid = prod.id
        p_units = purchase_units_map.get(pid, 0)
        o_count = order_count_map.get(pid, 0)
        r_units = recent_units_map.get(pid, 0)
        prev_units = prior_units_map.get(pid, 0)
        c_count = len(cart_actors_map.get(pid, set()))
        w_count = len(wishlist_actors_map.get(pid, set()))
        v_count = view_count_map.get(pid, 0)

        raw_total = p_units + c_count + v_count + w_count
        if raw_total < min_threshold or raw_total <= 0:
            continue

        if prev_units > 0:
            growth_rate = (r_units - prev_units) / float(prev_units)
        elif r_units > 0:
            growth_rate = min(5.0, float(r_units))
        else:
            growth_rate = 0.0

        velocity_bonus = max(0.0, (r_units - prev_units) * 0.5)
        raw_purchase_signal = p_units + (o_count * 1.5) + velocity_bonus

        metrics.append({
            "product": prod,
            "purchase_count": p_units,
            "order_count": o_count,
            "growth_rate": growth_rate,
            "cart_count": c_count,
            "view_count": v_count,
            "wishlist_count": w_count,
            "raw_total": raw_total,
            "raw_purchase_signal": raw_purchase_signal,
        })

    if not metrics:
        with transaction.atomic():
            TrendingProductScore.objects.all().delete()
            setting.last_refreshed_at = now
            setting.save(update_fields=["last_refreshed_at", "updated_at"])
        return []

    # Normalize weights gracefully so custom admin weights always scale to 0..100
    w_p = max(0, int(setting.weight_purchases))
    w_c = max(0, int(setting.weight_cart))
    w_v = max(0, int(setting.weight_views))
    w_w = max(0, int(setting.weight_wishlist))
    total_weight = w_p + w_c + w_v + w_w
    if total_weight <= 0:
        w_p, w_c, w_v, w_w = 40, 25, 20, 15
        total_weight = 100

    max_log_p = max(math.log1p(m["raw_purchase_signal"]) for m in metrics)
    max_log_c = max(math.log1p(m["cart_count"]) for m in metrics)
    max_log_v = max(math.log1p(m["view_count"]) for m in metrics)
    max_log_w = max(math.log1p(m["wishlist_count"]) for m in metrics)

    for m in metrics:
        norm_p = (math.log1p(m["raw_purchase_signal"]) / max_log_p) if max_log_p > 0 else 0.0
        norm_c = (math.log1p(m["cart_count"]) / max_log_c) if max_log_c > 0 else 0.0
        norm_v = (math.log1p(m["view_count"]) / max_log_v) if max_log_v > 0 else 0.0
        norm_w = (math.log1p(m["wishlist_count"]) / max_log_w) if max_log_w > 0 else 0.0
        weighted = 100.0 * (w_p * norm_p + w_c * norm_c + w_v * norm_v + w_w * norm_w) / float(total_weight)
        m["score"] = round(weighted, 4)

    metrics.sort(
        key=lambda m: (
            -m["score"],
            -m["purchase_count"],
            -m["order_count"],
            -m["cart_count"],
            -m["view_count"],
            -m["wishlist_count"],
            str(m["product"].id),
        )
    )

    score_objects = [
        TrendingProductScore(
            product=m["product"],
            score=Decimal(str(m["score"])),
            rank=idx,
            purchase_count=m["purchase_count"],
            order_count=m["order_count"],
            recent_growth_rate=Decimal(str(round(m["growth_rate"], 4))),
            cart_add_count=m["cart_count"],
            view_count=m["view_count"],
            wishlist_count=m["wishlist_count"],
            raw_activity_total=m["raw_total"],
            window_days=window_days,
            calculated_at=now,
        )
        for idx, m in enumerate(metrics, start=1)
    ]

    with transaction.atomic():
        TrendingProductScore.objects.all().delete()
        TrendingProductScore.objects.bulk_create(score_objects)
        setting.last_refreshed_at = now
        setting.save(update_fields=["last_refreshed_at", "updated_at"])

    return score_objects


def ensure_scores_fresh(setting: TrendingProductSetting | None = None) -> TrendingProductSetting:
    if setting is None:
        setting = TrendingProductSetting.get_settings()
    if setting.selection_mode in (TrendingProductSetting.MODE_AUTOMATIC, TrendingProductSetting.MODE_HYBRID):
        has_scores = TrendingProductScore.objects.exists()
        interval = (
            timedelta(minutes=max(5, int(setting.refresh_interval_minutes or 60)))
            if has_scores
            else timedelta(seconds=15)
        )
        if setting.last_refreshed_at is None or (timezone.now() - setting.last_refreshed_at) >= interval:
            calculate_trending_scores(setting)
    return setting


def get_resolved_trending_entries(
    setting: TrendingProductSetting | None = None,
    *,
    limit: int | None = None,
    preview: bool = False,
) -> list[dict]:
    """
    Resolve final ordered list of Trending products respecting:
      - Section active state (unless preview=True)
      - Selection mode (automatic / manual / hybrid)
      - Exclusions, pinned limits, sort_order, active status & inventory visibility
    Returns list of dicts: {"product", "custom_badge", "source", "score_entry"}
    """
    if setting is None:
        setting = TrendingProductSetting.get_settings()

    if not setting.is_active and not preview:
        return []

    effective_limit = limit if limit is not None else (setting.max_products or 12)
    base_eligible = eligible_products_queryset(exclude_out_of_stock=setting.exclude_out_of_stock)
    eligible_map = {p.id: p for p in base_eligible}

    if not eligible_map:
        return []

    # Active exclusions respected cleanly in Automatic & Hybrid modes
    excluded_ids = set(
        TrendingCuratedProduct.objects.filter(
            rule_type=TrendingCuratedProduct.RULE_EXCLUDED,
            is_active=True,
        ).values_list("product_id", flat=True)
    )

    entries: list[dict] = []
    seen_ids: set = set()

    if setting.selection_mode == TrendingProductSetting.MODE_MANUAL:
        manual_rules = (
            TrendingCuratedProduct.objects.filter(
                rule_type=TrendingCuratedProduct.RULE_MANUAL,
                is_active=True,
                product_id__in=eligible_map.keys(),
            )
            .order_by("sort_order", "created_at")
        )
        for rule in manual_rules:
            if rule.product_id in seen_ids:
                continue
            entries.append({
                "product": eligible_map[rule.product_id],
                "custom_badge": rule.custom_badge,
                "source": "manual",
                "score_entry": None,
            })
            seen_ids.add(rule.product_id)
            if effective_limit and len(entries) >= effective_limit:
                break
        return entries

    # Automatic / Hybrid both use cached backend scores
    ensure_scores_fresh(setting)

    if setting.selection_mode == TrendingProductSetting.MODE_HYBRID:
        pin_cap = max(0, int(setting.max_pinned_products or 0))
        if pin_cap > 0:
            pinned_rules = (
                TrendingCuratedProduct.objects.filter(
                    rule_type=TrendingCuratedProduct.RULE_PINNED,
                    is_active=True,
                    product_id__in=eligible_map.keys(),
                )
                .exclude(product_id__in=excluded_ids)
                .order_by("sort_order", "created_at")[:pin_cap]
            )
            score_by_pid = {
                s.product_id: s
                for s in TrendingProductScore.objects.filter(
                    product_id__in=[r.product_id for r in pinned_rules]
                )
            }
            for rule in pinned_rules:
                if rule.product_id in seen_ids:
                    continue
                entries.append({
                    "product": eligible_map[rule.product_id],
                    "custom_badge": rule.custom_badge,
                    "source": "pinned",
                    "score_entry": score_by_pid.get(rule.product_id),
                })
                seen_ids.add(rule.product_id)
                if effective_limit and len(entries) >= effective_limit:
                    return entries

    score_rows = (
        TrendingProductScore.objects.filter(product_id__in=eligible_map.keys())
        .exclude(product_id__in=excluded_ids)
        .exclude(product_id__in=seen_ids)
        .order_by("rank", "-score")
    )
    for row in score_rows:
        entries.append({
            "product": eligible_map[row.product_id],
            "custom_badge": "",
            "source": "automatic",
            "score_entry": row,
        })
        seen_ids.add(row.product_id)
        if effective_limit and len(entries) >= effective_limit:
            break

    return entries
