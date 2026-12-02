import uuid
import django.core.validators
from django.db import migrations, models
from django.db.models import Count, Q


def populate_initial_homepage_brands(apps, schema_editor):
    """
    If HomepageBrand has not been configured yet, seed selections strictly from
    existing active catalogue brands that have active non-deleted products.
    """
    HomepageBrand = apps.get_model("homepage", "HomepageBrand")
    Brand = apps.get_model("brands", "Brand")
    ShopByBrandSetting = apps.get_model("homepage", "ShopByBrandSetting")

    if not ShopByBrandSetting.objects.exists():
        ShopByBrandSetting.objects.create(
            title="Shop by Brand",
            is_active=True,
            max_brands=14,
            display_order=1,
            view_all_url="/shop-by-brand",
            show_product_count=True,
            bg_color="#FAFAF7",
        )

    if HomepageBrand.objects.exists():
        return

    eligible_brands = (
        Brand.objects.filter(is_active=True, is_deleted=False)
        .annotate(
            active_prod_count=Count(
                "products",
                filter=Q(products__status="active", products__is_deleted=False),
                distinct=True,
            )
        )
        .filter(active_prod_count__gt=0)
        .order_by("display_order", "name")[:14]
    )

    for idx, brand in enumerate(eligible_brands, start=1):
        HomepageBrand.objects.create(
            brand=brand,
            sort_order=idx,
            is_visible=True,
        )


class Migration(migrations.Migration):

    dependencies = [
        ("brands", "0001_initial"),
        ("products", "0001_initial"),
        ("homepage", "0027_trending_yellow_bg_and_seed"),
    ]

    operations = [
        migrations.CreateModel(
            name="ShopByBrandSetting",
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
                ("title", models.CharField(default="Shop by Brand", max_length=200, verbose_name="Section Title")),
                ("is_active", models.BooleanField(db_index=True, default=True, verbose_name="Section Visibility")),
                (
                    "max_brands",
                    models.PositiveSmallIntegerField(
                        default=14,
                        validators=[
                            django.core.validators.MinValueValidator(1),
                            django.core.validators.MaxValueValidator(60),
                        ],
                        verbose_name="Maximum Displayed Brands",
                    ),
                ),
                ("display_order", models.PositiveSmallIntegerField(db_index=True, default=1, verbose_name="Display Order")),
                ("view_all_url", models.CharField(blank=True, default="/shop-by-brand", max_length=200, verbose_name="View All Destination URL")),
                ("show_product_count", models.BooleanField(default=True, verbose_name="Show Active Product Count")),
                ("bg_color", models.CharField(blank=True, default="#FAFAF7", max_length=50, verbose_name="Section Background Color")),
            ],
            options={
                "verbose_name": "Shop by Brand Setting",
                "verbose_name_plural": "Shop by Brand Settings",
            },
        ),
        migrations.RunPython(populate_initial_homepage_brands, migrations.RunPython.noop),
    ]
