import uuid
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0021_newarrival_light_yellow_bg"),
    ]

    operations = [
        migrations.CreateModel(
            name="WebinarBannerSetting",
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
                (
                    "created_at",
                    models.DateTimeField(
                        auto_now_add=True, db_index=True, verbose_name="Created At"
                    ),
                ),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "is_section_enabled",
                    models.BooleanField(
                        db_index=True,
                        default=True,
                        help_text="Enable or disable the Webinars & Events banner section on the homepage.",
                        verbose_name="Enable Banner Section",
                    ),
                ),
            ],
            options={
                "verbose_name": "Webinar Banner Setting",
                "verbose_name_plural": "Webinar Banner Settings",
            },
        ),
        migrations.CreateModel(
            name="WebinarBanner",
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
                (
                    "created_at",
                    models.DateTimeField(
                        auto_now_add=True, db_index=True, verbose_name="Created At"
                    ),
                ),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Updated At")),
                (
                    "desktop_image",
                    models.ImageField(
                        blank=True,
                        help_text="Recommended aspect ratio ~3.13:1 (e.g. 1917 x 612 px).",
                        null=True,
                        upload_to="homepage/webinar_banners/desktop/",
                        verbose_name="Desktop Banner Image",
                    ),
                ),
                (
                    "mobile_image",
                    models.ImageField(
                        blank=True,
                        help_text="Optional mobile banner image. Falls back proportionally to desktop image if omitted.",
                        null=True,
                        upload_to="homepage/webinar_banners/mobile/",
                        verbose_name="Mobile Banner Image",
                    ),
                ),
                (
                    "destination_url",
                    models.CharField(
                        blank=True,
                        default="",
                        help_text="Optional link opened when clicking the banner image. Leave blank for non-clickable image.",
                        max_length=500,
                        verbose_name="Optional Destination URL",
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[("draft", "Draft"), ("published", "Published")],
                        db_index=True,
                        default="published",
                        max_length=20,
                        verbose_name="Publication Status",
                    ),
                ),
                (
                    "is_active",
                    models.BooleanField(
                        db_index=True,
                        default=True,
                        verbose_name="Enabled",
                    ),
                ),
                (
                    "sort_order",
                    models.PositiveSmallIntegerField(
                        db_index=True,
                        default=0,
                        verbose_name="Display Order",
                    ),
                ),
            ],
            options={
                "verbose_name": "Webinar & Event Banner",
                "verbose_name_plural": "Webinar & Event Banners",
                "ordering": ["sort_order", "created_at"],
            },
        ),
    ]
