from django.contrib import admin
from apps.notifications.models import (
    Notification,
    NotificationDelivery,
    NotificationPreference,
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
    list_display = ["id", "user", "sms_enabled", "push_enabled", "email_enabled", "in_app_enabled", "order_updates"]
    list_filter = ["sms_enabled", "push_enabled", "email_enabled", "order_updates"]
    search_fields = ["user__email"]
    readonly_fields = ["id", "created_at", "updated_at"]
