import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.brands.models import Brand
from apps.cart.models import Cart, CartItem
from apps.categories.models import Category
from apps.notifications.campaign_models import (
    CampaignActionType,
    CampaignCategory,
    CampaignRecipient,
    CampaignScheduleMode,
    CampaignStatus,
    CampaignTargetPlatform,
    CustomerSegment,
    FilterLogic,
    NotificationEvent,
    NotificationEventType,
    NotificationGlobalSetting,
    PredefinedSegmentKey,
    PushCampaign,
    PushDeliveryAttempt,
    RecipientStatus,
)
from apps.notifications.models import (
    NotificationPreference,
    NotificationType,
    PushDeviceToken,
    PushPlatform,
    PushProvider,
)
from apps.notifications.services.campaign_dispatcher import (
    dispatch_recipient_batch,
    reconcile_expo_receipts,
)
from apps.notifications.services.notification_service import NotificationService
from apps.notifications.services.segmentation import evaluate_audience, seed_predefined_segments
from apps.notifications.tasks import (
    dispatch_push_campaign_task,
    process_scheduled_push_campaigns_task,
)
from apps.orders.models import Order, OrderItem, OrderStatus
from apps.products.models import Product, ProductStatus
from apps.users.models import Address

User = get_user_model()


class PromotionalPushCampaignManagerTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            email="push-admin@faazo.test",
            full_name="FAAZO Marketing Admin",
            password="StrongPassword123!",
            role="admin",
            is_staff=True,
        )
        self.brand = Brand.objects.create(name="EndoPro", slug="endopro")
        self.cat_endo = Category.objects.create(name="Endodontics", slug="endodontics")
        self.cat_chairs = Category.objects.create(name="Dental Chairs", slug="dental-chairs")
        self.prod_endo = Product.objects.create(
            name="Rotary File Pro",
            slug="rotary-file-pro",
            sku="ENDO-001",
            brand=self.brand,
            category=self.cat_endo,
            status=ProductStatus.ACTIVE,
        )
        self.prod_chair = Product.objects.create(
            name="Surgical Chair X1",
            slug="surgical-chair-x1",
            sku="CHR-001",
            brand=self.brand,
            category=self.cat_chairs,
            status=ProductStatus.ACTIVE,
        )

        # User 1: High-value repeat buyer in Maharashtra with Android + iOS tokens
        self.u_repeat = User.objects.create_user(
            email="repeat@faazo.test",
            full_name="Dr. Repeat Buyer",
            password="StrongPassword123!",
            role="customer",
        )
        User.objects.filter(pk=self.u_repeat.pk).update(
            date_joined=timezone.now() - timedelta(days=90),
            last_login_at=timezone.now() - timedelta(days=2),
        )
        Address.objects.create(
            user=self.u_repeat,
            full_name="Dr. Repeat Buyer",
            mobile="9876543210",
            line1="Clinic 1",
            city="Mumbai",
            state="Maharashtra",
            pincode="400001",
        )
        o1 = Order.objects.create(
            user=self.u_repeat,
            status=OrderStatus.DELIVERED,
            total_amount=Decimal("12000.00"),
            shipping_city="Mumbai",
            shipping_state="Maharashtra",
        )
        OrderItem.objects.create(order=o1, product=self.prod_endo, quantity=2, price=Decimal("6000.00"))
        o2 = Order.objects.create(
            user=self.u_repeat,
            status=OrderStatus.PROCESSING,
            total_amount=Decimal("8000.00"),
            shipping_city="Mumbai",
            shipping_state="Maharashtra",
        )
        OrderItem.objects.create(order=o2, product=self.prod_endo, quantity=1, price=Decimal("8000.00"))

        self.dev_repeat_android = PushDeviceToken.objects.create(
            user=self.u_repeat,
            token="ExponentPushToken[repeat-android-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.ANDROID,
            device_name="Pixel 8",
            is_active=True,
        )
        self.dev_repeat_ios = PushDeviceToken.objects.create(
            user=self.u_repeat,
            token="ExponentPushToken[repeat-ios-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.IOS,
            device_name="iPhone 15 Pro",
            apns_environment="production",
            is_active=True,
        )

        # User 2: New customer, 1 order, abandoned cart later in Kerala, opted IN
        self.u_first = User.objects.create_user(
            email="first@faazo.test",
            full_name="Dr. First Buyer",
            password="StrongPassword123!",
            role="customer",
        )
        Order.objects.create(
            user=self.u_first,
            status=OrderStatus.DELIVERED,
            total_amount=Decimal("2500.00"),
            shipping_city="Kochi",
            shipping_state="Kerala",
        )
        self.dev_first_ios = PushDeviceToken.objects.create(
            user=self.u_first,
            token="ExponentPushToken[first-ios-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.IOS,
            device_name="iPhone 14",
            is_active=True,
        )

        # User 3: Never purchased + abandoned cart, Android token
        self.u_cart = User.objects.create_user(
            email="cart@faazo.test",
            full_name="Dr. Cart Abandoner",
            password="StrongPassword123!",
            role="customer",
        )
        cart = Cart.objects.create(user=self.u_cart)
        ci = CartItem.objects.create(cart=cart, product=self.prod_chair, quantity=1)
        CartItem.objects.filter(pk=ci.pk).update(updated_at=timezone.now() - timedelta(hours=5))
        self.dev_cart_android = PushDeviceToken.objects.create(
            user=self.u_cart,
            token="ExponentPushToken[cart-android-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.ANDROID,
            is_active=True,
        )

        # User 4: Opted out of promotional updates, active Android token
        self.u_optout = User.objects.create_user(
            email="optout@faazo.test",
            full_name="Dr. Opted Out",
            password="StrongPassword123!",
            role="customer",
        )
        NotificationPreference.objects.create(
            user=self.u_optout,
            promotional_updates=False,
            new_arrivals_updates=False,
            order_updates=True,
        )
        PushDeviceToken.objects.create(
            user=self.u_optout,
            token="ExponentPushToken[optout-android-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.ANDROID,
            is_active=True,
        )

        # User 5: Inactive user (joined 90d ago, no recent login/order)
        self.u_inactive = User.objects.create_user(
            email="inactive@faazo.test",
            full_name="Dr. Inactive",
            password="StrongPassword123!",
            role="customer",
        )
        User.objects.filter(pk=self.u_inactive.pk).update(
            date_joined=timezone.now() - timedelta(days=90),
            last_login_at=timezone.now() - timedelta(days=80),
        )
        PushDeviceToken.objects.create(
            user=self.u_inactive,
            token="ExponentPushToken[inactive-android-1]",
            provider=PushProvider.EXPO,
            platform=PushPlatform.ANDROID,
            is_active=True,
        )

    def test_1_android_and_ios_token_registration_and_deactivation(self):
        self.client.force_authenticate(user=self.u_cart)
        res_ios = self.client.post(
            "/api/v1/notifications/push-tokens/",
            {
                "token": "apns-native-token-xyz",
                "provider": "apns",
                "platform": "ios",
                "apns_environment": "production",
                "device_name": "iPhone 16",
            },
            format="json",
        )
        self.assertEqual(res_ios.status_code, status.HTTP_200_OK)
        tok = PushDeviceToken.objects.get(token="apns-native-token-xyz")
        self.assertEqual(tok.platform, PushPlatform.IOS)
        self.assertEqual(tok.provider, PushProvider.APNS)
        self.assertEqual(tok.apns_environment, "production")
        self.assertTrue(tok.is_active)

        res_del = self.client.post(
            "/api/v1/notifications/push-tokens/deactivate/",
            {"token": "apns-native-token-xyz"},
            format="json",
        )
        self.assertEqual(res_del.status_code, status.HTTP_200_OK)
        tok.refresh_from_db()
        self.assertFalse(tok.is_active)

    def test_2_predefined_segments_and_opt_out_exclusion(self):
        seed_predefined_segments()
        self.assertEqual(CustomerSegment.objects.filter(is_system=True).count(), 9)

        # All eligible app users excludes self.u_optout
        all_est = evaluate_audience(predefined_key=PredefinedSegmentKey.ALL_ELIGIBLE_APP_USERS)
        self.assertNotIn(str(self.u_optout.id), all_est.user_ids)
        self.assertGreaterEqual(all_est.opted_out_excluded_count, 1)
        # Repeat user has 2 devices targeted
        self.assertIn(str(self.dev_repeat_android.id), all_est.device_token_ids)
        self.assertIn(str(self.dev_repeat_ios.id), all_est.device_token_ids)

        repeat_est = evaluate_audience(predefined_key=PredefinedSegmentKey.REPEAT_CUSTOMERS)
        self.assertEqual(repeat_est.user_ids, [str(self.u_repeat.id)])

        high_est = evaluate_audience(predefined_key=PredefinedSegmentKey.HIGH_VALUE_CUSTOMERS)
        self.assertEqual(high_est.user_ids, [str(self.u_repeat.id)])

        first_est = evaluate_audience(predefined_key=PredefinedSegmentKey.FIRST_TIME_BUYERS)
        self.assertEqual(first_est.user_ids, [str(self.u_first.id)])

        never_est = evaluate_audience(predefined_key=PredefinedSegmentKey.NEVER_PURCHASED)
        self.assertIn(str(self.u_cart.id), never_est.user_ids)
        self.assertNotIn(str(self.u_repeat.id), never_est.user_ids)

        cart_est = evaluate_audience(predefined_key=PredefinedSegmentKey.ABANDONED_CART)
        self.assertEqual(cart_est.user_ids, [str(self.u_cart.id)])

        inactive_est = evaluate_audience(predefined_key=PredefinedSegmentKey.INACTIVE_CUSTOMERS)
        self.assertEqual(inactive_est.user_ids, [str(self.u_inactive.id)])

    def test_3_and_or_custom_filters_and_location_category_platform(self):
        # AND filter: Maharashtra + Endodontics + iOS only -> only self.u_repeat + 1 iOS device
        and_est = evaluate_audience(
            inline_filter_logic=FilterLogic.AND,
            inline_filter_rules={
                "states": ["Maharashtra"],
                "category_ids": [str(self.cat_endo.id)],
            },
            target_platform=CampaignTargetPlatform.IOS,
        )
        self.assertEqual(and_est.eligible_customers_count, 1)
        self.assertEqual(and_est.eligible_devices_count, 1)
        self.assertEqual(and_est.ios_devices_count, 1)
        self.assertEqual(and_est.android_devices_count, 0)

        # OR filter: Kerala state OR Dental Chairs interest -> u_first (Kerala) and u_cart (chair in cart)
        or_est = evaluate_audience(
            inline_filter_logic=FilterLogic.OR,
            inline_filter_rules={
                "states": ["Kerala"],
                "category_ids": [str(self.cat_chairs.id)],
            },
        )
        self.assertIn(str(self.u_first.id), or_est.user_ids)
        self.assertIn(str(self.u_cart.id), or_est.user_ids)
        self.assertNotIn(str(self.u_repeat.id), or_est.user_ids)

    def test_4_transactional_order_updates_unaffected_by_promo_opt_out(self):
        # u_optout opted out of promotional_updates, but kept order_updates=True
        with patch("apps.notifications.services.channels.PushChannel.deliver") as mock_push:
            notif = NotificationService.create(
                user=self.u_optout,
                notification_type=NotificationType.ORDER_SHIPPED,
                idempotency_key="tx_test_1",
                channels=["IN_APP", "PUSH"],
                context={"order_number": "FAZ-TX-1"},
            )
            self.assertIsNotNone(notif)
            mock_push.assert_called_once()

    def test_5_admin_rbac_restriction(self):
        self.client.force_authenticate(user=self.u_repeat)
        res = self.client.get("/api/v1/notifications/admin/push-campaigns/overview/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    @override_settings(CELERY_TASK_ALWAYS_EAGER=True)
    @patch("apps.notifications.services.campaign_dispatcher.urllib.request.urlopen")
    def test_6_immediate_campaign_dispatch_receipt_confirmation_and_events(self, mock_urlopen):
        seed_predefined_segments()
        repeat_seg = CustomerSegment.objects.get(predefined_key=PredefinedSegmentKey.REPEAT_CUSTOMERS)

        # Mock Expo send tickets (accepted) then Expo receipts (1 delivered, 1 DeviceNotRegistered)
        send_resp = MagicMock()
        send_resp.__enter__.return_value.read.return_value = json.dumps(
            {
                "data": [
                    {"status": "ok", "id": "ticket-android-1"},
                    {"status": "ok", "id": "ticket-ios-1"},
                ]
            }
        ).encode("utf-8")

        receipt_resp = MagicMock()
        receipt_resp.__enter__.return_value.read.return_value = json.dumps(
            {
                "data": {
                    "ticket-android-1": {"status": "ok"},
                    "ticket-ios-1": {
                        "status": "error",
                        "message": "DeviceNotRegistered",
                        "details": {"error": "DeviceNotRegistered"},
                    },
                }
            }
        ).encode("utf-8")
        mock_urlopen.side_effect = [send_resp, receipt_resp]

        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post(
            "/api/v1/notifications/admin/push-campaigns/",
            {
                "name": "Endo Flash Deal",
                "category": CampaignCategory.OFFERS,
                "segment": str(repeat_seg.id),
                "target_platform": CampaignTargetPlatform.ALL,
                "title": "Flash 20% Off Endo",
                "body": "Valid today on Rotary Files.",
                "action_type": CampaignActionType.PRODUCT,
                "action_target": self.prod_endo.slug,
                "dispatch_action": "send_now",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        camp_id = create_res.data["data"]["id"]

        camp = PushCampaign.objects.get(pk=camp_id)
        self.assertEqual(camp.targeted_devices_count, 2)
        self.assertEqual(camp.submitted_count, 2)
        # Before receipt reconciliation, confirmed_delivered_count is 0 (honest separation!)
        self.assertEqual(camp.confirmed_delivered_count, 0)

        # Duplicate send attempt blocked cleanly
        dup_res = self.client.post(f"/api/v1/notifications/admin/push-campaigns/{camp_id}/send/")
        self.assertEqual(dup_res.status_code, status.HTTP_409_CONFLICT)

        # Reconcile receipts
        summary = reconcile_expo_receipts(["ticket-android-1", "ticket-ios-1"])
        self.assertEqual(summary["confirmed_delivered"], 1)
        self.assertEqual(summary["invalidated"], 1)

        camp.refresh_from_db()
        self.assertEqual(camp.confirmed_delivered_count, 1)
        self.assertEqual(camp.failed_count, 1)
        self.assertEqual(camp.invalid_tokens_count, 1)

        # Expired iOS token auto-deactivated
        self.dev_repeat_ios.refresh_from_db()
        self.assertFalse(self.dev_repeat_ios.is_active)

        # Record mobile OPENED + CLICKED analytics events from recipient
        self.client.force_authenticate(user=self.u_repeat)
        r_android = CampaignRecipient.objects.get(campaign=camp, device_token=self.dev_repeat_android)
        evt_res = self.client.post(
            "/api/v1/notifications/push-events/",
            {
                "event_type": "CLICKED",
                "campaign_id": str(camp.id),
                "recipient_id": str(r_android.id),
                "platform": "android",
            },
            format="json",
        )
        self.assertEqual(evt_res.status_code, status.HTTP_200_OK)
        camp.refresh_from_db()
        self.assertEqual(camp.opened_count, 1)
        self.assertEqual(camp.clicked_count, 1)

    @patch("apps.notifications.services.campaign_dispatcher.urllib.request.urlopen")
    def test_7_transient_failure_retry_and_frequency_cap_enforcement(self, mock_urlopen):
        mock_urlopen.side_effect = OSError("Temporary upstream timeout")
        NotificationGlobalSetting.objects.update_or_create(
            singleton_key="default",
            defaults={"max_promotional_per_day_per_user": 1, "cooldown_hours_between_campaigns": 24},
        )

        # Create a recent prior sent recipient for u_first so frequency cap skips them
        prior = PushCampaign.objects.create(
            name="Earlier Promo",
            title="Hi",
            body="Deal",
            status=CampaignStatus.COMPLETED,
        )
        CampaignRecipient.objects.create(
            campaign=prior,
            user=self.u_first,
            device_token=self.dev_first_ios,
            token_snapshot=self.dev_first_ios.token,
            status=RecipientStatus.DELIVERED,
            sent_at=timezone.now() - timedelta(hours=1),
        )

        camp = PushCampaign.objects.create(
            name="Retry + Cap Test",
            title="New Arrival",
            body="Check out the scaler.",
            category=CampaignCategory.NEW_ARRIVALS,
            respect_frequency_cap=True,
            status=CampaignStatus.QUEUED,
        )
        res = dispatch_recipient_batch(
            str(camp.id),
            [
                str(
                    CampaignRecipient.objects.create(
                        campaign=camp,
                        user=self.u_cart,
                        device_token=self.dev_cart_android,
                        token_snapshot=self.dev_cart_android.token,
                        status=RecipientStatus.QUEUED,
                    ).id
                )
            ],
            retry_attempt=0,
        )
        self.assertEqual(len(res["retryable_recipient_ids"]), 1)
        self.assertTrue(
            PushDeliveryAttempt.objects.filter(campaign=camp, is_retryable=True).exists()
        )

        # Now run scheduled Beat processor check for due scheduled campaign
        due_camp = PushCampaign.objects.create(
            name="Due IST Schedule",
            title="Scheduled Offer",
            body="Scheduled promo",
            schedule_mode=CampaignScheduleMode.SCHEDULED,
            scheduled_at=timezone.now() - timedelta(minutes=2),
            timezone_name="Asia/Kolkata",
            status=CampaignStatus.SCHEDULED,
        )
        with patch("apps.notifications.tasks.dispatch_push_campaign_task.delay") as mock_delay:
            beat_res = process_scheduled_push_campaigns_task()
            self.assertIn(str(due_camp.id), beat_res["campaign_ids"])
            mock_delay.assert_called_once_with(str(due_camp.id))
