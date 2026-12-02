"""
FAAZO – Homepage CMS & Special Offers Page Content Tests
"""

from django.test import TestCase
from rest_framework.test import APIClient, APITestCase
from rest_framework import status
from apps.users.models import User
from apps.homepage.models import SpecialOffersPageContent, LimitedTimeOffer


class SpecialOffersPageContentTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            email="admin@faazo.com",
            password="AdminPassword123!",
            full_name="Admin User",
            role="admin",
            is_staff=True,
            is_superuser=True,
        )
        self.customer_user = User.objects.create_user(
            email="customer@faazo.com",
            password="CustomerPassword123!",
            full_name="Customer User",
            role="customer",
        )

    def test_default_singleton_instance_creation(self):
        content = SpecialOffersPageContent.get_instance()
        self.assertEqual(content.hero_badge, "PROFESSIONAL CLINICAL SAVINGS")
        self.assertEqual(content.hero_title, "Special Offers")
        self.assertEqual(content.hero_cta_text, "EXPLORE OFFERS")
        self.assertEqual(content.hero_trust_text, "✓ 100% Genuine Direct Import • Manufacturer Warranty")

    def test_public_get_endpoint(self):
        # Public access without authentication
        response = self.client.get("/api/v1/homepage/offers-page-content/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertTrue(data.get("success"))
        self.assertEqual(data["data"]["hero_title"], "Special Offers")
        self.assertEqual(data["data"]["hero_badge"], "PROFESSIONAL CLINICAL SAVINGS")

    def test_customer_cannot_update_page_content(self):
        self.client.force_authenticate(user=self.customer_user)
        response = self.client.patch("/api/v1/homepage/offers-page-content/", {
            "hero_title": "Hacked Title"
        })
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_update_page_content(self):
        self.client.force_authenticate(user=self.admin_user)
        payload = {
            "hero_badge": "PREMIUM CLINICAL SAVINGS",
            "hero_title": "FAAZO Dental Offers",
            "hero_description": "Exclusive savings for dental professionals and clinics.",
            "hero_cta_text": "VIEW ALL OFFERS",
            "hero_trust_text": "✓ Genuine Products • Manufacturer Warranty"
        }
        response = self.client.patch("/api/v1/homepage/offers-page-content/", payload)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertTrue(data.get("success"))
        self.assertEqual(data["data"]["hero_title"], "FAAZO Dental Offers")
        self.assertEqual(data["data"]["hero_badge"], "PREMIUM CLINICAL SAVINGS")
        self.assertEqual(data["data"]["hero_description"], "Exclusive savings for dental professionals and clinics.")
        self.assertEqual(data["data"]["hero_cta_text"], "VIEW ALL OFFERS")
        self.assertEqual(data["data"]["hero_trust_text"], "✓ Genuine Products • Manufacturer Warranty")

        # Verify DB persistence
        db_instance = SpecialOffersPageContent.get_instance()
        self.assertEqual(db_instance.hero_title, "FAAZO Dental Offers")
        self.assertEqual(db_instance.hero_badge, "PREMIUM CLINICAL SAVINGS")

    def test_featured_offer_exclusive_toggle(self):
        # Create two offers
        offer1 = LimitedTimeOffer.objects.create(
            heading="Offer 1",
            original_price=10000,
            discounted_price=8000,
            is_featured=True,
            is_active=True
        )
        offer2 = LimitedTimeOffer.objects.create(
            heading="Offer 2",
            original_price=5000,
            discounted_price=4000,
            is_featured=False,
            is_active=True
        )

        self.client.force_authenticate(user=self.admin_user)
        # Set offer2 as featured via PATCH
        response = self.client.patch(f"/api/v1/homepage/offers/{offer2.id}/", {
            "is_featured": True
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        offer1.refresh_from_db()
        offer2.refresh_from_db()
        self.assertFalse(offer1.is_featured)
        self.assertTrue(offer2.is_featured)


class HomepageBrandTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            email="brandadmin@faazo.com",
            password="AdminPassword123!",
            full_name="Brand Admin",
            role="admin",
            is_staff=True,
            is_superuser=True,
        )
        from apps.brands.models import Brand
        self.brand_a = Brand.objects.create(name="Brand Alpha", slug="brand-alpha", is_active=True, display_order=1)
        self.brand_b = Brand.objects.create(name="Brand Beta", slug="brand-beta", is_active=True, display_order=2)
        self.brand_c = Brand.objects.create(name="Brand Gamma", slug="brand-gamma", is_active=True, display_order=3)

    def test_single_homepage_brand_per_brand_enforced(self):
        self.client.force_authenticate(user=self.admin_user)
        # Create first entry for Brand Alpha
        res1 = self.client.post("/api/v1/homepage/brands/", {
            "brand": str(self.brand_a.id),
            "is_visible": True,
        })
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Attempt to create duplicate entry for Brand Alpha
        res2 = self.client.post("/api/v1/homepage/brands/", {
            "brand": str(self.brand_a.id),
            "is_visible": True,
        })
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        data = res2.json()
        self.assertIn("brand", str(data))

    def test_latest_brand_first_ordering(self):
        import time
        from apps.homepage.models import HomepageBrand
        # Create entries with staggered created_at
        hb1 = HomepageBrand.objects.create(brand=self.brand_a, is_visible=True)
        time.sleep(0.05)
        hb2 = HomepageBrand.objects.create(brand=self.brand_b, is_visible=True)
        time.sleep(0.05)
        hb3 = HomepageBrand.objects.create(brand=self.brand_c, is_visible=True)

        res = self.client.get("/api/v1/homepage/brands/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.json().get("results", res.json().get("data", res.json()))
        brand_names = [r["brand_name"] for r in results]
        # Most recently created (Brand Gamma) should be first, then Beta, then Alpha
        self.assertEqual(brand_names[:3], ["Brand Gamma", "Brand Beta", "Brand Alpha"])

    def test_global_brand_ordering_unaffected(self):
        from apps.homepage.models import HomepageBrand
        HomepageBrand.objects.create(brand=self.brand_c, is_visible=True)
        HomepageBrand.objects.create(brand=self.brand_b, is_visible=True)
        HomepageBrand.objects.create(brand=self.brand_a, is_visible=True)

        # Public catalog brands endpoint should still order by display_order / name
        res = self.client.get("/api/v1/brands/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.json().get("results", res.json().get("data", res.json()))
        brand_names = [b["name"] for b in results if b["name"] in ["Brand Alpha", "Brand Beta", "Brand Gamma"]]
        self.assertEqual(brand_names, ["Brand Alpha", "Brand Beta", "Brand Gamma"])


class RecommendedProductTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            email="recadmin@faazo.com",
            password="AdminPassword123!",
            full_name="Rec Admin",
            role="admin",
            is_staff=True,
            is_superuser=True,
        )
        from apps.brands.models import Brand
        from apps.categories.models import Category
        from apps.products.models import Product, ProductStatus
        from apps.pricing.models import ProductPricing
        from apps.homepage.models import RecommendedProduct

        self.brand = Brand.objects.create(name="NSK", slug="nsk", is_active=True)
        self.category = Category.objects.create(name="Turbines", slug="turbines", is_active=True)
        
        # Product 1
        self.prod1 = Product.objects.create(
            name="NSK Pana-Max 2 M4 High Speed Turbine",
            slug="nsk-pana-max-2-m4-high-speed-turbine",
            sku="NSK-PM2-M4",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
            average_rating=4.75,
            total_reviews=18,
        )
        ProductPricing.objects.create(
            product=self.prod1,
            mrp=22000.00,
            selling_price=18500.00,
        )

        # Product 2 (no reviews)
        self.prod2 = Product.objects.create(
            name="Woodpecker LED.H Orthodontic Curing Light",
            slug="woodpecker-ledh-orthodontic-curing-light",
            sku="WP-LEDH-ORTHO",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
            average_rating=0.00,
            total_reviews=0,
        )
        ProductPricing.objects.create(
            product=self.prod2,
            mrp=8000.00,
            selling_price=6400.00,
        )

        # Inactive product
        self.prod_inactive = Product.objects.create(
            name="Inactive Handpiece",
            slug="inactive-handpiece",
            sku="INACT-001",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.DRAFT,
        )

        # Soft-deleted product
        self.prod_deleted = Product.objects.create(
            name="Deleted Scaler",
            slug="deleted-scaler",
            sku="DEL-001",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
            is_deleted=True,
        )

    def test_zero_recommendations_returns_empty_list_without_fallback(self):
        """When no RecommendedProduct rows exist, return empty list (no arbitrary fallback)."""
        res = self.client.get("/api/v1/homepage/recommended/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("results", res.json().get("data", res.json()))
        self.assertEqual(len(data), 0)

    def test_recommended_returns_real_products_with_full_details(self):
        from apps.homepage.models import RecommendedProduct
        RecommendedProduct.objects.create(product=self.prod1, sort_order=0, is_visible=True)
        RecommendedProduct.objects.create(product=self.prod2, sort_order=1, is_visible=True)

        res = self.client.get("/api/v1/homepage/recommended/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("results", res.json().get("data", res.json()))
        self.assertEqual(len(data), 2)

        # Item 1 checks
        item1 = data[0]
        self.assertEqual(item1["product_name"], "NSK Pana-Max 2 M4 High Speed Turbine")
        self.assertEqual(item1["product_slug"], "nsk-pana-max-2-m4-high-speed-turbine")
        self.assertEqual(item1["product_sku"], "NSK-PM2-M4")
        self.assertEqual(item1["brand_name"], "NSK")
        self.assertEqual(item1["category_name"], "Turbines")
        self.assertEqual(item1["pricing"]["effective_price"], "18500.00")
        self.assertEqual(item1["pricing"]["mrp"], "22000.00")
        self.assertEqual(float(item1["average_rating"]), 4.75)
        self.assertEqual(item1["total_reviews"], 18)

        # Item 2 checks (no reviews)
        item2 = data[1]
        self.assertEqual(item2["product_name"], "Woodpecker LED.H Orthodontic Curing Light")
        self.assertEqual(item2["pricing"]["effective_price"], "6400.00")
        self.assertEqual(float(item2["average_rating"]), 0.0)
        self.assertEqual(item2["total_reviews"], 0)

    def test_inactive_and_deleted_products_excluded_from_recommendations(self):
        from apps.homepage.models import RecommendedProduct
        RecommendedProduct.objects.create(product=self.prod_inactive, sort_order=0, is_visible=True)
        RecommendedProduct.objects.create(product=self.prod_deleted, sort_order=1, is_visible=True)

        res = self.client.get("/api/v1/homepage/recommended/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("results", res.json().get("data", res.json()))
        self.assertEqual(len(data), 0)

    def test_hidden_recommendation_excluded_for_public(self):
        from apps.homepage.models import RecommendedProduct
        RecommendedProduct.objects.create(product=self.prod1, sort_order=0, is_visible=False)

        res = self.client.get("/api/v1/homepage/recommended/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("results", res.json().get("data", res.json()))
        self.assertEqual(len(data), 0)

    def test_latest_uploaded_recommended_first_ordering(self):
        import time
        from apps.homepage.models import RecommendedProduct
        rec1 = RecommendedProduct.objects.create(product=self.prod1, is_visible=True)
        time.sleep(0.05)
        rec2 = RecommendedProduct.objects.create(product=self.prod2, is_visible=True)

        res = self.client.get("/api/v1/homepage/recommended/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("results", res.json().get("data", res.json()))
        # Latest uploaded (prod2 - Woodpecker) comes first, then prod1 (NSK)
        self.assertEqual(data[0]["product_slug"], "woodpecker-ledh-orthodontic-curing-light")
        self.assertEqual(data[1]["product_slug"], "nsk-pana-max-2-m4-high-speed-turbine")


class HomepagePromoBannerTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="promoadmin@faazo.com",
            phone="9876543210",
            full_name="Admin User",
            role="admin",
            password="adminpassword123",
        )

    def test_get_promo_banner_public(self):
        res = self.client.get("/api/v1/homepage/promo-banner/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("data", res.json())
        self.assertIn("title", data)
        self.assertIn("subtitle", data)
        self.assertIn("bg_color", data)
        self.assertIn("tagline_color", data)
        self.assertIn("text_color", data)
        self.assertIn("border_color", data)
        self.assertTrue(data.get("is_active"))

    def test_update_promo_banner_admin(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch("/api/v1/homepage/promo-banner/", {
            "title": "FLASH SALE TODAY:",
            "subtitle": "FLAT 25% OFF ON ALL DENTAL HANDPIECES",
            "link_url": "/products?category=handpieces",
            "is_active": True,
            "bg_color": "#1A365D",
            "tagline_color": "#90CDF4",
            "text_color": "#FFFFFF",
            "border_color": "#2B6CB0",
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json().get("data", res.json())
        self.assertEqual(data["title"], "FLASH SALE TODAY:")
        self.assertEqual(data["subtitle"], "FLAT 25% OFF ON ALL DENTAL HANDPIECES")
        self.assertEqual(data["link_url"], "/products?category=handpieces")
        self.assertEqual(data["bg_color"], "#1A365D")
        self.assertEqual(data["tagline_color"], "#90CDF4")
        self.assertEqual(data["text_color"], "#FFFFFF")
        self.assertEqual(data["border_color"], "#2B6CB0")
        self.assertTrue(data["is_active"])

    def test_update_promo_banner_unauthenticated_fails(self):
        res = self.client.patch("/api/v1/homepage/promo-banner/", {
            "title": "Hacked Title",
        })
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)


class NewArrivalsTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="newarrivalsadmin@faazo.com",
            phone="9876501234",
            full_name="New Arrivals Admin",
            role="admin",
            password="adminpassword123",
        )
        self.customer = User.objects.create_user(
            email="newarrivalscust@faazo.com",
            password="CustomerPassword123!",
            full_name="Customer User",
            role="customer",
        )
        from apps.brands.models import Brand
        from apps.categories.models import Category
        from apps.products.models import Product, ProductStatus

        self.brand = Brand.objects.create(name="TestBrandNA", is_active=True)
        self.category = Category.objects.create(name="TestCatNA", is_active=True)
        self.prod1 = Product.objects.create(
            name="Dental Chair NA",
            sku="NA-CHAIR-1",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        self.prod2 = Product.objects.create(
            name="Endomotor NA",
            sku="NA-ENDO-2",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        self.draft_prod = Product.objects.create(
            name="Draft Product NA",
            sku="NA-DRAFT-3",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.DRAFT,
        )

    def test_public_composite_returns_active_ordered_products_only(self):
        from apps.homepage.models import NewArrivalProduct

        NewArrivalProduct.objects.create(product=self.prod2, sort_order=2, is_active=True)
        NewArrivalProduct.objects.create(product=self.prod1, sort_order=1, is_active=True)
        NewArrivalProduct.objects.create(product=self.draft_prod, sort_order=3, is_active=True)

        res = self.client.get("/api/v1/homepage/new-arrivals/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()["data"]
        self.assertEqual(data["settings"]["title"], "New Arrivals")
        products = data["products"]
        self.assertEqual(len(products), 2)
        self.assertEqual(products[0]["product_name"], "Dental Chair NA")
        self.assertEqual(products[1]["product_name"], "Endomotor NA")

    def test_admin_bulk_add_reorder_and_remove_preserves_catalog(self):
        from apps.homepage.models import NewArrivalProduct
        from apps.products.models import Product

        self.client.force_authenticate(user=self.admin)
        add_res = self.client.post(
            "/api/v1/homepage/new-arrivals/products/bulk_add/",
            {"product_ids": [str(self.prod1.id), str(self.prod2.id)]},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_200_OK)
        self.assertEqual(NewArrivalProduct.objects.count(), 2)

        entries = list(NewArrivalProduct.objects.order_by("sort_order"))
        reorder_res = self.client.patch(
            "/api/v1/homepage/new-arrivals/products/reorder/",
            [
                {"id": str(entries[1].id), "sort_order": 1},
                {"id": str(entries[0].id), "sort_order": 2},
            ],
            format="json",
        )
        self.assertEqual(reorder_res.status_code, status.HTTP_200_OK)

        pub_res = self.client.get("/api/v1/homepage/new-arrivals/")
        self.assertEqual(pub_res.json()["data"]["products"][0]["product_name"], "Endomotor NA")

        del_res = self.client.delete(f"/api/v1/homepage/new-arrivals/products/{entries[0].id}/")
        self.assertIn(del_res.status_code, (status.HTTP_200_OK, status.HTTP_204_NO_CONTENT))
        self.assertEqual(NewArrivalProduct.objects.count(), 1)
        self.assertTrue(Product.objects.filter(id=self.prod1.id).exists())

    def test_customer_cannot_modify_new_arrivals_settings(self):
        self.client.force_authenticate(user=self.customer)
        res = self.client.patch("/api/v1/homepage/new-arrivals/settings/", {"title": "Hacked"})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class WebinarBannersTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="webinaradmin@faazo.com",
            phone="9876505678",
            full_name="Webinar Admin",
            role="admin",
            password="adminpassword123",
        )
        self.customer = User.objects.create_user(
            email="webinarcust@faazo.com",
            password="CustomerPassword123!",
            full_name="Customer User",
            role="customer",
        )

    def _make_test_image(self, name="banner.png", size=(1917, 612)):
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        buf = io.BytesIO()
        Image.new("RGB", size, color=(218, 240, 200)).save(buf, format="PNG")
        return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")

    def test_public_composite_excludes_drafts_disabled_and_empty_banners(self):
        from apps.homepage.models import WebinarBanner

        # Draft banner should not appear
        WebinarBanner.objects.create(
            desktop_image=self._make_test_image("draft.png"),
            status="draft",
            is_active=True,
            sort_order=1,
        )
        # Disabled banner should not appear
        WebinarBanner.objects.create(
            desktop_image=self._make_test_image("disabled.png"),
            status="published",
            is_active=False,
            sort_order=2,
        )
        # Published + enabled banner appears
        pub = WebinarBanner.objects.create(
            desktop_image=self._make_test_image("live.png"),
            destination_url="/offers",
            status="published",
            is_active=True,
            sort_order=3,
        )

        res = self.client.get("/api/v1/homepage/webinar-banners/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()["data"]
        self.assertTrue(data["is_section_enabled"])
        self.assertEqual(len(data["banners"]), 1)
        self.assertEqual(str(data["banners"][0]["id"]), str(pub.id))
        self.assertEqual(data["banners"][0]["destination_url"], "/offers")

    def test_section_disable_hides_public_banners(self):
        from apps.homepage.models import WebinarBanner

        WebinarBanner.objects.create(
            desktop_image=self._make_test_image("live2.png"),
            status="published",
            is_active=True,
            sort_order=1,
        )
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(
            "/api/v1/homepage/webinar-banners/settings/",
            {"is_section_enabled": False},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=None)
        pub_res = self.client.get("/api/v1/homepage/webinar-banners/")
        self.assertFalse(pub_res.json()["data"]["is_section_enabled"])
        self.assertEqual(pub_res.json()["data"]["banners"], [])

    def test_admin_upload_reorder_and_customer_restriction(self):
        self.client.force_authenticate(user=self.customer)
        deny_res = self.client.patch(
            "/api/v1/homepage/webinar-banners/settings/",
            {"is_section_enabled": False},
            format="json",
        )
        self.assertEqual(deny_res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.admin)
        b1 = self.client.post(
            "/api/v1/homepage/webinar-banners/items/",
            {
                "desktop_image": self._make_test_image("w1.png"),
                "status": "published",
                "is_active": True,
                "sort_order": 1,
            },
            format="multipart",
        )
        b2 = self.client.post(
            "/api/v1/homepage/webinar-banners/items/",
            {
                "desktop_image": self._make_test_image("w2.png"),
                "status": "published",
                "is_active": True,
                "sort_order": 2,
            },
            format="multipart",
        )
        self.assertEqual(b1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(b2.status_code, status.HTTP_201_CREATED)

        id1 = b1.json()["data"]["id"]
        id2 = b2.json()["data"]["id"]

        reorder_res = self.client.patch(
            "/api/v1/homepage/webinar-banners/items/reorder/",
            [{"id": id2, "sort_order": 1}, {"id": id1, "sort_order": 2}],
            format="json",
        )
        self.assertEqual(reorder_res.status_code, status.HTTP_200_OK)

        pub_res = self.client.get("/api/v1/homepage/webinar-banners/")
        self.assertEqual(pub_res.json()["data"]["banners"][0]["id"], id2)


class TrendingProductsTestCase(TestCase):
    def setUp(self):
        from decimal import Decimal
        from apps.brands.models import Brand
        from apps.categories.models import Category
        from apps.inventory.models import ProductInventory
        from apps.pricing.models import ProductPricing
        from apps.products.models import Product, ProductStatus

        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="trendingadmin@faazo.com",
            phone="9876509999",
            full_name="Trending Admin",
            role="admin",
            password="adminpassword123",
        )
        self.customer = User.objects.create_user(
            email="trendingcust@faazo.com",
            password="CustomerPassword123!",
            full_name="Customer User",
            role="customer",
        )
        self.customer2 = User.objects.create_user(
            email="trendingcust2@faazo.com",
            password="CustomerPassword123!",
            full_name="Customer Two",
            role="customer",
        )
        self.brand = Brand.objects.create(name="TrendBrand", is_active=True)
        self.category = Category.objects.create(name="TrendCat", is_active=True)

        self.prod_hot = Product.objects.create(
            name="Hot Endomotor",
            sku="TR-HOT-1",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(
            product=self.prod_hot,
            mrp=Decimal("20000"),
            selling_price=Decimal("15000"),
        )
        ProductInventory.objects.create(product=self.prod_hot, current_stock=15)

        self.prod_mid = Product.objects.create(
            name="Mid Scaler",
            sku="TR-MID-2",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(
            product=self.prod_mid,
            mrp=Decimal("12000"),
            selling_price=Decimal("9000"),
        )
        ProductInventory.objects.create(product=self.prod_mid, current_stock=10)

        self.prod_zero = Product.objects.create(
            name="Zero Activity Loupe",
            sku="TR-ZERO-3",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductInventory.objects.create(product=self.prod_zero, current_stock=8)

        self.prod_oos = Product.objects.create(
            name="Out Of Stock Unit",
            sku="TR-OOS-4",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductInventory.objects.create(product=self.prod_oos, current_stock=0)

        self.prod_draft = Product.objects.create(
            name="Draft Hidden Unit",
            sku="TR-DRAFT-5",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.DRAFT,
        )

    def test_view_tracking_bot_filtering_and_deduplication(self):
        from apps.homepage.models import ProductActivityEvent

        # Real browser retrieve logs a view
        res1 = self.client.get(
            f"/api/v1/products/{self.prod_hot.slug}/",
            HTTP_USER_AGENT="Mozilla/5.0 Chrome/122.0",
            REMOTE_ADDR="10.0.0.1",
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(
            ProductActivityEvent.objects.filter(
                product=self.prod_hot, event_type=ProductActivityEvent.EVENT_VIEW
            ).count(),
            1,
        )

        # Duplicate refresh from same actor within cooldown is deduplicated
        self.client.get(
            f"/api/v1/products/{self.prod_hot.slug}/",
            HTTP_USER_AGENT="Mozilla/5.0 Chrome/122.0",
            REMOTE_ADDR="10.0.0.1",
        )
        self.assertEqual(
            ProductActivityEvent.objects.filter(
                product=self.prod_hot, event_type=ProductActivityEvent.EVENT_VIEW
            ).count(),
            1,
        )

        # Bot / SSR undici request is ignored cleanly
        self.client.get(
            f"/api/v1/products/{self.prod_mid.slug}/",
            HTTP_USER_AGENT="undici",
            REMOTE_ADDR="10.0.0.2",
        )
        self.assertEqual(
            ProductActivityEvent.objects.filter(
                product=self.prod_mid, event_type=ProductActivityEvent.EVENT_VIEW
            ).count(),
            0,
        )

    def test_automatic_ranking_uses_real_activity_and_filters_ineligible(self):
        from decimal import Decimal
        from apps.orders.models import Order, OrderItem, OrderStatus
        from apps.cart.models import Cart, CartItem
        from apps.wishlist.models import Wishlist, WishlistItem
        from apps.homepage.models import NewArrivalProduct

        # Selecting a product in New Arrivals does NOT automatically make it Trending
        NewArrivalProduct.objects.create(product=self.prod_zero, sort_order=1, is_active=True)

        # Create real purchases for prod_hot and prod_oos (out-of-stock must be excluded)
        order = Order.objects.create(
            user=self.customer,
            status=OrderStatus.DELIVERED,
            mrp_subtotal=Decimal("20000.00"),
            selling_subtotal=Decimal("15000.00"),
            gst_amount=Decimal("0.00"),
            total_amount=Decimal("15000.00"),
        )
        OrderItem.objects.create(
            order=order,
            product=self.prod_hot,
            quantity=3,
            price=Decimal("15000.00"),
        )
        OrderItem.objects.create(
            order=order,
            product=self.prod_oos,
            quantity=10,
            price=Decimal("5000.00"),
        )
        # Cancelled order should be ignored
        cancelled_order = Order.objects.create(
            user=self.customer2,
            status=OrderStatus.CANCELLED,
            mrp_subtotal=Decimal("1000.00"),
            selling_subtotal=Decimal("1000.00"),
            gst_amount=Decimal("0.00"),
            total_amount=Decimal("1000.00"),
        )
        OrderItem.objects.create(
            order=cancelled_order,
            product=self.prod_zero,
            quantity=25,
            price=Decimal("1000.00"),
        )

        # Cart + Wishlist activity for prod_mid (lower than prod_hot purchases + engagement)
        cart = Cart.objects.create(user=self.customer2)
        CartItem.objects.create(cart=cart, product=self.prod_mid, quantity=1)
        wishlist = Wishlist.objects.create(user=self.customer2)
        WishlistItem.objects.create(wishlist=wishlist, product=self.prod_mid)

        self.client.force_authenticate(user=self.admin)
        refresh_res = self.client.post("/api/v1/homepage/trending/refresh/")
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)

        # Verify public composite endpoint (no auth, zero internal scores exposed)
        self.client.force_authenticate(user=None)
        pub_res = self.client.get("/api/v1/homepage/trending/")
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        products = pub_res.json()["data"]["products"]
        slugs = [p["product_slug"] for p in products]
        self.assertEqual(slugs, [self.prod_hot.slug, self.prod_mid.slug])
        self.assertNotIn(self.prod_zero.slug, slugs)
        self.assertNotIn(self.prod_oos.slug, slugs)
        self.assertNotIn(self.prod_draft.slug, slugs)
        self.assertNotIn("trending_score", products[0])

    def test_manual_mode_selection_reordering_and_removal(self):
        from apps.homepage.models import TrendingCuratedProduct
        from apps.products.models import Product

        self.client.force_authenticate(user=self.admin)
        self.client.patch(
            "/api/v1/homepage/trending/settings/",
            {"selection_mode": "manual", "title": "Trending Now"},
            format="json",
        )
        add_res = self.client.post(
            "/api/v1/homepage/trending/items/bulk_add/",
            {"product_ids": [str(self.prod_mid.id), str(self.prod_hot.id)], "rule_type": "manual"},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_200_OK)

        rules = list(TrendingCuratedProduct.objects.filter(rule_type="manual").order_by("sort_order"))
        self.assertEqual(len(rules), 2)

        # Reorder to put prod_hot first
        self.client.patch(
            "/api/v1/homepage/trending/items/reorder/",
            [{"id": str(rules[1].id), "sort_order": 1}, {"id": str(rules[0].id), "sort_order": 2}],
            format="json",
        )

        self.client.force_authenticate(user=None)
        view_all = self.client.get("/api/v1/homepage/trending/all/")
        self.assertEqual(view_all.status_code, status.HTTP_200_OK)
        names = [p["product_name"] for p in view_all.json()["data"]["products"]]
        self.assertEqual(names, ["Hot Endomotor", "Mid Scaler"])

        # Remove rule does NOT delete catalog Product
        self.client.force_authenticate(user=self.admin)
        del_res = self.client.delete(f"/api/v1/homepage/trending/items/{rules[1].id}/")
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertTrue(Product.objects.filter(id=self.prod_hot.id).exists())

    def test_hybrid_mode_pinning_exclusions_and_permissions(self):
        from decimal import Decimal
        from apps.orders.models import Order, OrderItem, OrderStatus
        from apps.homepage.models import TrendingCuratedProduct

        # Customer forbidden from admin routes
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(
            self.client.patch("/api/v1/homepage/trending/settings/", {"is_active": False}).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post("/api/v1/homepage/trending/refresh/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Activity for prod_hot and prod_mid
        order = Order.objects.create(
            user=self.customer,
            status=OrderStatus.PROCESSING,
            mrp_subtotal=Decimal("20000.00"),
            selling_subtotal=Decimal("15000.00"),
            gst_amount=Decimal("0.00"),
            total_amount=Decimal("15000.00"),
        )
        OrderItem.objects.create(order=order, product=self.prod_hot, quantity=5, price=Decimal("15000.00"))
        OrderItem.objects.create(order=order, product=self.prod_mid, quantity=2, price=Decimal("9000.00"))

        self.client.force_authenticate(user=self.admin)
        self.client.patch(
            "/api/v1/homepage/trending/settings/",
            {"selection_mode": "hybrid", "max_pinned_products": 2},
            format="json",
        )
        # Pin prod_zero first and exclude prod_hot
        self.client.post(
            "/api/v1/homepage/trending/items/bulk_add/",
            {"product_ids": [str(self.prod_zero.id)], "rule_type": "pinned"},
            format="json",
        )
        self.client.post(
            "/api/v1/homepage/trending/items/bulk_add/",
            {"product_ids": [str(self.prod_hot.id)], "rule_type": "excluded"},
            format="json",
        )
        self.client.post("/api/v1/homepage/trending/refresh/")

        self.client.force_authenticate(user=None)
        res = self.client.get("/api/v1/homepage/trending/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        slugs = [p["product_slug"] for p in res.json()["data"]["products"]]
        # prod_zero (pinned) comes first, prod_hot (excluded) suppressed, prod_mid (auto) fills remaining slot
        self.assertEqual(slugs, [self.prod_zero.slug, self.prod_mid.slug])

        # Section hidden hides public endpoint while admin preview still resolves
        self.client.force_authenticate(user=self.admin)
        self.client.patch("/api/v1/homepage/trending/settings/", {"is_active": False}, format="json")
        preview_res = self.client.get("/api/v1/homepage/trending/preview/")
        self.assertEqual(preview_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(preview_res.json()["data"]["products"]), 2)

        self.client.force_authenticate(user=None)
        hidden_pub = self.client.get("/api/v1/homepage/trending/")
        self.assertEqual(hidden_pub.json()["data"]["products"], [])
        self.assertTrue(TrendingCuratedProduct.objects.exists())


class ShopByBrandTestCase(APITestCase):
    """Tests for Shop by Brand storefront APIs, eligibility filtering, and admin management."""

    def setUp(self):
        from apps.brands.models import Brand
        from apps.categories.models import Category
        from apps.homepage.models import HomepageBrand, ShopByBrandSetting
        from apps.products.models import Product, ProductStatus

        self.admin = User.objects.create_superuser(
            email="shopbrand_admin@faazo.test",
            phone="+919999900111",
            full_name="Shop Brand Admin",
            role="admin",
            password="Password123!",
        )
        self.customer = User.objects.create_user(
            email="shopbrand_cust@faazo.test",
            password="Password123!",
            full_name="Shop Brand Customer",
            role="customer",
        )
        self.category = Category.objects.create(name="Dental Consumables", is_active=True)

        self.brand_alpha = Brand.objects.create(name="Alpha Dental", is_active=True)
        self.brand_beta = Brand.objects.create(name="Beta Ortho", is_active=True)
        self.brand_empty = Brand.objects.create(name="Empty Brand", is_active=True)
        self.brand_inactive = Brand.objects.create(name="Inactive Brand", is_active=False)

        Product.objects.create(
            name="Alpha Composite",
            sku="ALPHA-001",
            brand=self.brand_alpha,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        Product.objects.create(
            name="Beta Bracket Kit",
            sku="BETA-001",
            brand=self.brand_beta,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        Product.objects.create(
            name="Inactive Brand Unit",
            sku="INACT-001",
            brand=self.brand_inactive,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )

        # Clear any pre-existing curated rows so fixture assertions are deterministic
        HomepageBrand.objects.all().delete()
        ShopByBrandSetting.objects.all().delete()

    def test_eligibility_filtering_and_ordering(self):
        from apps.homepage.models import HomepageBrand

        hb_alpha = HomepageBrand.objects.create(brand=self.brand_alpha, sort_order=2, is_visible=True)
        hb_beta = HomepageBrand.objects.create(brand=self.brand_beta, sort_order=1, is_visible=True)
        HomepageBrand.objects.create(brand=self.brand_empty, sort_order=3, is_visible=True)
        HomepageBrand.objects.create(brand=self.brand_inactive, sort_order=4, is_visible=True)

        res = self.client.get("/api/v1/homepage/shop-by-brand/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        payload = res.json()["data"]
        brands = payload["brands"]

        self.assertEqual(len(brands), 2)
        self.assertEqual([b["id"] for b in brands], [hb_beta.id, hb_alpha.id])
        self.assertEqual(brands[0]["brand_name"], "Beta Ortho")
        self.assertEqual(brands[0]["brand_slug"], self.brand_beta.slug)
        self.assertEqual(brands[0]["product_count"], 1)
        # Brands without uploaded logo stay eligible with null logo_url (text fallback in UI)
        self.assertIsNone(brands[0]["logo_url"])

        # Hiding hb_beta excludes it from public endpoint
        hb_beta.is_visible = False
        hb_beta.save(update_fields=["is_visible"])
        res_after = self.client.get("/api/v1/homepage/shop-by-brand/")
        self.assertEqual([b["id"] for b in res_after.json()["data"]["brands"]], [hb_alpha.id])

    def test_admin_bulk_add_reorder_remove_preserves_catalogue(self):
        from apps.brands.models import Brand
        from apps.homepage.models import HomepageBrand
        from apps.products.models import Product

        self.client.force_authenticate(user=self.admin)
        add_res = self.client.post(
            "/api/v1/homepage/brands/bulk_add/",
            {"brand_ids": [self.brand_alpha.id, self.brand_beta.id]},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_201_CREATED)

        hb_alpha = HomepageBrand.objects.get(brand=self.brand_alpha)
        hb_beta = HomepageBrand.objects.get(brand=self.brand_beta)

        reorder_res = self.client.patch(
            "/api/v1/homepage/brands/reorder/",
            [
                {"id": hb_beta.id, "sort_order": 0},
                {"id": hb_alpha.id, "sort_order": 1},
            ],
            format="json",
        )
        self.assertEqual(reorder_res.status_code, status.HTTP_200_OK)

        pub_res = self.client.get("/api/v1/homepage/shop-by-brand/")
        self.assertEqual(
            [b["brand"] for b in pub_res.json()["data"]["brands"]],
            [self.brand_beta.id, self.brand_alpha.id],
        )

        # Removing from homepage section must NOT delete catalogue Brand or Product
        del_res = self.client.delete(f"/api/v1/homepage/brands/{hb_beta.id}/")
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertFalse(HomepageBrand.objects.filter(id=hb_beta.id).exists())
        self.assertTrue(Brand.objects.filter(id=self.brand_beta.id, is_deleted=False).exists())
        self.assertTrue(Product.objects.filter(brand=self.brand_beta, is_deleted=False).exists())

    def test_settings_update_max_brands_and_visibility(self):
        from apps.homepage.models import HomepageBrand

        HomepageBrand.objects.create(brand=self.brand_alpha, sort_order=0, is_visible=True)
        HomepageBrand.objects.create(brand=self.brand_beta, sort_order=1, is_visible=True)

        self.client.force_authenticate(user=self.admin)
        patch_res = self.client.patch(
            "/api/v1/homepage/shop-by-brand/settings/",
            {
                "title": "Trusted Dental Brands",
                "max_brands": 1,
                "display_order": 2,
                "show_product_count": False,
                "view_all_url": "/shop-by-brand",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=None)
        pub_res = self.client.get("/api/v1/homepage/shop-by-brand/")
        pub_data = pub_res.json()["data"]
        self.assertEqual(pub_data["settings"]["title"], "Trusted Dental Brands")
        self.assertEqual(pub_data["settings"]["max_brands"], 1)
        self.assertEqual(pub_data["settings"]["display_order"], 2)
        self.assertFalse(pub_data["settings"]["show_product_count"])
        self.assertEqual(len(pub_data["brands"]), 1)

        all_res = self.client.get("/api/v1/homepage/shop-by-brand/all/")
        self.assertEqual(len(all_res.json()["data"]["brands"]), 2)

        # Disabling section hides public endpoints while admin preview still resolves brands
        self.client.force_authenticate(user=self.admin)
        self.client.patch("/api/v1/homepage/shop-by-brand/settings/", {"is_active": False}, format="json")
        preview_res = self.client.get("/api/v1/homepage/shop-by-brand/preview/")
        self.assertEqual(preview_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(preview_res.json()["data"]["brands"]), 1)

        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get("/api/v1/homepage/shop-by-brand/").json()["data"]["brands"], [])
        self.assertEqual(self.client.get("/api/v1/homepage/shop-by-brand/all/").json()["data"]["brands"], [])

    def test_fallback_surfaces_eligible_catalogue_brands_when_curated_empty(self):
        from apps.homepage.models import HomepageBrand

        # Legacy zero-product HomepageBrand should not hide eligible catalogue brands
        HomepageBrand.objects.create(brand=self.brand_empty, sort_order=1, is_visible=True)
        res = self.client.get("/api/v1/homepage/shop-by-brand/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        slugs = {b["brand_slug"] for b in res.json()["data"]["brands"]}
        self.assertEqual(slugs, {self.brand_alpha.slug, self.brand_beta.slug})

    def test_permissions_non_admin_rejected(self):
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(
            self.client.patch("/api/v1/homepage/shop-by-brand/settings/", {"title": "Hack"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post("/api/v1/homepage/brands/bulk_add/", {"brand_ids": [self.brand_alpha.id]}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get("/api/v1/homepage/shop-by-brand/preview/").status_code,
            status.HTTP_403_FORBIDDEN,
        )


class MostSearchedProductsTestCase(APITestCase):
    """Tests for Most Searched Products search telemetry, ranking modes, admin analytics, and permissions."""

    def setUp(self):
        from decimal import Decimal
        from apps.brands.models import Brand
        from apps.categories.models import Category
        from apps.homepage.models import (
            MostSearchedCuratedProduct,
            MostSearchedProductScore,
            MostSearchedProductSetting,
            ProductSearchEvent,
            SearchQueryLog,
            TrendingProductSetting,
        )
        from apps.inventory.models import ProductInventory
        from apps.pricing.models import ProductPricing
        from apps.products.models import Product, ProductStatus

        self.admin = User.objects.create_superuser(
            email="ms_admin@faazo.test",
            phone="+919999900222",
            full_name="Most Searched Admin",
            role="admin",
            password="Password123!",
        )
        self.customer = User.objects.create_user(
            email="ms_cust@faazo.test",
            password="Password123!",
            full_name="Most Searched Customer",
            role="customer",
        )
        self.brand = Brand.objects.create(name="Woodpecker", is_active=True)
        self.category = Category.objects.create(name="Endodontics", is_active=True)

        self.prod_a = Product.objects.create(
            name="Woodpecker Smart Apex Locator",
            sku="MS-WDP-01",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(product=self.prod_a, mrp=Decimal("25000.00"), selling_price=Decimal("18000.00"))
        ProductInventory.objects.create(product=self.prod_a, current_stock=10)

        self.prod_b = Product.objects.create(
            name="Woodpecker Ultrasonic Scaler Pro",
            sku="MS-WDP-02",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(product=self.prod_b, mrp=Decimal("19000.00"), selling_price=Decimal("12500.00"))
        ProductInventory.objects.create(product=self.prod_b, current_stock=8)

        self.prod_oos = Product.objects.create(
            name="Woodpecker Out Of Stock Model",
            sku="MS-WDP-OOS",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(product=self.prod_oos, mrp=Decimal("10000.00"), selling_price=Decimal("8000.00"))
        ProductInventory.objects.create(product=self.prod_oos, current_stock=0, allow_backorders=False)

        self.prod_draft = Product.objects.create(
            name="Woodpecker Unpublished Prototype",
            sku="MS-WDP-DRF",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.DRAFT,
        )

        ProductSearchEvent.objects.all().delete()
        SearchQueryLog.objects.all().delete()
        MostSearchedProductScore.objects.all().delete()
        MostSearchedCuratedProduct.objects.all().delete()
        MostSearchedProductSetting.objects.all().delete()
        TrendingProductSetting.objects.all().delete()

    def test_search_telemetry_deduplication_bot_and_noise_filtering(self):
        from apps.homepage.models import ProductSearchEvent, SearchQueryLog

        # Unrelated zero-match query must NOT generate product search events
        self.client.get("/api/v1/products/?q=zzznomatchxyz", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.0.1")
        self.assertEqual(ProductSearchEvent.objects.count(), 0)
        self.assertEqual(SearchQueryLog.objects.filter(is_product_search=True).count(), 0)

        # Bot user agent must be ignored
        self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Googlebot/2.1", REMOTE_ADDR="10.0.0.2")
        self.assertEqual(ProductSearchEvent.objects.count(), 0)

        # Real product search records query log and product impressions once per actor cooldown
        res1 = self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.0.3")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(SearchQueryLog.objects.filter(is_product_search=True, normalized_query="woodpecker").count(), 1)
        count_after_first = ProductSearchEvent.objects.filter(event_type=ProductSearchEvent.EVENT_IMPRESSION).count()
        self.assertGreaterEqual(count_after_first, 2)

        # Immediate repeat search by same actor must deduplicate impressions
        self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.0.3")
        self.assertEqual(
            ProductSearchEvent.objects.filter(event_type=ProductSearchEvent.EVENT_IMPRESSION).count(),
            count_after_first,
        )

        # Autocomplete suggestions also record impressions
        sug_res = self.client.get("/api/v1/products/suggestions/?q=Apex", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.0.4")
        self.assertEqual(sug_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            ProductSearchEvent.objects.filter(
                product=self.prod_a, event_type=ProductSearchEvent.EVENT_IMPRESSION, normalized_query="apex"
            ).exists()
        )

    def test_interaction_without_a_matching_search_impression_is_ignored(self):
        response = self.client.post(
            "/api/v1/homepage/most-searched/track/",
            {"product_id": str(self.prod_a.id), "event_type": "search_click", "query": "Woodpecker"},
            format="json",
            HTTP_USER_AGENT="Mozilla/5.0",
            REMOTE_ADDR="10.0.1.1",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.json()["data"]["recorded"])

    def test_automatic_ranking_clicks_visits_and_analytics_sync(self):
        from apps.homepage.models import TrendingProductSetting

        TrendingProductSetting.objects.create(bg_color="#FEF9E7")

        # Simulate genuine searches & interactions across two distinct visitors
        self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.1.1")
        self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.1.2")

        # prod_b receives search clicks + post-search visits whereas prod_a only has impressions
        self.client.post(
            "/api/v1/homepage/most-searched/track/",
            {"product_id": str(self.prod_b.id), "event_type": "search_click", "query": "Woodpecker", "result_rank": 2},
            format="json",
            HTTP_USER_AGENT="Mozilla/5.0",
            REMOTE_ADDR="10.0.1.1",
        )
        self.client.post(
            "/api/v1/homepage/most-searched/track/",
            {"product_id": str(self.prod_b.id), "event_type": "search_visit", "query": "Woodpecker"},
            format="json",
            HTTP_USER_AGENT="Mozilla/5.0",
            REMOTE_ADDR="10.0.1.1",
        )

        self.client.force_authenticate(user=self.admin)
        refresh_res = self.client.post("/api/v1/homepage/most-searched/refresh/")
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)

        analytics_res = self.client.get("/api/v1/homepage/most-searched/analytics/")
        self.assertEqual(analytics_res.status_code, status.HTTP_200_OK)
        analytics = analytics_res.json()["data"]
        self.assertFalse(analytics["insufficient_data"])
        self.assertTrue(len(analytics["top_queries"]) >= 1)

        self.client.force_authenticate(user=None)
        pub_res = self.client.get("/api/v1/homepage/most-searched/")
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        pub_data = pub_res.json()["data"]
        # Synced background color matches Trending Products
        self.assertEqual(pub_data["settings"]["bg_color"], "#FEF9E7")
        prods = pub_data["products"]
        slugs = [p["product_slug"] for p in prods]
        # prod_b ranked #1 due to search clicks + post-search visits; OOS & draft excluded
        self.assertEqual(slugs[0], self.prod_b.slug)
        self.assertNotIn(self.prod_oos.slug, slugs)
        self.assertNotIn(self.prod_draft.slug, slugs)

    def test_manual_and_hybrid_pin_exclude_and_permissions(self):
        from apps.homepage.models import MostSearchedCuratedProduct
        from apps.products.models import Product

        self.client.force_authenticate(user=self.customer)
        self.assertEqual(
            self.client.patch("/api/v1/homepage/most-searched/settings/", {"title": "Hack"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get("/api/v1/homepage/most-searched/analytics/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin empty analytics state reports insufficient_data cleanly
        self.client.force_authenticate(user=self.admin)
        empty_analytics = self.client.get("/api/v1/homepage/most-searched/analytics/").json()["data"]
        self.assertTrue(empty_analytics["insufficient_data"])

        # Manual mode selection + reorder + delete without deleting catalog product
        self.client.patch(
            "/api/v1/homepage/most-searched/settings/",
            {"selection_mode": "manual", "show_badge": True, "badge_text": "MOST SEARCHED"},
            format="json",
        )
        add_res = self.client.post(
            "/api/v1/homepage/most-searched/items/bulk_add/",
            {"product_ids": [str(self.prod_a.id), str(self.prod_b.id)], "rule_type": "manual"},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_200_OK)
        r_a = MostSearchedCuratedProduct.objects.get(product=self.prod_a, rule_type="manual")
        r_b = MostSearchedCuratedProduct.objects.get(product=self.prod_b, rule_type="manual")
        self.client.patch(
            "/api/v1/homepage/most-searched/items/reorder/",
            [{"id": str(r_b.id), "sort_order": 0}, {"id": str(r_a.id), "sort_order": 1}],
            format="json",
        )
        pub_manual = self.client.get("/api/v1/homepage/most-searched/").json()["data"]["products"]
        self.assertEqual([p["product_slug"] for p in pub_manual], [self.prod_b.slug, self.prod_a.slug])
        listing = self.client.get("/api/v1/homepage/most-searched/all/").json()["data"]["products"]
        self.assertEqual([p["product_slug"] for p in listing], [self.prod_b.slug, self.prod_a.slug])

        # Hybrid mode: pin prod_a and exclude prod_b
        self.client.delete(f"/api/v1/homepage/most-searched/items/{r_a.id}/")
        self.assertTrue(Product.objects.filter(id=self.prod_a.id, is_deleted=False).exists())

        self.client.get("/api/v1/products/?q=Woodpecker", HTTP_USER_AGENT="Mozilla/5.0", REMOTE_ADDR="10.0.2.1")
        self.client.patch("/api/v1/homepage/most-searched/settings/", {"selection_mode": "hybrid"}, format="json")
        self.client.post(
            "/api/v1/homepage/most-searched/items/bulk_add/",
            {"product_ids": [str(self.prod_a.id)], "rule_type": "pinned"},
            format="json",
        )
        self.client.post(
            "/api/v1/homepage/most-searched/items/bulk_add/",
            {"product_ids": [str(self.prod_b.id)], "rule_type": "excluded"},
            format="json",
        )
        self.client.post("/api/v1/homepage/most-searched/refresh/")

        hybrid_slugs = [p["product_slug"] for p in self.client.get("/api/v1/homepage/most-searched/").json()["data"]["products"]]
        self.assertIn(self.prod_a.slug, hybrid_slugs)
        self.assertNotIn(self.prod_b.slug, hybrid_slugs)

        # Hidden section returns [] publicly while /preview/ still resolves
        self.client.patch("/api/v1/homepage/most-searched/settings/", {"is_active": False}, format="json")
        self.assertTrue(len(self.client.get("/api/v1/homepage/most-searched/preview/").json()["data"]["products"]) >= 1)
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get("/api/v1/homepage/most-searched/").json()["data"]["products"], [])
        self.assertEqual(self.client.get("/api/v1/homepage/most-searched/all/").json()["data"]["products"], [])
