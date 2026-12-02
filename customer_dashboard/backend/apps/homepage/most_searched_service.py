"""
FAAZO – Most Searched Products Ranking & Search Telemetry Service

Computes genuinely data-driven 'Most Searched Products' rankings from real
customer search activity without storing PII:
  - Product appearing in relevant search results / autocomplete (search_impression)
  - Product clicks directly from search results or autocomplete (search_click)
  - Product detail visits / selections originating from search (search_visit)

Supports three admin selection modes:
  1. automatic: weighted log-normalized search popularity score over configurable window
  2. manual: admin-curated & ordered products
  3. hybrid: pinned products in admin order + excluded filter + automatic backfill
"""

import logging
import math
import re
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.homepage.models import (
    MostSearchedCuratedProduct,
    MostSearchedProductScore,
    MostSearchedProductSetting,
    ProductSearchEvent,
    SearchQueryLog,
)
from apps.homepage.trending_service import (
    build_actor_hash,
    eligible_products_queryset,
    is_bot_request,
)
from apps.products.models import ProductStatus

logger = logging.getLogger("faazo.homepage")

SEARCH_QUERY_LOG_COOLDOWN_MINUTES = 15
SEARCH_EVENT_COOLDOWN_MINUTES = {
    ProductSearchEvent.EVENT_IMPRESSION: 30,
    ProductSearchEvent.EVENT_CLICK: 15,
    ProductSearchEvent.EVENT_VISIT: 30,
}


def normalize_search_query(raw_query: str) -> str:
    """Normalize whitespace and casing; strip control chars."""
    if not raw_query:
        return ""
    return " ".join(str(raw_query).strip().lower().split())[:200]


def is_meaningful_product_query(normalized_query: str) -> bool:
    """Distinguish real keyword searches from empty or single-character noise."""
    if not normalized_query or len(normalized_query) < 2:
        return False
    alnum = re.findall(r"[a-z0-9]", normalized_query)
    return len(alnum) >= 2


def record_search_results(
    query: str,
    matched_products: list,
    *,
    request=None,
    source: str = SearchQueryLog.SOURCE_SEARCH,
    max_impressions: int = 8,
) -> bool:
    """
    Record an anonymized search query log and deduplicated search impressions for
    genuine matching active products. Unrelated / zero-match queries do not generate
    product impressions.
    """
    if is_bot_request(request):
        return False

    norm_q = normalize_search_query(query)
    if not is_meaningful_product_query(norm_q):
        return False

    try:
        actor_hash = build_actor_hash(request=request)
        now = timezone.now()

        relevant_products = [
            p
            for p in (matched_products or [])
            if p is not None
            and not getattr(p, "is_deleted", False)
            and getattr(p, "status", None) == ProductStatus.ACTIVE
            and (getattr(p, "relevance_score", None) is None or getattr(p, "relevance_score", 0) > 0)
        ]

        top_matched = relevant_products[: max(1, int(max_impressions or 8))]
        matched_ids = [str(p.id) for p in top_matched]
        is_valid_product_search = len(matched_ids) > 0

        # Avoid duplicate SearchQueryLog spam while customer types or paginates
        query_cutoff = now - timedelta(minutes=SEARCH_QUERY_LOG_COOLDOWN_MINUTES)
        if not SearchQueryLog.objects.filter(
            normalized_query=norm_q,
            actor_hash=actor_hash,
            source=source,
            created_at__gte=query_cutoff,
        ).exists():
            SearchQueryLog.objects.create(
                query_text=str(query).strip()[:200],
                normalized_query=norm_q,
                matched_product_ids=matched_ids,
                matched_count=len(matched_ids),
                is_product_search=is_valid_product_search,
                source=source if source in (SearchQueryLog.SOURCE_SEARCH, SearchQueryLog.SOURCE_SUGGESTIONS) else SearchQueryLog.SOURCE_SEARCH,
                actor_hash=actor_hash,
            )

        if not is_valid_product_search:
            return False

        imp_cutoff = now - timedelta(
            minutes=SEARCH_EVENT_COOLDOWN_MINUTES[ProductSearchEvent.EVENT_IMPRESSION]
        )
        recently_logged_ids = set(
            ProductSearchEvent.objects.filter(
                event_type=ProductSearchEvent.EVENT_IMPRESSION,
                actor_hash=actor_hash,
                normalized_query=norm_q,
                product_id__in=[p.id for p in top_matched],
                created_at__gte=imp_cutoff,
            ).values_list("product_id", flat=True)
        )

        to_create = []
        for rank_idx, prod in enumerate(top_matched, start=1):
            if prod.id in recently_logged_ids:
                continue
            to_create.append(
                ProductSearchEvent(
                    product=prod,
                    query_text=str(query).strip()[:200],
                    normalized_query=norm_q,
                    event_type=ProductSearchEvent.EVENT_IMPRESSION,
                    result_rank=rank_idx,
                    actor_hash=actor_hash,
                )
            )

        if to_create:
            ProductSearchEvent.objects.bulk_create(to_create)
            # Trigger timely refresh if newly searched products aren't cached yet
            new_pids = [e.product_id for e in to_create]
            cached_count = MostSearchedProductScore.objects.filter(product_id__in=new_pids).count()
            if cached_count < len(new_pids):
                MostSearchedProductSetting.objects.filter(last_refreshed_at__isnull=False).update(
                    last_refreshed_at=None
                )
            return True
        return False
    except Exception as exc:
        logger.warning("Failed to record search results telemetry: %s", exc)
        return False


def record_product_search_interaction(
    product,
    event_type: str,
    *,
    query: str = "",
    result_rank: int = 0,
    request=None,
) -> bool:
    """
    Record genuine search-result clicks or post-search product detail visits/selections,
    with bot filtering and actor/query cooldown deduplication.
    """
    if product is None or getattr(product, "is_deleted", False):
        return False
    if getattr(product, "status", None) != ProductStatus.ACTIVE:
        return False
    if event_type not in (ProductSearchEvent.EVENT_CLICK, ProductSearchEvent.EVENT_VISIT):
        return False
    if is_bot_request(request):
        return False

    try:
        actor_hash = build_actor_hash(request=request)
        norm_q = normalize_search_query(query)
        if not is_meaningful_product_query(norm_q):
            return False
        now = timezone.now()
        if not ProductSearchEvent.objects.filter(
            product=product,
            event_type=ProductSearchEvent.EVENT_IMPRESSION,
            actor_hash=actor_hash,
            normalized_query=norm_q,
            created_at__gte=now - timedelta(minutes=SEARCH_EVENT_COOLDOWN_MINUTES[ProductSearchEvent.EVENT_IMPRESSION]),
        ).exists():
            return False
        cutoff = now - timedelta(minutes=SEARCH_EVENT_COOLDOWN_MINUTES[event_type])

        if ProductSearchEvent.objects.filter(
            product=product,
            event_type=event_type,
            actor_hash=actor_hash,
            normalized_query=norm_q,
            created_at__gte=cutoff,
        ).exists():
            return False

        try:
            safe_rank = max(0, min(500, int(result_rank or 0)))
        except (TypeError, ValueError):
            safe_rank = 0

        ProductSearchEvent.objects.create(
            product=product,
            query_text=str(query or "").strip()[:200],
            normalized_query=norm_q,
            event_type=event_type,
            result_rank=safe_rank,
            actor_hash=actor_hash,
        )

        if not MostSearchedProductScore.objects.filter(product=product).exists():
            MostSearchedProductSetting.objects.filter(last_refreshed_at__isnull=False).update(
                last_refreshed_at=None
            )
        return True
    except Exception as exc:
        logger.warning("Failed to record search interaction (%s): %s", event_type, exc)
        return False


@transaction.atomic
def calculate_most_searched_scores(
    setting: MostSearchedProductSetting | None = None,
) -> list[MostSearchedProductScore]:
    """
    Compute weighted normalized search popularity scores from real search activity
    (impressions 30%, clicks 45%, post-search visits 25% by default) and persist
    the ranked snapshot to MostSearchedProductScore.
    """
    if setting is None:
        setting = MostSearchedProductSetting.get_settings()
    locked_setting = MostSearchedProductSetting.objects.select_for_update().get(pk=setting.pk)

    now = timezone.now()
    window_days = max(1, int(locked_setting.activity_window_days or 30))
    cutoff = now - timedelta(days=window_days)

    imp_map: dict = defaultdict(int)
    click_map: dict = defaultdict(int)
    visit_map: dict = defaultdict(int)
    distinct_query_map: dict = defaultdict(int)

    agg_rows = (
        ProductSearchEvent.objects.filter(
            created_at__gte=cutoff,
            product__status=ProductStatus.ACTIVE,
            product__is_deleted=False,
        )
        .values("product_id")
        .annotate(
            impressions=Count("id", filter=Q(event_type=ProductSearchEvent.EVENT_IMPRESSION)),
            clicks=Count("id", filter=Q(event_type=ProductSearchEvent.EVENT_CLICK)),
            visits=Count("id", filter=Q(event_type=ProductSearchEvent.EVENT_VISIT)),
            distinct_queries=Count("normalized_query", distinct=True, filter=~Q(normalized_query="")),
        )
    )

    for row in agg_rows:
        pid = row["product_id"]
        imp_map[pid] = int(row["impressions"] or 0)
        click_map[pid] = int(row["clicks"] or 0)
        visit_map[pid] = int(row["visits"] or 0)
        distinct_query_map[pid] = int(row["distinct_queries"] or 0)

    candidate_ids = set(imp_map.keys()) | set(click_map.keys()) | set(visit_map.keys())
    if not candidate_ids:
        with transaction.atomic():
            MostSearchedProductScore.objects.all().delete()
            setting.last_refreshed_at = now
            setting.save(update_fields=["last_refreshed_at", "updated_at"])
        return []

    eligible_products = list(
        eligible_products_queryset(exclude_out_of_stock=locked_setting.exclude_out_of_stock).filter(
            id__in=candidate_ids
        )
    )

    min_threshold = max(1, int(locked_setting.min_search_threshold or 0))
    metrics = []
    for prod in eligible_products:
        pid = prod.id
        impressions = imp_map.get(pid, 0)
        clicks = click_map.get(pid, 0)
        visits = visit_map.get(pid, 0)
        distinct_q = distinct_query_map.get(pid, 0)
        raw_total = impressions + clicks + visits

        if raw_total < min_threshold or raw_total <= 0:
            continue

        metrics.append({
            "product": prod,
            "impression_count": impressions,
            "search_click_count": clicks,
            "search_visit_count": visits,
            "distinct_query_count": distinct_q,
            "raw_total": raw_total,
        })

    if not metrics:
        with transaction.atomic():
            MostSearchedProductScore.objects.all().delete()
            setting.last_refreshed_at = now
            setting.save(update_fields=["last_refreshed_at", "updated_at"])
        return []

    w_imp = max(0, int(locked_setting.weight_impressions))
    w_clk = max(0, int(locked_setting.weight_clicks))
    w_vis = max(0, int(locked_setting.weight_visits))
    total_weight = w_imp + w_clk + w_vis
    if total_weight <= 0:
        w_imp, w_clk, w_vis = 30, 45, 25
        total_weight = 100

    # Log-dampened normalization ensures high-impression items do not unfairly dominate clicks/visits
    max_log_imp = max(math.log1p(m["impression_count"]) for m in metrics)
    max_log_clk = max(math.log1p(m["search_click_count"]) for m in metrics)
    max_log_vis = max(math.log1p(m["search_visit_count"]) for m in metrics)

    for m in metrics:
        norm_imp = (math.log1p(m["impression_count"]) / max_log_imp) if max_log_imp > 0 else 0.0
        norm_clk = (math.log1p(m["search_click_count"]) / max_log_clk) if max_log_clk > 0 else 0.0
        norm_vis = (math.log1p(m["search_visit_count"]) / max_log_vis) if max_log_vis > 0 else 0.0
        weighted = 100.0 * (w_imp * norm_imp + w_clk * norm_clk + w_vis * norm_vis) / float(total_weight)
        m["score"] = round(weighted, 4)

    metrics.sort(
        key=lambda m: (
            -m["score"],
            -m["search_click_count"],
            -m["search_visit_count"],
            -m["impression_count"],
            -m["distinct_query_count"],
            str(m["product"].id),
        )
    )

    score_objects = [
        MostSearchedProductScore(
            product=m["product"],
            score=Decimal(str(m["score"])),
            rank=idx,
            impression_count=m["impression_count"],
            search_click_count=m["search_click_count"],
            search_visit_count=m["search_visit_count"],
            distinct_query_count=m["distinct_query_count"],
            raw_activity_total=m["raw_total"],
            window_days=window_days,
            calculated_at=now,
        )
        for idx, m in enumerate(metrics, start=1)
    ]

    with transaction.atomic():
        MostSearchedProductScore.objects.all().delete()
        MostSearchedProductScore.objects.bulk_create(score_objects)
        setting.last_refreshed_at = now
        setting.save(update_fields=["last_refreshed_at", "updated_at"])

    return score_objects


def ensure_most_searched_scores_fresh(
    setting: MostSearchedProductSetting | None = None,
) -> MostSearchedProductSetting:
    if setting is None:
        setting = MostSearchedProductSetting.get_settings()
    if setting.selection_mode in (
        MostSearchedProductSetting.MODE_AUTOMATIC,
        MostSearchedProductSetting.MODE_HYBRID,
    ):
        has_scores = MostSearchedProductScore.objects.exists()
        interval = (
            timedelta(minutes=max(5, int(setting.refresh_interval_minutes or 60)))
            if has_scores
            else timedelta(seconds=15)
        )
        if setting.last_refreshed_at is None or (timezone.now() - setting.last_refreshed_at) >= interval:
            calculate_most_searched_scores(setting)
    return setting


def get_resolved_most_searched_entries(
    setting: MostSearchedProductSetting | None = None,
    *,
    limit: int | None = None,
    preview: bool = False,
) -> list[dict]:
    """
    Resolve final ordered list of Most Searched products respecting:
      - Section visibility (unless preview=True)
      - Selection mode (automatic / manual / hybrid)
      - Exclusions, pinned limits, sort_order, active status & inventory visibility
    Returns list of dicts: {"product", "custom_badge", "source", "score_entry"}
    """
    if setting is None:
        setting = MostSearchedProductSetting.get_settings()

    if not setting.is_active and not preview:
        return []

    effective_limit = limit if limit is not None else (setting.max_products or 12)
    base_eligible = eligible_products_queryset(exclude_out_of_stock=setting.exclude_out_of_stock)
    eligible_ids = base_eligible.order_by().values("pk")
    excluded_ids = MostSearchedCuratedProduct.objects.filter(
        rule_type=MostSearchedCuratedProduct.RULE_EXCLUDED,
        is_active=True,
    ).values("product_id")

    entries: list[dict] = []
    seen_ids: set = set()

    if setting.selection_mode == MostSearchedProductSetting.MODE_MANUAL:
        manual_rules = (
            MostSearchedCuratedProduct.objects.filter(
                rule_type=MostSearchedCuratedProduct.RULE_MANUAL,
                is_active=True,
                product_id__in=eligible_ids,
            )
            .order_by("sort_order", "created_at")[:effective_limit]
        )
        manual_rules = list(manual_rules)
        eligible_map = base_eligible.in_bulk([rule.product_id for rule in manual_rules])
        for rule in manual_rules:
            if rule.product_id not in eligible_map:
                continue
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

    ensure_most_searched_scores_fresh(setting)

    if setting.selection_mode == MostSearchedProductSetting.MODE_HYBRID:
        pin_cap = max(0, int(setting.max_pinned_products or 0))
        if pin_cap > 0:
            pinned_rules = (
                MostSearchedCuratedProduct.objects.filter(
                    rule_type=MostSearchedCuratedProduct.RULE_PINNED,
                    is_active=True,
                    product_id__in=eligible_ids,
                )
                .exclude(product_id__in=excluded_ids)
                .order_by("sort_order", "created_at")[:pin_cap]
            )
            pinned_rules = list(pinned_rules)
            eligible_map = base_eligible.in_bulk([rule.product_id for rule in pinned_rules])
            score_by_pid = {
                s.product_id: s
                for s in MostSearchedProductScore.objects.filter(
                    product_id__in=[r.product_id for r in pinned_rules]
                )
            }
            for rule in pinned_rules:
                if rule.product_id in seen_ids or rule.product_id not in eligible_map:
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
        MostSearchedProductScore.objects.filter(product_id__in=eligible_ids)
        .exclude(product_id__in=seen_ids)
        .order_by("rank", "-score")
    )
    if setting.selection_mode == MostSearchedProductSetting.MODE_HYBRID:
        score_rows = score_rows.exclude(product_id__in=excluded_ids)
    score_rows = list(score_rows[:effective_limit - len(entries)])
    eligible_map = base_eligible.in_bulk([row.product_id for row in score_rows])
    for row in score_rows:
        if row.product_id not in eligible_map:
            continue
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


def get_top_search_queries_summary(window_days: int = 30, limit: int = 15) -> list[dict]:
    """Return genuinely tracked valid product search terms within the window."""
    cutoff = timezone.now() - timedelta(days=max(1, int(window_days or 30)))
    rows = (
        SearchQueryLog.objects.filter(
            is_product_search=True,
            created_at__gte=cutoff,
        )
        .values("normalized_query")
        .annotate(search_count=Count("id"))
        .order_by("-search_count", "normalized_query")[:limit]
    )
    return [
        {
            "query": row["normalized_query"],
            "search_count": int(row["search_count"] or 0),
        }
        for row in rows
    ]
