from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.dealer.models import DealerApplication, DealerStatus
from apps.inventory.models import ProductInventory
from apps.orders.models import Order
from apps.payments.models import Payment
from apps.payments.views import create_order_from_payment
from apps.pricing.models import DealerProductPrice, ProductPricing
from apps.products.models import Product, ProductStatus
from apps.users.models import Address

User = get_user_model()


class DealerPricingIntegrationTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="admin@faazo.test",
            password="Password123!",
            full_name="Admin User",
        )
        self.dealer_a = User.objects.create_user(
            email="dealera@faazo.test",
            password="Password123!",
            full_name="Dealer Alpha",
            role="dealer",
        )
        DealerApplication.objects.create(
            user=self.dealer_a,
            company_name="Alpha Dental Supply",
            status=DealerStatus.APPROVED,
        )

        self.dealer_b = User.objects.create_user(
            email="dealerb@faazo.test",
            password="Password123!",
            full_name="Dealer Beta",
            role="dealer",
        )
        DealerApplication.objects.create(
            user=self.dealer_b,
            company_name="Beta Dental Supply",
            status=DealerStatus.APPROVED,
        )

        self.pending_dealer = User.objects.create_user(
            email="pending@faazo.test",
            password="Password123!",
            full_name="Pending Dealer",
            role="dealer",
        )
        DealerApplication.objects.create(
            user=self.pending_dealer,
            company_name="Pending Dental",
            status=DealerStatus.PENDING,
        )

        self.customer = User.objects.create_user(
            email="customer@faazo.test",
            password="Password123!",
            full_name="Dr Customer",
            role="customer",
        )

        self.brand = Brand.objects.create(name="DentPro", is_active=True)
        self.category = Category.objects.create(name="Handpieces", is_active=True)

        # Product X: MRP 1200, Retail Selling Price 1000, Global Dealer Price 920
        self.product_x = Product.objects.create(
            name="Turbine Handpiece X",
            sku="HP-X-001",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        self.pricing_x, _ = ProductPricing.objects.get_or_create(
            product=self.product_x,
            defaults={
                "mrp": Decimal("1200.00"),
                "selling_price": Decimal("1000.00"),
                "dealer_price": Decimal("920.00"),
                "gst_percentage": Decimal("18.00"),
            },
        )
        self.pricing_x.mrp = Decimal("1200.00")
        self.pricing_x.selling_price = Decimal("1000.00")
        self.pricing_x.dealer_price = Decimal("920.00")
        self.pricing_x.gst_percentage = Decimal("18.00")
        self.pricing_x.save()
        ProductInventory.objects.update_or_create(
            product=self.product_x,
            defaults={"current_stock": 50, "reserved_stock": 0},
        )

        # Product Y: NO custom or global dealer price (fallback to retail 650)
        self.product_y = Product.objects.create(
            name="Mirror Kit Y",
            sku="MK-Y-001",
            brand=self.brand,
            category=self.category,
            status=ProductStatus.ACTIVE,
        )
        self.pricing_y, _ = ProductPricing.objects.get_or_create(
            product=self.product_y,
            defaults={
                "mrp": Decimal("800.00"),
                "selling_price": Decimal("650.00"),
                "dealer_price": None,
                "gst_percentage": Decimal("12.00"),
            },
        )
        self.pricing_y.mrp = Decimal("800.00")
        self.pricing_y.selling_price = Decimal("650.00")
        self.pricing_y.dealer_price = None
        self.pricing_y.gst_percentage = Decimal("12.00")
        self.pricing_y.save()
        ProductInventory.objects.update_or_create(
            product=self.product_y,
            defaults={"current_stock": 50, "reserved_stock": 0},
        )

        self.address_a = Address.objects.create(
            user=self.dealer_a,
            label="Warehouse A",
            full_name="Dealer Alpha",
            mobile="9876543210",
            line1="123 Dental Market Road",
            city="Bengaluru",
            state="Karnataka",
            pincode="560001",
            is_default=True,
        )

        self.client = APIClient()

    def _create_dealer_price(self, dealer, product, price):
        self.client.force_authenticate(user=self.admin)
        return self.client.post(
            "/api/v1/pricing/dealer-prices/",
            {
                "dealer": str(dealer.id),
                "product": str(product.id),
                "dealer_price": str(price),
                "is_active": True,
            },
            format="json",
        )

    def test_admin_permissions_and_validation_for_dealer_prices(self):
        # Unauthenticated rejected
        self.client.force_authenticate(user=None)
        res = self.client.get("/api/v1/pricing/dealer-prices/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Customer rejected
        self.client.force_authenticate(user=self.customer)
        res = self.client.post(
            "/api/v1/pricing/dealer-prices/",
            {"dealer": str(self.dealer_a.id), "product": str(self.product_x.id), "dealer_price": "850.00"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Dealer rejected
        self.client.force_authenticate(user=self.dealer_a)
        res = self.client.get("/api/v1/pricing/dealer-prices/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin rejects non-dealer target
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            "/api/v1/pricing/dealer-prices/",
            {"dealer": str(self.customer.id), "product": str(self.product_x.id), "dealer_price": "850.00"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin rejects price > selling_price
        res = self._create_dealer_price(self.dealer_a, self.product_x, "1050.00")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin creates Dealer A = 850.00
        res = self._create_dealer_price(self.dealer_a, self.product_x, "850.00")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        entry_id = res.data["data"]["id"]
        self.assertEqual(Decimal(res.data["data"]["dealer_price"]), Decimal("850.00"))

        # Duplicate prevented
        dup = self._create_dealer_price(self.dealer_a, self.product_x, "840.00")
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Toggle active & delete
        tog = self.client.patch(f"/api/v1/pricing/dealer-prices/{entry_id}/toggle-active/")
        self.assertEqual(tog.status_code, status.HTTP_200_OK)
        self.assertFalse(tog.data["data"]["is_active"])

        delete_res = self.client.delete(f"/api/v1/pricing/dealer-prices/{entry_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_200_OK)

    def test_dealer_a_b_and_retail_isolation_across_endpoints(self):
        self.assertEqual(self._create_dealer_price(self.dealer_a, self.product_x, "850.00").status_code, 201)
        self.assertEqual(self._create_dealer_price(self.dealer_b, self.product_x, "780.00").status_code, 201)

        # Dealer A sees 850 everywhere
        self.client.force_authenticate(user=self.dealer_a)
        detail_a = self.client.get(f"/api/v1/products/{self.product_x.slug}/").data["data"]
        self.assertEqual(Decimal(detail_a["pricing"]["effective_price"]), Decimal("850.00"))
        self.assertEqual(Decimal(detail_a["pricing"]["dealer_price"]), Decimal("850.00"))

        list_a = self.client.get(f"/api/v1/products/?category={self.category.slug}").data["data"]
        px_a = next(p for p in list_a if p["id"] == str(self.product_x.id))
        self.assertEqual(Decimal(px_a["pricing"]["effective_price"]), Decimal("850.00"))

        # Product Y has no dealer override -> falls back to retail 650.00
        py_a = next(p for p in list_a if p["id"] == str(self.product_y.id))
        self.assertEqual(Decimal(py_a["pricing"]["effective_price"]), Decimal("650.00"))
        self.assertIsNone(py_a["pricing"]["dealer_price"])

        # Dealer B sees 780 (never 850)
        self.client.force_authenticate(user=self.dealer_b)
        detail_b = self.client.get(f"/api/v1/products/{self.product_x.slug}/").data["data"]
        self.assertEqual(Decimal(detail_b["pricing"]["effective_price"]), Decimal("780.00"))
        self.assertEqual(Decimal(detail_b["pricing"]["dealer_price"]), Decimal("780.00"))

        # Regular customer & pending dealer & anonymous NEVER receive dealer_price and see 1000.00
        for viewer in (None, self.customer, self.pending_dealer):
            self.client.force_authenticate(user=viewer)
            detail_p = self.client.get(f"/api/v1/products/{self.product_x.slug}/").data["data"]
            self.assertEqual(Decimal(detail_p["pricing"]["effective_price"]), Decimal("1000.00"))
            self.assertNotIn("dealer_price", detail_p["pricing"])

            pricing_ep = self.client.get(f"/api/v1/products/{self.product_x.slug}/pricing/").data["data"]
            self.assertEqual(Decimal(pricing_ep["effective_price"]), Decimal("1000.00"))
            self.assertNotIn("dealer_price", pricing_ep)

    def test_admin_update_and_cart_checkout_and_historical_order_integrity(self):
        created = self._create_dealer_price(self.dealer_a, self.product_x, "850.00")
        entry_id = created.data["data"]["id"]

        # Pending dealer cannot create payment order or place checkout
        self.client.force_authenticate(user=self.pending_dealer)
        pay_block = self.client.post("/api/v1/payments/create-order/", {}, format="json")
        self.assertEqual(pay_block.status_code, status.HTTP_403_FORBIDDEN)

        # Dealer A adds Product X to cart
        self.client.force_authenticate(user=self.dealer_a)
        add_res = self.client.post(
            "/api/v1/cart/add/",
            {"product_id": str(self.product_x.id), "quantity": 2},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_200_OK)
        cart_data = self.client.get("/api/v1/cart/").data["data"]
        self.assertEqual(Decimal(str(cart_data["items"][0]["price"])), Decimal("850.00"))
        self.assertEqual(Decimal(str(cart_data["total_amount"])), Decimal("1700.00"))

        # Checkout preview uses 850 * 2 = 1700
        with patch("apps.shipping.pincode_service.PincodeServiceabilityEngine.check", return_value={"is_serviceable": True}):
            prev_res = self.client.post(
                "/api/v1/checkout/preview/",
                {"address_id": str(self.address_a.id), "delivery_method": "standard"},
                format="json",
            )
            self.assertEqual(prev_res.status_code, status.HTTP_200_OK)
            self.assertEqual(Decimal(str(prev_res.data["data"]["total_amount"])), Decimal("1700.00"))

            # Razorpay payment snapshot + order creation preserves 850 even if price changes immediately after
            with patch(
                "apps.payments.services.create_razorpay_order",
                return_value={"id": "order_rzp_dealer_test", "amount": 170000, "currency": "INR"},
            ):
                pay_res = self.client.post(
                    "/api/v1/payments/create-order/",
                    {"address_id": str(self.address_a.id), "delivery_method": "standard"},
                    format="json",
                )
                self.assertEqual(pay_res.status_code, status.HTTP_200_OK)
                self.assertEqual(pay_res.data["data"]["amount"], 170000)

        payment = Payment.objects.get(razorpay_order_id="order_rzp_dealer_test")

        # Admin updates Dealer A's price from 850 -> 820 BEFORE payment verification completes
        self.client.force_authenticate(user=self.admin)
        upd = self.client.patch(
            f"/api/v1/pricing/dealer-prices/{entry_id}/",
            {"dealer_price": "820.00"},
            format="json",
        )
        self.assertEqual(upd.status_code, status.HTTP_200_OK)

        # Verify created order uses frozen 850.00 snapshot on BOTH Order and OrderItem
        order = create_order_from_payment(payment, "pay_rzp_123", "sig_123")
        self.assertIsNotNone(order)
        self.assertEqual(order.total_amount, Decimal("1700.00"))
        self.assertEqual(order.items.first().price, Decimal("850.00"))

        # New cart/product API calls for Dealer A immediately show 820.00 while historical Order stays 850.00
        self.client.force_authenticate(user=self.dealer_a)
        updated_detail = self.client.get(f"/api/v1/products/{self.product_x.slug}/").data["data"]
        self.assertEqual(Decimal(updated_detail["pricing"]["effective_price"]), Decimal("820.00"))
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("1700.00"))
        self.assertEqual(order.items.first().price, Decimal("850.00"))
