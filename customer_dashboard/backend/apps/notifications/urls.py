from django.urls import path
from apps.notifications.views import (
    AdminNotificationMonitoringView,
    AdminNotificationRetryView,
    NotificationDeleteAllView,
    NotificationDeleteView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
    NotificationPreferenceView,
    NotificationUnreadCountView,
    PushTokenDeactivateView,
    PushTokenRegisterView,
)

app_name = "notifications"

urlpatterns = [
    # ── Notification Feed & Operations ───────────────────────────
    path("", NotificationListView.as_view(), name="notification-list"),
    path("unread-count/", NotificationUnreadCountView.as_view(), name="notification-unread-count"),
    path("read-all/", NotificationMarkAllReadView.as_view(), name="notification-mark-all-read"),
    path("clear-all/", NotificationDeleteAllView.as_view(), name="notification-delete-all"),
    # ── Mobile Push Tokens & Customer Preferences ────────────────
    path("push-tokens/", PushTokenRegisterView.as_view(), name="notification-push-tokens"),
    path("push-tokens/deactivate/", PushTokenDeactivateView.as_view(), name="notification-push-token-deactivate"),
    path("preferences/", NotificationPreferenceView.as_view(), name="notification-preferences"),
    # ── Admin Operational Monitoring ─────────────────────────────
    path("admin/monitoring/", AdminNotificationMonitoringView.as_view(), name="notification-admin-monitoring"),
    path("admin/<uuid:pk>/retry/", AdminNotificationRetryView.as_view(), name="notification-admin-retry"),
    # ── Per-notification Routes ──────────────────────────────────
    path("<uuid:pk>/read/", NotificationMarkReadView.as_view(), name="notification-mark-read"),
    path("<uuid:pk>/", NotificationDeleteView.as_view(), name="notification-delete"),
]
