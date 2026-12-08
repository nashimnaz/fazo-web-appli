import uuid
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):

    dependencies = [
        ("notifications", "0005_push_tokens_and_preferences"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AlterField(
            model_name="pushdevicetoken",
            name="provider",
            field=models.CharField(
                choices=[
                    ("expo", "Expo Push Service"),
                    ("fcm", "Firebase Cloud Messaging"),
                    ("apns", "Apple Push Notification Service"),
                ],
                db_index=True,
                default="expo",
                max_length=16,
            ),
        ),
        migrations.AddField(
            model_name="pushdevicetoken",
            name="apns_environment",
            field=models.CharField(blank=True, default="", max_length=16),
        ),
        migrations.AddField(
            model_name="pushdevicetoken",
            name="invalidated_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="pushdevicetoken",
            name="invalidated_reason",
            field=models.CharField(blank=True, default="", max_length=120),
        ),
        migrations.AddField(
            model_name="pushdevicetoken",
            name="last_receipt_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddIndex(
            model_name="pushdevicetoken",
            index=models.Index(fields=["platform", "is_active"], name="push_device_plat_active_idx"),
        ),
        migrations.AddField(
            model_name="notificationpreference",
            name="new_arrivals_updates",
            field=models.BooleanField(default=True),
        ),
        migrations.CreateModel(
            name="NotificationGlobalSetting",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("singleton_key", models.CharField(default="default", max_length=32, unique=True)),
                ("default_batch_size", models.PositiveIntegerField(default=100)),
                ("batch_delay_seconds", models.FloatField(default=0.25)),
                ("max_promotional_per_day_per_user", models.PositiveIntegerField(default=2)),
                ("max_promotional_per_week_per_user", models.PositiveIntegerField(default=6)),
                ("cooldown_hours_between_campaigns", models.PositiveIntegerField(default=12)),
                ("quiet_hours_enabled", models.BooleanField(default=False)),
                ("quiet_hours_start", models.TimeField(blank=True, null=True)),
                ("quiet_hours_end", models.TimeField(blank=True, null=True)),
                ("default_android_channel_id", models.CharField(default="promotions", max_length=64)),
                (
                    "updated_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="updated_notification_global_settings",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Notification Global Setting",
                "verbose_name_plural": "Notification Global Settings",
                "db_table": "notification_global_settings",
            },
        ),
        migrations.CreateModel(
            name="CustomerSegment",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("name", models.CharField(max_length=150)),
                ("slug", models.SlugField(blank=True, max_length=170, unique=True)),
                ("description", models.TextField(blank=True, default="")),
                (
                    "segment_type",
                    models.CharField(
                        choices=[("PREDEFINED", "Predefined"), ("CUSTOM", "Custom")],
                        db_index=True,
                        default="CUSTOM",
                        max_length=16,
                    ),
                ),
                (
                    "predefined_key",
                    models.CharField(
                        blank=True,
                        choices=[
                            ("new_customers", "New customers"),
                            ("active_customers", "Active customers"),
                            ("repeat_customers", "Repeat customers"),
                            ("high_value_customers", "High-value customers"),
                            ("inactive_customers", "Inactive customers"),
                            ("first_time_buyers", "First-time buyers"),
                            ("never_purchased", "Never purchased"),
                            ("abandoned_cart", "Abandoned cart customers"),
                            ("all_eligible_app_users", "All eligible app users"),
                        ],
                        db_index=True,
                        default="",
                        max_length=64,
                    ),
                ),
                (
                    "filter_logic",
                    models.CharField(
                        choices=[("AND", "All Rules (AND)"), ("OR", "Any Rule (OR)")],
                        default="AND",
                        max_length=8,
                    ),
                ),
                ("filter_rules", models.JSONField(blank=True, default=dict)),
                ("is_system", models.BooleanField(db_index=True, default=False)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("last_estimated_users", models.PositiveIntegerField(default=0)),
                ("last_estimated_devices", models.PositiveIntegerField(default=0)),
                ("last_estimated_at", models.DateTimeField(blank=True, null=True)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="created_customer_segments",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "updated_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="updated_customer_segments",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Customer Segment",
                "verbose_name_plural": "Customer Segments",
                "db_table": "notification_customer_segments",
                "ordering": ["-is_system", "name"],
                "indexes": [
                    models.Index(fields=["segment_type", "is_active"], name="push_seg_type_active_idx"),
                    models.Index(fields=["predefined_key", "is_active"], name="push_seg_key_active_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="PushCampaign",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("name", models.CharField(max_length=200)),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("OFFERS", "Offers & Promotions"),
                            ("NEW_ARRIVALS", "New Arrivals"),
                            ("CART_RECOVERY", "Cart Recovery"),
                            ("GENERAL_PROMO", "General Announcement"),
                        ],
                        db_index=True,
                        default="OFFERS",
                        max_length=32,
                    ),
                ),
                ("title", models.CharField(max_length=120)),
                ("body", models.TextField()),
                ("image_url", models.URLField(blank=True, default="", max_length=1000)),
                (
                    "action_type",
                    models.CharField(
                        choices=[
                            ("HOME", "Home"),
                            ("PRODUCT", "Product"),
                            ("CATEGORY", "Category"),
                            ("OFFERS", "Special Offers"),
                            ("CUSTOM_URL", "Custom Approved Route"),
                        ],
                        default="HOME",
                        max_length=24,
                    ),
                ),
                ("action_target", models.CharField(blank=True, default="", max_length=255)),
                ("action_url", models.CharField(blank=True, default="", max_length=500)),
                ("extra_data", models.JSONField(blank=True, default=dict)),
                (
                    "inline_filter_logic",
                    models.CharField(
                        choices=[("AND", "All Rules (AND)"), ("OR", "Any Rule (OR)")],
                        default="AND",
                        max_length=8,
                    ),
                ),
                ("inline_filter_rules", models.JSONField(blank=True, default=dict)),
                (
                    "target_platform",
                    models.CharField(
                        choices=[
                            ("ALL", "Android & iOS"),
                            ("ANDROID", "Android Only"),
                            ("IOS", "iOS Only"),
                        ],
                        db_index=True,
                        default="ALL",
                        max_length=16,
                    ),
                ),
                ("respect_frequency_cap", models.BooleanField(default=True)),
                ("audience_snapshot", models.JSONField(blank=True, default=dict)),
                (
                    "schedule_mode",
                    models.CharField(
                        choices=[("IMMEDIATE", "Send Immediately"), ("SCHEDULED", "Schedule for Later")],
                        default="IMMEDIATE",
                        max_length=16,
                    ),
                ),
                ("scheduled_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("timezone_name", models.CharField(default="Asia/Kolkata", max_length=64)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("DRAFT", "Draft"),
                            ("SCHEDULED", "Scheduled"),
                            ("QUEUED", "Queued"),
                            ("PROCESSING", "Processing"),
                            ("COMPLETED", "Completed"),
                            ("PARTIALLY_COMPLETED", "Partially Completed"),
                            ("FAILED", "Failed"),
                            ("CANCELLED", "Cancelled"),
                        ],
                        db_index=True,
                        default="DRAFT",
                        max_length=24,
                    ),
                ),
                ("dispatch_lock_key", models.CharField(blank=True, max_length=128, null=True, unique=True)),
                ("approved_at", models.DateTimeField(blank=True, null=True)),
                ("started_at", models.DateTimeField(blank=True, null=True)),
                ("completed_at", models.DateTimeField(blank=True, null=True)),
                ("cancelled_at", models.DateTimeField(blank=True, null=True)),
                ("eligible_customers_count", models.PositiveIntegerField(default=0)),
                ("targeted_devices_count", models.PositiveIntegerField(default=0)),
                ("queued_count", models.PositiveIntegerField(default=0)),
                ("submitted_count", models.PositiveIntegerField(default=0)),
                ("confirmed_delivered_count", models.PositiveIntegerField(default=0)),
                ("failed_count", models.PositiveIntegerField(default=0)),
                ("invalid_tokens_count", models.PositiveIntegerField(default=0)),
                ("skipped_frequency_cap_count", models.PositiveIntegerField(default=0)),
                ("opened_count", models.PositiveIntegerField(default=0)),
                ("clicked_count", models.PositiveIntegerField(default=0)),
                ("last_error", models.TextField(blank=True, default="")),
                (
                    "approved_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="approved_push_campaigns",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "cancelled_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="cancelled_push_campaigns",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="created_push_campaigns",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "segment",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="campaigns",
                        to="notifications.customersegment",
                    ),
                ),
                (
                    "updated_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="updated_push_campaigns",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Push Campaign",
                "verbose_name_plural": "Push Campaigns",
                "db_table": "push_campaigns",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["status", "scheduled_at"], name="push_camp_stat_sched_idx"),
                    models.Index(fields=["category", "-created_at"], name="push_camp_cat_created_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="CampaignRecipient",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("token_snapshot", models.CharField(max_length=512)),
                ("platform", models.CharField(default="android", max_length=16)),
                ("provider", models.CharField(default="expo", max_length=16)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("PENDING", "Pending"),
                            ("QUEUED", "Queued"),
                            ("SENT", "Submitted / Accepted"),
                            ("DELIVERED", "Confirmed Delivered"),
                            ("FAILED", "Failed"),
                            ("SKIPPED", "Skipped"),
                        ],
                        db_index=True,
                        default="PENDING",
                        max_length=24,
                    ),
                ),
                ("provider_message_id", models.CharField(blank=True, db_index=True, default="", max_length=255)),
                ("receipt_checked_at", models.DateTimeField(blank=True, null=True)),
                ("receipt_status", models.CharField(blank=True, default="", max_length=32)),
                ("attempt_count", models.PositiveIntegerField(default=0)),
                ("sent_at", models.DateTimeField(blank=True, null=True)),
                ("delivered_at", models.DateTimeField(blank=True, null=True)),
                ("opened_at", models.DateTimeField(blank=True, null=True)),
                ("clicked_at", models.DateTimeField(blank=True, null=True)),
                ("error_code", models.CharField(blank=True, default="", max_length=100)),
                ("error_message", models.TextField(blank=True, default="")),
                (
                    "campaign",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="recipients",
                        to="notifications.pushcampaign",
                    ),
                ),
                (
                    "device_token",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="campaign_recipients",
                        to="notifications.pushdevicetoken",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="campaign_recipients",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Campaign Recipient",
                "verbose_name_plural": "Campaign Recipients",
                "db_table": "push_campaign_recipients",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["campaign", "status"], name="push_recip_camp_status_idx"),
                    models.Index(fields=["user", "-created_at"], name="push_recip_user_created_idx"),
                    models.Index(fields=["campaign", "platform"], name="push_recip_camp_plat_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(
                        condition=Q(device_token__isnull=False),
                        fields=("campaign", "device_token"),
                        name="uniq_campaign_device_token",
                    ),
                    models.UniqueConstraint(
                        fields=("campaign", "token_snapshot"),
                        name="uniq_campaign_token_snapshot",
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="PushDeliveryAttempt",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("attempt_number", models.PositiveIntegerField(default=1)),
                ("provider", models.CharField(default="expo", max_length=16)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("SUBMITTED", "Submitted"),
                            ("ACCEPTED", "Accepted by Provider"),
                            ("DELIVERED", "Confirmed Delivered"),
                            ("RETRYING", "Retrying"),
                            ("FAILED", "Failed"),
                            ("INVALID_TOKEN", "Invalid / Unregistered Token"),
                        ],
                        db_index=True,
                        default="SUBMITTED",
                        max_length=24,
                    ),
                ),
                ("provider_message_id", models.CharField(blank=True, db_index=True, default="", max_length=255)),
                ("error_code", models.CharField(blank=True, default="", max_length=100)),
                ("error_message", models.TextField(blank=True, default="")),
                ("is_retryable", models.BooleanField(default=False)),
                ("request_payload", models.JSONField(blank=True, default=dict)),
                ("response_payload", models.JSONField(blank=True, default=dict)),
                (
                    "campaign",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="delivery_attempts",
                        to="notifications.pushcampaign",
                    ),
                ),
                (
                    "device_token",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="delivery_attempts",
                        to="notifications.pushdevicetoken",
                    ),
                ),
                (
                    "notification",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="push_attempts",
                        to="notifications.notification",
                    ),
                ),
                (
                    "recipient",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="attempts",
                        to="notifications.campaignrecipient",
                    ),
                ),
            ],
            options={
                "verbose_name": "Push Delivery Attempt",
                "verbose_name_plural": "Push Delivery Attempts",
                "db_table": "push_delivery_attempts",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["campaign", "status"], name="push_att_camp_status_idx"),
                    models.Index(fields=["provider", "status"], name="push_att_prov_status_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="NotificationEvent",
            fields=[
                ("id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("QUEUED", "Queued"),
                            ("SUBMITTED", "Submitted"),
                            ("ACCEPTED", "Accepted"),
                            ("DELIVERED", "Confirmed Delivered"),
                            ("FAILED", "Failed"),
                            ("TOKEN_INVALIDATED", "Token Invalidated"),
                            ("OPENED", "Opened"),
                            ("CLICKED", "Clicked"),
                            ("OPTED_OUT", "Opted Out"),
                        ],
                        db_index=True,
                        max_length=24,
                    ),
                ),
                ("platform", models.CharField(blank=True, default="", max_length=16)),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("occurred_at", models.DateTimeField(db_index=True, default=django.utils.timezone.now)),
                (
                    "campaign",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="events",
                        to="notifications.pushcampaign",
                    ),
                ),
                (
                    "device_token",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="events",
                        to="notifications.pushdevicetoken",
                    ),
                ),
                (
                    "notification",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="events",
                        to="notifications.notification",
                    ),
                ),
                (
                    "recipient",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="events",
                        to="notifications.campaignrecipient",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="notification_events",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Notification Event",
                "verbose_name_plural": "Notification Events",
                "db_table": "notification_events",
                "ordering": ["-occurred_at"],
                "indexes": [
                    models.Index(fields=["campaign", "event_type"], name="notif_evt_camp_type_idx"),
                    models.Index(fields=["event_type", "-occurred_at"], name="notif_evt_type_time_idx"),
                    models.Index(fields=["user", "event_type"], name="notif_evt_user_type_idx"),
                ],
            },
        ),
    ]
