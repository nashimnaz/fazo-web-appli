import json
from types import SimpleNamespace
from unittest.mock import Mock

from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase

from apps.common.middleware import CheckoutDiagnosticMiddleware


class CheckoutDiagnosticMiddlewareTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.user = Mock(pk="user-internal-123")

    def test_payload_logs_only_allowlisted_fields_and_safe_item_fields(self):
        payload = {
                "address_id": "addr-internal-id",
                "delivery_method": "standard",
                "payment_method": "razorpay",
                "pincode": "685608",
                "phone": "9876543210",
                "email": "person@example.com",
                "address": "Full private address",
                "password": "pw-secret",
                "jwt": "jwt-secret",
                "unexpected": "unexpected-secret",
                "items": [{"product_id": "prod-1", "quantity": 2, "sku": "sku-private", "email": "nested@example.com"}],
            }
        request = self.factory.post(
            "/api/v1/checkout/preview/?token=query-secret&email=q@example.com",
            data=json.dumps(payload), content_type="application/json",
        )
        request.user = self.user
        request.data = payload
        request.META["HTTP_AUTHORIZATION"] = "Bearer authorization-secret"
        request.COOKIES["sessionid"] = "cookie-secret"
        middleware = CheckoutDiagnosticMiddleware(lambda req: HttpResponse("ok"))

        with self.assertLogs("faazo.checkout.diagnostics", level="INFO") as captured:
            response = middleware(request)

        self.assertEqual(response.status_code, 200)
        self.assertRegex(response["X-Request-ID"], r"^[0-9a-f-]{36}$")
        output = "\n".join(captured.output)
        for secret in (
            "authorization-secret", "cookie-secret", "jwt-secret", "9876543210",
            "person@example.com", "nested@example.com", "Full private address",
            "pw-secret", "unexpected-secret", "sku-private", "query-secret",
        ):
            self.assertNotIn(secret, output)
        self.assertIn("685608", output)
        self.assertIn("prod-1", output)
        self.assertIn("request_id=", output)

    def test_returned_error_response_gets_request_id(self):
        request = self.factory.post("/api/v1/checkout/preview/")
        request.user = self.user
        request.data = {}
        middleware = CheckoutDiagnosticMiddleware(lambda req: HttpResponse("error", status=500))
        response = middleware(request)
        self.assertEqual(response.status_code, 500)
        self.assertTrue(response["X-Request-ID"])

    def test_uncaught_exception_logs_traceback_and_reraises_same_exception(self):
        request = self.factory.post("/api/v1/checkout/preview/")
        request.user = self.user
        request.data = {"address_id": "addr-id", "email": "secret@example.com"}
        error = RuntimeError("backend failure")

        def raise_error(_request):
            raise error

        middleware = CheckoutDiagnosticMiddleware(raise_error)
        with self.assertLogs("faazo.checkout.diagnostics", level="ERROR") as captured:
            with self.assertRaises(RuntimeError) as raised:
                middleware(request)

        self.assertIs(raised.exception, error)
        output = "\n".join(captured.output)
        self.assertIn("checkout_api_exception", output)
        self.assertIn("request_id=", output)
        self.assertIn("exception_class=RuntimeError", output)
        self.assertIn("Traceback (most recent call last)", output)
        self.assertNotIn("secret@example.com", output)

    def test_non_diagnostic_paths_are_not_instrumented(self):
        request = self.factory.get("/api/v1/products/")
        response = CheckoutDiagnosticMiddleware(lambda req: HttpResponse("ok"))(request)
        self.assertNotIn("X-Request-ID", response)

