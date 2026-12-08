from django.urls import path
from apps.notifications.campaign_views import (
    AdminAudiencePreviewView,
    AdminCustomerSegmentDetailView,
    AdminCustomerSegmentListCreateView,
    AdminNotificationGlobalSettingsView,
    AdminPushCampaignCancelView,
    AdminPushCampaignDetailView,
    AdminPushCampaignListCreateView,
    AdminPushCampaignOverviewView,
    AdminPushCampaignPollReceiptsView,
    AdminPushCampaignReportView,
    AdminPushCampaignRetryFailedView,
    AdminPushCampaignScheduleView,
    AdminPushCampaignSendView,
    AdminPushDeliveryReportsView,
    PushEventTrackView,
)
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
    # ── Mobile Push Tokens, Preferences & Engagement Events ──────
    path("push-tokens/", PushTokenRegisterView.as_view(), name="notification-push-tokens"),
    path("push-tokens/deactivate/", PushTokenDeactivateView.as_view(), name="notification-push-token-deactivate"),
    path("preferences/", NotificationPreferenceView.as_view(), name="notification-preferences"),
    path("push-events/", PushEventTrackView.as_view(), name="notification-push-events"),
    # ── Admin Promotional Push Campaigns & Segmentation ──────────
    path("admin/push-campaigns/overview/", AdminPushCampaignOverviewView.as_view(), name="push-campaign-overview"),
    path("admin/push-campaigns/audience-preview/", AdminAudiencePreviewView.as_view(), name="push-campaign-audience-preview"),
    path("admin/push-campaigns/reports/", AdminPushDeliveryReportsView.as_view(), name="push-campaign-reports"),
    path("admin/push-campaigns/", AdminPushCampaignListCreateView.as_view(), name="push-campaign-list-create"),
    path("admin/push-campaigns/<uuid:pk>/", AdminPushCampaignDetailView.as_view(), name="push-campaign-detail"),
    path("admin/push-campaigns/<uuid:pk>/send/", AdminPushCampaignSendView.as_view(), name="push-campaign-send"),
    path("admin/push-campaigns/<uuid:pk>/schedule/", AdminPushCampaignScheduleView.as_view(), name="push-campaign-schedule"),
    path("admin/push-campaigns/<uuid:pk>/cancel/", AdminPushCampaignCancelView.as_view(), name="push-campaign-cancel"),
    path("admin/push-campaigns/<uuid:pk>/retry-failed/", AdminPushCampaignRetryFailedView.as_view(), name="push-campaign-retry-failed"),
    path("admin/push-campaigns/<uuid:pk>/poll-receipts/", AdminPushCampaignPollReceiptsView.as_view(), name="push-campaign-poll-receipts"),
    path("admin/push-campaigns/<uuid:pk>/report/", AdminPushCampaignReportView.as_view(), name="push-campaign-report"),
    path("admin/segments/", AdminCustomerSegmentListCreateView.as_view(), name="push-segment-list-create"),
    path("admin/segments/<uuid:pk>/", AdminCustomerSegmentDetailView.as_view(), name="push-segment-detail"),
    path("admin/push-settings/", AdminNotificationGlobalSettingsView.as_view(), name="push-global-settings"),
    # ── Admin Operational Monitoring ─────────────────────────────
    path("admin/monitoring/", AdminNotificationMonitoringView.as_view(), name="notification-admin-monitoring"),
    path("admin/<uuid:pk>/retry/", AdminNotificationRetryView.as_view(), name="notification-admin-retry"),
    # ── Per-notification Routes ──────────────────────────────────
    path("<uuid:pk>/read/", NotificationMarkReadView.as_view(), name="notification-mark-read"),
    path("<uuid:pk>/", NotificationDeleteView.as_view(), name="notification-delete"),
]
