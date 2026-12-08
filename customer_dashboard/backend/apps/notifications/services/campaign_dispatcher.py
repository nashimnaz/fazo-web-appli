"""
FAAZO – Promotional Push Campaign Dispatch, Batching & Receipt Reconciliation Engine.

Handles:
- Deep link validation and resolution for mobile Android & iOS routes
- Audience materialization & duplicate-send prevention via dispatch_lock_key
- Frequency caps, cooldown enforcement, and quiet hours (Asia/Kolkata)
- Batched Expo Push API & direct FCM dispatch with error classification
- Auto-deactivation of DeviceNotRegistered / NotRegistered / InvalidRegistration tokens
- Asynchronous Expo push receipt polling (distinguishing Accepted vs Confirmed Delivered)
- Open & click analytics event recording and counter synchronization
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from datetime import timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.authentication.services.audit_service import AuditService
from apps.notifications.campaign_models import (
    AttemptStatus,
    CampaignActionType,
    CampaignCategory,
    CampaignRecipient,
    CampaignStatus,
    FilterLogic,
    NotificationEvent,
    NotificationEventType,
    NotificationGlobalSetting,
    PushCampaign,
    PushDeliveryAttempt,
    RecipientStatus,
)
from apps.notifications.models import PushDeviceToken, PushProvider
from apps.notifications.services.segmentation import evaluate_audience

logger = logging.getLogger("faazo.notifications")

EXPO_PUSH_SEND_URL = "https://exp.host/--/api/v2/push/send"
EXPO_PUSH_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts"
FCM_LEGACY_SEND_URL = "https://fcm.googleapis.com/fcm/send"

INVALID_TOKEN_ERRORS = {
    "DeviceNotRegistered",
    "NotRegistered",
    "InvalidRegistration",
    "MismatchSenderId",
}
RETRYABLE_EXPO_ERRORS = {
    "MessageRateExceeded",
    "ProviderError",
}
APPROVED_CUSTOM_PREFIXES = (
    "/products",
    "/categories",
    "/special-offers",
    "/offers",
    "/combos",
    "/orders",
    "/notifications",
    "/account",
    "/settings",
    "/",
)


def resolve_campaign_action_url(action_type: str, action_target: str = "", custom_url: str = "") -> str:
    target = (action_target or "").strip().lstrip("/")
    if action_type == CampaignActionType.PRODUCT and target:
        return f"/products/{target}"
    if action_type == CampaignActionType.CATEGORY and target:
        return f"/categories/{target}"
    if action_type == CampaignActionType.OFFERS:
        return "/special-offers"
    if action_type == CampaignActionType.CUSTOM_URL:
        candidate = (custom_url or target or "/").strip()
        if not candidate.startswith("/"):
            candidate = f"/{candidate}"
        if any(candidate == p or candidate.startswith(f"{p}/") or candidate.startswith(f"{p}?") for p in APPROVED_CUSTOM_PREFIXES):
            return candidate
        return "/"
    return "/"


def is_within_quiet_hours(global_settings: NotificationGlobalSetting, now_dt=None) -> bool:
    if not global_settings.quiet_hours_enabled:
        return False
    if not global_settings.quiet_hours_start or not global_settings.quiet_hours_end:
        return False
    now_dt = now_dt or timezone.now()
    ist_time = now_dt.astimezone(ZoneInfo("Asia/Kolkata")).time()
    start = global_settings.quiet_hours_start
    end = global_settings.quiet_hours_end
    if start <= end:
        return start <= ist_time <= end
    return ist_time >= start or ist_time <= end


def _deactivate_invalid_token(
    device_token: PushDeviceToken | None,
    reason: str,
    campaign: PushCampaign | None = None,
    recipient: CampaignRecipient | None = None,
) -> None:
    if device_token is None:
        return
    now = timezone.now()
    if device_token.is_active:
        device_token.is_active = False
        device_token.invalidated_at = now
        device_token.invalidated_reason = reason[:120]
        device_token.last_error = reason
        device_token.save(
            update_fields=[
                "is_active",
                "invalidated_at",
                "invalidated_reason",
                "last_error",
                "updated_at",
            ]
        )
    NotificationEvent.objects.create(
        event_type=NotificationEventType.TOKEN_INVALIDATED,
        campaign=campaign,
        recipient=recipient,
        user=device_token.user,
        device_token=device_token,
        platform=device_token.platform,
        metadata={"reason": reason},
        occurred_at=now,
    )


def recalculate_campaign_metrics(campaign_id) -> PushCampaign | None:
    campaign = PushCampaign.objects.filter(pk=campaign_id).first()
    if not campaign:
        return None

    agg = CampaignRecipient.objects.filter(campaign=campaign).aggregate(
        queued=Count("id", filter=Q(status__in=[RecipientStatus.PENDING, RecipientStatus.QUEUED])),
        sent=Count("id", filter=Q(status=RecipientStatus.SENT)),
        delivered=Count("id", filter=Q(status=RecipientStatus.DELIVERED)),
        failed=Count("id", filter=Q(status=RecipientStatus.FAILED)),
        invalid=Count("id", filter=Q(error_code__in=list(INVALID_TOKEN_ERRORS))),
        skipped_cap=Count(
            "id",
            filter=Q(
                status=RecipientStatus.SKIPPED,
                error_code__in=["FREQUENCY_CAP_EXCEEDED", "COOLDOWN_ACTIVE", "QUIET_HOURS"],
            ),
        ),
        opened=Count("id", filter=Q(opened_at__isnull=False)),
        clicked=Count("id", filter=Q(clicked_at__isnull=False)),
    )

    queued = agg["queued"] or 0
    sent = agg["sent"] or 0
    delivered = agg["delivered"] or 0
    failed = agg["failed"] or 0

    campaign.queued_count = queued
    campaign.submitted_count = sent + delivered
    campaign.confirmed_delivered_count = delivered
    campaign.failed_count = failed
    campaign.invalid_tokens_count = agg["invalid"] or 0
    campaign.skipped_frequency_cap_count = agg["skipped_cap"] or 0
    campaign.opened_count = agg["opened"] or 0
    campaign.clicked_count = agg["clicked"] or 0

    update_fields = [
        "queued_count",
        "submitted_count",
        "confirmed_delivered_count",
        "failed_count",
        "invalid_tokens_count",
        "skipped_frequency_cap_count",
        "opened_count",
        "clicked_count",
        "updated_at",
    ]

    if campaign.status in (CampaignStatus.QUEUED, CampaignStatus.PROCESSING) and queued == 0:
        if (sent + delivered) > 0 and failed > 0:
            campaign.status = CampaignStatus.PARTIALLY_COMPLETED
        elif (sent + delivered) > 0 or (agg["skipped_cap"] or 0) > 0 or campaign.targeted_devices_count == 0:
            campaign.status = CampaignStatus.COMPLETED
        else:
            campaign.status = CampaignStatus.FAILED
        campaign.completed_at = campaign.completed_at or timezone.now()
        update_fields.extend(["status", "completed_at"])

    campaign.save(update_fields=update_fields)
    return campaign


def _user_exceeds_frequency_cap(
    user_id,
    campaign: PushCampaign,
    global_settings: NotificationGlobalSetting,
    now,
) -> str | None:
    if not campaign.respect_frequency_cap:
        return None

    # Only count prior actual promotional sends (SENT or DELIVERED), excluding current campaign
    prior_qs = CampaignRecipient.objects.filter(
        user_id=user_id,
        status__in=[RecipientStatus.SENT, RecipientStatus.DELIVERED],
    ).exclude(campaign=campaign)

    if global_settings.cooldown_hours_between_campaigns > 0:
        cooldown_cutoff = now - timedelta(hours=global_settings.cooldown_hours_between_campaigns)
        if prior_qs.filter(sent_at__gte=cooldown_cutoff).exists():
            return "COOLDOWN_ACTIVE"

    if global_settings.max_promotional_per_day_per_user > 0:
        day_cutoff = now - timedelta(hours=24)
        daily_users = prior_qs.filter(sent_at__gte=day_cutoff).values("campaign_id").distinct().count()
        if daily_users >= global_settings.max_promotional_per_day_per_user:
            return "FREQUENCY_CAP_EXCEEDED"

    if global_settings.max_promotional_per_week_per_user > 0:
        week_cutoff = now - timedelta(days=7)
        weekly_users = prior_qs.filter(sent_at__gte=week_cutoff).values("campaign_id").distinct().count()
        if weekly_users >= global_settings.max_promotional_per_week_per_user:
            return "FREQUENCY_CAP_EXCEEDED"

    return None


def queue_campaign_for_dispatch(
    campaign: PushCampaign,
    *,
    actor=None,
    force_immediate: bool = False,
) -> tuple[PushCampaign, bool]:
    """
    Atomically lock and queue a campaign for async Celery delivery (or mark SCHEDULED).
    Returns (campaign, queued_now). Prevents duplicate dispatches cleanly.
    """
    with transaction.atomic():
        locked = PushCampaign.objects.select_for_update().get(pk=campaign.pk)

        if locked.dispatch_lock_key and locked.status in (
            CampaignStatus.QUEUED,
            CampaignStatus.PROCESSING,
            CampaignStatus.COMPLETED,
            CampaignStatus.PARTIALLY_COMPLETED,
        ):
            return locked, False

        resolved_url = resolve_campaign_action_url(
            locked.action_type,
            locked.action_target,
            locked.action_url,
        )
        locked.action_url = resolved_url

        # Freeze audience snapshot on approval/send/schedule
        estimate = evaluate_audience(
            segment=locked.segment,
            inline_filter_logic=locked.inline_filter_logic or FilterLogic.AND,
            inline_filter_rules=locked.inline_filter_rules,
            target_platform=locked.target_platform,
            category=locked.category,
            sample_limit=5,
        )
        locked.audience_snapshot = estimate.to_snapshot()
        locked.eligible_customers_count = estimate.eligible_customers_count
        locked.targeted_devices_count = estimate.eligible_devices_count
        locked.approved_at = locked.approved_at or timezone.now()
        if actor and getattr(actor, "is_authenticated", False):
            locked.approved_by = actor

        now = timezone.now()
        if not force_immediate and locked.schedule_mode == "SCHEDULED" and locked.scheduled_at and locked.scheduled_at > now:
            locked.status = CampaignStatus.SCHEDULED
            locked.save()
            if actor:
                AuditService.log_event(
                    action="PUSH_CAMPAIGN_SCHEDULED",
                    user=actor,
                    details={
                        "campaign_id": str(locked.id),
                        "name": locked.name,
                        "scheduled_at": locked.scheduled_at.isoformat(),
                        "eligible_customers": locked.eligible_customers_count,
                        "targeted_devices": locked.targeted_devices_count,
                    },
                )
            return locked, False

        locked.dispatch_lock_key = f"campaign-dispatch:{locked.id}"
        locked.status = CampaignStatus.QUEUED
        locked.started_at = now
        locked.last_error = ""
        locked.save()

    if actor:
        AuditService.log_event(
            action="PUSH_CAMPAIGN_DISPATCH_QUEUED",
            user=actor,
            details={
                "campaign_id": str(locked.id),
                "name": locked.name,
                "eligible_customers": locked.eligible_customers_count,
                "targeted_devices": locked.targeted_devices_count,
            },
        )

    from apps.notifications.tasks import dispatch_push_campaign_task

    dispatch_push_campaign_task.delay(str(locked.id))
    locked.refresh_from_db()
    return locked, True


def materialize_campaign_recipients(campaign: PushCampaign) -> list[str]:
    """
    Materialize deduplicated CampaignRecipient rows from the frozen audience snapshot
    (or live evaluation if snapshot is empty), applying frequency caps.
    """
    now = timezone.now()
    global_settings = NotificationGlobalSetting.get_solo()

    snapshot = campaign.audience_snapshot or {}
    device_token_ids = snapshot.get("device_token_ids") or []
    if not device_token_ids:
        estimate = evaluate_audience(
            segment=campaign.segment,
            inline_filter_logic=campaign.inline_filter_logic,
            inline_filter_rules=campaign.inline_filter_rules,
            target_platform=campaign.target_platform,
            category=campaign.category,
        )
        device_token_ids = estimate.device_token_ids
        campaign.audience_snapshot = estimate.to_snapshot()
        campaign.eligible_customers_count = estimate.eligible_customers_count
        campaign.targeted_devices_count = estimate.eligible_devices_count
        campaign.save(
            update_fields=[
                "audience_snapshot",
                "eligible_customers_count",
                "targeted_devices_count",
                "updated_at",
            ]
        )

    tokens_qs = (
        PushDeviceToken.objects.select_related("user")
        .filter(id__in=device_token_ids, is_active=True)
        .exclude(token="")
    )

    cap_cache: dict[str, str | None] = {}
    recipient_ids_to_send: list[str] = []

    for tok in tokens_qs:
        uid = str(tok.user_id)
        if uid not in cap_cache:
            cap_cache[uid] = _user_exceeds_frequency_cap(tok.user_id, campaign, global_settings, now)
        skip_reason = cap_cache[uid]

        recip_status = RecipientStatus.SKIPPED if skip_reason else RecipientStatus.QUEUED
        try:
            recip, created = CampaignRecipient.objects.get_or_create(
                campaign=campaign,
                token_snapshot=tok.token,
                defaults={
                    "user": tok.user,
                    "device_token": tok,
                    "platform": tok.platform,
                    "provider": tok.provider,
                    "status": recip_status,
                    "error_code": skip_reason or "",
                    "error_message": (
                        "Skipped due to promotional frequency cap / cooldown policy."
                        if skip_reason
                        else ""
                    ),
                },
            )
            if created and recip_status == RecipientStatus.QUEUED:
                recipient_ids_to_send.append(str(recip.id))
            elif not created and recip.status in (RecipientStatus.PENDING, RecipientStatus.QUEUED):
                recipient_ids_to_send.append(str(recip.id))
        except IntegrityError:
            # UniqueConstraint prevented duplicate delivery to same device_token/token_snapshot
            continue

    if recipient_ids_to_send:
        NotificationEvent.objects.bulk_create(
            [
                NotificationEvent(
                    event_type=NotificationEventType.QUEUED,
                    campaign=campaign,
                    recipient_id=rid,
                    occurred_at=now,
                )
                for rid in recipient_ids_to_send
            ]
        )

    recalculate_campaign_metrics(campaign.id)
    return recipient_ids_to_send


def dispatch_recipient_batch(
    campaign_id: str,
    recipient_ids: list[str],
    *,
    retry_attempt: int = 0,
) -> dict[str, Any]:
    """
    Dispatch a single batch of queued CampaignRecipient rows through Expo Push API
    and/or direct FCM, recording PushDeliveryAttempt + NotificationEvent rows.
    Returns summary dict including `retryable_recipient_ids` if transient errors hit.
    """
    campaign = PushCampaign.objects.filter(pk=campaign_id).first()
    if not campaign:
        return {"status": "missing_campaign", "retryable_recipient_ids": []}
    if campaign.status == CampaignStatus.CANCELLED:
        CampaignRecipient.objects.filter(
            id__in=recipient_ids, status__in=[RecipientStatus.PENDING, RecipientStatus.QUEUED]
        ).update(status=RecipientStatus.SKIPPED, error_code="CAMPAIGN_CANCELLED", updated_at=timezone.now())
        return {"status": "cancelled", "retryable_recipient_ids": []}

    global_settings = NotificationGlobalSetting.get_solo()
    channel_id = global_settings.default_android_channel_id or "promotions"

    recipients = list(
        CampaignRecipient.objects.select_related("device_token", "user")
        .filter(
            campaign=campaign,
            id__in=recipient_ids,
            status__in=[RecipientStatus.PENDING, RecipientStatus.QUEUED],
        )
    )
    if not recipients:
        recalculate_campaign_metrics(campaign.id)
        return {"status": "empty_batch", "retryable_recipient_ids": []}

    expo_recipients: list[CampaignRecipient] = []
    fcm_recipients: list[CampaignRecipient] = []
    for r in recipients:
        if r.provider == PushProvider.EXPO or r.token_snapshot.startswith(("ExponentPushToken", "ExpoPushToken")):
            expo_recipients.append(r)
        else:
            fcm_recipients.append(r)

    action_url = campaign.action_url or resolve_campaign_action_url(
        campaign.action_type,
        campaign.action_target,
        campaign.action_url,
    )
    now = timezone.now()
    retryable_ids: list[str] = []
    expo_ticket_ids: list[str] = []

    # ── 1. Expo Push Service Batch Dispatch (supports Android + iOS APNs) ───
    if expo_recipients:
        messages = []
        for r in expo_recipients:
            payload_data = {
                "type": "PROMOTIONAL_CAMPAIGN",
                "campaign_id": str(campaign.id),
                "recipient_id": str(r.id),
                "category": campaign.category,
                "action_type": campaign.action_type,
                "action_target": campaign.action_target,
                "action_url": action_url,
                **(campaign.extra_data or {}),
            }
            if campaign.image_url:
                payload_data["image_url"] = campaign.image_url

            msg: dict[str, Any] = {
                "to": r.token_snapshot,
                "title": campaign.title,
                "body": campaign.body,
                "sound": "default",
                "priority": "high",
                "channelId": channel_id,
                "data": payload_data,
            }
            if campaign.image_url:
                # iOS Notification Service Extension / APNs mutable-content + Android richContent image
                msg["mutableContent"] = True
                msg["richContent"] = {"image": campaign.image_url}
            messages.append(msg)

        headers = {
            "Accept": "application/json",
            "Accept-encoding": "gzip, deflate",
            "Content-Type": "application/json",
        }
        expo_token = getattr(settings, "EXPO_ACCESS_TOKEN", "")
        if expo_token:
            headers["Authorization"] = f"Bearer {expo_token}"

        req = urllib.request.Request(
            EXPO_PUSH_SEND_URL,
            data=json.dumps(messages).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                parsed = json.loads(resp.read().decode("utf-8", errors="replace"))
                tickets = parsed.get("data") or []
                for idx, recip in enumerate(expo_recipients):
                    ticket = tickets[idx] if idx < len(tickets) else {}
                    recip.attempt_count += 1
                    attempt_num = recip.attempt_count

                    if ticket.get("status") == "ok":
                        ticket_id = str(ticket.get("id") or "")
                        recip.status = RecipientStatus.SENT
                        recip.provider_message_id = ticket_id
                        recip.sent_at = now
                        recip.error_code = ""
                        recip.error_message = ""
                        recip.save(
                            update_fields=[
                                "attempt_count",
                                "status",
                                "provider_message_id",
                                "sent_at",
                                "error_code",
                                "error_message",
                                "updated_at",
                            ]
                        )
                        if ticket_id:
                            expo_ticket_ids.append(ticket_id)
                        PushDeliveryAttempt.objects.create(
                            campaign=campaign,
                            recipient=recip,
                            device_token=recip.device_token,
                            attempt_number=attempt_num,
                            provider=PushProvider.EXPO,
                            status=AttemptStatus.ACCEPTED,
                            provider_message_id=ticket_id,
                            response_payload=ticket,
                        )
                        NotificationEvent.objects.create(
                            event_type=NotificationEventType.ACCEPTED,
                            campaign=campaign,
                            recipient=recip,
                            user=recip.user,
                            device_token=recip.device_token,
                            platform=recip.platform,
                            metadata={"ticket_id": ticket_id},
                            occurred_at=now,
                        )
                    else:
                        err_code = str((ticket.get("details") or {}).get("error") or "EXPO_TICKET_ERROR")
                        err_msg = str(ticket.get("message") or err_code)
                        is_invalid = err_code in INVALID_TOKEN_ERRORS
                        is_retryable = (not is_invalid) and (err_code in RETRYABLE_EXPO_ERRORS)

                        if is_invalid:
                            _deactivate_invalid_token(recip.device_token, err_code, campaign, recip)

                        if is_retryable and retry_attempt < 3:
                            retryable_ids.append(str(recip.id))
                            recip.error_code = err_code
                            recip.error_message = err_msg
                            recip.save(update_fields=["attempt_count", "error_code", "error_message", "updated_at"])
                            att_status = AttemptStatus.RETRYING
                        else:
                            recip.status = RecipientStatus.FAILED
                            recip.error_code = err_code
                            recip.error_message = err_msg
                            recip.save(
                                update_fields=[
                                    "attempt_count",
                                    "status",
                                    "error_code",
                                    "error_message",
                                    "updated_at",
                                ]
                            )
                            att_status = AttemptStatus.INVALID_TOKEN if is_invalid else AttemptStatus.FAILED
                            NotificationEvent.objects.create(
                                event_type=NotificationEventType.FAILED,
                                campaign=campaign,
                                recipient=recip,
                                user=recip.user,
                                device_token=recip.device_token,
                                platform=recip.platform,
                                metadata={"error_code": err_code, "error_message": err_msg},
                                occurred_at=now,
                            )

                        PushDeliveryAttempt.objects.create(
                            campaign=campaign,
                            recipient=recip,
                            device_token=recip.device_token,
                            attempt_number=attempt_num,
                            provider=PushProvider.EXPO,
                            status=att_status,
                            error_code=err_code,
                            error_message=err_msg,
                            is_retryable=is_retryable,
                            response_payload=ticket,
                        )
        except Exception as exc:
            err_msg = str(exc)
            logger.error("[CampaignDispatch] Expo batch request error campaign=%s: %s", campaign.id, err_msg)
            for recip in expo_recipients:
                recip.attempt_count += 1
                if retry_attempt < 3:
                    retryable_ids.append(str(recip.id))
                    recip.error_code = "NETWORK_TRANSIENT_ERROR"
                    recip.error_message = err_msg
                    recip.save(update_fields=["attempt_count", "error_code", "error_message", "updated_at"])
                    att_status = AttemptStatus.RETRYING
                else:
                    recip.status = RecipientStatus.FAILED
                    recip.error_code = "NETWORK_TRANSIENT_EXHAUSTED"
                    recip.error_message = err_msg
                    recip.save(update_fields=["attempt_count", "status", "error_code", "error_message", "updated_at"])
                    att_status = AttemptStatus.FAILED
                    NotificationEvent.objects.create(
                        event_type=NotificationEventType.FAILED,
                        campaign=campaign,
                        recipient=recip,
                        user=recip.user,
                        device_token=recip.device_token,
                        platform=recip.platform,
                        metadata={"error_code": recip.error_code, "error_message": err_msg},
                        occurred_at=now,
                    )
                PushDeliveryAttempt.objects.create(
                    campaign=campaign,
                    recipient=recip,
                    device_token=recip.device_token,
                    attempt_number=recip.attempt_count,
                    provider=PushProvider.EXPO,
                    status=att_status,
                    error_code="NETWORK_ERROR",
                    error_message=err_msg,
                    is_retryable=retry_attempt < 3,
                )

    # ── 2. Direct FCM Token Dispatch (if any direct FCM tokens registered) ───
    if fcm_recipients:
        fcm_key = getattr(settings, "FCM_SERVER_KEY", "")
        for recip in fcm_recipients:
            recip.attempt_count += 1
            if not fcm_key:
                recip.status = RecipientStatus.FAILED
                recip.error_code = "FCM_SERVER_KEY_MISSING"
                recip.error_message = "Direct FCM/APNs dispatch requires Expo Push token or FCM_SERVER_KEY."
                recip.save(update_fields=["attempt_count", "status", "error_code", "error_message", "updated_at"])
                PushDeliveryAttempt.objects.create(
                    campaign=campaign,
                    recipient=recip,
                    device_token=recip.device_token,
                    attempt_number=recip.attempt_count,
                    provider=recip.provider,
                    status=AttemptStatus.FAILED,
                    error_code="FCM_SERVER_KEY_MISSING",
                    error_message=recip.error_message,
                    is_retryable=False,
                )
                NotificationEvent.objects.create(
                    event_type=NotificationEventType.FAILED,
                    campaign=campaign,
                    recipient=recip,
                    user=recip.user,
                    device_token=recip.device_token,
                    platform=recip.platform,
                    metadata={"error_code": "FCM_SERVER_KEY_MISSING"},
                    occurred_at=now,
                )
                continue

            fcm_payload = {
                "to": recip.token_snapshot,
                "priority": "high",
                "notification": {
                    "title": campaign.title,
                    "body": campaign.body,
                    "sound": "default",
                    **({"image": campaign.image_url} if campaign.image_url else {}),
                },
                "data": {
                    "type": "PROMOTIONAL_CAMPAIGN",
                    "campaign_id": str(campaign.id),
                    "recipient_id": str(recip.id),
                    "category": campaign.category,
                    "action_type": campaign.action_type,
                    "action_target": campaign.action_target,
                    "action_url": action_url,
                },
            }
            req = urllib.request.Request(
                FCM_LEGACY_SEND_URL,
                data=json.dumps(fcm_payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"key={fcm_key}",
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    res_json = json.loads(resp.read().decode("utf-8", errors="replace"))
                    first_res = (res_json.get("results") or [{}])[0]
                    if res_json.get("success", 0) > 0:
                        msg_id = str(first_res.get("message_id") or "")
                        recip.status = RecipientStatus.SENT
                        recip.provider_message_id = msg_id
                        recip.sent_at = now
                        recip.error_code = ""
                        recip.error_message = ""
                        recip.save(
                            update_fields=[
                                "attempt_count",
                                "status",
                                "provider_message_id",
                                "sent_at",
                                "error_code",
                                "error_message",
                                "updated_at",
                            ]
                        )
                        PushDeliveryAttempt.objects.create(
                            campaign=campaign,
                            recipient=recip,
                            device_token=recip.device_token,
                            attempt_number=recip.attempt_count,
                            provider=PushProvider.FCM,
                            status=AttemptStatus.ACCEPTED,
                            provider_message_id=msg_id,
                            response_payload=res_json,
                        )
                        NotificationEvent.objects.create(
                            event_type=NotificationEventType.ACCEPTED,
                            campaign=campaign,
                            recipient=recip,
                            user=recip.user,
                            device_token=recip.device_token,
                            platform=recip.platform,
                            metadata={"message_id": msg_id},
                            occurred_at=now,
                        )
                    else:
                        err_code = str(first_res.get("error") or "FCM_ERROR")
                        is_invalid = err_code in INVALID_TOKEN_ERRORS
                        is_retryable = err_code in ("Unavailable", "InternalServerError", "DeviceMessageRateExceeded")
                        if is_invalid:
                            _deactivate_invalid_token(recip.device_token, err_code, campaign, recip)
                        if is_retryable and retry_attempt < 3:
                            retryable_ids.append(str(recip.id))
                            recip.error_code = err_code
                            recip.error_message = err_code
                            recip.save(update_fields=["attempt_count", "error_code", "error_message", "updated_at"])
                            att_status = AttemptStatus.RETRYING
                        else:
                            recip.status = RecipientStatus.FAILED
                            recip.error_code = err_code
                            recip.error_message = err_code
                            recip.save(update_fields=["attempt_count", "status", "error_code", "error_message", "updated_at"])
                            att_status = AttemptStatus.INVALID_TOKEN if is_invalid else AttemptStatus.FAILED
                            NotificationEvent.objects.create(
                                event_type=NotificationEventType.FAILED,
                                campaign=campaign,
                                recipient=recip,
                                user=recip.user,
                                device_token=recip.device_token,
                                platform=recip.platform,
                                metadata={"error_code": err_code},
                                occurred_at=now,
                            )
                        PushDeliveryAttempt.objects.create(
                            campaign=campaign,
                            recipient=recip,
                            device_token=recip.device_token,
                            attempt_number=recip.attempt_count,
                            provider=PushProvider.FCM,
                            status=att_status,
                            error_code=err_code,
                            error_message=err_code,
                            is_retryable=is_retryable,
                            response_payload=res_json,
                        )
            except Exception as exc:
                err_msg = str(exc)
                if retry_attempt < 3:
                    retryable_ids.append(str(recip.id))
                    recip.error_code = "FCM_TRANSIENT_ERROR"
                    recip.error_message = err_msg
                    recip.save(update_fields=["attempt_count", "error_code", "error_message", "updated_at"])
                    att_status = AttemptStatus.RETRYING
                else:
                    recip.status = RecipientStatus.FAILED
                    recip.error_code = "FCM_TRANSIENT_EXHAUSTED"
                    recip.error_message = err_msg
                    recip.save(update_fields=["attempt_count", "status", "error_code", "error_message", "updated_at"])
                    att_status = AttemptStatus.FAILED
                PushDeliveryAttempt.objects.create(
                    campaign=campaign,
                    recipient=recip,
                    device_token=recip.device_token,
                    attempt_number=recip.attempt_count,
                    provider=PushProvider.FCM,
                    status=att_status,
                    error_code="FCM_NETWORK_ERROR",
                    error_message=err_msg,
                    is_retryable=retry_attempt < 3,
                )

    recalculate_campaign_metrics(campaign.id)
    return {
        "status": "ok",
        "retryable_recipient_ids": retryable_ids,
        "expo_ticket_ids": expo_ticket_ids,
    }


def reconcile_expo_receipts(ticket_ids: list[str] | None = None, limit: int = 300) -> dict[str, int]:
    """
    Poll Expo Push Receipts API (`getReceipts`) to confirm whether previously accepted
    push tickets were actually delivered to APNs/FCM or failed (e.g. DeviceNotRegistered).
    """
    now = timezone.now()
    qs = CampaignRecipient.objects.select_related("campaign", "device_token", "user").filter(
        status=RecipientStatus.SENT,
        provider=PushProvider.EXPO,
    ).exclude(provider_message_id="")

    if ticket_ids:
        qs = qs.filter(provider_message_id__in=ticket_ids)
    else:
        qs = qs.filter(sent_at__gte=now - timedelta(hours=24))

    recipients = list(qs.order_by("sent_at")[:limit])
    if not recipients:
        return {"checked": 0, "confirmed_delivered": 0, "failed": 0, "invalidated": 0}

    id_to_recip = {r.provider_message_id: r for r in recipients if r.provider_message_id}
    ids_list = list(id_to_recip.keys())

    headers = {
        "Accept": "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
    }
    expo_token = getattr(settings, "EXPO_ACCESS_TOKEN", "")
    if expo_token:
        headers["Authorization"] = f"Bearer {expo_token}"

    req = urllib.request.Request(
        EXPO_PUSH_RECEIPTS_URL,
        data=json.dumps({"ids": ids_list}).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    confirmed = 0
    failed = 0
    invalidated = 0
    touched_campaign_ids: set[str] = set()

    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            parsed = json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        logger.error("[ReceiptPoll] Expo getReceipts failed: %s", exc)
        return {"checked": 0, "confirmed_delivered": 0, "failed": 0, "invalidated": 0}

    receipts_map = parsed.get("data") or {}
    for ticket_id, receipt in receipts_map.items():
        recip = id_to_recip.get(ticket_id)
        if not recip:
            continue

        touched_campaign_ids.add(str(recip.campaign_id))
        recip.receipt_checked_at = now
        r_status = str(receipt.get("status") or "")
        recip.receipt_status = r_status[:32]

        if recip.device_token:
            PushDeviceToken.objects.filter(pk=recip.device_token_id).update(last_receipt_at=now)

        if r_status == "ok":
            recip.status = RecipientStatus.DELIVERED
            recip.delivered_at = recip.delivered_at or now
            recip.save(
                update_fields=[
                    "receipt_checked_at",
                    "receipt_status",
                    "status",
                    "delivered_at",
                    "updated_at",
                ]
            )
            PushDeliveryAttempt.objects.create(
                campaign=recip.campaign,
                recipient=recip,
                device_token=recip.device_token,
                attempt_number=recip.attempt_count,
                provider=PushProvider.EXPO,
                status=AttemptStatus.DELIVERED,
                provider_message_id=ticket_id,
                response_payload=receipt,
            )
            NotificationEvent.objects.create(
                event_type=NotificationEventType.DELIVERED,
                campaign=recip.campaign,
                recipient=recip,
                user=recip.user,
                device_token=recip.device_token,
                platform=recip.platform,
                metadata={"ticket_id": ticket_id},
                occurred_at=now,
            )
            confirmed += 1
        elif r_status == "error":
            err_code = str((receipt.get("details") or {}).get("error") or "RECEIPT_ERROR")
            err_msg = str(receipt.get("message") or err_code)
            recip.status = RecipientStatus.FAILED
            recip.error_code = err_code
            recip.error_message = err_msg
            recip.save(
                update_fields=[
                    "receipt_checked_at",
                    "receipt_status",
                    "status",
                    "error_code",
                    "error_message",
                    "updated_at",
                ]
            )
            is_invalid = err_code in INVALID_TOKEN_ERRORS
            if is_invalid:
                _deactivate_invalid_token(recip.device_token, err_code, recip.campaign, recip)
                invalidated += 1
            PushDeliveryAttempt.objects.create(
                campaign=recip.campaign,
                recipient=recip,
                device_token=recip.device_token,
                attempt_number=recip.attempt_count,
                provider=PushProvider.EXPO,
                status=AttemptStatus.INVALID_TOKEN if is_invalid else AttemptStatus.FAILED,
                provider_message_id=ticket_id,
                error_code=err_code,
                error_message=err_msg,
                response_payload=receipt,
            )
            NotificationEvent.objects.create(
                event_type=NotificationEventType.FAILED,
                campaign=recip.campaign,
                recipient=recip,
                user=recip.user,
                device_token=recip.device_token,
                platform=recip.platform,
                metadata={"ticket_id": ticket_id, "error_code": err_code, "error_message": err_msg},
                occurred_at=now,
            )
            failed += 1

    for cid in touched_campaign_ids:
        recalculate_campaign_metrics(cid)

    return {
        "checked": len(recipients),
        "confirmed_delivered": confirmed,
        "failed": failed,
        "invalidated": invalidated,
    }


def record_push_engagement_event(
    *,
    user,
    event_type: str,
    campaign_id: str | None = None,
    recipient_id: str | None = None,
    notification_id: str | None = None,
    platform: str = "",
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Record an OPENED or CLICKED engagement event from mobile Android/iOS client.
    Idempotent on CampaignRecipient.opened_at / clicked_at counters.
    """
    normalized = str(event_type or "").strip().upper()
    if normalized not in (NotificationEventType.OPENED, NotificationEventType.CLICKED):
        normalized = NotificationEventType.OPENED

    now = timezone.now()
    recip: CampaignRecipient | None = None

    if recipient_id:
        recip = CampaignRecipient.objects.filter(pk=recipient_id, user=user).first()
    elif campaign_id:
        recip = CampaignRecipient.objects.filter(campaign_id=campaign_id, user=user).order_by("-sent_at").first()

    campaign = recip.campaign if recip else (PushCampaign.objects.filter(pk=campaign_id).first() if campaign_id else None)

    event = NotificationEvent.objects.create(
        event_type=normalized,
        campaign=campaign,
        recipient=recip,
        notification_id=notification_id or None,
        user=user,
        device_token=recip.device_token if recip else None,
        platform=platform or (recip.platform if recip else ""),
        metadata=metadata or {},
        occurred_at=now,
    )

    if recip:
        update_fields: list[str] = []
        if not recip.opened_at:
            recip.opened_at = now
            update_fields.append("opened_at")
        if normalized == NotificationEventType.CLICKED and not recip.clicked_at:
            recip.clicked_at = now
            update_fields.append("clicked_at")
        # If recipient was still marked SENT and user opened/clicked it on device, confirm DELIVERED too
        if recip.status == RecipientStatus.SENT:
            recip.status = RecipientStatus.DELIVERED
            recip.delivered_at = recip.delivered_at or now
            update_fields.extend(["status", "delivered_at"])
        if update_fields:
            recip.save(update_fields=update_fields + ["updated_at"])

    if campaign:
        recalculate_campaign_metrics(campaign.id)

    return {"event_id": str(event.id), "event_type": normalized}
