from decimal import Decimal
import uuid
import django.core.validators
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0001_initial"),
        ("homepage", "0028_shopbybrandsetting"),
    ]

    operations = [
        migrations.CreateModel(
            name="MostSearchedProductSetting",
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
                ("title", models.CharField(default="Most Searched Products", max_length=200, verbose_name="Section Title")),
                (
                    "subtitle",
                    models.CharField(
                        blank=True,
                        default="Discover the dental products professionals are searching for.",
                        max_length=300,
                        verbose_name="Section Subtitle",
                    ),
                ),
                ("is_active", models.BooleanField(db_index=True, default=True, verbose_name="Section Visibility")),
                (
                    "display_order",
                    models.PositiveSmallIntegerField(
                        db_index=True,
                        default=1,
                        verbose_name="Display Order (1 = Directly below Trending Products)",
                    ),
                ),
                ("bg_color", models.CharField(blank=True, default="#FEF9E7", max_length=50, verbose_name="Background Color")),
                ("show_badge", models.BooleanField(default=True, verbose_name="Show Most Searched Badge")),
                ("badge_text", models.CharField(blank=True, default="MOST SEARCHED", max_length=50, verbose_name="Badge Text")),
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
                ("view_all_url", models.CharField(blank=True, default="/most-searched", max_length=200, verbose_name="View All Link URL")),
                (
                    "selection_mode",
                    models.CharField(
                        choices=[
                            ("automatic", "Automatic (Search Analytics Ranking)"),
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
                    "min_search_threshold",
                    models.PositiveSmallIntegerField(
                        default=1,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(10000),
                        ],
                        verbose_name="Minimum Search Activity Threshold",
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
                    "weight_impressions",
                    models.PositiveSmallIntegerField(
                        default=30,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Search Result Appearances",
                    ),
                ),
                (
                    "weight_clicks",
                    models.PositiveSmallIntegerField(
                        default=45,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Product Clicks From Search",
                    ),
                ),
                (
                    "weight_visits",
                    models.PositiveSmallIntegerField(
                        default=25,
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ],
                        verbose_name="Weight: Post-Search Selections / Visits",
                    ),
                ),
                ("exclude_out_of_stock", models.BooleanField(default=True, verbose_name="Exclude Out-of-Stock Products")),
                ("last_refreshed_at", models.DateTimeField(blank=True, null=True, verbose_name="Last Ranking Refresh")),
            ],
            options={
                "verbose_name": "Most Searched Products Setting",
                "verbose_name_plural": "Most Searched Products Settings",
            },
        ),
        migrations.CreateModel(
            name="SearchQueryLog",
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
                ("query_text", models.CharField(max_length=200, verbose_name="Search Query")),
                ("normalized_query", models.CharField(db_index=True, max_length=200, verbose_name="Normalized Query")),
                ("matched_product_ids", models.JSONField(blank=True, default=list, verbose_name="Matched Product IDs")),
                ("matched_count", models.PositiveIntegerField(default=0, verbose_name="Matched Products Count")),
                ("is_product_search", models.BooleanField(db_index=True, default=False, verbose_name="Valid Product Search")),
                (
                    "source",
                    models.CharField(
                        choices=[("search", "Search Results Page"), ("suggestions", "Header Autocomplete")],
                        default="search",
                        max_length=20,
                        verbose_name="Search Source",
                    ),
                ),
                ("actor_hash", models.CharField(db_index=True, max_length=64, verbose_name="Actor Fingerprint Hash")),
            ],
            options={
                "verbose_name": "Search Query Log",
                "verbose_name_plural": "Search Query Logs",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="ProductSearchEvent",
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
                ("query_text", models.CharField(blank=True, default="", max_length=200, verbose_name="Search Query")),
                (
                    "normalized_query",
                    models.CharField(blank=True, db_index=True, default="", max_length=200, verbose_name="Normalized Query"),
                ),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("search_impression", "Search Result Appearance"),
                            ("search_click", "Click From Search Results"),
                            ("search_visit", "Post-Search Visit / Selection"),
                        ],
                        db_index=True,
                        max_length=24,
                        verbose_name="Event Type",
                    ),
                ),
                ("result_rank", models.PositiveSmallIntegerField(default=0, verbose_name="Search Result Rank")),
                ("actor_hash", models.CharField(db_index=True, max_length=64, verbose_name="Actor Fingerprint Hash")),
                (
                    "product",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="search_events",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
            ],
            options={
                "verbose_name": "Product Search Event",
                "verbose_name_plural": "Product Search Events",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="MostSearchedProductScore",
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
                        verbose_name="Weighted Search Score",
                    ),
                ),
                ("rank", models.PositiveIntegerField(db_index=True, default=0, verbose_name="Calculated Rank")),
                ("impression_count", models.PositiveIntegerField(default=0, verbose_name="Search Result Appearances")),
                ("search_click_count", models.PositiveIntegerField(default=0, verbose_name="Clicks From Search Results")),
                ("search_visit_count", models.PositiveIntegerField(default=0, verbose_name="Post-Search Visits / Selections")),
                ("distinct_query_count", models.PositiveIntegerField(default=0, verbose_name="Distinct Matching Queries")),
                ("raw_activity_total", models.PositiveIntegerField(default=0, verbose_name="Total Search Interactions")),
                ("window_days", models.PositiveSmallIntegerField(default=30, verbose_name="Activity Window (Days)")),
                ("calculated_at", models.DateTimeField(db_index=True, default=django.utils.timezone.now, verbose_name="Calculated At")),
                (
                    "product",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="most_searched_score_entry",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
            ],
            options={
                "verbose_name": "Most Searched Product Score",
                "verbose_name_plural": "Most Searched Product Scores",
                "ordering": ["rank", "-score"],
            },
        ),
        migrations.CreateModel(
            name="MostSearchedCuratedProduct",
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
                        related_name="most_searched_rules",
                        to="products.product",
                        verbose_name="Product",
                    ),
                ),
            ],
            options={
                "verbose_name": "Most Searched Curated Product",
                "verbose_name_plural": "Most Searched Curated Products",
                "ordering": ["sort_order", "created_at"],
                "unique_together": {("product", "rule_type")},
            },
        ),
        migrations.AddIndex(
            model_name="searchquerylog",
            index=models.Index(fields=["is_product_search", "created_at"], name="homepage_se_is_prod_f3e19a_idx"),
        ),
        migrations.AddIndex(
            model_name="searchquerylog",
            index=models.Index(fields=["normalized_query", "actor_hash", "created_at"], name="homepage_se_normali_0c7134_idx"),
        ),
        migrations.AddIndex(
            model_name="productsearchevent",
            index=models.Index(fields=["event_type", "created_at"], name="homepage_pr_event_t_4d9b12_idx"),
        ),
        migrations.AddIndex(
            model_name="productsearchevent",
            index=models.Index(fields=["product", "event_type", "created_at"], name="homepage_pr_product_2a8e41_idx"),
        ),
        migrations.AddIndex(
            model_name="productsearchevent",
            index=models.Index(
                fields=["product", "event_type", "actor_hash", "normalized_query", "created_at"],
                name="homepage_pr_product_9f1c52_idx",
            ),
        ),
    ]
