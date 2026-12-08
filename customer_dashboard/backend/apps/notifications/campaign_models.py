"""
FAAZO – Promotional Push Campaign, Segmentation & Delivery Telemetry Models.

Reuses the existing Notification, PushDeviceToken, and NotificationPreference
tables while adding enterprise campaign management, segmentation, batching,
delivery attempts, and event analytics models.
"""

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify

from apps.common.mixins import BaseModel


class SegmentType(models.TextChoices):
    PREDEFINED = "PREDEFINED", "Predefined"
    CUSTOM = "CUSTOM", "Custom"


class FilterLogic(models.TextChoices):
    AND = "AND", "All Rules (AND)"
    OR = "OR", "Any Rule (OR)"


class PredefinedSegmentKey(models.TextChoices):
    NEW_CUSTOMERS = "new_customers", "New customers"
    ACTIVE_CUSTOMERS = "active_customers", "Active customers"
    REPEAT_CUSTOMERS = "repeat_customers", "Repeat customers"
    HIGH_VALUE_CUSTOMERS = "high_value_customers", "High-value customers"
    INACTIVE_CUSTOMERS = "inactive_customers", "Inactive customers"
    FIRST_TIME_BUYERS = "first_time_buyers", "First-time buyers"
    NEVER_PURCHASED = "never_purchased", "Never purchased"
    ABANDONED_CART = "abandoned_cart", "Abandoned cart customers"
    ALL_ELIGIBLE_APP_USERS = "all_eligible_app_users", "All eligible app users"


class CampaignCategory(models.TextChoices):
    OFFERS = "OFFERS", "Offers & Promotions"
    NEW_ARRIVALS = "NEW_ARRIVALS", "New Arrivals"
    CART_RECOVERY = "CART_RECOVERY", "Cart Recovery"
    GENERAL_PROMO = "GENERAL_PROMO", "General Announcement"


class CampaignActionType(models.TextChoices):
    HOME = "HOME", "Home"
    PRODUCT = "PRODUCT", "Product"
    CATEGORY = "CATEGORY", "Category"
    OFFERS = "OFFERS", "Special Offers"
    CUSTOM_URL = "CUSTOM_URL", "Custom Approved Route"


class CampaignTargetPlatform(models.TextChoices):
    ALL = "ALL", "Android & iOS"
    ANDROID = "ANDROID", "Android Only"
    IOS = "IOS", "iOS Only"


class CampaignScheduleMode(models.TextChoices):
    IMMEDIATE = "IMMEDIATE", "Send Immediately"
    SCHEDULED = "SCHEDULED", "Schedule for Later"


class CampaignStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    SCHEDULED = "SCHEDULED", "Scheduled"
    QUEUED = "QUEUED", "Queued"
    PROCESSING = "PROCESSING", "Processing"
    COMPLETED = "COMPLETED", "Completed"
    PARTIALLY_COMPLETED = "PARTIALLY_COMPLETED", "Partially Completed"
    FAILED = "FAILED", "Failed"
    CANCELLED = "CANCELLED", "Cancelled"


class RecipientStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    QUEUED = "QUEUED", "Queued"
    SENT = "SENT", "Submitted / Accepted"
    DELIVERED = "DELIVERED", "Confirmed Delivered"
    FAILED = "FAILED", "Failed"
    SKIPPED = "SKIPPED", "Skipped"


class AttemptStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    ACCEPTED = "ACCEPTED", "Accepted by Provider"
    DELIVERED = "DELIVERED", "Confirmed Delivered"
    RETRYING = "RETRYING", "Retrying"
    FAILED = "FAILED", "Failed"
    INVALID_TOKEN = "INVALID_TOKEN", "Invalid / Unregistered Token"


class NotificationEventType(models.TextChoices):
    QUEUED = "QUEUED", "Queued"
    SUBMITTED = "SUBMITTED", "Submitted"
    ACCEPTED = "ACCEPTED", "Accepted"
    DELIVERED = "DELIVERED", "Confirmed Delivered"
    FAILED = "FAILED", "Failed"
    TOKEN_INVALIDATED = "TOKEN_INVALIDATED", "Token Invalidated"
    OPENED = "OPENED", "Opened"
    CLICKED = "CLICKED", "Clicked"
    OPTED_OUT = "OPTED_OUT", "Opted Out"


class NotificationGlobalSetting(BaseModel):
    """
    Singleton / configuration table for promotional push frequency limits,
    quiet hours, batching, and channel defaults.
    """

    singleton_key = models.CharField(
        max_length=32,
        unique=True,
        default="default",
    )
    default_batch_size = models.PositiveIntegerField(default=100)
    batch_delay_seconds = models.FloatField(default=0.25)
    max_promotional_per_day_per_user = models.PositiveIntegerField(default=2)
    max_promotional_per_week_per_user = models.PositiveIntegerField(default=6)
    cooldown_hours_between_campaigns = models.PositiveIntegerField(default=12)
    quiet_hours_enabled = models.BooleanField(default=False)
    quiet_hours_start = models.TimeField(null=True, blank=True)
    quiet_hours_end = models.TimeField(null=True, blank=True)
    default_android_channel_id = models.CharField(max_length=64, default="promotions")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_notification_global_settings",
    )

    class Meta:
        db_table = "notification_global_settings"
        verbose_name = "Notification Global Setting"
        verbose_name_plural = "Notification Global Settings"

    @classmethod
    def get_solo(cls) -> "NotificationGlobalSetting":
        obj, _ = cls.objects.get_or_create(singleton_key="default")
        return obj

    def __str__(self) -> str:
        return f"NotificationGlobalSetting(max/day={self.max_promotional_per_day_per_user})"


class CustomerSegment(BaseModel):
    """
    Reusable customer audience segment for promotional push targeting.
    Supports both predefined dynamic segments and custom AND/OR rule groups.
    """

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True, blank=True, db_index=True)
    description = models.TextField(blank=True, default="")
    segment_type = models.CharField(
        max_length=16,
        choices=SegmentType.choices,
        default=SegmentType.CUSTOM,
        db_index=True,
    )
    predefined_key = models.CharField(
        max_length=64,
        choices=PredefinedSegmentKey.choices,
        blank=True,
        default="",
        db_index=True,
    )
    filter_logic = models.CharField(
        max_length=8,
        choices=FilterLogic.choices,
        default=FilterLogic.AND,
    )
    filter_rules = models.JSONField(default=dict, blank=True)
    is_system = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)

    last_estimated_users = models.PositiveIntegerField(default=0)
    last_estimated_devices = models.PositiveIntegerField(default=0)
    last_estimated_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_customer_segments",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_customer_segments",
    )

    class Meta:
        db_table = "notification_customer_segments"
        verbose_name = "Customer Segment"
        verbose_name_plural = "Customer Segments"
        ordering = ["-is_system", "name"]
        indexes = [
            models.Index(fields=["segment_type", "is_active"], name="push_seg_type_active_idx"),
            models.Index(fields=["predefined_key", "is_active"], name="push_seg_key_active_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.predefined_key or self.name or "segment")[:140] or "segment"
            candidate = base
            counter = 1
            while CustomerSegment.objects.exclude(pk=self.pk).filter(slug=candidate).exists():
                candidate = f"{base}-{counter}"
                counter += 1
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.segment_type})"


class PushCampaign(BaseModel):
    """
    Promotional push notification campaign supporting immediate & scheduled
    dispatch, customer segmentation, audience snapshots, and full funnel analytics.
    """

    name = models.CharField(max_length=200)
    category = models.CharField(
        max_length=32,
        choices=CampaignCategory.choices,
        default=CampaignCategory.OFFERS,
        db_index=True,
    )
    title = models.CharField(max_length=120)
    body = models.TextField()
    image_url = models.URLField(max_length=1000, blank=True, default="")

    action_type = models.CharField(
        max_length=24,
        choices=CampaignActionType.choices,
        default=CampaignActionType.HOME,
    )
    action_target = models.CharField(max_length=255, blank=True, default="")
    action_url = models.CharField(max_length=500, blank=True, default="")
    extra_data = models.JSONField(default=dict, blank=True)

    segment = models.ForeignKey(
        CustomerSegment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="campaigns",
    )
    inline_filter_logic = models.CharField(
        max_length=8,
        choices=FilterLogic.choices,
        default=FilterLogic.AND,
    )
    inline_filter_rules = models.JSONField(default=dict, blank=True)
    target_platform = models.CharField(
        max_length=16,
        choices=CampaignTargetPlatform.choices,
        default=CampaignTargetPlatform.ALL,
        db_index=True,
    )
    respect_frequency_cap = models.BooleanField(default=True)
    audience_snapshot = models.JSONField(default=dict, blank=True)

    schedule_mode = models.CharField(
        max_length=16,
        choices=CampaignScheduleMode.choices,
        default=CampaignScheduleMode.IMMEDIATE,
    )
    scheduled_at = models.DateTimeField(null=True, blank=True, db_index=True)
    timezone_name = models.CharField(max_length=64, default="Asia/Kolkata")

    status = models.CharField(
        max_length=24,
        choices=CampaignStatus.choices,
        default=CampaignStatus.DRAFT,
        db_index=True,
    )
    dispatch_lock_key = models.CharField(
        max_length=128,
        unique=True,
        null=True,
        blank=True,
    )

    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_push_campaigns",
    )
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cancelled_push_campaigns",
    )

    eligible_customers_count = models.PositiveIntegerField(default=0)
    targeted_devices_count = models.PositiveIntegerField(default=0)
    queued_count = models.PositiveIntegerField(default=0)
    submitted_count = models.PositiveIntegerField(default=0)
    confirmed_delivered_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    invalid_tokens_count = models.PositiveIntegerField(default=0)
    skipped_frequency_cap_count = models.PositiveIntegerField(default=0)
    opened_count = models.PositiveIntegerField(default=0)
    clicked_count = models.PositiveIntegerField(default=0)

    last_error = models.TextField(blank=True, default="")

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_push_campaigns",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_push_campaigns",
    )

    class Meta:
        db_table = "push_campaigns"
        verbose_name = "Push Campaign"
        verbose_name_plural = "Push Campaigns"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "scheduled_at"], name="push_camp_stat_sched_idx"),
            models.Index(fields=["category", "-created_at"], name="push_camp_cat_created_idx"),
        ]

    def __str__(self) -> str:
        return f"PushCampaign({self.name} - {self.status})"


class CampaignRecipient(BaseModel):
    """
    Recipient-level target & delivery status row for a PushCampaign.
    Unique constraints prevent duplicate deliveries to the same device within one campaign.
    """

    campaign = models.ForeignKey(
        PushCampaign,
        on_delete=models.CASCADE,
        related_name="recipients",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="campaign_recipients",
    )
    device_token = models.ForeignKey(
        "notifications.PushDeviceToken",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="campaign_recipients",
    )
    token_snapshot = models.CharField(max_length=512)
    platform = models.CharField(max_length=16, default="android")
    provider = models.CharField(max_length=16, default="expo")

    status = models.CharField(
        max_length=24,
        choices=RecipientStatus.choices,
        default=RecipientStatus.PENDING,
        db_index=True,
    )
    provider_message_id = models.CharField(
        max_length=255,
        blank=True,
        default="",
        db_index=True,
    )
    receipt_checked_at = models.DateTimeField(null=True, blank=True)
    receipt_status = models.CharField(max_length=32, blank=True, default="")
    attempt_count = models.PositiveIntegerField(default=0)

    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    opened_at = models.DateTimeField(null=True, blank=True)
    clicked_at = models.DateTimeField(null=True, blank=True)

    error_code = models.CharField(max_length=100, blank=True, default="")
    error_message = models.TextField(blank=True, default="")

    class Meta:
        db_table = "push_campaign_recipients"
        verbose_name = "Campaign Recipient"
        verbose_name_plural = "Campaign Recipients"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["campaign", "device_token"],
                condition=Q(device_token__isnull=False),
                name="uniq_campaign_device_token",
            ),
            models.UniqueConstraint(
                fields=["campaign", "token_snapshot"],
                name="uniq_campaign_token_snapshot",
            ),
        ]
        indexes = [
            models.Index(fields=["campaign", "status"], name="push_recip_camp_status_idx"),
            models.Index(fields=["user", "-created_at"], name="push_recip_user_created_idx"),
            models.Index(fields=["campaign", "platform"], name="push_recip_camp_plat_idx"),
        ]

    def __str__(self) -> str:
        return f"Recipient({self.campaign_id} - {self.user_id} - {self.status})"


class PushDeliveryAttempt(BaseModel):
    """
    Provider-level delivery & receipt verification audit trail for every push dispatch attempt.
    """

    campaign = models.ForeignKey(
        PushCampaign,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="delivery_attempts",
    )
    recipient = models.ForeignKey(
        CampaignRecipient,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="attempts",
    )
    notification = models.ForeignKey(
        "notifications.Notification",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="push_attempts",
    )
    device_token = models.ForeignKey(
        "notifications.PushDeviceToken",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="delivery_attempts",
    )
    attempt_number = models.PositiveIntegerField(default=1)
    provider = models.CharField(max_length=16, default="expo")
    status = models.CharField(
        max_length=24,
        choices=AttemptStatus.choices,
        default=AttemptStatus.SUBMITTED,
        db_index=True,
    )
    provider_message_id = models.CharField(max_length=255, blank=True, default="", db_index=True)
    error_code = models.CharField(max_length=100, blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    is_retryable = models.BooleanField(default=False)
    request_payload = models.JSONField(default=dict, blank=True)
    response_payload = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "push_delivery_attempts"
        verbose_name = "Push Delivery Attempt"
        verbose_name_plural = "Push Delivery Attempts"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["campaign", "status"], name="push_att_camp_status_idx"),
            models.Index(fields=["provider", "status"], name="push_att_prov_status_idx"),
        ]

    def __str__(self) -> str:
        return f"PushAttempt({self.provider} #{self.attempt_number} - {self.status})"


class NotificationEvent(BaseModel):
    """
    Append-only notification funnel telemetry (queued, accepted, delivered,
    failed, token_invalidated, opened, clicked, opted_out).
    """

    event_type = models.CharField(
        max_length=24,
        choices=NotificationEventType.choices,
        db_index=True,
    )
    campaign = models.ForeignKey(
        PushCampaign,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="events",
    )
    recipient = models.ForeignKey(
        CampaignRecipient,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="events",
    )
    notification = models.ForeignKey(
        "notifications.Notification",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="events",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notification_events",
    )
    device_token = models.ForeignKey(
        "notifications.PushDeviceToken",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="events",
    )
    platform = models.CharField(max_length=16, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    occurred_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        db_table = "notification_events"
        verbose_name = "Notification Event"
        verbose_name_plural = "Notification Events"
        ordering = ["-occurred_at"]
        indexes = [
            models.Index(fields=["campaign", "event_type"], name="notif_evt_camp_type_idx"),
            models.Index(fields=["event_type", "-occurred_at"], name="notif_evt_type_time_idx"),
            models.Index(fields=["user", "event_type"], name="notif_evt_user_type_idx"),
        ]

    def __str__(self) -> str:
        return f"NotificationEvent({self.event_type} - {self.occurred_at.isoformat()})"
