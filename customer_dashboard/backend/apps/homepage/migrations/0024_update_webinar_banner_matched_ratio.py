import io
import os
from PIL import Image as PILImage
from django.core.files.base import ContentFile
from django.db import migrations


def update_to_matched_ratio_banner(apps, schema_editor):
    WebinarBanner = apps.get_model("homepage", "WebinarBanner")
    src = r"C:\Users\rohan\.gemini\antigravity\brain\5ec52b9f-bf0e-45c3-9355-0211e96ddbd5\faazo_webinar_banner_1796106986132.jpg"
    if not os.path.exists(src):
        return

    with PILImage.open(src) as im:
        w, h = im.size
        top = int(h * 0.302)
        bottom = int(h * 0.702)
        cropped = im.crop((0, top, w, bottom))
        buf = io.BytesIO()
        cropped.save(buf, format="JPEG", quality=92)
        raw_bytes = buf.getvalue()

    targets = WebinarBanner.objects.filter(
        desktop_image__icontains="webinar_retreat_banner"
    ) | WebinarBanner.objects.filter(
        desktop_image__icontains="webinar_slim_banner"
    ) | WebinarBanner.objects.filter(
        desktop_image__icontains="media_1796102431516"
    )

    if targets.exists():
        for wb in targets:
            wb.desktop_image.save("faazo_webinar_matched_banner.jpg", ContentFile(raw_bytes), save=True)
    elif WebinarBanner.objects.count() == 0:
        wb = WebinarBanner(
            status="published",
            is_active=True,
            sort_order=1,
            destination_url="",
        )
        wb.desktop_image.save("faazo_webinar_matched_banner.jpg", ContentFile(raw_bytes), save=True)


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0023_seed_slim_webinar_banner"),
    ]

    operations = [
        migrations.RunPython(update_to_matched_ratio_banner, migrations.RunPython.noop),
    ]
