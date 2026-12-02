from django.db import migrations, models


def add_equipment_banner(apps, schema_editor):
    Banner = apps.get_model("homepage", "WebinarBanner")
    Banner.objects.using(schema_editor.connection.alias).get_or_create(
        pk="9f760692-89d2-4bbc-b746-ca36fc5b662a",
        defaults={
            "desktop_image": "bundled/faazo-clinical-equipment-banner.webp",
            "destination_url": "/products",
            "placement": "below",
            "sort_order": 1,
            "status": "published",
            "is_active": True,
        },
    )


class Migration(migrations.Migration):
    dependencies = [("homepage", "0030_populate_most_searched_from_existing_catalog")]

    operations = [
        migrations.AddField(
            model_name="webinarbanner",
            name="placement",
            field=models.CharField(
                choices=[("carousel", "Main carousel"), ("below", "Below the carousel")],
                default="carousel",
                max_length=12,
            ),
        ),
        migrations.RunPython(add_equipment_banner, migrations.RunPython.noop),
    ]
