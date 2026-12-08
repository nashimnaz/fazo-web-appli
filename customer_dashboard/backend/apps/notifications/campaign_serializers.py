from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework import serializers

from apps.notifications.campaign_models import (
    CampaignActionType,
    CampaignCategory,
    CampaignRecipient,
    CampaignScheduleMode,
    CampaignStatus,
    CampaignTargetPlatform,
    CustomerSegment,
    FilterLogic,
    NotificationEvent,
    NotificationGlobalSetting,
    PushCampaign,
    PushDeliveryAttempt,
    SegmentType,
)
from apps.notifications.services.campaign_dispatcher import resolve_campaign_action_url


def _coerce_ist_datetime(value):
    if not value:
        return None
    if isinstance(value, datetime):
        dt = value
    else:
        dt = serializers.DateTimeField().to_internal_value(value)
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, ZoneInfo("Asia/Kolkata"))
    return dt


class CustomerSegmentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = CustomerSegment
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "segment_type",
            "predefined_key",
            "filter_logic",
            "filter_rules",
            "is_system",
            "is_active",
            "last_estimated_users",
            "last_estimated_devices",
            "last_estimated_at",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "slug",
            "is_system",
            "last_estimated_users",
            "last_estimated_devices",
            "last_estimated_at",
            "created_at",
            "updated_at",
        ]

    def get_created_by_name(self, obj) -> str | None:
        return getattr(obj.created_by, "full_name", None) if obj.created_by else None

    def validate(self, attrs):
        seg_type = attrs.get("segment_type", getattr(self.instance, "segment_type", SegmentType.CUSTOM))
        logic = attrs.get("filter_logic", getattr(self.instance, "filter_logic", FilterLogic.AND))
        if logic not in (FilterLogic.AND, FilterLogic.OR):
            raise serializers.ValidationError({"filter_logic": "Must be AND or OR."})
        if seg_type == SegmentType.PREDEFINED and not attrs.get(
            "predefined_key", getattr(self.instance, "predefined_key", "")
        ):
            raise serializers.ValidationError({"predefined_key": "Required for predefined segments."})
        return attrs


class PushCampaignSerializer(serializers.ModelSerializer):
    segment_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    open_rate = serializers.SerializerMethodField()
    click_rate = serializers.SerializerMethodField()
    delivery_rate = serializers.SerializerMethodField()
    scheduled_at_ist = serializers.SerializerMethodField()

    class Meta:
        model = PushCampaign
        fields = [
            "id",
            "name",
            "category",
            "title",
            "body",
            "image_url",
            "action_type",
            "action_target",
            "action_url",
            "extra_data",
            "segment",
            "segment_name",
            "inline_filter_logic",
            "inline_filter_rules",
            "target_platform",
            "respect_frequency_cap",
            "audience_snapshot",
            "schedule_mode",
            "scheduled_at",
            "scheduled_at_ist",
            "timezone_name",
            "status",
            "approved_at",
            "started_at",
            "completed_at",
            "cancelled_at",
            "eligible_customers_count",
            "targeted_devices_count",
            "queued_count",
            "submitted_count",
            "confirmed_delivered_count",
            "failed_count",
            "invalid_tokens_count",
            "skipped_frequency_cap_count",
            "opened_count",
            "clicked_count",
            "open_rate",
            "click_rate",
            "delivery_rate",
            "last_error",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "audience_snapshot",
            "approved_at",
            "started_at",
            "completed_at",
            "cancelled_at",
            "eligible_customers_count",
            "targeted_devices_count",
            "queued_count",
            "submitted_count",
            "confirmed_delivered_count",
            "failed_count",
            "invalid_tokens_count",
            "skipped_frequency_cap_count",
            "opened_count",
            "clicked_count",
            "last_error",
            "created_at",
            "updated_at",
        ]

    def get_segment_name(self, obj) -> str | None:
        return obj.segment.name if obj.segment else None

    def get_created_by_name(self, obj) -> str | None:
        return getattr(obj.created_by, "full_name", None) if obj.created_by else None

    def get_open_rate(self, obj) -> float:
        denom = obj.confirmed_delivered_count or obj.submitted_count or 0
        if denom <= 0:
            return 0.0
        return round((obj.opened_count / denom) * 100.0, 2)

    def get_click_rate(self, obj) -> float:
        denom = obj.confirmed_delivered_count or obj.submitted_count or 0
        if denom <= 0:
            return 0.0
        return round((obj.clicked_count / denom) * 100.0, 2)

    def get_delivery_rate(self, obj) -> float:
        denom = obj.targeted_devices_count or obj.submitted_count or 0
        if denom <= 0:
            return 0.0
        numerator = obj.confirmed_delivered_count or obj.submitted_count or 0
        return round((numerator / denom) * 100.0, 2)

    def get_scheduled_at_ist(self, obj) -> str | None:
        if not obj.scheduled_at:
            return None
        return obj.scheduled_at.astimezone(ZoneInfo("Asia/Kolkata")).isoformat()

    def validate_title(self, value: str) -> str:
        val = (value or "").strip()
        if not val:
            raise serializers.ValidationError("Notification title cannot be empty.")
        if len(val) > 120:
            raise serializers.ValidationError("Title must be 120 characters or fewer.")
        return val

    def validate_body(self, value: str) -> str:
        val = (value or "").strip()
        if not val:
            raise serializers.ValidationError("Notification body cannot be empty.")
        if len(val) > 1000:
            raise serializers.ValidationError("Notification body must be 1000 characters or fewer.")
        return val

    def validate(self, attrs):
        action_type = attrs.get("action_type", getattr(self.instance, "action_type", CampaignActionType.HOME))
        action_target = attrs.get("action_target", getattr(self.instance, "action_target", ""))
        action_url = attrs.get("action_url", getattr(self.instance, "action_url", ""))
        attrs["action_url"] = resolve_campaign_action_url(action_type, action_target, action_url)

        sched_mode = attrs.get("schedule_mode", getattr(self.instance, "schedule_mode", CampaignScheduleMode.IMMEDIATE))
        scheduled_at = attrs.get("scheduled_at", getattr(self.instance, "scheduled_at", None))
        if scheduled_at is not None:
            scheduled_at = _coerce_ist_datetime(scheduled_at)
            attrs["scheduled_at"] = scheduled_at

        if sched_mode == CampaignScheduleMode.SCHEDULED:
            if not scheduled_at:
                raise serializers.ValidationError({"scheduled_at": "Scheduled date & time (IST) is required."})
            if scheduled_at <= timezone.now():
                raise serializers.ValidationError({"scheduled_at": "Scheduled time must be in the future."})

        return attrs


class CampaignRecipientSerializer(serializers.ModelSerializer):
    user_email = serializers.CharField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = CampaignRecipient
        fields = [
            "id",
            "user",
            "user_email",
            "user_name",
            "platform",
            "provider",
            "status",
            "provider_message_id",
            "receipt_status",
            "receipt_checked_at",
            "attempt_count",
            "sent_at",
            "delivered_at",
            "opened_at",
            "clicked_at",
            "error_code",
            "error_message",
            "created_at",
        ]


class PushDeliveryAttemptSerializer(serializers.ModelSerializer):
    campaign_name = serializers.CharField(source="campaign.name", read_only=True)

    class Meta:
        model = PushDeliveryAttempt
        fields = [
            "id",
            "campaign",
            "campaign_name",
            "recipient",
            "attempt_number",
            "provider",
            "status",
            "provider_message_id",
            "error_code",
            "error_message",
            "is_retryable",
            "created_at",
        ]


class NotificationGlobalSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationGlobalSetting
        fields = [
            "id",
            "default_batch_size",
            "batch_delay_seconds",
            "max_promotional_per_day_per_user",
            "max_promotional_per_week_per_user",
            "cooldown_hours_between_campaigns",
            "quiet_hours_enabled",
            "quiet_hours_start",
            "quiet_hours_end",
            "default_android_channel_id",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]
