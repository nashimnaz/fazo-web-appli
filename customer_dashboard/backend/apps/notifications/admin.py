from django.contrib import admin
from apps.notifications.models import (
    CampaignRecipient,
    CustomerSegment,
    Notification,
    NotificationDelivery,
    NotificationEvent,
    NotificationGlobalSetting,
    NotificationPreference,
    PushCampaign,
    PushDeliveryAttempt,
    PushDeviceToken,
)


class NotificationDeliveryInline(admin.TabularInline):
    model = NotificationDelivery
    extra = 0
    readonly_fields = ["channel", "status", "attempt_count", "sent_at", "error_message", "created_at"]
    can_delete = False


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "notification_type", "category", "priority", "is_read", "created_at"]
    list_filter = ["category", "priority", "notification_type", "is_read", "created_at"]
    search_fields = ["user__email", "title", "message", "idempotency_key"]
    readonly_fields = ["id", "created_at", "updated_at"]
    inlines = [NotificationDeliveryInline]
    ordering = ["-created_at"]


@admin.register(NotificationDelivery)
class NotificationDeliveryAdmin(admin.ModelAdmin):
    list_display = ["id", "notification", "channel", "status", "attempt_count", "sent_at", "created_at"]
    list_filter = ["channel", "status", "created_at"]
    search_fields = ["notification__user__email", "notification__title", "error_message"]
    readonly_fields = ["id", "created_at", "updated_at"]
    ordering = ["-created_at"]


@admin.register(PushDeviceToken)
class PushDeviceTokenAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "provider", "platform", "device_name", "is_active", "last_seen_at"]
    list_filter = ["provider", "platform", "is_active", "created_at"]
    search_fields = ["user__email", "device_name", "device_id"]
    readonly_fields = ["id", "created_at", "updated_at"]
    ordering = ["-last_seen_at"]


@admin.register(NotificationPreference)
class NotificationPreferenceAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "user",
        "sms_enabled",
        "push_enabled",
        "email_enabled",
        "in_app_enabled",
        "order_updates",
        "promotional_updates",
        "new_arrivals_updates",
    ]
    list_filter = ["sms_enabled", "push_enabled", "email_enabled", "order_updates", "promotional_updates", "new_arrivals_updates"]
    search_fields = ["user__email"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(NotificationGlobalSetting)
class NotificationGlobalSettingAdmin(admin.ModelAdmin):
    list_display = [
        "singleton_key",
        "default_batch_size",
        "max_promotional_per_day_per_user",
        "max_promotional_per_week_per_user",
        "cooldown_hours_between_campaigns",
        "updated_at",
    ]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(CustomerSegment)
class CustomerSegmentAdmin(admin.ModelAdmin):
    list_display = ["name", "segment_type", "predefined_key", "filter_logic", "is_system", "is_active", "last_estimated_users", "last_estimated_devices"]
    list_filter = ["segment_type", "filter_logic", "is_system", "is_active"]
    search_fields = ["name", "slug", "predefined_key"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(PushCampaign)
class PushCampaignAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "category",
        "status",
        "target_platform",
        "schedule_mode",
        "scheduled_at",
        "eligible_customers_count",
        "submitted_count",
        "confirmed_delivered_count",
        "failed_count",
        "opened_count",
    ]
    list_filter = ["status", "category", "target_platform", "schedule_mode", "created_at"]
    search_fields = ["name", "title", "body"]
    readonly_fields = ["id", "dispatch_lock_key", "created_at", "updated_at"]


@admin.register(CampaignRecipient)
class CampaignRecipientAdmin(admin.ModelAdmin):
    list_display = ["campaign", "user", "platform", "provider", "status", "provider_message_id", "sent_at", "delivered_at", "opened_at"]
    list_filter = ["status", "platform", "provider"]
    search_fields = ["user__email", "provider_message_id", "error_code"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(PushDeliveryAttempt)
class PushDeliveryAttemptAdmin(admin.ModelAdmin):
    list_display = ["campaign", "provider", "attempt_number", "status", "provider_message_id", "error_code", "created_at"]
    list_filter = ["provider", "status", "is_retryable"]
    search_fields = ["provider_message_id", "error_code", "error_message"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(NotificationEvent)
class NotificationEventAdmin(admin.ModelAdmin):
    list_display = ["event_type", "campaign", "user", "platform", "occurred_at"]
    list_filter = ["event_type", "platform", "occurred_at"]
    search_fields = ["user__email", "campaign__name"]
    readonly_fields = ["id", "created_at", "updated_at"]
