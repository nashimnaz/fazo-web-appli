"""
Regression tests for CheckoutPreviewView input and UUID validation.
"""

import uuid
from decimal import Decimal
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.brands.models import Brand
from apps.categories.models import Category
from apps.inventory.models import ProductInventory
from apps.pricing.models import ProductPricing
from apps.products.models import Product, ProductStatus
from apps.users.models import Address, User, UserRole


class CheckoutPreviewValidationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="dr.dentist.preview@faazo.com",
            full_name="Dr. Preview Tester",
            password="StrongPassword123!",
            role=UserRole.CUSTOMER,
        )

        cat, _ = Category.objects.get_or_create(name="Handpieces", slug="handpieces-preview")
        brand, _ = Brand.objects.get_or_create(name="NSK", slug="nsk-preview")

        self.product = Product.objects.create(
            name="NSK Pana-Max Preview",
            slug="nsk-pana-max-preview-test",
            category=cat,
            brand=brand,
            sku="SKU-PREVIEW-001",
            status=ProductStatus.ACTIVE,
        )
        ProductPricing.objects.create(
            product=self.product,
            mrp=Decimal("20000.00"),
            selling_price=Decimal("18000.00"),
            gst_percentage=Decimal("18.00"),
        )
        self.inventory, _ = ProductInventory.objects.get_or_create(
            product=self.product,
            defaults={"current_stock": 10, "reserved_stock": 0},
        )
        self.inventory.current_stock = 10
        self.inventory.reserved_stock = 0
        self.inventory.save()

        self.address = Address.objects.create(
            user=self.user,
            full_name="Dr. Preview Tester",
            mobile="9876543210",
            line1="102 Medical Arcade",
            line2="Linking Road, Bandra",
            city="Mumbai",
            state="Maharashtra",
            pincode="400050",
            is_default=True,
        )

        self.url = reverse("checkout-preview")
        self.client.force_authenticate(user=self.user)

    def test_guest_addr_id_returns_404_not_500(self):
        res = self.client.post(
            self.url,
            {
                "address_id": "guest-addr-123",
                "delivery_method": "standard",
                "payment_method": "razorpay",
                "items": [{"product_id": str(self.product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(res.data["success"])
        self.assertEqual(res.data["error"]["message"], "Selected shipping address was not found.")

    def test_arbitrary_malformed_uuid_returns_404_not_500(self):
        for bad_address_id in ("not-a-valid-uuid", "12345", 12345, {"id": "abc"}, ["uuid"]):
            res = self.client.post(
                self.url,
                {
                    "address_id": bad_address_id,
                    "delivery_method": "standard",
                    "payment_method": "razorpay",
                    "items": [{"product_id": str(self.product.id), "quantity": 1}],
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
            self.assertFalse(res.data["success"])
            self.assertEqual(res.data["error"]["message"], "Selected shipping address was not found.")

    def test_nonexistent_valid_uuid_returns_404(self):
        res = self.client.post(
            self.url,
            {
                "address_id": str(uuid.uuid4()),
                "delivery_method": "standard",
                "payment_method": "razorpay",
                "items": [{"product_id": str(self.product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(res.data["success"])
        self.assertEqual(res.data["error"]["message"], "Selected shipping address was not found.")

    @patch("apps.checkout.views.Address.objects.get", side_effect=ValidationError("Invalid UUID"))
    def test_validation_error_during_address_lookup_returns_404(self, _mock_get):
        res = self.client.post(
            self.url,
            {
                "address_id": str(self.address.id),
                "delivery_method": "standard",
                "payment_method": "razorpay",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(res.data["success"])
        self.assertEqual(res.data["error"]["message"], "Selected shipping address was not found.")

    def test_non_dict_request_body_returns_400(self):
        res = self.client.post(
            self.url,
            [{"address_id": str(self.address.id)}],
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(res.data["success"])

    @patch("apps.shipping.pincode_service.PincodeServiceabilityEngine.check")
    def test_malformed_items_returns_400(self, mock_pincode):
        mock_pincode.return_value = {"is_serviceable": True, "destination_pincode": "400050"}
        malformed_payloads = [
            "not-a-list",
            {"product_id": str(self.product.id), "quantity": 1},
            123,
            ["not-an-object"],
            [{"quantity": 1}],
            [{"product_id": "", "quantity": 1}],
            [{"product_id": "   ", "quantity": 1}],
            [{"product_id": 123, "quantity": 1}],
            [{"product_id": {"id": str(self.product.id)}, "quantity": 1}],
        ]
        for bad_items in malformed_payloads:
            res = self.client.post(
                self.url,
                {
                    "address_id": str(self.address.id),
                    "delivery_method": "standard",
                    "payment_method": "razorpay",
                    "items": bad_items,
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertFalse(res.data["success"])

    @patch("apps.shipping.pincode_service.PincodeServiceabilityEngine.check")
    def test_invalid_quantity_returns_400(self, mock_pincode):
        mock_pincode.return_value = {"is_serviceable": True, "destination_pincode": "400050"}
        invalid_quantities = [0, -1, "abc", None, 1.5, "1.5", True, False, {"qty": 1}, [1]]
        for bad_qty in invalid_quantities:
            res = self.client.post(
                self.url,
                {
                    "address_id": str(self.address.id),
                    "delivery_method": "standard",
                    "payment_method": "razorpay",
                    "items": [{"product_id": str(self.product.id), "quantity": bad_qty}],
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertFalse(res.data["success"])

    @patch("apps.shipping.pincode_service.PincodeServiceabilityEngine.check")
    def test_valid_uuid_address_with_valid_checkout_items_returns_200(self, mock_pincode):
        mock_pincode.return_value = {"is_serviceable": True, "destination_pincode": "400050"}
        res = self.client.post(
            self.url,
            {
                "address_id": str(self.address.id),
                "delivery_method": "standard",
                "payment_method": "razorpay",
                "items": [{"product_id": str(self.product.id), "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["success"])
        data = res.data["data"]
        self.assertEqual(data["mrp_subtotal"], 40000.0)
        self.assertEqual(data["selling_subtotal"], 36000.0)
        self.assertEqual(data["cod_fee"], 0.0)
        self.assertEqual(data["total_amount"], 36000.0)
        self.assertEqual(data["savings"], 4000.0)
