from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.inventory.models import ProductInventory
from apps.pricing.models import ProductPricing
from apps.products.models import Product, ProductStatus


class CustomProductSectionsTests(APITestCase):
    public = "/api/v1/homepage/custom-product-sections/"
    admin_url = public + "manage/"

    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(
            email="custom-sections@example.test", password=None, role="admin", full_name="Section Admin",
        )
        brand = Brand.objects.create(name="Section Test Brand")
        category = Category.objects.create(name="Section Test Category")
        cls.products = []
        for index in range(8):
            product = Product.objects.create(
                name=f"Section product {index}", sku=f"SECTION-{index}", brand=brand, category=category,
                status=ProductStatus.DRAFT if index == 0 else ProductStatus.ACTIVE,
            )
            ProductPricing.objects.create(product=product, mrp=100, selling_price=90)
            ProductInventory.objects.create(product=product, current_stock=0 if index == 1 else 3)
            cls.products.append(str(product.pk))

    def ids_in(self, response):
        self.assertEqual(response.status_code, 200, response.data)
        return [item["product_id"] for item in response.json()["data"]["products"]]

    def test_admin_preview_publication_order_and_collection_limit(self):
        payload = {
            "title": "Supplier Collection", "subtitle": "Clinical products",
            "background_color": "#F6FCF7", "product_ids": self.products,
        }
        self.assertIn(self.client.post(self.admin_url, payload, format="json").status_code, (401, 403))
        self.client.force_authenticate(self.admin)
        created = self.client.post(self.admin_url, payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        section = created.json()["data"]
        self.assertEqual(section["slug"], "supplier-collection")
        admin_detail = f'{self.admin_url}{section["id"]}/'
        collection = self.public + "by-slug/supplier-collection/"
        self.assertEqual(self.client.get(collection).status_code, 404)
        self.assertEqual(self.client.get(self.public).json()["data"], [])
        preview = self.client.post(self.admin_url + "preview/", {"product_ids": self.products}, format="json")
        self.assertEqual([item["product_id"] for item in preview.json()["data"]], self.products[2:7])

        publish = {"status": "published", "product_ids": list(reversed(self.products)), "display_order": 3}
        self.assertEqual(self.client.patch(admin_detail, publish, format="json").status_code, 200)
        second = self.client.post(self.admin_url, {
            **payload, "title": "Another Collection", "status": "published", "display_order": 1,
            "product_ids": [self.products[-1]],
        }, format="json")
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual([row["settings"]["title"] for row in self.client.get(self.public).json()["data"]],
                         ["Another Collection", "Supplier Collection"])
        _, homepage_section = self.client.get(self.public).json()["data"]
        self.assertEqual([row["product_id"] for row in homepage_section["products"]], self.products[:1:-1][:5])
        self.assertEqual(homepage_section["settings"]["background_color"], "#F6FCF7")
        self.assertEqual(self.ids_in(self.client.get(collection)), self.products[:1:-1])
        self.assertEqual(self.ids_in(self.client.get(self.public + "by-slug/another-collection/")), self.products[-1:])
        detail = self.client.get(admin_detail).json()["data"]
        self.assertEqual(detail["selected_count"], 8)
        self.assertEqual([row["id"] for row in detail["products"]], list(reversed(self.products)))

        self.assertEqual(self.client.patch(admin_detail, {"slug": "another-collection"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(admin_detail, {"background_color": "#EEEEEE"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(admin_detail, {"slug": "new-slug"}, format="json").status_code, 200)
        self.assertEqual(self.client.get(collection).status_code, 404)
        collection = self.public + "by-slug/new-slug/"
        self.assertEqual(self.ids_in(self.client.get(collection)), self.products[:1:-1])
        self.assertEqual(self.client.patch(admin_detail, {"is_enabled": False}, format="json").status_code, 200)
        self.assertEqual(self.client.get(collection).status_code, 404)
        self.assertEqual(self.client.delete(admin_detail).status_code, 200)
        self.assertEqual(Product.objects.filter(pk__in=self.products).count(), 8)
