import django.core.validators
from django.db import migrations, models


def set_trending_yellow_defaults(apps, schema_editor):
    TrendingProductSetting = apps.get_model("homepage", "TrendingProductSetting")
    TrendingProductSetting.objects.filter(bg_color__in=["", "#FFFFFF"]).update(bg_color="#FEF9E7")


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0026_trending_products_and_activity_tracking"),
    ]

    operations = [
        migrations.AlterField(
            model_name="trendingproductsetting",
            name="bg_color",
            field=models.CharField(blank=True, default="#FEF9E7", max_length=50, verbose_name="Background Color"),
        ),
        migrations.AlterField(
            model_name="trendingproductsetting",
            name="display_order",
            field=models.PositiveSmallIntegerField(db_index=True, default=2, verbose_name="Display Order"),
        ),
        migrations.AlterField(
            model_name="trendingproductsetting",
            name="max_products",
            field=models.PositiveSmallIntegerField(
                default=5,
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(60),
                ],
                verbose_name="Max Products Displayed",
            ),
        ),
        migrations.RunPython(set_trending_yellow_defaults, migrations.RunPython.noop),
    ]
