"""
FAAZO – Notification Background Tasks

Background delivery for notification channels that involve external
API calls (SMS via Sangamam, future Email via SES, future Push via FCM).

Design Principles
-----------------
1. NotificationService remains the SINGLE entry point for notifications.
   These tasks call NotificationService — they do NOT duplicate its logic.

2. Business-level idempotency is enforced by NotificationService itself
   via Notification.idempotency_key (unique DB constraint).
   Celery retries are safe — duplicate dispatch is caught at the DB level.

3. No secrets are passed as task arguments. Only identifiers (UUIDs, strings).

4. transaction.on_commit() is the responsibility of the CALLER.
   Tasks are dispatched from within on_commit() wherever the notification
   depends on data created in the same database transaction.

Usage
-----
# Inside a view or service (after DB commit):
from django.db import transaction
from apps.notifications.tasks import deliver_notification_async

with transaction.atomic():
    order = Order.objects.create(...)
    transaction.on_commit(lambda: deliver_notification_async.delay(
        user_id=str(order.user_id),
        notification_type="ORDER_PLACED",
        idempotency_key=f"order_placed_{order.id}",
        context={
            "order_number": order.order_number,
            "total_amount": str(order.total_amount),
        },
    ))
"""

import logging
from celery import shared_task
from apps.common.tasks.base import FAAZOBaseTask

logger = logging.getLogger("faazo.tasks")


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.notifications.deliver",
    max_retries=3,
    queue="notifications",
)
def deliver_notification_async(
    self,
    *,
    user_id: str,
    notification_type: str,
    idempotency_key: str,
    context: dict = None,
    channels: list = None,
    action_url: str = None,
    title: str = None,
    message: str = None,
    priority: str = None,
    metadata: dict = None,
) -> dict:
    """
    Dispatch a notification asynchronously via NotificationService.

    Idempotency: NotificationService.create() checks Notification.idempotency_key
    before creating a new record. Celery retries are safe — duplicates are
    silently de-duplicated at the database level.

    Arguments:
        user_id         – str(user.pk) — do NOT pass the User object
        notification_type – NotificationType choice value
        idempotency_key – Unique string for deduplication (required)
        context         – Template context dict (must be JSON-serializable)
        channels        – List of DeliveryChannel values (default: IN_APP)
        action_url      – Optional deep-link URL
        title           – Optional override title (NotificationService renders default)
        message         – Optional override message body
        priority        – Optional NotificationPriority value
        metadata        – Optional extra JSON metadata

    Returns:
        {"status": "ok", "notification_id": str, "task_id": str}
    """
    from django.contrib.auth import get_user_model
    from apps.notifications.services.notification_service import NotificationService

    User = get_user_model()
    context = context or {}
    metadata = metadata or {}

    logger.info(
        "[NOTIFY_TASK] Starting deliver_notification_async task_id=%s "
        "user_id=%s type=%s idempotency_key=%s",
        self.request.id, user_id, notification_type, idempotency_key,
    )

    # Resolve user by PK — never pass full user objects as task args
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        # User was deleted between task dispatch and execution.
        # This is a non-retryable condition — retrying will always fail.
        logger.warning(
            "[NOTIFY_TASK] User %s not found. Dropping notification task_id=%s type=%s",
            user_id, self.request.id, notification_type,
        )
        return {"status": "dropped", "reason": "user_not_found", "task_id": str(self.request.id)}

    try:
        from apps.notifications.models import DeliveryStatus

        notification = NotificationService.create(
            user=user,
            notification_type=notification_type,
            idempotency_key=idempotency_key,
            context=context,
            channels=channels,
            action_url=action_url,
            title=title,
            message=message,
            priority=priority,
            metadata=metadata,
            retry_pending=True,
        )

        retryable_deliveries = list(
            notification.deliveries.filter(status=DeliveryStatus.RETRYING)
        )
        if retryable_deliveries and self and hasattr(self, "request"):
            err_detail = "; ".join(
                f"{d.channel}: {d.error_message or 'transient failure'}"
                for d in retryable_deliveries
            )
            max_retries = getattr(self, "max_retries", 3)
            if self.request.retries < max_retries:
                raise ConnectionError(f"Retryable channel failures: {err_detail}")
            # Exhausted retries: promote remaining RETRYING records to FAILED so monitoring is honest
            notification.deliveries.filter(status=DeliveryStatus.RETRYING).update(
                status=DeliveryStatus.FAILED
            )

        logger.info(
            "[NOTIFY_TASK] Notification delivered task_id=%s notification_id=%s type=%s",
            self.request.id if self and hasattr(self, "request") else "sync",
            str(notification.id),
            notification_type,
        )
        return {
            "status": "ok",
            "notification_id": str(notification.id),
            "task_id": str(self.request.id) if self and hasattr(self, "request") else "sync",
        }

    except Exception as exc:
        # Retry on transient errors (network, DB lock, SMS gateway timeout).
        # NotificationService's idempotency_key check ensures a Celery retry
        # won't create a duplicate notification if the record was already committed.
        return self.safe_retry(
            exc,
            user_id=user_id,
            notification_type=notification_type,
            idempotency_key=idempotency_key,
        )


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.notifications.dispatch_push_campaign",
    queue="notifications",
    max_retries=2,
)
def dispatch_push_campaign_task(self, campaign_id: str):
    """
    Materialize eligible recipients for a locked PushCampaign, split them into
    batches, dispatch batch workers, and schedule Expo receipt confirmation.
    """
    from django.conf import settings as django_settings
    from django.utils import timezone
    from apps.notifications.campaign_models import (
        CampaignStatus,
        NotificationGlobalSetting,
        PushCampaign,
    )
    from apps.notifications.services.campaign_dispatcher import (
        materialize_campaign_recipients,
        recalculate_campaign_metrics,
    )

    campaign = PushCampaign.objects.filter(pk=campaign_id).first()
    if not campaign:
        return {"status": "missing_campaign", "campaign_id": campaign_id}

    if campaign.status == CampaignStatus.CANCELLED:
        return {"status": "cancelled", "campaign_id": campaign_id}

    if campaign.status not in (CampaignStatus.QUEUED, CampaignStatus.PROCESSING, CampaignStatus.SCHEDULED):
        return {"status": "skipped_invalid_status", "current_status": campaign.status}

    campaign.status = CampaignStatus.PROCESSING
    campaign.started_at = campaign.started_at or timezone.now()
    campaign.save(update_fields=["status", "started_at", "updated_at"])

    recipient_ids = materialize_campaign_recipients(campaign)
    if not recipient_ids:
        recalculate_campaign_metrics(campaign.id)
        return {"status": "completed_empty_audience", "campaign_id": campaign_id}

    global_settings = NotificationGlobalSetting.get_solo()
    batch_size = max(1, min(int(global_settings.default_batch_size or 100), 100))
    batches = [recipient_ids[i : i + batch_size] for i in range(0, len(recipient_ids), batch_size)]

    is_eager = bool(getattr(django_settings, "CELERY_TASK_ALWAYS_EAGER", False))
    delay_step = float(global_settings.batch_delay_seconds or 0.0)

    for idx, batch in enumerate(batches):
        if is_eager or delay_step <= 0:
            dispatch_campaign_batch_task.delay(str(campaign.id), batch)
        else:
            dispatch_campaign_batch_task.apply_async(
                args=[str(campaign.id), batch],
                countdown=int(idx * delay_step),
            )

    if not is_eager:
        poll_expo_push_receipts_task.apply_async(countdown=45)

    return {
        "status": "dispatched_batches",
        "campaign_id": str(campaign.id),
        "batches": len(batches),
        "recipients": len(recipient_ids),
    }


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.notifications.dispatch_campaign_batch",
    queue="notifications",
    max_retries=3,
)
def dispatch_campaign_batch_task(self, campaign_id: str, recipient_ids: list[str]):
    """
    Deliver a single batch of CampaignRecipient records with exponential backoff
    retries strictly for transient/retryable recipient failures.
    """
    from apps.notifications.services.campaign_dispatcher import dispatch_recipient_batch

    retry_attempt = int(getattr(self.request, "retries", 0) or 0)
    result = dispatch_recipient_batch(
        campaign_id,
        recipient_ids,
        retry_attempt=retry_attempt,
    )
    retryable_ids = result.get("retryable_recipient_ids") or []
    if retryable_ids and retry_attempt < getattr(self, "max_retries", 3):
        backoff = 30 * (2 ** retry_attempt)
        raise self.retry(
            args=[campaign_id, retryable_ids],
            countdown=backoff,
            exc=ConnectionError(f"Retrying {len(retryable_ids)} transient push recipient(s)."),
        )
    return result


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.notifications.poll_expo_push_receipts",
    queue="notifications",
    max_retries=1,
)
def poll_expo_push_receipts_task(self, ticket_ids: list[str] | None = None):
    """
    Reconcile Expo Push receipts to update SENT -> DELIVERED or FAILED and
    deactivate expired/unregistered tokens.
    """
    from apps.notifications.services.campaign_dispatcher import reconcile_expo_receipts

    return reconcile_expo_receipts(ticket_ids=ticket_ids)


@shared_task(
    bind=True,
    base=FAAZOBaseTask,
    name="faazo.notifications.process_scheduled_push_campaigns",
    queue="notifications",
    max_retries=1,
)
def process_scheduled_push_campaigns_task(self):
    """
    Periodic Celery Beat job scanning scheduled promotional campaigns whose
    scheduled_at (in Asia/Kolkata / UTC) has arrived.
    """
    from django.db import transaction
    from django.utils import timezone
    from apps.notifications.campaign_models import (
        CampaignStatus,
        NotificationGlobalSetting,
        PushCampaign,
    )
    from apps.notifications.services.campaign_dispatcher import is_within_quiet_hours

    now = timezone.now()
    global_settings = NotificationGlobalSetting.get_solo()
    if is_within_quiet_hours(global_settings, now):
        return {"status": "deferred_quiet_hours", "checked_at": now.isoformat()}

    due_ids = list(
        PushCampaign.objects.filter(
            status=CampaignStatus.SCHEDULED,
            scheduled_at__lte=now,
        )
        .order_by("scheduled_at")
        .values_list("id", flat=True)[:25]
    )

    queued_campaigns: list[str] = []
    for cid in due_ids:
        with transaction.atomic():
            locked = (
                PushCampaign.objects.select_for_update()
                .filter(pk=cid, status=CampaignStatus.SCHEDULED, scheduled_at__lte=now)
                .first()
            )
            if not locked or locked.dispatch_lock_key:
                continue
            locked.dispatch_lock_key = f"campaign-dispatch:{locked.id}"
            locked.status = CampaignStatus.QUEUED
            locked.started_at = now
            locked.save(update_fields=["dispatch_lock_key", "status", "started_at", "updated_at"])
            transaction.on_commit(lambda camp_id=str(locked.id): dispatch_push_campaign_task.delay(camp_id))
            queued_campaigns.append(str(locked.id))

    return {"status": "ok", "queued_count": len(queued_campaigns), "campaign_ids": queued_campaigns}
