from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from apps.products.models import Product
from apps.reviews.models import ProductReview, ReviewStatus
from apps.reviews.services import ReviewService


def fixture_reviews():
    # Exact fingerprint from verify_reviews_module.py. Approval or an unverified
    # purchase is not used as evidence that a review is fabricated.
    return ProductReview.objects.filter(
        is_deleted=False,
        user__email__regex=r"^test_reviewer_[0-9a-f]{6}@faazo\.com$",
        user__full_name="Dr. Automated Tester",
        rating=5,
        title="Outstanding Precision & Low Vibration!",
        comment="Used this in clinical practice for 2 weeks. Extremely quiet operation and ceramic bearings perform great.",
        pros="Quiet, Autoclavable, High torque",
        cons="None so far",
    )


def rating_differences():
    counts = defaultdict(dict)
    for row in ProductReview.objects.filter(status=ReviewStatus.APPROVED, is_deleted=False).order_by().values(
        "product_id", "rating",
    ).annotate(count=Count("pk")).iterator():
        counts[row["product_id"]][str(row["rating"])] = row["count"]

    products = Product.objects.only("pk", "sku", "average_rating", "total_reviews", "rating_distribution")
    for product in products.iterator():
        distribution = counts.get(product.pk, {})
        count = sum(distribution.values())
        stars = sum(int(rating) * quantity for rating, quantity in distribution.items())
        average = Decimal(str(round(stars / count, 2))) if count else Decimal("0.00")
        cached_distribution = {key: value for key, value in (product.rating_distribution or {}).items() if value}
        if (average, count, distribution) != (product.average_rating, product.total_reviews, cached_distribution):
            yield product, average, count


class Command(BaseCommand):
    help = "Audit stored ratings against approved reviews and optionally repair them after a database backup."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true")
        parser.add_argument("--backup-file")
        parser.add_argument("--remove-confirmed", action="append", type=UUID, default=[], metavar="REVIEW_ID")

    def handle(self, *args, **options):
        fixtures = list(fixture_reviews().values_list("pk", "product__sku"))
        self.stdout.write(f"Confirmed verification-script review candidates: {len(fixtures)}")
        for review_id, sku in fixtures:
            self.stdout.write(f"{review_id} {sku}")
        differences = list(rating_differences())
        self.stdout.write(f"Product rating summaries that differ from approved reviews: {len(differences)}")
        for product, average, count in differences:
            self.stdout.write(f"{product.sku}: {product.average_rating}/{product.total_reviews} -> {average}/{count}")
        if not options["apply"]:
            return

        backup = options["backup_file"]
        if not backup or not Path(backup).is_file() or Path(backup).stat().st_size == 0:
            raise CommandError("Pass --backup-file with the database backup created before applying this audit.")
        review_ids = set(options["remove_confirmed"])
        fixture_ids = {review_id for review_id, _ in fixtures}
        if review_ids - fixture_ids:
            raise CommandError("At least one requested review ID does not match the verification-script fingerprint.")

        if fixture_ids - review_ids:
            raise CommandError("Review the listed fixture IDs and confirm each with --remove-confirmed before applying.")

        with transaction.atomic():
            # Treat only explicitly confirmed fixture IDs as deleted and retain their audit rows.
            removed = fixture_reviews().filter(pk__in=review_ids).update(is_deleted=True, deleted_at=timezone.now())
            affected = list(rating_differences())
            for product, _, _ in affected:
                ReviewService.recalculate_product_ratings(product)
            if next(rating_differences(), None) is not None:
                raise CommandError("Ratings could not be fully reconciled. Changes were rolled back.")

        self.stdout.write(self.style.SUCCESS(
            f"Soft-deleted {removed} confirmed fixture reviews and reconciled {len(affected)} product rating summaries."
        ))
