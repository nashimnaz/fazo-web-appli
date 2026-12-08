import json
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationPreference,
    NotificationType,
    PushDeviceToken,
)
from apps.notifications.services.notification_service import NotificationService
from apps.notifications.services.order_events import dispatch_order_lifecycle_notification
from apps.orders.models import Order, OrderStatus

User = get_user_model()


class NotificationSystemRestorationTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            email="doctor1@faazo.test",
            full_name="Dr. Rohan Verma",
            password="StrongPassword123!",
            phone_number="+919876543210",
            role="customer",
        )
        self.other_customer = User.objects.create_user(
            email="doctor2@faazo.test",
            full_name="Dr. Meera Nair",
            password="StrongPassword123!",
            phone_number="+919811112222",
            role="customer",
        )
        self.admin_user = User.objects.create_user(
            email="admin@faazo.test",
            full_name="FAAZO Admin",
            password="StrongPassword123!",
            role="admin",
            is_staff=True,
        )
        self.order = Order.objects.create(
            user=self.customer,
            order_number="FAZ-TEST-1001",
            status=OrderStatus.PROCESSING,
            payment_method="cod",
            shipping_full_name="Dr. Rohan Verma",
            shipping_mobile="9876543210",
            shipping_line1="Suite 12, Dental Arcade",
            shipping_city="Mumbai",
            shipping_state="Maharashtra",
            shipping_pincode="400051",
            mrp_subtotal=Decimal("1500.00"),
            selling_subtotal=Decimal("1200.00"),
            gst_amount=Decimal("216.00"),
            shipping_fee=Decimal("0.00"),
            total_amount=Decimal("1416.00"),
        )

    @patch("apps.authentication.providers.get_sms_provider")
    def test_order_placed_and_shipped_sms_record_sent_not_delivered(self, mock_get_provider):
        mock_provider = MagicMock()
        mock_provider.send_order_confirmed_sms.return_value = {
            "success": True,
            "status": "accepted",
            "submission_id": "SUB123",
            "provider": "sangamam",
            "template_id": "1777178496694995515",
        }
        mock_provider.send_order_shipped_sms.return_value = {
            "success": True,
            "status": "accepted",
            "submission_id": "SUB124",
            "provider": "sangamam",
            "template_id": "1777178496710209320",
        }
        mock_get_provider.return_value = mock_provider

        notif_placed = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key=f"test_placed_{self.order.id}",
            context={"order_number": self.order.order_number, "phone": "9876543210", "total_amount": "1416.00"},
            metadata={"order_id": str(self.order.id), "order_number": self.order.order_number},
        )
        sms_deliv = notif_placed.deliveries.get(channel=DeliveryChannel.SMS)
        self.assertEqual(sms_deliv.status, DeliveryStatus.SENT)
        self.assertEqual(sms_deliv.provider_response.get("delivery_state"), "submitted")

        notif_shipped = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_SHIPPED,
            idempotency_key=f"test_shipped_{self.order.id}",
            context={
                "customer_name": "Dr. Rohan Verma",
                "order_number": self.order.order_number,
                "phone": "9876543210",
            },
            metadata={"order_id": str(self.order.id), "order_number": self.order.order_number},
        )
        shipped_sms = notif_shipped.deliveries.get(channel=DeliveryChannel.SMS)
        self.assertEqual(shipped_sms.status, DeliveryStatus.SENT)
        mock_provider.send_order_shipped_sms.assert_called_once()

    @patch("apps.authentication.providers.get_sms_provider")
    def test_sms_failure_retry_and_duplicate_prevention(self, mock_get_provider):
        mock_provider = MagicMock()
        mock_provider.send_order_confirmed_sms.side_effect = [
            {"success": False, "status": "http_error", "http_status": 503, "error": "Gateway timeout"},
            {"success": True, "status": "accepted", "submission_id": "SUB_RETRY_OK", "provider": "sangamam"},
        ]
        mock_get_provider.return_value = mock_provider

        notif = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key="idemp_retry_order_1",
            context={"order_number": "FAZ-RETRY-1", "phone": "9876543210"},
        )
        sms_deliv = notif.deliveries.get(channel=DeliveryChannel.SMS)
        self.assertEqual(sms_deliv.status, DeliveryStatus.RETRYING)
        self.assertEqual(sms_deliv.attempt_count, 1)

        # Retry with same idempotency_key should retry failed SMS only & create no duplicate notification
        retried_notif = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key="idemp_retry_order_1",
            context={"order_number": "FAZ-RETRY-1", "phone": "9876543210"},
            retry_pending=True,
        )
        self.assertEqual(retried_notif.id, notif.id)
        self.assertEqual(Notification.objects.filter(idempotency_key="idemp_retry_order_1").count(), 1)
        sms_deliv.refresh_from_db()
        self.assertEqual(sms_deliv.status, DeliveryStatus.SENT)
        self.assertEqual(sms_deliv.attempt_count, 2)

        # Third call must not resend an already SENT SMS
        NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key="idemp_retry_order_1",
            context={"order_number": "FAZ-RETRY-1", "phone": "9876543210"},
            retry_pending=True,
        )
        self.assertEqual(mock_provider.send_order_confirmed_sms.call_count, 2)

    @override_settings(SANGAMAM_CANCELLED_TEMPLATE_ID="")
    def test_unconfigured_optional_dlt_is_queued_never_falsely_delivered(self):
        notif = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_CANCELLED,
            idempotency_key="test_cancel_unconfigured",
            channels=[DeliveryChannel.IN_APP, DeliveryChannel.SMS],
            context={"order_number": self.order.order_number, "phone": "9876543210", "reason": "Test"},
        )
        sms_deliv = notif.deliveries.get(channel=DeliveryChannel.SMS)
        self.assertEqual(sms_deliv.status, DeliveryStatus.QUEUED)
        self.assertEqual(sms_deliv.provider_response.get("reason"), "dlt_template_not_configured")

    def test_invalid_mobile_number_fails_sms_without_blocking_in_app(self):
        no_phone_user = User.objects.create_user(
            email="nophone@faazo.test",
            full_name="Dr. No Phone",
            password="StrongPassword123!",
            role="customer",
        )
        notif = NotificationService.create(
            user=no_phone_user,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key="test_missing_phone_1",
            channels=[DeliveryChannel.IN_APP, DeliveryChannel.SMS],
            context={"order_number": "FAZ-NOPHONE-1"},
        )
        self.assertEqual(notif.deliveries.get(channel=DeliveryChannel.IN_APP).status, DeliveryStatus.DELIVERED)
        self.assertEqual(notif.deliveries.get(channel=DeliveryChannel.SMS).status, DeliveryStatus.FAILED)

    def test_push_token_lifecycle_and_expo_dispatch_deactivates_invalid_tokens(self):
        self.client.force_authenticate(user=self.customer)
        reg_res = self.client.post(
            "/api/v1/notifications/push-tokens/",
            {
                "token": "ExponentPushToken[test_valid_token_123]",
                "provider": "expo",
                "platform": "android",
                "device_name": "Pixel Test",
            },
            format="json",
        )
        self.assertEqual(reg_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            PushDeviceToken.objects.filter(
                user=self.customer,
                token="ExponentPushToken[test_valid_token_123]",
                is_active=True,
            ).exists()
        )

        # Mock Expo returning DeviceNotRegistered for a stale token + ok for valid token
        PushDeviceToken.objects.create(
            user=self.customer,
            token="ExponentPushToken[stale_device_token]",
            provider="expo",
            platform="android",
            is_active=True,
        )

        fake_resp = MagicMock()
        fake_resp.__enter__.return_value = fake_resp
        fake_resp.read.return_value = json.dumps({
            "data": [
                {"status": "ok", "id": "ticket-1"},
                {"status": "error", "message": "Unregistered", "details": {"error": "DeviceNotRegistered"}},
            ]
        }).encode("utf-8")

        with patch("urllib.request.urlopen", return_value=fake_resp):
            notif = NotificationService.create(
                user=self.customer,
                notification_type=NotificationType.ORDER_DELIVERED,
                idempotency_key="test_push_dispatch_1",
                channels=[DeliveryChannel.IN_APP, DeliveryChannel.PUSH],
                context={"order_number": self.order.order_number},
                action_url=f"/orders/{self.order.id}",
            )

        push_deliv = notif.deliveries.get(channel=DeliveryChannel.PUSH)
        self.assertEqual(push_deliv.status, DeliveryStatus.SENT)
        self.assertFalse(
            PushDeviceToken.objects.get(token="ExponentPushToken[stale_device_token]").is_active
        )

        # Deactivate remaining token on logout
        deact_res = self.client.post(
            "/api/v1/notifications/push-tokens/deactivate/",
            {"token": "ExponentPushToken[test_valid_token_123]"},
            format="json",
        )
        self.assertEqual(deact_res.status_code, status.HTTP_200_OK)
        self.assertFalse(
            PushDeviceToken.objects.get(token="ExponentPushToken[test_valid_token_123]").is_active
        )

    def test_customer_isolation_read_and_preferences(self):
        notif = NotificationService.create(
            user=self.customer,
            notification_type=NotificationType.ORDER_PLACED,
            idempotency_key="test_isolation_1",
            channels=[DeliveryChannel.IN_APP],
            context={"order_number": self.order.order_number},
            action_url=f"/orders/{self.order.id}",
        )

        self.client.force_authenticate(user=self.other_customer)
        list_res = self.client.get("/api/v1/notifications/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.json().get("count"), 0)

        mark_res = self.client.patch(f"/api/v1/notifications/{notif.id}/read/")
        self.assertEqual(mark_res.status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(user=self.customer)
        pref_res = self.client.patch(
            "/api/v1/notifications/preferences/",
            {"sms_enabled": False},
            format="json",
        )
        self.assertEqual(pref_res.status_code, status.HTTP_200_OK)
        pref = NotificationPreference.objects.get(user=self.customer)
        self.assertFalse(pref.sms_enabled)

    def test_admin_monitoring_endpoint_rbac_and_metrics(self):
        self.client.force_authenticate(user=self.customer)
        denied = self.client.get("/api/v1/notifications/admin/monitoring/")
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.admin_user)
        allowed = self.client.get("/api/v1/notifications/admin/monitoring/")
        self.assertEqual(allowed.status_code, status.HTTP_200_OK)
        payload = allowed.json()["data"]
        self.assertIn("summary", payload)
        self.assertIn("sms_submitted", payload["summary"])
        self.assertIn("pending_outbox_jobs", payload["summary"])

    @override_settings(CELERY_TASK_ALWAYS_EAGER=True)
    @patch("apps.authentication.providers.get_sms_provider")
    def test_end_to_end_order_lifecycle_event_dispatcher(self, mock_get_provider):
        mock_provider = MagicMock()
        mock_provider.send_order_shipped_sms.return_value = {
            "success": True,
            "status": "accepted",
            "submission_id": "E2E_SUB_1",
            "provider": "sangamam",
        }
        mock_get_provider.return_value = mock_provider

        with self.captureOnCommitCallbacks(execute=True):
            dispatch_order_lifecycle_notification(
                self.order,
                NotificationType.ORDER_SHIPPED,
                idempotency_key=f"e2e_shipped_{self.order.id}",
            )

        notif = Notification.objects.get(idempotency_key=f"e2e_shipped_{self.order.id}")
        self.assertEqual(notif.action_url, f"/orders/{self.order.id}")
        self.assertEqual(notif.deliveries.get(channel=DeliveryChannel.IN_APP).status, DeliveryStatus.DELIVERED)
        self.assertEqual(notif.deliveries.get(channel=DeliveryChannel.SMS).status, DeliveryStatus.SENT)
