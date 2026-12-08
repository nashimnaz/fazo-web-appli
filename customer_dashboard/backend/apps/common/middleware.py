"""
FAAZO – Custom Middleware

RequestLoggingMiddleware
    Logs every incoming request with method, path, status code,
    duration, and client IP. Excludes health check endpoint
    and static file requests to keep logs clean.

SecurityHeadersMiddleware
    Adds extra security response headers not covered by Django's
    SecurityMiddleware. Used in development where HTTPS is off.
"""

import logging
import sys
import time
import uuid
from datetime import datetime, timezone

logger = logging.getLogger("faazo.requests")
security_logger = logging.getLogger("faazo.security")
checkout_diagnostic_logger = logging.getLogger("faazo.checkout.diagnostics")


class CheckoutDiagnosticMiddleware:
    """Temporary, allowlisted request diagnostics for checkout and shipping APIs."""

    PATH_PREFIXES = (
        "/api/v1/checkout/preview/",
        "/api/v1/checkout/place/",
        "/api/v1/shipping/pincode-check/",
        "/api/v1/shipping/check-serviceability/",
        "/api/v1/shipping/calculate-cost/",
    )
    SAFE_FIELDS = {"address_id", "delivery_method", "payment_method", "pincode", "weight", "cod", "declared_value", "destination_pincode", "is_cod", "subtotal", "length", "width", "height"}

    def __init__(self, get_response):
        self.get_response = get_response

    @classmethod
    def _safe_payload(cls, data):
        safe = {key: data[key] for key in cls.SAFE_FIELDS if key in data}
        items = data.get("items")
        if isinstance(items, list):
            safe["items"] = [
                {"product_id": str(item.get("product_id", "")), "quantity": item.get("quantity")}
                for item in items if isinstance(item, dict)
            ]
        return safe

    def __call__(self, request):
        if not any(request.path.startswith(prefix) for prefix in self.PATH_PREFIXES):
            return self.get_response(request)

        request_id = str(uuid.uuid4())
        request.checkout_diagnostic_id = request_id
        started = time.monotonic()
        timestamp = datetime.now(timezone.utc).isoformat()
        try:
            response = self.get_response(request)
        except Exception:
            exception_class = type(sys.exc_info()[1]).__name__
            checkout_diagnostic_logger.exception(
                "checkout_api_exception request_id=%s timestamp=%s method=%s path=%s user_id=%s payload=%s exception_class=%s",
                request_id, timestamp, request.method, request.path,
                getattr(getattr(request, "user", None), "pk", None),
                self._safe_payload(getattr(request, "data", {})), exception_class,
            )
            raise

        response["X-Request-ID"] = request_id
        checkout_diagnostic_logger.info(
            "checkout_api_response request_id=%s timestamp=%s method=%s path=%s user_id=%s payload=%s status=%s duration_ms=%s",
            request_id, timestamp, request.method, request.path,
            getattr(getattr(request, "user", None), "pk", None),
            self._safe_payload(getattr(request, "data", {})), response.status_code,
            round((time.monotonic() - started) * 1000, 2),
        )
        return response


class RequestLoggingMiddleware:
    """
    Log all HTTP requests with timing and IP information.

    Excluded paths (to avoid log noise):
    - /api/v1/health/
    - /static/
    - /media/
    - /__debug__/ (debug toolbar)

    Log format:
        [METHOD] /path/ → STATUS_CODE  (Xms)  ip=X.X.X.X
    """

    EXCLUDED_PREFIXES = ("/static/", "/media/", "/__debug__/", "/favicon.ico")
    EXCLUDED_EXACT = {"/api/v1/health/"}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path

        # Skip logging for noise paths
        if path in self.EXCLUDED_EXACT or any(path.startswith(p) for p in self.EXCLUDED_PREFIXES):
            return self.get_response(request)

        # Start timer
        start_time = time.monotonic()

        # Process the request
        response = self.get_response(request)

        # Calculate duration
        duration_ms = round((time.monotonic() - start_time) * 1000, 2)

        # Safely extract client IP
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        client_ip = (
            x_forwarded_for.split(",")[0].strip()
            if x_forwarded_for
            else request.META.get("REMOTE_ADDR", "?")
        )

        # Determine log level by response status
        status_code = response.status_code
        if status_code >= 500:
            log = logger.error
        elif status_code >= 400:
            log = logger.warning
        else:
            log = logger.info

        log(
            "[%s] %s → %s  (%sms)  ip=%s",
            request.method,
            path,
            status_code,
            duration_ms,
            client_ip,
        )

        return response


class SecurityHeadersMiddleware:
    """
    Adds security headers to every response.

    Headers added:
    - X-Content-Type-Options: nosniff
    - X-Frame-Options: DENY  (overrides Django default if needed)
    - Referrer-Policy: strict-origin-when-cross-origin
    - Permissions-Policy: camera=(), microphone=(), geolocation=()
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response["X-Content-Type-Options"] = "nosniff"
        response["X-Frame-Options"] = "DENY"
        response["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response
