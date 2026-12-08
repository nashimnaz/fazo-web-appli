from rest_framework import serializers
from apps.notifications.models import (
    Notification,
    NotificationDelivery,
    NotificationPreference,
    PushDeviceToken,
)


class NotificationDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationDelivery
        fields = [
            "id",
            "channel",
            "status",
            "provider_response",
            "attempt_count",
            "sent_at",
            "error_message",
            "created_at",
        ]


class NotificationSerializer(serializers.ModelSerializer):
    deliveries = NotificationDeliverySerializer(many=True, read_only=True)
    is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "title",
            "message",
            "notification_type",
            "category",
            "priority",
            "action_url",
            "metadata",
            "is_read",
            "read_at",
            "expires_at",
            "is_expired",
            "deliveries",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_read", "read_at", "created_at", "updated_at"]


class PushDeviceTokenSerializer(serializers.ModelSerializer):
    class Meta:
        model = PushDeviceToken
        fields = [
            "id",
            "token",
            "provider",
            "platform",
            "device_id",
            "device_name",
            "app_version",
            "apns_environment",
            "is_active",
            "last_seen_at",
            "invalidated_at",
            "invalidated_reason",
            "created_at",
        ]
        read_only_fields = ["id", "is_active", "last_seen_at", "invalidated_at", "invalidated_reason", "created_at"]


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            "sms_enabled",
            "push_enabled",
            "email_enabled",
            "in_app_enabled",
            "order_updates",
            "promotional_updates",
            "new_arrivals_updates",
            "security_alerts",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]
