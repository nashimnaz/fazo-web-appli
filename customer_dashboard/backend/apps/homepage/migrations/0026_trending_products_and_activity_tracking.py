from decimal import Decimal
import uuid
import django.core.validators
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("homepage", "0025_update_webinar_banner_exact_4_5"),
    ]

    operations = [
        migrations.CreateModel(
            name="ProductActivityEvent",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        db_index=True,
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("view", "Product View"),
                            ("cart_add", "Add to Cart"),
                            ("wishlist_add", "Wishlist Addition"),
                        ],
                        db_index=True,
                        max_length=20,
                        verbose_name="Event Type",
                    ),
                ),
                (
                    "actor_hash",
                    models.CharField(
                        db_index=True,
                        help_text="SHA-256 hash used strictly for duplicate-event suppression.",
                        max_length=64,
                        verbose_name="Actor Fingerprint Hash",
                    ),
                ),
                ("quantity", models.PositiveSmallIntegerField(default=1, verbose_name="Quantity")),
                (
                    "product",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="activity_events",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="product_activity_events",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="User",
                    ),
                ),
            ],
            options={
                "verbose_name": "Product Activity Event",
                "verbose_name_plural": "Product Activity Events",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="TrendingProductSetting",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        db_index=True,
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                ("title", models.CharField(default="Trending Products", max_length=200, verbose_name="Section Title")),
                (
                    "subtitle",
                    models.CharField(
                        blank=True,
                        default="Discover what dental professionals are shopping for.",
                        max_length=300,
                        verbose_name="Section Subtitle",
                    ),
                ),
                ("is_active", models.BooleanField(db_index=True, default=True, verbose_name="Section Visibility")),
                ("display_order", models.PositiveSmallIntegerField(db_index=True, default=1, verbose_name="Display Order")),
                ("bg_color", models.CharField(blank=True, default="#FFFFFF", max_length=50, verbose_name="Background Color")),
                ("show_badge", models.BooleanField(default=True, verbose_name="Show Trending Badge")),
                ("badge_text", models.CharField(blank=True, default="TRENDING", max_length=50, verbose_name="Badge Text")),
                (
                    "max_products",
                    models.PositiveSmallIntegerField(
                        default=12,
                        validators=[
                            django.core.validators.MinValueValidator(1),
                            django.core.validators.MaxValueValidator(60),
                        ],
                        verbose_name="Max Products Displayed",
                    ),
                ),
                ("view_all_url", models.CharField(blank=True, default="/trending", max_length=200, verbose_name="View All Link URL")),
                (
                    "selection_mode",
                    models.CharField(
                        choices=[
                            ("automatic", "Automatic (Activity Ranking)"),
                            ("manual", "Manual Selection"),
                            ("hybrid", "Hybrid (Pinned + Automatic)"),
                        ],
                        db_index=True,
                        default="automatic",
                        max_length=20,
                        verbose_name="Selection Mode",
                    ),
                ),
                (
                    "activity_window_days",
                    models.PositiveSmallIntegerField(
                        default=30,
                        validators=[
                            django.core.validators.MinValueValidator(1),
                            django.core.validators.MaxValueValidator(365),
                        ],
                        verbose_name="Activity Window (Days)",
                    ),
                ),
                (
                    "min_activity_threshold",
                    models.PositiveSmallIntegerField(
                        default=1,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(10000),
                        ],
                        verbose_name="Minimum Activity Threshold",
                    ),
                ),
                (
                    "refresh_interval_minutes",
                    models.PositiveSmallIntegerField(
                        default=60,
                        validators=[
                            django.core.validators.MinValueValidator(5),
                            django.core.validators.MaxValueValidator(10080),
                        ],
                        verbose_name="Ranking Refresh Frequency (Minutes)",
                    ),
                ),
                (
                    "max_pinned_products",
                    models.PositiveSmallIntegerField(
                        default=6,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(30),
                        ],
                        verbose_name="Max Pinned Products (Hybrid Mode)",
                    ),
                ),
                (
                    "weight_purchases",
                    models.PositiveSmallIntegerField(
                        default=40,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Recent Purchases & Velocity",
                    ),
                ),
                (
                    "weight_cart",
                    models.PositiveSmallIntegerField(
                        default=25,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Add-to-Cart Activity",
                    ),
                ),
                (
                    "weight_views",
                    models.PositiveSmallIntegerField(
                        default=20,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Product Views",
                    ),
                ),
                (
                    "weight_wishlist",
                    models.PositiveSmallIntegerField(
                        default=15,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Wishlist Additions",
                    ),
                ),
                ("exclude_out_of_stock", models.BooleanField(default=True, verbose_name="Exclude Out-of-Stock Products")),
                ("last_refreshed_at", models.DateTimeField(blank=True, null=True, verbose_name="Last Ranking Refresh")),
            ],
            options={
                "verbose_name": "Trending Products Setting",
                "verbose_name_plural": "Trending Products Settings",
            },
        ),
        migrations.CreateModel(
            name="TrendingProductScore",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        db_index=True,
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "score",
                    models.DecimalField(
                        db_index=True,
                        decimal_places=4,
                        default=Decimal("0.0000"),
                        max_digits=10,
                        verbose_name="Weighted Score",
                    ),
                ),
                ("rank", models.PositiveIntegerField(db_index=True, default=0, verbose_name="Calculated Rank")),
                ("purchase_count", models.PositiveIntegerField(default=0, verbose_name="Recent Units Purchased")),
                ("order_count", models.PositiveIntegerField(default=0, verbose_name="Recent Order Count")),
                (
                    "recent_growth_rate",
                    models.DecimalField(
                        decimal_places=4,
                        default=Decimal("0.0000"),
                        max_digits=8,
                        verbose_name="Recent Sales Growth Rate",
                    ),
                ),
                ("cart_add_count", models.PositiveIntegerField(default=0, verbose_name="Recent Add-to-Cart Count")),
                ("view_count", models.PositiveIntegerField(default=0, verbose_name="Recent View Count")),
                ("wishlist_count", models.PositiveIntegerField(default=0, verbose_name="Recent Wishlist Count")),
                ("raw_activity_total", models.PositiveIntegerField(default=0, verbose_name="Total Activity Signals")),
                ("window_days", models.PositiveSmallIntegerField(default=30, verbose_name="Activity Window (Days)")),
                ("calculated_at", models.DateTimeField(db_index=True, default=django.utils.timezone.now, verbose_name="Calculated At")),
                (
                    "product",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="trending_score_entry",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
            ],
            options={
                "verbose_name": "Trending Product Score",
                "verbose_name_plural": "Trending Product Scores",
                "ordering": ["rank", "-score"],
            },
        ),
        migrations.CreateModel(
            name="TrendingCuratedProduct",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        db_index=True,
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "rule_type",
                    models.CharField(
                        choices=[
                            ("manual", "Manual Selection"),
                            ("pinned", "Hybrid Pinned"),
                            ("excluded", "Hybrid Excluded"),
                        ],
                        db_index=True,
                        default="manual",
                        max_length=20,
                        verbose_name="Rule Type",
                    ),
                ),
                ("custom_badge", models.CharField(blank=True, default="", max_length=50, verbose_name="Custom Badge Override")),
                ("sort_order", models.PositiveSmallIntegerField(db_index=True, default=0, verbose_name="Sort Order")),
                ("is_active", models.BooleanField(db_index=True, default=True, verbose_name="Is Active")),
                (
                    "product",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="trending_rules",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
            ],
            options={
                "verbose_name": "Trending Curated Product",
                "verbose_name_plural": "Trending Curated Products",
                "ordering": ["sort_order", "created_at"],
                "unique_together": {("product", "rule_type")},
            },
        ),
        migrations.AddIndex(
            model_name="productactivityevent",
            index=models.Index(fields=["event_type", "created_at"], name="homepage_pr_event_t_be68da_idx"),
        ),
        migrations.AddIndex(
            model_name="productactivityevent",
            index=models.Index(fields=["product", "event_type", "created_at"], name="homepage_pr_product_71c22e_idx"),
        ),
        migrations.AddIndex(
            model_name="productactivityevent",
            index=models.Index(fields=["product", "event_type", "actor_hash", "created_at"], name="homepage_pr_product_804fc5_idx"),
        ),
    ]
