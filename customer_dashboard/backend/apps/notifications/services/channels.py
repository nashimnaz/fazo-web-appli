"""
FAAZO – Notification Channel Abstraction Layer
Implements channel delivery handlers for IN_APP, SMS (via Sangamam), and extension hooks for EMAIL, PUSH, WHATSAPP.
"""

import json
import logging
import urllib.error
import urllib.request
from typing import Dict, Any, Optional, Set
from django.conf import settings
from django.utils import timezone

from apps.notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    NotificationType,
    PushDeviceToken,
    PushProvider,
)

logger = logging.getLogger("faazo.notifications")


class BaseNotificationChannel:
    channel_name: str = ""

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        raise NotImplementedError


class InAppChannel(BaseNotificationChannel):
    """Channel handler for In-App notifications stored in database."""
    channel_name = DeliveryChannel.IN_APP

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        delivery, _ = NotificationDelivery.objects.get_or_create(
            notification=notification,
            channel=DeliveryChannel.IN_APP,
            defaults={
                "status": DeliveryStatus.DELIVERED,
                "sent_at": timezone.now(),
                "attempt_count": 1,
                "provider_response": {"delivered": True, "type": "in_app_database"},
            },
        )
        return delivery


def resolve_notification_phone(user, context: Dict[str, Any], notification: Optional[Notification] = None) -> str:
    """Resolve customer phone without assuming non-existent UserProfile.phone_number."""
    phone = (
        context.get("phone")
        or context.get("mobile")
        or getattr(user, "phone_number", None)
    )
    if phone and str(phone).strip():
        return str(phone).strip()

    order_id = context.get("order_id") or ((getattr(notification, "metadata", None) or {}).get("order_id"))
    if order_id:
        try:
            from apps.orders.models import Order
            order = Order.objects.select_related("shipping_address").filter(pk=order_id).first()
            if order:
                order_phone = (
                    getattr(order, "shipping_mobile", None)
                    or getattr(getattr(order, "shipping_address", None), "mobile", None)
                )
                if order_phone and str(order_phone).strip():
                    return str(order_phone).strip()
        except Exception:
            pass

    profile = getattr(user, "profile", None)
    if profile:
        clinic_phone = getattr(profile, "clinic_phone", None)
        if clinic_phone and str(clinic_phone).strip():
            return str(clinic_phone).strip()
    return ""


def _mask_phone(phone: str) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    if len(digits) <= 4:
        return "***"
    return f"***{digits[-4:]}"


class SMSChannel(BaseNotificationChannel):
    """
    Channel handler for Transactional SMS using SangamamSMSProvider.
    Enforces approved DLT templates, distinguishes submitted/accepted vs delivered,
    tracks attempt counts accurately, and supports dynamic activation of additional DLT templates.
    """
    channel_name = DeliveryChannel.SMS

    # Base SMS types with approved Sangamam DLT templates in .env/settings
    BASE_ALLOWED_SMS_TYPES: Set[str] = {
        NotificationType.ORDER_CONFIRMED,
        NotificationType.ORDER_PLACED,
        NotificationType.ORDER_SHIPPED,
        NotificationType.REFUND_INITIATED,
        NotificationType.REFUND_COMPLETED,
        NotificationType.RETURN_REQUESTED,
    }

    # Optional DLT-gated order lifecycle types (enabled when env template ID is configured)
    OPTIONAL_DLT_TYPE_TO_KEY = {
        NotificationType.ORDER_PACKED: "ORDER_PACKED",
        NotificationType.OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
        NotificationType.ORDER_DELIVERED: "ORDER_DELIVERED",
        NotificationType.ORDER_CANCELLED: "ORDER_CANCELLED",
    }

    @classmethod
    def get_allowed_sms_types(cls) -> Set[str]:
        from apps.authentication.providers.sms_provider import SangamamDLTRegistry
        allowed = set(cls.BASE_ALLOWED_SMS_TYPES)
        for notif_type, dlt_key in cls.OPTIONAL_DLT_TYPE_TO_KEY.items():
            spec = SangamamDLTRegistry.get_template(dlt_key)
            if spec and spec.template_id:
                allowed.add(notif_type)
        return allowed

    # Keep class attribute reference intact for callers inspecting SMSChannel.ALLOWED_SMS_TYPES
    ALLOWED_SMS_TYPES = BASE_ALLOWED_SMS_TYPES | set(OPTIONAL_DLT_TYPE_TO_KEY.keys())

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        delivery, created = NotificationDelivery.objects.get_or_create(
            notification=notification,
            channel=DeliveryChannel.SMS,
            defaults={"status": DeliveryStatus.PROCESSING, "attempt_count": 0},
        )
        delivery.attempt_count = (delivery.attempt_count or 0) + 1
        if not created and delivery.status in (DeliveryStatus.SENT, DeliveryStatus.DELIVERED):
            return delivery

        user = notification.user
        phone = resolve_notification_phone(user, context, notification=notification)

        if not phone:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = "User has no registered phone number for SMS delivery."
            delivery.provider_response = {"retryable": False, "reason": "missing_phone"}
            delivery.save(update_fields=["status", "attempt_count", "provider_response", "error_message", "updated_at"])
            return delivery

        allowed_types = self.get_allowed_sms_types()
        if notification.notification_type not in allowed_types:
            logger.info(
                "[SMSChannel] Skipping SMS for notification_type=%s (DLT template ID not configured).",
                notification.notification_type,
            )
            delivery.status = DeliveryStatus.QUEUED
            delivery.error_message = (
                f"DLT template ID not configured for {notification.notification_type}."
            )
            delivery.provider_response = {
                "skipped": True,
                "reason": "dlt_template_not_configured",
                "retryable": False,
            }
            delivery.save(update_fields=["status", "attempt_count", "provider_response", "error_message", "updated_at"])
            return delivery

        try:
            from apps.authentication.providers import get_sms_provider, SangamamSMSProvider
            sms_provider = get_sms_provider()

            customer_name = (
                context.get("customer_name")
                or context.get("first_name")
                or getattr(user, "full_name", None)
                or getattr(user, "first_name", None)
                or "Doctor"
            )
            order_number = (
                context.get("order_number")
                or notification.metadata.get("order_number")
                or ""
            )

            if notification.notification_type == NotificationType.RETURN_REQUESTED:
                return_window = context.get("return_window") or context.get("return_days") or "7 days"
                if isinstance(sms_provider, SangamamSMSProvider) or hasattr(sms_provider, "send_return_requested_sms"):
                    result = sms_provider.send_return_requested_sms(
                        target=phone,
                        customer_name=customer_name,
                        return_window=return_window,
                    )
                elif hasattr(sms_provider, "send_sms_detailed"):
                    result = sms_provider.send_sms_detailed(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                else:
                    result = {"success": True, "status": "mock_accepted"}

            elif notification.notification_type in (
                NotificationType.REFUND_INITIATED,
                NotificationType.REFUND_COMPLETED,
            ):
                refund_amount = (
                    context.get("refund_amount")
                    or context.get("amount")
                    or notification.metadata.get("refund_amount")
                    or ""
                )
                if isinstance(sms_provider, SangamamSMSProvider) or hasattr(sms_provider, "send_refund_processed_sms"):
                    result = sms_provider.send_refund_processed_sms(
                        target=phone,
                        customer_name=customer_name,
                        order_number=order_number,
                        refund_amount=str(refund_amount),
                    )
                elif hasattr(sms_provider, "send_sms_detailed"):
                    result = sms_provider.send_sms_detailed(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                else:
                    result = {"success": True, "status": "mock_accepted"}

            elif notification.notification_type == NotificationType.ORDER_SHIPPED:
                if isinstance(sms_provider, SangamamSMSProvider) or hasattr(sms_provider, "send_order_shipped_sms"):
                    result = sms_provider.send_order_shipped_sms(
                        target=phone,
                        customer_name=customer_name,
                        order_number=order_number,
                    )
                elif hasattr(sms_provider, "send_sms_detailed"):
                    result = sms_provider.send_sms_detailed(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                else:
                    result = {"success": True, "status": "mock_accepted"}

            elif notification.notification_type in self.OPTIONAL_DLT_TYPE_TO_KEY:
                dlt_key = self.OPTIONAL_DLT_TYPE_TO_KEY[notification.notification_type]
                if hasattr(sms_provider, "send_registered_template_sms"):
                    result = sms_provider.send_registered_template_sms(
                        target=phone,
                        template_key=dlt_key,
                        context={"customer_name": customer_name, "order_number": order_number},
                    )
                elif hasattr(sms_provider, "send_sms_detailed"):
                    result = sms_provider.send_sms_detailed(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                else:
                    result = {"success": True, "status": "mock_accepted"}

            else:
                safe_order_num = order_number or "FAAZO-ORDER"
                if isinstance(sms_provider, SangamamSMSProvider) or hasattr(sms_provider, "send_order_confirmed_sms"):
                    result = sms_provider.send_order_confirmed_sms(target=phone, order_number=safe_order_num)
                elif hasattr(sms_provider, "send_sms_detailed"):
                    result = sms_provider.send_sms_detailed(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                elif hasattr(sms_provider, "send_sms"):
                    success = sms_provider.send_sms(
                        target=phone,
                        message=context.get("sms_text", notification.message),
                    )
                    result = {"success": success, "status": "accepted" if success else "failed"}
                else:
                    result = {"success": True, "status": "mock_accepted"}

            if result.get("success"):
                # Gateway HTTP success means submitted/accepted by Sangamam, not confirmed handset DLR
                delivery.status = DeliveryStatus.SENT
                delivery.sent_at = timezone.now()
                delivery.error_message = ""
                delivery.provider_response = {
                    "provider": result.get("provider", "sangamam"),
                    "template_id": result.get("template_id", ""),
                    "sender_id": result.get("sender_id", getattr(settings, "SANGAMAM_SENDER_ID", "FAZODT")),
                    "entity_id": result.get("entity_id", getattr(settings, "SANGAMAM_ENTITY_ID", "")),
                    "submission_id": result.get("submission_id", ""),
                    "message_ids": result.get("message_ids", []),
                    "delivery_state": "submitted",
                    "gateway_status": result.get("status", "accepted"),
                    "recipient_masked": _mask_phone(phone),
                }
                logger.info(
                    "[SMSChannel] SMS submitted/accepted for %s type=%s submission_id=%s",
                    _mask_phone(phone),
                    notification.notification_type,
                    result.get("submission_id", ""),
                )
            else:
                http_status = int(result.get("http_status") or 0)
                gateway_status = result.get("status", "failed")
                retryable = gateway_status in ("exception", "http_error") and (http_status == 0 or http_status >= 500 or http_status == 429)
                delivery.status = DeliveryStatus.RETRYING if retryable else DeliveryStatus.FAILED
                delivery.error_message = result.get("error") or "SMS gateway rejected request."
                delivery.provider_response = {
                    "provider": result.get("provider", "sangamam"),
                    "status": gateway_status,
                    "http_status": http_status or None,
                    "error": delivery.error_message,
                    "retryable": retryable,
                    "recipient_masked": _mask_phone(phone),
                }
                logger.error(
                    "[SMSChannel Error] SMS %s for %s (%s): %s",
                    delivery.status,
                    _mask_phone(phone),
                    notification.notification_type,
                    delivery.error_message,
                )

        except Exception as exc:
            delivery.status = DeliveryStatus.RETRYING
            delivery.error_message = str(exc)
            delivery.provider_response = {
                "provider": "sangamam",
                "status": "exception",
                "retryable": True,
                "error": str(exc),
            }
            logger.error("[SMSChannel Exception] Exception sending SMS: %s", exc, exc_info=True)

        delivery.save(update_fields=["status", "attempt_count", "sent_at", "provider_response", "error_message", "updated_at"])
        return delivery


class EmailChannel(BaseNotificationChannel):
    """Production Email Notification Delivery Channel (SMTP / Amazon SES)."""
    channel_name = DeliveryChannel.EMAIL

    ALLOWED_EMAIL_TYPES = [
        NotificationType.ORDER_PLACED,
        NotificationType.ORDER_CONFIRMED,
        NotificationType.PAYMENT_SUCCESS,
        NotificationType.ORDER_SHIPPED,
        NotificationType.ORDER_DELIVERED,
        NotificationType.ORDER_CANCELLED,
        NotificationType.PASSWORD_CHANGED,
        NotificationType.EMAIL_VERIFIED,
        NotificationType.SUPPORT_REPLY,
        NotificationType.WARRANTY_APPROVED,
        NotificationType.RETURN_REQUESTED,
        NotificationType.RETURN_APPROVED,
        NotificationType.RETURN_REJECTED,
        NotificationType.REFUND_COMPLETED,
    ]

    TEMPLATE_MAP = {
        NotificationType.ORDER_PLACED: "emails/order_placed",
        NotificationType.PAYMENT_SUCCESS: "emails/payment_success",
        NotificationType.ORDER_CONFIRMED: "emails/order_placed",
        NotificationType.ORDER_SHIPPED: "emails/order_shipped",
        NotificationType.ORDER_DELIVERED: "emails/order_delivered",
        NotificationType.ORDER_CANCELLED: "emails/order_cancelled",
        NotificationType.SUPPORT_REPLY: "emails/support_reply",
        NotificationType.WARRANTY_APPROVED: "emails/warranty_approved",
        NotificationType.PASSWORD_CHANGED: "emails/password_reset_success",
        NotificationType.EMAIL_VERIFIED: "emails/email_verify",
        NotificationType.RETURN_REQUESTED: "emails/return_requested",
        NotificationType.RETURN_APPROVED: "emails/return_approved",
        NotificationType.RETURN_REJECTED: "emails/return_rejected",
        NotificationType.REFUND_COMPLETED: "emails/refund_completed",
    }

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        from django.core.mail import EmailMultiAlternatives
        from django.template.loader import render_to_string
        from django.conf import settings

        delivery, created = NotificationDelivery.objects.get_or_create(
            notification=notification,
            channel=DeliveryChannel.EMAIL,
            defaults={
                "status": DeliveryStatus.QUEUED,
                "provider_response": {"provider": "Django EmailBackend", "status": "queued"},
            },
        )

        # Idempotency guard: do not re-deliver if already delivered
        if not created and delivery.status == DeliveryStatus.DELIVERED:
            logger.info(
                f"[EmailChannel] Skipping already delivered email notification {notification.id} "
                f"to user {notification.user.email}"
            )
            return delivery

        user_email = context.get("email") or getattr(notification.user, "email", "")
        if not user_email:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = "User has no recipient email address."
            delivery.save(update_fields=["status", "error_message", "updated_at"])
            logger.warning(f"[EmailChannel] Cannot send email for notification {notification.id}: missing email address.")
            return delivery

        template_prefix = self.TEMPLATE_MAP.get(
            notification.notification_type, "emails/order_placed"
        )
        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "FAAZO <noreply@faazo.com>")
        subject = notification.title or f"FAAZO Notification: {notification.get_notification_type_display()}"

        # Combine context dictionary
        email_context = {
            "first_name": getattr(notification.user, "full_name", None) or "Doctor",
            "action_url": notification.action_url or getattr(settings, "FRONTEND_URL", "http://localhost:5173"),
            "notification_title": notification.title,
            "notification_message": notification.message,
            **context,
        }

        try:
            try:
                html_content = render_to_string(f"{template_prefix}.html", email_context)
            except Exception as e:
                logger.warning(f"[EmailChannel] Failed to render HTML template {template_prefix}.html: {e}")
                html_content = None

            try:
                text_content = render_to_string(f"{template_prefix}.txt", email_context)
            except Exception:
                text_content = (
                    f"Hello {email_context.get('first_name', '')},\n\n"
                    f"{notification.message or 'You have a new update on FAAZO Dental Solutions.'}\n\n"
                    f"View details: {email_context.get('action_url')}"
                )

            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_content,
                from_email=from_email,
                to=[user_email],
            )

            if html_content:
                msg.attach_alternative(html_content, "text/html")

            # Support optional file attachments passed in context
            attachments = context.get("attachments", [])
            for attachment in attachments:
                # Attachment tuple: (filename, content, mime_type)
                if isinstance(attachment, (tuple, list)) and len(attachment) == 3:
                    msg.attach(attachment[0], attachment[1], attachment[2])

            # Auto-attach official GST Tax Invoice PDF for order placement / payment emails
            order_id = context.get("order_id") or (notification.metadata and notification.metadata.get("order_id"))
            if order_id or notification.notification_type in [NotificationType.ORDER_PLACED, NotificationType.PAYMENT_SUCCESS]:
                try:
                    from apps.orders.models import Order
                    from apps.orders.invoice import generate_gst_invoice_pdf
                    order_obj = Order.objects.filter(pk=order_id).first() if order_id else None
                    if not order_obj and notification.metadata and notification.metadata.get("order_id"):
                        order_obj = Order.objects.filter(pk=notification.metadata.get("order_id")).first()

                    if order_obj:
                        pdf_bytes = generate_gst_invoice_pdf(order_obj)
                        inv_num = order_obj.invoice_number or f"INV-{order_obj.order_number}"
                        msg.attach(f"FAAZO-Invoice-{inv_num}.pdf", pdf_bytes, "application/pdf")
                except Exception as pdf_err:
                    logger.warning(f"[EmailChannel] Failed to attach PDF invoice for notification {notification.id}: {pdf_err}")

            msg.send(fail_silently=False)

            delivery.status = DeliveryStatus.DELIVERED
            delivery.sent_at = timezone.now()
            delivery.provider_response = {
                "provider": getattr(settings, "EMAIL_BACKEND", "smtp"),
                "status": "sent",
                "recipient": user_email,
                "sent_at": delivery.sent_at.isoformat(),
            }
            delivery.error_message = ""
            logger.info(f"[EmailChannel SUCCESS] Dispatched email for notification {notification.id} to {user_email}")

        except Exception as exc:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = str(exc)
            delivery.provider_response = {
                "provider": getattr(settings, "EMAIL_BACKEND", "smtp"),
                "status": "error",
                "error": str(exc),
            }
            logger.error(f"[EmailChannel Exception] Failed sending email for notification {notification.id} to {user_email}: {exc}", exc_info=True)
            delivery.save(update_fields=["status", "sent_at", "provider_response", "error_message", "updated_at"])
            raise exc

        delivery.save(update_fields=["status", "sent_at", "provider_response", "error_message", "updated_at"])
        return delivery


class PushChannel(BaseNotificationChannel):
    """
    Mobile Push Notification Channel supporting Expo Push Service & direct FCM tokens.
    Automatically deactivates stale/unregistered tokens returned by Expo/FCM.
    """
    channel_name = DeliveryChannel.PUSH
    EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
    FCM_LEGACY_URL = "https://fcm.googleapis.com/fcm/send"

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        delivery, created = NotificationDelivery.objects.get_or_create(
            notification=notification,
            channel=DeliveryChannel.PUSH,
            defaults={"status": DeliveryStatus.PROCESSING, "attempt_count": 0},
        )
        delivery.attempt_count = (delivery.attempt_count or 0) + 1
        if not created and delivery.status in (DeliveryStatus.SENT, DeliveryStatus.DELIVERED):
            return delivery

        tokens = list(
            PushDeviceToken.objects.filter(user=notification.user, is_active=True)
        )
        if not tokens:
            delivery.status = DeliveryStatus.QUEUED
            delivery.error_message = "No active push device tokens registered for customer."
            delivery.provider_response = {
                "skipped": True,
                "reason": "no_registered_device_tokens",
                "retryable": False,
            }
            delivery.save(update_fields=["status", "attempt_count", "provider_response", "error_message", "updated_at"])
            return delivery

        payload_data = {
            "notification_id": str(notification.id),
            "notification_type": notification.notification_type,
            "category": notification.category,
            "action_url": notification.action_url or "",
            **(notification.metadata or {}),
        }

        expo_tokens = [t for t in tokens if t.provider == PushProvider.EXPO or str(t.token).startswith(("ExponentPushToken", "ExpoPushToken"))]
        fcm_tokens = [t for t in tokens if t not in expo_tokens]

        sent_count = 0
        failed_count = 0
        ticket_results = []
        last_err = ""
        retryable_failure = False

        # 1. Dispatch via Expo Push API
        if expo_tokens:
            channel_id = "orders" if notification.category == "ORDERS" else "default"
            messages = [
                {
                    "to": t.token,
                    "title": notification.title,
                    "body": notification.message,
                    "sound": "default",
                    "priority": "high" if notification.category in ("ORDERS", "AUTHENTICATION") else "default",
                    "channelId": channel_id,
                    "data": payload_data,
                }
                for t in expo_tokens
            ]
            headers = {
                "Accept": "application/json",
                "Accept-encoding": "gzip, deflate",
                "Content-Type": "application/json",
            }
            expo_access = getattr(settings, "EXPO_ACCESS_TOKEN", "")
            if expo_access:
                headers["Authorization"] = f"Bearer {expo_access}"

            req = urllib.request.Request(
                self.EXPO_PUSH_URL,
                data=json.dumps(messages).encode("utf-8"),
                headers=headers,
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    raw = resp.read().decode("utf-8", errors="replace")
                    parsed = json.loads(raw)
                    data_items = parsed.get("data") or []
                    for idx, ticket in enumerate(data_items):
                        tok_obj = expo_tokens[idx] if idx < len(expo_tokens) else None
                        if ticket.get("status") == "ok":
                            sent_count += 1
                            ticket_results.append({"provider": "expo", "status": "ok", "id": ticket.get("id")})
                        else:
                            failed_count += 1
                            details_err = (ticket.get("details") or {}).get("error", "")
                            msg_err = ticket.get("message") or details_err or "Expo ticket error"
                            last_err = msg_err
                            ticket_results.append({"provider": "expo", "status": "error", "error": msg_err})
                            if details_err == "DeviceNotRegistered" and tok_obj:
                                tok_obj.is_active = False
                                tok_obj.last_error = "DeviceNotRegistered"
                                tok_obj.save(update_fields=["is_active", "last_error", "updated_at"])
            except Exception as exc:
                failed_count += len(expo_tokens)
                retryable_failure = True
                last_err = str(exc)
                ticket_results.append({"provider": "expo", "status": "exception", "error": str(exc)})
                logger.error("[PushChannel] Expo push request failed: %s", exc)

        # 2. Dispatch direct FCM tokens if FCM_SERVER_KEY is configured
        fcm_key = getattr(settings, "FCM_SERVER_KEY", "")
        if fcm_tokens:
            if fcm_key:
                for tok_obj in fcm_tokens:
                    fcm_body = {
                        "to": tok_obj.token,
                        "priority": "high",
                        "notification": {
                            "title": notification.title,
                            "body": notification.message,
                            "sound": "default",
                        },
                        "data": payload_data,
                    }
                    req = urllib.request.Request(
                        self.FCM_LEGACY_URL,
                        data=json.dumps(fcm_body).encode("utf-8"),
                        headers={
                            "Content-Type": "application/json",
                            "Authorization": f"key={fcm_key}",
                        },
                        method="POST",
                    )
                    try:
                        with urllib.request.urlopen(req, timeout=12) as resp:
                            res_json = json.loads(resp.read().decode("utf-8", errors="replace"))
                            if res_json.get("success", 0) > 0:
                                sent_count += 1
                                ticket_results.append({"provider": "fcm", "status": "ok"})
                            else:
                                failed_count += 1
                                err_str = str(res_json.get("results", [{}])[0].get("error", "FCM failure"))
                                last_err = err_str
                                ticket_results.append({"provider": "fcm", "status": "error", "error": err_str})
                                if err_str in ("NotRegistered", "InvalidRegistration"):
                                    tok_obj.is_active = False
                                    tok_obj.last_error = err_str
                                    tok_obj.save(update_fields=["is_active", "last_error", "updated_at"])
                    except Exception as exc:
                        failed_count += 1
                        retryable_failure = True
                        last_err = str(exc)
                        ticket_results.append({"provider": "fcm", "status": "exception", "error": str(exc)})
            else:
                failed_count += len(fcm_tokens)
                last_err = "FCM_SERVER_KEY is not configured for direct FCM tokens."
                ticket_results.append({"provider": "fcm", "status": "unconfigured", "error": last_err})

        if sent_count > 0:
            delivery.status = DeliveryStatus.SENT
            delivery.sent_at = timezone.now()
            delivery.error_message = "" if failed_count == 0 else last_err
        else:
            delivery.status = DeliveryStatus.RETRYING if retryable_failure else DeliveryStatus.FAILED
            delivery.error_message = last_err or "Push notification delivery failed."

        delivery.provider_response = {
            "provider": "expo_push" if expo_tokens else "fcm",
            "tokens_targeted": len(tokens),
            "sent_count": sent_count,
            "failed_count": failed_count,
            "retryable": retryable_failure and sent_count == 0,
            "tickets": ticket_results[:10],
        }
        delivery.save(update_fields=["status", "attempt_count", "sent_at", "provider_response", "error_message", "updated_at"])
        return delivery


class WhatsAppChannel(BaseNotificationChannel):
    """Extension Channel hook for WhatsApp Business API (Future Ready)."""
    channel_name = DeliveryChannel.WHATSAPP

    def deliver(self, notification: Notification, context: Dict[str, Any]) -> NotificationDelivery:
        delivery, _ = NotificationDelivery.objects.get_or_create(
            notification=notification,
            channel=DeliveryChannel.WHATSAPP,
            defaults={
                "status": DeliveryStatus.QUEUED,
                "provider_response": {"provider": "WhatsApp Business API (Future hook)", "status": "ready_for_integration"},
            },
        )
        return delivery
