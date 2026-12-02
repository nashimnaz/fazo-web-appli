"""
FAAZO – Homepage Background Tasks (Celery)
"""

from celery import shared_task
from apps.common.tasks.base import FAAZOBaseTask


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.homepage.refresh_trending_scores",
    max_retries=2,
)
def refresh_trending_scores_task(self=None) -> dict:
    """Periodically recalculate Trending Products scores from recent activity signals."""
    from apps.homepage.trending_service import ensure_scores_fresh

    setting = ensure_scores_fresh()
    return {
        "status": "ok",
        "selection_mode": setting.selection_mode,
        "last_refreshed_at": setting.last_refreshed_at.isoformat() if setting.last_refreshed_at else None,
    }


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.homepage.refresh_most_searched_scores",
    max_retries=2,
)
def refresh_most_searched_scores_task(self=None) -> dict:
    """Periodically recalculate Most Searched Products scores from real search telemetry."""
    from apps.homepage.most_searched_service import ensure_most_searched_scores_fresh

    setting = ensure_most_searched_scores_fresh()
    return {
        "status": "ok",
        "selection_mode": setting.selection_mode,
        "last_refreshed_at": setting.last_refreshed_at.isoformat() if setting.last_refreshed_at else None,
    }
