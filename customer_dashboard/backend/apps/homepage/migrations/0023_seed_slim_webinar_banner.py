import os
from django.core.files import File
from django.db import migrations


def update_to_slim_webinar_banner(apps, schema_editor):
    WebinarBanner = apps.get_model("homepage", "WebinarBanner")
    slim_path = r"C:\Users\rohan\.gemini\antigravity\brain\5ec52b9f-bf0e-45c3-9355-0211e96ddbd5\.user_uploaded\media_1796102431516_0cb7c3ff.jpg"
    if not os.path.exists(slim_path):
        return

    old_banners = WebinarBanner.objects.filter(
        desktop_image__icontains="webinar_retreat_banner_1796101888330"
    )
    for wb in old_banners:
        with open(slim_path, "rb") as f:
            wb.desktop_image.save("webinar_slim_banner.jpg", File(f), save=True)


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0022_webinarbanner_webinarbannersetting"),
    ]

    operations = [
        migrations.RunPython(update_to_slim_webinar_banner, migrations.RunPython.noop),
    ]
