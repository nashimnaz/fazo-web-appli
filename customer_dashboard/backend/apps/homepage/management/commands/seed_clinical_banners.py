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
    help = "Seed 4 engaging clinical Hero Banners and 8 Promotional Banners (Desktop + 2.27:1 Mobile) for Website & App."

    def add_arguments(self, parser):
        parser.add_argument(
            "--refresh-images",
            action="store_true",
            help="Re-upload seed images onto matching titles even if an image already exists.",
        )

    def handle(self, *args, **options):
        seed_dir = Path(__file__).resolve().parents[2] / "seed_banners"
        refresh = bool(options.get("refresh_images"))
        if not seed_dir.exists():
            self.stderr.write(self.style.ERROR(f"Seed banners folder missing: {seed_dir}"))
            return

        hero_specs = [
            {
                "title": "Modern Clinical Suite & 3D Imaging",
                "heading": "Upgrade Your Dental Practice",
                "subheading": "Smart operatory units, wireless 3D scanners & ergonomic care",
                "cta_text": "Shop Equipment",
                "cta_link": "/products",
                "desktop_file": "hero-1-desktop.jpg",
                "mobile_file": "hero-1-mobile.jpg",
                "sort_order": 1,
            },
            {
                "title": "Precision Handpieces & Rotary Turbines",
                "heading": "Precision Performance Perfection",
                "subheading": "LED titanium high-speed handpieces & German diamond burs",
                "cta_text": "Explore Handpieces",
                "cta_link": "/products",
                "desktop_file": "hero-2-desktop.jpg",
                "mobile_file": "hero-2-mobile.jpg",
                "sort_order": 2,
            },
            {
                "title": "Implantology & Restorative Offers",
                "heading": "Implant & Restorative Essentials",
                "subheading": "Save up to 35% on titanium implants, crowns & composites",
                "cta_text": "View Offer Deals",
                "cta_link": "/offers",
                "desktop_file": "hero-3-desktop.jpg",
                "mobile_file": "hero-3-mobile.jpg",
                "sort_order": 3,
            },
            {
                "title": "Sterilization & Clinic Hygiene Care",
                "heading": "Class-B Autoclaves & Scaling",
                "subheading": "Certified infection-control gear built for busy practices",
                "cta_text": "Shop Hygiene",
                "cta_link": "/special-offers",
                "desktop_file": "hero-4-desktop.jpg",
                "mobile_file": "hero-4-mobile.jpg",
                "sort_order": 4,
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

            if created or refresh or not slide.desktop_image:
                with desk_path.open("rb") as f:
                    slide.desktop_image.save(spec["desktop_file"], File(f), save=False)
            if created or refresh or not slide.mobile_image:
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
            # Carousel promotional banners (4 slides)
            {
                "title": "Mega Clinic Sale - Up to 40% Off",
                "display_mode": BannerDisplayMode.CAROUSEL,
                "placement": "carousel",
                "destination_url": "/offers",
                "desktop_file": "promo-1-desktop.jpg",
                "mobile_file": "promo-1-mobile.jpg",
                "sort_order": 1,
            },
            {
                "title": "Clinic Upgrade - Operatory Chairs",
                "display_mode": BannerDisplayMode.CAROUSEL,
                "placement": "carousel",
                "destination_url": "/products",
                "desktop_file": "promo-2-desktop.jpg",
                "mobile_file": "promo-2-mobile.jpg",
                "sort_order": 2,
            },
            {
                "title": "New Launch - Endodontics & Surgical Optics",
                "display_mode": BannerDisplayMode.CAROUSEL,
                "placement": "carousel",
                "destination_url": "/new-arrivals",
                "desktop_file": "promo-3-desktop.jpg",
                "mobile_file": "promo-3-mobile.jpg",
                "sort_order": 3,
            },
            {
                "title": "Hot Offer - Titanium Handpieces 25% Off",
                "display_mode": BannerDisplayMode.CAROUSEL,
                "placement": "carousel",
                "destination_url": "/special-offers",
                "desktop_file": "promo-4-desktop.jpg",
                "mobile_file": "promo-4-mobile.jpg",
                "sort_order": 4,
            },
            # Standalone promotional banners (4 individual banners spread across distinct homepage areas)
            {
                "title": "Featured Series - Implant & Restorative Collection",
                "display_mode": BannerDisplayMode.STANDALONE,
                "placement": "after_daily_offers",
                "destination_url": "/products",
                "desktop_file": "promo-5-desktop.jpg",
                "mobile_file": "promo-5-mobile.jpg",
                "sort_order": 5,
            },
            {
                "title": "Smart 3D Clinic Suite - Scanners & Chairs",
                "display_mode": BannerDisplayMode.STANDALONE,
                "placement": "after_brands",
                "destination_url": "/products",
                "desktop_file": "promo-6-desktop.jpg",
                "mobile_file": "promo-6-mobile.jpg",
                "sort_order": 6,
            },
            {
                "title": "Best Sellers - Sterilization & Scaler Kits",
                "display_mode": BannerDisplayMode.STANDALONE,
                "placement": "below",
                "destination_url": "/best-sellers",
                "desktop_file": "promo-7-desktop.jpg",
                "mobile_file": "promo-7-mobile.jpg",
                "sort_order": 7,
            },
            {
                "title": "Flash Deal - Class-B Autoclave Pro",
                "display_mode": BannerDisplayMode.STANDALONE,
                "placement": "before_footer",
                "destination_url": "/offers",
                "desktop_file": "promo-8-desktop.jpg",
                "mobile_file": "promo-8-mobile.jpg",
                "sort_order": 8,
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

            if created or refresh or not banner.desktop_image:
                with desk_path.open("rb") as f:
                    banner.desktop_image.save(spec["desktop_file"], File(f), save=False)
            if created or refresh or not banner.mobile_image:
                with mob_path.open("rb") as f:
                    banner.mobile_image.save(spec["mobile_file"], File(f), save=False)

            banner.save()
            action = "Created" if created else "Updated"
            self.stdout.write(self.style.SUCCESS(f"{action} Promotional Banner: {spec['title']}"))

        self.stdout.write(
            self.style.SUCCESS(
                f"Done! Active HeroSlides: {HeroSlide.objects.filter(is_active=True).count()} | "
                f"Published WebinarBanners: {WebinarBanner.objects.filter(is_active=True, status='published').count()}"
            )
        )
