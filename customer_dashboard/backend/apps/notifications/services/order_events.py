"""
FAAZO – Centralized Order Lifecycle Notification Dispatcher
Single shared entry point for all order, shipment, cancellation, and refund notification events.
Eliminates duplicate customer-phone lookups and guarantees consistent website, SMS, email, and push delivery.
"""

import logging
from typing import Any, Dict, List, Optional
from django.db import transaction

from apps.notifications.models import DeliveryChannel, NotificationPriority

logger = logging.getLogger("faazo.notifications")


def resolve_customer_phone(user, order=None) -> str:
    """
    Resolves the best deliverable phone number for a customer using order shipping info first,
    then user account phone, then clinic_phone on UserProfile.
    """
    candidates = []
    if order is not None:
        candidates.append(getattr(order, "shipping_mobile", None))
        shipping_addr = getattr(order, "shipping_address", None)
        if shipping_addr:
            candidates.append(getattr(shipping_addr, "mobile", None))

    if user is not None:
        candidates.append(getattr(user, "phone_number", None))
        profile = getattr(user, "profile", None)
        if profile:
            candidates.append(getattr(profile, "clinic_phone", None))

    for raw in candidates:
        if raw and str(raw).strip():
            return str(raw).strip()
    return ""


def resolve_customer_name(user, order=None) -> str:
    """Resolves a clean customer display name for SMS/email/push personalization."""
    candidates = []
    if order is not None:
        candidates.append(getattr(order, "shipping_full_name", None))
        shipping_addr = getattr(order, "shipping_address", None)
        if shipping_addr:
            candidates.append(getattr(shipping_addr, "full_name", None))
    if user is not None:
        candidates.extend([
            getattr(user, "full_name", None),
            getattr(user, "first_name", None),
        ])
    for val in candidates:
        if val and str(val).strip():
            return str(val).strip()
    return "Doctor"


def dispatch_notification_safe(
    *,
    user_id: str,
    notification_type: str,
    idempotency_key: str,
    context: Optional[Dict[str, Any]] = None,
    channels: Optional[List[str]] = None,
    action_url: Optional[str] = None,
    title: Optional[str] = None,
    message: Optional[str] = None,
    priority: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """
    Enqueues `deliver_notification_async` via Celery after DB commit; falls back to
    in-process NotificationService.create() if the Celery broker is unreachable so
    critical customer notifications and SMS are never silently dropped.
    """
    from apps.notifications.tasks import deliver_notification_async
    from apps.notifications.services.notification_service import NotificationService
    from django.contrib.auth import get_user_model

    payload = {
        "user_id": str(user_id),
        "notification_type": notification_type,
        "idempotency_key": idempotency_key,
        "context": context or {},
        "channels": channels,
        "action_url": action_url,
        "title": title,
        "message": message,
        "priority": priority,
        "metadata": metadata or {},
    }

    def _run():
        try:
            deliver_notification_async.apply_async(kwargs=payload, queue="notifications")
        except Exception as broker_exc:
            logger.warning(
                "[OrderEvents] Celery broker unavailable (%s); falling back to sync dispatch for %s.",
                broker_exc,
                idempotency_key,
            )
            try:
                user_model = get_user_model()
                user = user_model.objects.get(pk=user_id)
                NotificationService.create(
                    user=user,
                    notification_type=notification_type,
                    idempotency_key=idempotency_key,
                    context=payload["context"],
                    channels=channels,
                    action_url=action_url,
                    title=title,
                    message=message,
                    priority=priority,
                    metadata=payload["metadata"],
                )
            except Exception as sync_exc:
                logger.error(
                    "[OrderEvents] Fallback notification dispatch failed for %s: %s",
                    idempotency_key,
                    sync_exc,
                    exc_info=True,
                )

    connection = transaction.get_connection()
    if connection.in_atomic_block:
        transaction.on_commit(_run)
    else:
        _run()


def dispatch_order_lifecycle_notification(
    order,
    notification_type: str,
    *,
    idempotency_key: str,
    title: Optional[str] = None,
    message: Optional[str] = None,
    extra_context: Optional[Dict[str, Any]] = None,
    extra_metadata: Optional[Dict[str, Any]] = None,
    channels: Optional[List[str]] = None,
    action_url: Optional[str] = None,
    priority: str = NotificationPriority.NORMAL,
) -> None:
    """
    Centralized dispatcher for any customer order lifecycle update.
    Guarantees consistent customer phone, order_number, action_url, metadata,
    idempotency, and multi-channel dispatch (IN_APP, PUSH, EMAIL, SMS).
    """
    if not order or not getattr(order, "user_id", None):
        return

    user = getattr(order, "user", None)
    order_number = getattr(order, "order_number", None) or str(order.id)[:8]
    customer_name = resolve_customer_name(user, order=order)
    phone = resolve_customer_phone(user, order=order)

    ctx: Dict[str, Any] = {
        "order_id": str(order.id),
        "order_number": order_number,
        "customer_name": customer_name,
        "first_name": customer_name,
        "phone": phone,
        "email": getattr(user, "email", "") if user else "",
        "total_amount": str(getattr(order, "total_amount", "0.00")),
        "courier_name": getattr(order, "shipping_carrier", "") or "",
        "awb_number": getattr(order, "tracking_number", "") or "",
        "reason": getattr(order, "cancellation_reason", "") or "",
    }
    if extra_context:
        ctx.update(extra_context)

    meta: Dict[str, Any] = {
        "order_id": str(order.id),
        "order_number": order_number,
    }
    if extra_metadata:
        meta.update(extra_metadata)

    target_channels = channels or [
        DeliveryChannel.IN_APP,
        DeliveryChannel.PUSH,
        DeliveryChannel.EMAIL,
        DeliveryChannel.SMS,
    ]

    dispatch_notification_safe(
        user_id=str(order.user_id),
        notification_type=notification_type,
        idempotency_key=idempotency_key,
        context=ctx,
        channels=target_channels,
        action_url=action_url or f"/orders/{order.id}",
        title=title,
        message=message,
        priority=priority,
        metadata=meta,
    )
