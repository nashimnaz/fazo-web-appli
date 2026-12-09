from pathlib import Path
from django.core.files import File
from django.core.management.base import BaseCommand
from apps.homepage.models import (
    BannerDisplayMode,
    BannerTargetPlatform,
    HeroSlide,
    HeroStandalonePlacement,
    WebinarBanner,
    WebinarBannerSetting,
)


class Command(BaseCommand):
    help = "Seed 3 clinical AI Hero Banners and 2 Promotional Banners (Desktop + 2.27:1 Mobile) for Web & App."

    def handle(self, *args, **options):
        seed_dir = Path(__file__).resolve().parents[2] / "seed_banners"
        if not seed_dir.exists():
            self.stderr.write(self.style.ERROR(f"Seed banners folder missing: {seed_dir}"))
            return

        hero_specs = [
            {
                "title": "Precision Handpieces & Rotary Systems",
                "heading": "Precision Performance Perfection",
                "subheading": "High-speed titanium turbines & diamond rotary instruments",
                "cta_text": "Explore Handpieces",
                "cta_link": "/products",
                "desktop_file": "hero-1-desktop.jpg",
                "mobile_file": "hero-1-mobile.jpg",
                "sort_order": 1,
            },
            {
                "title": "Modern Operatory Chair & 3D Imaging",
                "heading": "Engineered for Modern Practices",
                "subheading": "Ergonomic dental units, LED lights & 3D intraoral scanners",
                "cta_text": "Shop Equipment",
                "cta_link": "/products",
                "desktop_file": "hero-2-desktop.jpg",
                "mobile_file": "hero-2-mobile.jpg",
                "sort_order": 2,
            },
            {
                "title": "Implantology & Restorative Essentials",
                "heading": "Implant & Restorative Collection",
                "subheading": "Grade-5 titanium fixtures, ceramic crowns & composites",
                "cta_text": "Explore Implants",
                "cta_link": "/products",
                "desktop_file": "hero-3-desktop.jpg",
                "mobile_file": "hero-3-mobile.jpg",
                "sort_order": 3,
            },
        ]

        for spec in hero_specs:
            desk_path = seed_dir / spec["desktop_file"]
            mob_path = seed_dir / spec["mobile_file"]
            if not desk_path.exists() or not mob_path.exists():
                self.stderr.write(self.style.WARNING(f"Skipping hero '{spec['title']}' — missing files in {seed_dir}"))
                continue

            slide = HeroSlide.objects.filter(title=spec["title"]).first()
            created = slide is None
            if created:
                slide = HeroSlide(title=spec["title"])

            slide.heading = spec["heading"]
            slide.subheading = spec["subheading"]
            slide.cta_text = spec["cta_text"]
            slide.cta_link = spec["cta_link"]
            slide.display_mode = BannerDisplayMode.CAROUSEL
            slide.standalone_placement = HeroStandalonePlacement.HERO
            slide.target_platform = BannerTargetPlatform.BOTH
            slide.sort_order = spec["sort_order"]
            slide.is_active = True

            if created or not slide.desktop_image:
                with desk_path.open("rb") as f:
                    slide.desktop_image.save(spec["desktop_file"], File(f), save=False)
            if created or not slide.mobile_image:
                with mob_path.open("rb") as f:
                    slide.mobile_image.save(spec["mobile_file"], File(f), save=False)

            slide.save()
            action = "Created" if created else "Updated"
            self.stdout.write(self.style.SUCCESS(f"{action} HeroSlide: {spec['title']}"))

        setting = WebinarBannerSetting.get_settings()
        if not setting.is_section_enabled:
            setting.is_section_enabled = True
            setting.save(update_fields=["is_section_enabled"])

        promo_specs = [
            {
                "title": "Endodontics & Surgical Optics Expo",
                "display_mode": BannerDisplayMode.CAROUSEL,
                "placement": "carousel",
                "destination_url": "/offers",
                "desktop_file": "promo-1-desktop.jpg",
                "mobile_file": "promo-1-mobile.jpg",
                "sort_order": 1,
            },
            {
                "title": "Clinical Sterilization & Scaler Bundle",
                "display_mode": BannerDisplayMode.STANDALONE,
                "placement": "below",
                "destination_url": "/special-offers",
                "desktop_file": "promo-2-desktop.jpg",
                "mobile_file": "promo-2-mobile.jpg",
                "sort_order": 2,
            },
        ]

        for spec in promo_specs:
            desk_path = seed_dir / spec["desktop_file"]
            mob_path = seed_dir / spec["mobile_file"]
            if not desk_path.exists() or not mob_path.exists():
                self.stderr.write(self.style.WARNING(f"Skipping promo '{spec['title']}' — missing files in {seed_dir}"))
                continue

            banner = WebinarBanner.objects.filter(title=spec["title"]).first()
            created = banner is None
            if created:
                banner = WebinarBanner(title=spec["title"])

            banner.display_mode = spec["display_mode"]
            banner.placement = spec["placement"]
            banner.target_platform = BannerTargetPlatform.BOTH
            banner.destination_url = spec["destination_url"]
            banner.status = "published"
            banner.is_active = True
            banner.sort_order = spec["sort_order"]

            if created or not banner.desktop_image:
                with desk_path.open("rb") as f:
                    banner.desktop_image.save(spec["desktop_file"], File(f), save=False)
            if created or not banner.mobile_image:
                with mob_path.open("rb") as f:
                    banner.mobile_image.save(spec["mobile_file"], File(f), save=False)

            banner.save()
            action = "Created" if created else "Updated"
            self.stdout.write(self.style.SUCCESS(f"{action} Promotional Banner: {spec['title']}"))
