from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiResponse

from apps.common.permissions import IsAdmin
from apps.common.responses import success_response, error_response
from apps.notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    PushDeviceToken,
    PushPlatform,
    PushProvider,
)
from apps.notifications.serializers import (
    NotificationPreferenceSerializer,
    NotificationSerializer,
    PushDeviceTokenSerializer,
)
from apps.notifications.services.notification_service import NotificationService


class StandardNotificationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class NotificationListView(APIView):
    """
    GET /api/v1/notifications/
    Retrieves paginated notifications feed for authenticated user.
    Supports filtering by category, is_read status, and priority.
    """
    permission_classes = [IsAuthenticated]
    pagination_class = StandardNotificationPagination

    @extend_schema(
        summary="List User Notifications",
        parameters=[
            OpenApiParameter(name="category", description="Filter by category (AUTHENTICATION, ORDERS, etc.)", required=False, type=str),
            OpenApiParameter(name="is_read", description="Filter by read status (true/false)", required=False, type=bool),
            OpenApiParameter(name="priority", description="Filter by priority (LOW, NORMAL, HIGH, URGENT)", required=False, type=str),
            OpenApiParameter(name="page", description="Page number", required=False, type=int),
            OpenApiParameter(name="page_size", description="Page size (default 20, max 100)", required=False, type=int),
        ],
        responses={200: NotificationSerializer(many=True)},
    )
    def get(self, request):
        category = request.query_params.get("category")
        is_read_param = request.query_params.get("is_read")
        priority = request.query_params.get("priority")

        is_read = None
        if is_read_param is not None:
            is_read = is_read_param.lower() in ["true", "1"]

        queryset = NotificationService.get_notifications(
            user=request.user,
            category=category,
            is_read=is_read,
            priority=priority,
        )

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = NotificationSerializer(page, many=True)

        return paginator.get_paginated_response(serializer.data)


class NotificationUnreadCountView(APIView):
    """
    GET /api/v1/notifications/unread-count/
    Returns current count of unread, non-expired notifications for authenticated user.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Get Unread Notification Count",
        responses={200: OpenApiResponse(description="Count of unread notifications.")},
    )
    def get(self, request):
        count = NotificationService.get_unread_count(request.user)
        return success_response(
            data={"unread_count": count},
            message="Unread notification count retrieved.",
        )


class NotificationMarkReadView(APIView):
    """
    PATCH /api/v1/notifications/{id}/read/
    Marks a single notification as read for authenticated user.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Mark Single Notification as Read",
        responses={200: NotificationSerializer, 404: OpenApiResponse(description="Not Found")},
    )
    def patch(self, request, pk):
        success, notification, msg = NotificationService.mark_as_read(pk, request.user)
        if not success:
            return error_response(msg, status_code=status.HTTP_404_NOT_FOUND)

        serializer = NotificationSerializer(notification)
        return success_response(data=serializer.data, message=msg)

    # Legacy POST support
    def post(self, request, pk):
        return self.patch(request, pk)


class NotificationMarkAllReadView(APIView):
    """
    PATCH /api/v1/notifications/read-all/
    Bulk marks all unread notifications as read for authenticated user.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Mark All Notifications as Read",
        responses={200: OpenApiResponse(description="Bulk count of marked notifications.")},
    )
    def patch(self, request):
        count = NotificationService.mark_all_as_read(request.user)
        return success_response(
            data={"marked_count": count},
            message=f"{count} notification(s) marked as read.",
        )

    # Legacy POST support
    def post(self, request):
        return self.patch(request)


class NotificationDeleteView(APIView):
    """
    DELETE /api/v1/notifications/{id}/
    Deletes a single notification for authenticated user.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Delete Single Notification",
        responses={200: OpenApiResponse(description="Notification deleted."), 404: OpenApiResponse(description="Not Found")},
    )
    def delete(self, request, pk):
        success, msg = NotificationService.delete_notification(pk, request.user)
        if not success:
            return error_response(msg, status_code=status.HTTP_404_NOT_FOUND)

        return success_response(message=msg)


class NotificationDeleteAllView(APIView):
    """
    DELETE /api/v1/notifications/
    Deletes all notifications for authenticated user.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Delete All User Notifications",
        responses={200: OpenApiResponse(description="Bulk deleted count.")},
    )
    def delete(self, request):
        count = NotificationService.delete_all_notifications(request.user)
        return success_response(
            data={"deleted_count": count},
            message=f"{count} notification(s) deleted.",
        )


class PushTokenRegisterView(APIView):
    """
    POST /api/v1/notifications/push-tokens/
    Registers or refreshes a device push token for the authenticated user.
    DELETE /api/v1/notifications/push-tokens/
    Deactivates the supplied push token on logout or opt-out.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_token = str(request.data.get("token") or "").strip()
        if not raw_token:
            return error_response("Push token is required.", status_code=status.HTTP_400_BAD_REQUEST)

        provider = str(request.data.get("provider") or "").strip().lower()
        if provider not in (PushProvider.EXPO, PushProvider.FCM, PushProvider.APNS):
            if raw_token.startswith(("ExponentPushToken", "ExpoPushToken")):
                provider = PushProvider.EXPO
            elif str(request.data.get("platform") or "").strip().lower() == PushPlatform.IOS:
                provider = PushProvider.APNS
            else:
                provider = PushProvider.FCM

        platform = str(request.data.get("platform") or PushPlatform.ANDROID).strip().lower()
        if platform not in (PushPlatform.ANDROID, PushPlatform.IOS, PushPlatform.WEB):
            platform = PushPlatform.ANDROID

        device_id = str(request.data.get("device_id") or "")[:255]
        device_name = str(request.data.get("device_name") or "")[:255]
        app_version = str(request.data.get("app_version") or "")[:64]
        apns_environment = str(request.data.get("apns_environment") or "").strip().lower()[:16]

        now = timezone.now()
        token_obj, _ = PushDeviceToken.objects.update_or_create(
            token=raw_token,
            defaults={
                "user": request.user,
                "provider": provider,
                "platform": platform,
                "device_id": device_id,
                "device_name": device_name,
                "app_version": app_version,
                "apns_environment": apns_environment,
                "is_active": True,
                "last_seen_at": now,
                "invalidated_at": None,
                "invalidated_reason": "",
                "last_error": "",
            },
        )
        # Retire superseded legacy raw FCM/APNs tokens on the same device once an Expo token registers
        if provider == PushProvider.EXPO:
            stale_qs = PushDeviceToken.objects.filter(
                user=request.user,
                platform=platform,
                provider__in=[PushProvider.FCM, PushProvider.APNS],
                is_active=True,
            ).exclude(pk=token_obj.pk)
            if device_name:
                stale_qs = stale_qs.filter(device_name=device_name)
            stale_qs.update(
                is_active=False,
                invalidated_at=now,
                invalidated_reason="SUPERSEDED_BY_EXPO_TOKEN",
                updated_at=now,
            )
        return success_response(
            data=PushDeviceTokenSerializer(token_obj).data,
            message="Push device token registered.",
            status_code=status.HTTP_200_OK,
        )

    def delete(self, request):
        raw_token = str(
            request.data.get("token") or request.query_params.get("token") or ""
        ).strip()
        qs = PushDeviceToken.objects.filter(user=request.user, is_active=True)
        if raw_token:
            qs = qs.filter(token=raw_token)
        updated = qs.update(is_active=False, updated_at=timezone.now())
        return success_response(
            data={"deactivated_count": updated},
            message="Push device token deactivated.",
        )


class PushTokenDeactivateView(APIView):
    """POST /api/v1/notifications/push-tokens/deactivate/"""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_token = str(request.data.get("token") or "").strip()
        qs = PushDeviceToken.objects.filter(user=request.user, is_active=True)
        if raw_token:
            qs = qs.filter(token=raw_token)
        updated = qs.update(is_active=False, updated_at=timezone.now())
        return success_response(
            data={"deactivated_count": updated},
            message="Push device token deactivated.",
        )


class NotificationPreferenceView(APIView):
    """
    GET /api/v1/notifications/preferences/
    PATCH /api/v1/notifications/preferences/
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        pref = NotificationService.get_preferences(request.user)
        return success_response(
            data=NotificationPreferenceSerializer(pref).data,
            message="Notification preferences retrieved.",
        )

    def patch(self, request):
        pref = NotificationService.get_preferences(request.user)
        serializer = NotificationPreferenceSerializer(pref, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(
                "Invalid preference values.",
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save()
        return success_response(
            data=serializer.data,
            message="Notification preferences updated.",
        )


class AdminNotificationMonitoringView(APIView):
    """
    GET /api/v1/notifications/admin/monitoring/
    Operational monitoring dashboard for SMS, Push, In-App deliveries & Outbox queue.
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        from apps.orders.models import OutboxEvent, OutboxStatus

        channel_counts = {
            "sms_submitted": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.SMS, status=DeliveryStatus.SENT
            ).count(),
            "sms_delivered": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.SMS, status=DeliveryStatus.DELIVERED
            ).exclude(provider_response__skipped=True).count(),
            "sms_failed": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.SMS,
                status__in=[DeliveryStatus.FAILED, DeliveryStatus.RETRYING],
            ).count(),
            "sms_queued_unconfigured": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.SMS, status=DeliveryStatus.QUEUED
            ).count(),
            "push_sent": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.PUSH,
                status__in=[DeliveryStatus.SENT, DeliveryStatus.DELIVERED],
            ).count(),
            "push_failed": NotificationDelivery.objects.filter(
                channel=DeliveryChannel.PUSH,
                status__in=[DeliveryStatus.FAILED, DeliveryStatus.RETRYING],
            ).count(),
            "active_push_tokens": PushDeviceToken.objects.filter(is_active=True).count(),
            "in_app_created": Notification.objects.count(),
            "pending_outbox_jobs": OutboxEvent.objects.filter(
                status__in=[OutboxStatus.PENDING, OutboxStatus.PROCESSING]
            ).count(),
            "failed_outbox_jobs": OutboxEvent.objects.filter(
                status=OutboxStatus.FAILED
            ).count(),
        }

        limit = min(int(request.query_params.get("limit", 40) or 40), 100)
        recent_qs = (
            NotificationDelivery.objects.select_related("notification", "notification__user")
            .filter(channel__in=[DeliveryChannel.SMS, DeliveryChannel.PUSH, DeliveryChannel.EMAIL])
            .order_by("-updated_at")[:limit]
        )

        recent_deliveries = []
        for deliv in recent_qs:
            notif = deliv.notification
            meta = notif.metadata or {}
            prov_resp = deliv.provider_response if isinstance(deliv.provider_response, dict) else {}
            user_email = getattr(notif.user, "email", "") or ""
            masked_user = (
                f"{user_email[:2]}***@{user_email.split('@')[-1]}"
                if "@" in user_email
                else str(notif.user_id)
            )
            raw_user_phone = getattr(notif.user, "phone_number", "") or ""
            phone_digits = "".join(ch for ch in str(raw_user_phone) if ch.isdigit())
            fallback_masked_phone = f"***{phone_digits[-4:]}" if len(phone_digits) > 4 else ""
            recent_deliveries.append({
                "id": str(deliv.id),
                "notification_id": str(notif.id),
                "notification_type": notif.notification_type,
                "channel": deliv.channel,
                "status": deliv.status,
                "attempt_count": deliv.attempt_count,
                "error_message": deliv.error_message or "",
                "order_id": meta.get("order_id", ""),
                "order_number": meta.get("order_number", ""),
                "user_ref": masked_user,
                "recipient_masked": prov_resp.get("recipient_masked") or fallback_masked_phone,
                "template_id": prov_resp.get("template_id", ""),
                "submission_id": prov_resp.get("submission_id", ""),
                "delivery_state": prov_resp.get("delivery_state", ""),
                "sent_at": deliv.sent_at.isoformat() if deliv.sent_at else None,
                "updated_at": deliv.updated_at.isoformat(),
            })

        return success_response(
            data={
                "summary": channel_counts,
                "recent_deliveries": recent_deliveries,
            },
            message="Notification operational metrics retrieved.",
        )


class AdminNotificationRetryView(APIView):
    """POST /api/v1/notifications/admin/<uuid:pk>/retry/"""
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        notif = Notification.objects.select_related("user").filter(pk=pk).first()
        if not notif:
            return error_response("Notification not found.", status_code=status.HTTP_404_NOT_FOUND)

        retried = NotificationService.retry_failed_deliveries(notif, context=notif.metadata or {})
        return success_response(
            data={"retried_channels": [d.channel for d in retried]},
            message=f"Retried {len(retried)} failed/pending delivery channel(s).",
        )
