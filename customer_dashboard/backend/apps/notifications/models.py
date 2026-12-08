import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone


class NotificationCategory(models.TextChoices):
    AUTHENTICATION = "AUTHENTICATION", "Authentication"
    ORDERS         = "ORDERS", "Orders"
    SUPPORT        = "SUPPORT", "Support"
    WARRANTY       = "WARRANTY", "Warranty"
    DEALER         = "DEALER", "Dealer"
    OFFERS         = "OFFERS", "Offers"
    REVIEWS        = "REVIEWS", "Reviews"
    SYSTEM         = "SYSTEM", "System"


class NotificationPriority(models.TextChoices):
    LOW    = "LOW", "Low"
    NORMAL = "NORMAL", "Normal"
    HIGH   = "HIGH", "High"
    URGENT = "URGENT", "Urgent"


class NotificationType(models.TextChoices):
    # Authentication
    LOGIN_NEW_DEVICE      = "LOGIN_NEW_DEVICE", "New Device Login"
    PASSWORD_CHANGED      = "PASSWORD_CHANGED", "Password Changed"
    MOBILE_VERIFIED       = "MOBILE_VERIFIED", "Mobile Verified"
    EMAIL_VERIFIED        = "EMAIL_VERIFIED", "Email Verified"

    # Orders & Payments
    ORDER_PLACED          = "ORDER_PLACED", "Order Placed"
    PAYMENT_SUCCESS       = "PAYMENT_SUCCESS", "Payment Successful"
    ORDER_CONFIRMED       = "ORDER_CONFIRMED", "Order Confirmed"
    ORDER_PACKED          = "ORDER_PACKED", "Order Packed"
    ORDER_SHIPPED         = "ORDER_SHIPPED", "Order Shipped"
    OUT_FOR_DELIVERY      = "OUT_FOR_DELIVERY", "Out For Delivery"
    ORDER_DELIVERED       = "ORDER_DELIVERED", "Order Delivered"
    ORDER_CANCELLED       = "ORDER_CANCELLED", "Order Cancelled"
    REFUND_INITIATED      = "REFUND_INITIATED", "Refund Initiated"
    REFUND_COMPLETED      = "REFUND_COMPLETED", "Refund Completed"
    RETURN_REQUESTED      = "RETURN_REQUESTED", "Return Requested"
    RETURN_APPROVED       = "RETURN_APPROVED", "Return Approved"
    RETURN_REJECTED       = "RETURN_REJECTED", "Return Rejected"

    # Support
    SUPPORT_CREATED       = "SUPPORT_CREATED", "Support Ticket Created"
    SUPPORT_REPLY         = "SUPPORT_REPLY", "Support Ticket Reply"
    SUPPORT_CLOSED        = "SUPPORT_CLOSED", "Support Ticket Closed"

    # Warranty
    WARRANTY_REGISTERED   = "WARRANTY_REGISTERED", "Warranty Registered"
    WARRANTY_APPROVED     = "WARRANTY_APPROVED", "Warranty Approved"

    # Dealer
    DEALER_APPROVED       = "DEALER_APPROVED", "Dealer Application Approved"
    DEALER_REJECTED       = "DEALER_REJECTED", "Dealer Application Rejected"

    # Reviews
    REVIEW_APPROVED       = "REVIEW_APPROVED", "Review Approved"
    REVIEW_REJECTED       = "REVIEW_REJECTED", "Review Rejected"

    # Offers & Marketing
    COUPON_RECEIVED       = "COUPON_RECEIVED", "Coupon Received"
    PRODUCT_BACK_IN_STOCK = "PRODUCT_BACK_IN_STOCK", "Product Back In Stock"
    FLASH_SALE            = "FLASH_SALE", "Flash Sale Alert"


class DeliveryChannel(models.TextChoices):
    IN_APP   = "IN_APP", "In-App"
    SMS      = "SMS", "SMS"
    EMAIL    = "EMAIL", "Email"
    PUSH     = "PUSH", "Push Notification"
    WHATSAPP = "WHATSAPP", "WhatsApp"


class DeliveryStatus(models.TextChoices):
    QUEUED     = "QUEUED", "Queued"
    PROCESSING = "PROCESSING", "Processing"
    SENT       = "SENT", "Sent"
    DELIVERED  = "DELIVERED", "Delivered"
    FAILED     = "FAILED", "Failed"
    RETRYING   = "RETRYING", "Retrying"


class Notification(models.Model):
    """
    Channel-agnostic Notification model representing a single business notification event.
    Multiple Delivery records can be associated with a single Notification.
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
        db_index=True,
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        db_index=True,
    )
    idempotency_key = models.CharField(
        max_length=128,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
        help_text="Optional unique key to guarantee duplicate-prevention.",
    )
    title = models.CharField(max_length=255)
    message = models.TextField()
    notification_type = models.CharField(
        max_length=64,
        choices=NotificationType.choices,
        default=NotificationType.ORDER_PLACED,
        db_index=True,
    )
    category = models.CharField(
        max_length=32,
        choices=NotificationCategory.choices,
        default=NotificationCategory.SYSTEM,
        db_index=True,
    )
    priority = models.CharField(
        max_length=16,
        choices=NotificationPriority.choices,
        default=NotificationPriority.NORMAL,
    )
    action_url = models.CharField(max_length=500, null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notifications"
        verbose_name = "Notification"
        verbose_name_plural = "Notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["user", "is_read"]),
            models.Index(fields=["user", "category"]),
            models.Index(fields=["user", "notification_type"]),
            models.Index(fields=["user", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"Notification({self.user.email} - {self.notification_type} - read={self.is_read})"

    @property
    def is_expired(self) -> bool:
        if self.expires_at:
            return timezone.now() > self.expires_at
        return False

    def mark_read(self) -> None:
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=["is_read", "read_at", "updated_at"])


class PushProvider(models.TextChoices):
    EXPO = "expo", "Expo Push Service"
    FCM  = "fcm", "Firebase Cloud Messaging"
    APNS = "apns", "Apple Push Notification Service"


class PushPlatform(models.TextChoices):
    ANDROID = "android", "Android"
    IOS     = "ios", "iOS"
    WEB     = "web", "Web"


class NotificationDelivery(models.Model):
    """
    Per-channel delivery tracking record for a notification.
    Enables single notifications to deliver via multiple channels (In-App, SMS, Email, Push, WhatsApp).
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
        db_index=True,
    )
    notification = models.ForeignKey(
        Notification,
        on_delete=models.CASCADE,
        related_name="deliveries",
        db_index=True,
    )
    channel = models.CharField(
        max_length=32,
        choices=DeliveryChannel.choices,
        db_index=True,
    )
    status = models.CharField(
        max_length=32,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.QUEUED,
        db_index=True,
    )
    provider_response = models.JSONField(default=dict, blank=True)
    attempt_count = models.IntegerField(default=0)
    sent_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notification_deliveries"
        verbose_name = "Notification Delivery"
        verbose_name_plural = "Notification Deliveries"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["notification", "channel"]),
            models.Index(fields=["channel", "status"]),
        ]

    def __str__(self) -> str:
        return f"Delivery({self.notification_id} - {self.channel} - {self.status})"


class PushDeviceToken(models.Model):
    """
    Registered push notification token for a customer device (Expo Push / FCM).
    Tokens are strictly bound to the authenticated user and deactivated on logout or DeviceNotRegistered.
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
        db_index=True,
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_tokens",
        db_index=True,
    )
    token = models.CharField(
        max_length=512,
        unique=True,
        db_index=True,
    )
    provider = models.CharField(
        max_length=16,
        choices=PushProvider.choices,
        default=PushProvider.EXPO,
        db_index=True,
    )
    platform = models.CharField(
        max_length=16,
        choices=PushPlatform.choices,
        default=PushPlatform.ANDROID,
    )
    device_id = models.CharField(max_length=255, blank=True, default="")
    device_name = models.CharField(max_length=255, blank=True, default="")
    app_version = models.CharField(max_length=64, blank=True, default="")
    apns_environment = models.CharField(max_length=16, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    last_seen_at = models.DateTimeField(default=timezone.now)
    last_receipt_at = models.DateTimeField(null=True, blank=True)
    invalidated_at = models.DateTimeField(null=True, blank=True)
    invalidated_reason = models.CharField(max_length=120, blank=True, default="")
    last_error = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "push_device_tokens"
        verbose_name = "Push Device Token"
        verbose_name_plural = "Push Device Tokens"
        ordering = ["-last_seen_at"]
        indexes = [
            models.Index(fields=["user", "is_active"], name="push_device_user_id_active_idx"),
            models.Index(fields=["provider", "is_active"], name="push_device_prov_active_idx"),
            models.Index(fields=["platform", "is_active"], name="push_device_plat_active_idx"),
        ]

    def __str__(self) -> str:
        masked = f"...{self.token[-8:]}" if self.token else "empty"
        return f"PushToken({self.user_id} - {self.platform}/{self.provider} - {masked})"


# Canonical alias so both PushDevice and PushDeviceToken share push_device_tokens without duplication
PushDevice = PushDeviceToken


class NotificationPreference(models.Model):
    """
    Per-user channel & category preferences.
    Security/OTP notifications remain enforced regardless of marketing opt-outs.
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_preference",
    )
    sms_enabled = models.BooleanField(default=True)
    push_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    in_app_enabled = models.BooleanField(default=True)
    order_updates = models.BooleanField(default=True)
    promotional_updates = models.BooleanField(default=True)
    new_arrivals_updates = models.BooleanField(default=True)
    security_alerts = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notification_preferences"
        verbose_name = "Notification Preference"
        verbose_name_plural = "Notification Preferences"

    def __str__(self) -> str:
        return f"NotificationPreference({self.user_id})"


from apps.notifications.campaign_models import (  # noqa: E402, F401
    AttemptStatus,
    CampaignActionType,
    CampaignCategory,
    CampaignRecipient,
    CampaignScheduleMode,
    CampaignStatus,
    CampaignTargetPlatform,
    CustomerSegment,
    FilterLogic,
    NotificationEvent,
    NotificationEventType,
    NotificationGlobalSetting,
    PredefinedSegmentKey,
    PushCampaign,
    PushDeliveryAttempt,
    RecipientStatus,
    SegmentType,
)
