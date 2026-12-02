from django.apps import apps
from django.core.management.base import BaseCommand
from apps.homepage.trending_seed import seed_trending_catalog_and_selection


class Command(BaseCommand):
    help = (
        "Seeds 8 additional dental products, selects 5 for Trending Products with "
        "light-yellow (#FEF9E7) styling, and hides homepage NSK spotlight banners."
    )

    def handle(self, *args, **options):
        total_added, trending_count = seed_trending_catalog_and_selection(apps.get_model)
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {total_added} products and selected {trending_count} Trending Products (#FEF9E7) replacing NSK slot."
            )
        )
