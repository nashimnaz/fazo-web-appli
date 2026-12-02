import io
import os
from pathlib import Path
from PIL import Image as PILImage
from django.core.files.base import ContentFile
from django.db import migrations


GENERATED_BANNER_SRC = (
    r"C:\Users\rohan\.gemini\antigravity\brain\5ec52b9f-bf0e-45c3-9355-0211e96ddbd5"
    r"\faazo_webinar_banner_1796106986132.jpg"
)
TARGET_FILENAME = "faazo_webinar_banner_4_5.jpg"


def crop_exact_4_5_banner_bytes():
    """Crop the 16:9 webinar banner strip cleanly to an exact 4.5:1 ratio, or read committed 4.5:1 image."""
    if os.path.exists(GENERATED_BANNER_SRC):
        with PILImage.open(GENERATED_BANNER_SRC) as im:
            w, h = im.size
            target_h = max(1, min(h, round(w / 4.5)))
            center_y = h * 0.501
            top = max(0, min(h - target_h, round(center_y - target_h / 2)))
            cropped = im.crop((0, top, w, top + target_h)).convert("RGB")
            buf = io.BytesIO()
            cropped.save(buf, format="JPEG", quality=93)
            return buf.getvalue()

    repo_root = Path(__file__).resolve().parents[5]
    committed_target = repo_root / "customer_dashboard_next" / "public" / "images" / TARGET_FILENAME
    if committed_target.exists():
        return committed_target.read_bytes()
    return None


def update_webinar_banner_to_exact_4_5(apps, schema_editor):
    raw_bytes = crop_exact_4_5_banner_bytes()
    if not raw_bytes:
        return

    # Save standalone 4.5:1 copy for frontend offline fallback if public/images exists
    repo_root = Path(__file__).resolve().parents[5]
    public_target = repo_root / "customer_dashboard_next" / "public" / "images" / TARGET_FILENAME
    if public_target.parent.exists():
        public_target.write_bytes(raw_bytes)

    WebinarBanner = apps.get_model("homepage", "WebinarBanner")
    WebinarBannerSetting = apps.get_model("homepage", "WebinarBannerSetting")

    if WebinarBannerSetting.objects.exists():
        WebinarBannerSetting.objects.update(is_section_enabled=True)
    else:
        WebinarBannerSetting.objects.create(is_section_enabled=True)

    seeded_targets = (
        WebinarBanner.objects.filter(desktop_image__icontains="webinar_retreat_banner")
        | WebinarBanner.objects.filter(desktop_image__icontains="webinar_slim_banner")
        | WebinarBanner.objects.filter(desktop_image__icontains="media_1796102431516")
        | WebinarBanner.objects.filter(desktop_image__icontains="hero1_ecommerce")
        | WebinarBanner.objects.filter(desktop_image__icontains="faazo_webinar_matched_banner")
    )

    if seeded_targets.exists():
        for wb in seeded_targets:
            wb.desktop_image.save(TARGET_FILENAME, ContentFile(raw_bytes), save=True)
    elif WebinarBanner.objects.count() == 0:
        wb = WebinarBanner(
            status="published",
            is_active=True,
            sort_order=1,
            destination_url="",
        )
        wb.desktop_image.save(TARGET_FILENAME, ContentFile(raw_bytes), save=True)


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0024_update_webinar_banner_matched_ratio"),
    ]

    operations = [
        migrations.RunPython(update_webinar_banner_to_exact_4_5, migrations.RunPython.noop),
    ]
