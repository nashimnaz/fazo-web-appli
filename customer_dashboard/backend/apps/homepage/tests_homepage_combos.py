from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.combos.models import ComboDeal, ComboDealProduct, ComboDealStatus
from apps.products.models import Product, ProductStatus


class HomepageComboTests(APITestCase):
    public_url = "/api/v1/homepage/combo-deals/"
    settings_url = public_url + "settings/"

    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(
            email="combo-homepage-admin@example.test", password=None,
            full_name="Combo Homepage Admin", role="admin",
        )
        cls.product = Product.objects.create(
            name="Practice Instrument", sku="COMBO-TEST-01", status=ProductStatus.ACTIVE,
            brand=Brand.objects.create(name="Test Brand"),
            category=Category.objects.create(name="Test Category"),
        )
        cls.first = cls.make_combo("First combo", is_featured=True)
        cls.second = cls.make_combo("Second combo")
        cls.draft = cls.make_combo("Draft combo", status=ComboDealStatus.DRAFT, is_featured=True)
        cls.make_combo("Unavailable combo", inventory=0, is_featured=True)

    @classmethod
    def make_combo(cls, title, **overrides):
        fields = {"status": ComboDealStatus.ACTIVE, "inventory": 5, "combo_price": Decimal("1200")}
        fields.update(overrides)
        combo = ComboDeal.objects.create(title=title, **fields)
        ComboDealProduct.objects.create(combo_deal=combo, product=cls.product, quantity=1)
        ComboDeal.objects.filter(pk=combo.pk).update(original_price=Decimal("2000"))
        return combo

    def public_cards(self):
        response = self.client.get(self.public_url)
        self.assertEqual(response.status_code, 200)
        return response.json()["data"]["combos"]

    def test_featured_selection_uses_active_eligible_combos_and_catalog_pricing(self):
        cards = self.public_cards()
        self.assertEqual([card["id"] for card in cards], [str(self.first.pk)])
        self.assertEqual(cards[0]["effective_price"], "1200.00")
        self.assertEqual(cards[0]["discount_percentage"], 40)
        self.assertNotIn("dealer_price", cards[0])

    def test_admin_publish_order_limit_and_visibility(self):
        ids = [str(self.second.pk), str(self.first.pk)]
        payload = {"enabled": True, "limit": 1, "combo_ids": ids}
        self.assertIn(self.client.put(self.settings_url, payload, format="json").status_code, (401, 403))

        self.client.force_authenticate(self.admin)
        matches = self.client.get(self.settings_url, {"search": "second"}).json()["data"]
        self.assertEqual([card["id"] for card in matches], ids[:1])
        self.assertEqual(self.client.put(self.settings_url, payload, format="json").status_code, 200)
        self.assertEqual(self.client.get(self.settings_url).json()["data"]["settings"], payload)
        self.assertEqual([card["id"] for card in self.public_cards()], ids[:1])
        self.assertEqual(self.client.put(
            self.settings_url, {**payload, "combo_ids": [str(self.draft.pk)]}, format="json",
        ).status_code, 400)

        payload.update(limit=2)
        self.assertEqual(self.client.put(self.settings_url, payload, format="json").status_code, 200)
        self.assertEqual([card["id"] for card in self.public_cards()], ids)
        payload.update(combo_ids=ids[1:])
        self.assertEqual(self.client.put(self.settings_url, payload, format="json").status_code, 200)
        self.assertEqual([card["id"] for card in self.public_cards()], ids[1:])
        self.assertTrue(ComboDeal.objects.filter(pk=self.second.pk).exists())

        self.assertEqual(self.client.put(
            self.settings_url, {**payload, "enabled": False}, format="json",
        ).status_code, 200)
        self.assertEqual(self.public_cards(), [])
        self.assertFalse(self.client.get(self.public_url).json()["data"]["enabled"])
