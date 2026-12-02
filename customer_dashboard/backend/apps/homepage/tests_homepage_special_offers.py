from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.homepage.models import LimitedTimeOffer
from apps.inventory.models import ProductInventory
from apps.pricing.models import ProductPricing
from apps.products.models import Product, ProductStatus


class HomepageSpecialOffersTests(APITestCase):
    offers_url = "/api/v1/homepage/offers/"

    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(
            email="special-offers-admin@example.test", password=None,
            full_name="Special Offers Admin", role="admin",
        )
        cls.brand = Brand.objects.create(name="Special Offers Test Brand")
        cls.category = Category.objects.create(name="Special Offers Test Category")

    def product(self, sku, *, status=ProductStatus.ACTIVE, stock=5, backorders=False):
        product = Product.objects.create(
            name=sku, sku=sku, brand=self.brand, category=self.category, status=status,
        )
        ProductPricing.objects.create(product=product, mrp=Decimal("1200"), selling_price=Decimal("1000"))
        ProductInventory.objects.create(product=product, current_stock=stock, allow_backorders=backorders)
        return product

    def homepage_offers(self):
        response = self.client.get(self.offers_url, {"placement": "homepage"})
        self.assertEqual(response.status_code, 200)
        return response.json()["data"]

    def test_admin_publication_price_edit_deactivation_and_removal(self):
        product = self.product("SPECIAL-LIFECYCLE")
        self.client.force_authenticate(self.admin)
        result = self.client.post(self.offers_url, {
            "heading": "Instrument offer", "product": str(product.pk),
            "original_price": "1200.00", "discounted_price": "900.00", "is_active": False,
        }, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        url = f'{self.offers_url}{result.json()["data"]["id"]}/'
        self.assertEqual(self.homepage_offers(), [])

        result = self.client.patch(url, {"is_active": True}, format="json")
        self.assertEqual(result.status_code, 200)
        card, = self.homepage_offers()
        self.assertEqual(card["product_slug"], product.slug)
        self.assertEqual(card["discounted_price"], 900)
        self.assertEqual(card["pricing"]["discount_percentage"], 25)

        self.assertEqual(self.client.patch(url, {"discounted_price": "720.00"}, format="json").status_code, 200)
        card, = self.homepage_offers()
        self.assertEqual(card["discounted_price"], 720)
        self.assertEqual(card["pricing"]["discount_percentage"], 40)
        self.assertEqual(self.client.patch(url, {"is_active": False}, format="json").status_code, 200)
        self.assertEqual(self.homepage_offers(), [])

        self.assertEqual(self.client.patch(url, {"is_active": True}, format="json").status_code, 200)
        self.assertIn(self.client.delete(url).status_code, (200, 204))
        self.client.force_authenticate(user=None)
        self.assertEqual(self.homepage_offers(), [])

    def test_excludes_unavailable_unpublished_and_outside_window_preserves_order(self):
        now = timezone.now()
        first = self.product("SPECIAL-FIRST", stock=0, backorders=True)
        second = self.product("SPECIAL-SECOND")
        unavailable = self.product("SPECIAL-OUT", stock=0)
        draft = self.product("SPECIAL-DRAFT", status=ProductStatus.DRAFT)
        deleted = self.product("SPECIAL-DELETED")
        Product.objects.filter(pk=deleted.pk).update(is_deleted=True)
        for name, product, fields in (
            ("Second", second, {"sort_order": 2}),
            ("First", first, {"sort_order": 1, "start_date": now - timedelta(minutes=1)}),
            ("Expired", second, {"end_date": now - timedelta(seconds=1)}),
            ("Scheduled", second, {"start_date": now + timedelta(minutes=1)}),
            ("Unavailable", unavailable, {}),
            ("Draft", draft, {}),
            ("Deleted", deleted, {}),
            ("Unlinked", None, {}),
        ):
            LimitedTimeOffer.objects.create(heading=name, product=product, **fields)
        self.assertEqual([row["heading"] for row in self.homepage_offers()], ["First", "Second"])
        original_response = self.client.get(self.offers_url).json()["data"]
        self.assertIn("Unlinked", [row["heading"] for row in original_response])
