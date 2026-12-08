from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.authentication.services.audit_service import AuditService
from apps.common.pagination import StandardResultsPagination
from apps.common.permissions import IsAdmin
from apps.common.responses import error_response, paginated_response, success_response
from apps.notifications.campaign_models import (
    CampaignCategory,
    CampaignRecipient,
    CampaignScheduleMode,
    CampaignStatus,
    CampaignTargetPlatform,
    CustomerSegment,
    FilterLogic,
    NotificationGlobalSetting,
    PushCampaign,
    PushDeliveryAttempt,
    RecipientStatus,
    SegmentType,
)
from apps.notifications.campaign_serializers import (
    CampaignRecipientSerializer,
    CustomerSegmentSerializer,
    NotificationGlobalSettingSerializer,
    PushCampaignSerializer,
    PushDeliveryAttemptSerializer,
)
from apps.notifications.models import NotificationPreference, PushDeviceToken, PushPlatform
from apps.notifications.services.campaign_dispatcher import (
    queue_campaign_for_dispatch,
    reconcile_expo_receipts,
    record_push_engagement_event,
)
from apps.notifications.services.segmentation import evaluate_audience, seed_predefined_segments
from apps.orders.models import Order
from apps.users.models import Address


def _parse_date_range(request):
    start_raw = request.query_params.get("start_date")
    end_raw = request.query_params.get("end_date")
    start_dt = None
    end_dt = None
    ist = ZoneInfo("Asia/Kolkata")
    if start_raw:
        d = parse_datetime(start_raw) or (
            datetime.combine(parse_date(start_raw), time.min) if parse_date(start_raw) else None
        )
        if d:
            start_dt = timezone.make_aware(d, ist) if timezone.is_naive(d) else d
    if end_raw:
        d = parse_datetime(end_raw) or (
            datetime.combine(parse_date(end_raw), time.max) if parse_date(end_raw) else None
        )
        if d:
            end_dt = timezone.make_aware(d, ist) if timezone.is_naive(d) else d
    return start_dt, end_dt


class PushEventTrackView(APIView):
    """
    POST /api/v1/notifications/push-events/
    Records mobile push OPENED / CLICKED analytics events for authenticated users.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        event_type = str(request.data.get("event_type") or "OPENED").strip().upper()
        campaign_id = request.data.get("campaign_id") or None
        recipient_id = request.data.get("recipient_id") or None
        notification_id = request.data.get("notification_id") or None
        platform = str(request.data.get("platform") or "").strip().lower()[:16]
        metadata = request.data.get("metadata") if isinstance(request.data.get("metadata"), dict) else {}

        if not campaign_id and not recipient_id and not notification_id:
            return error_response(
                "At least one of campaign_id, recipient_id, or notification_id is required.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        res = record_push_engagement_event(
            user=request.user,
            event_type=event_type,
            campaign_id=campaign_id,
            recipient_id=recipient_id,
            notification_id=notification_id,
            platform=platform,
            metadata=metadata,
        )
        return success_response(data=res, message="Push engagement event recorded.")


class AdminPushCampaignOverviewView(APIView):
    """
    GET /api/v1/notifications/admin/push-campaigns/overview/
    Promotional push dashboard metrics, device health, funnel breakdown & recent campaigns.
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        seed_predefined_segments()
        start_dt, end_dt = _parse_date_range(request)

        campaigns_qs = PushCampaign.objects.all()
        if start_dt:
            campaigns_qs = campaigns_qs.filter(created_at__gte=start_dt)
        if end_dt:
            campaigns_qs = campaigns_qs.filter(created_at__lte=end_dt)

        totals = campaigns_qs.aggregate(
            total_campaigns=Count("id"),
            scheduled_campaigns=Count("id", filter=Q(status=CampaignStatus.SCHEDULED)),
            completed_campaigns=Count(
                "id",
                filter=Q(status__in=[CampaignStatus.COMPLETED, CampaignStatus.PARTIALLY_COMPLETED]),
            ),
            active_dispatching=Count(
                "id",
                filter=Q(status__in=[CampaignStatus.QUEUED, CampaignStatus.PROCESSING]),
            ),
            total_targeted_devices=Sum("targeted_devices_count"),
            total_submitted=Sum("submitted_count"),
            total_confirmed_delivered=Sum("confirmed_delivered_count"),
            total_failed=Sum("failed_count"),
            total_invalid_tokens=Sum("invalid_tokens_count"),
            total_opened=Sum("opened_count"),
            total_clicked=Sum("clicked_count"),
        )

        device_stats = PushDeviceToken.objects.aggregate(
            active_total=Count("id", filter=Q(is_active=True)),
            active_android=Count("id", filter=Q(is_active=True, platform=PushPlatform.ANDROID)),
            active_ios=Count("id", filter=Q(is_active=True, platform=PushPlatform.IOS)),
            inactive_invalidated=Count("id", filter=Q(is_active=False)),
        )

        opted_out_users = NotificationPreference.objects.filter(
            Q(push_enabled=False) | Q(promotional_updates=False)
        ).count()

        submitted = int(totals.get("total_submitted") or 0)
        delivered = int(totals.get("total_confirmed_delivered") or 0)
        opened = int(totals.get("total_opened") or 0)
        clicked = int(totals.get("total_clicked") or 0)
        denom = delivered or submitted

        recent_campaigns = PushCampaignSerializer(
            campaigns_qs.select_related("segment", "created_by")[:8], many=True
        ).data
        recent_failures = PushDeliveryAttemptSerializer(
            PushDeliveryAttempt.objects.select_related("campaign")
            .filter(status__in=["FAILED", "INVALID_TOKEN"])[:10],
            many=True,
        ).data

        return success_response(
            data={
                "summary": {
                    "total_campaigns": totals["total_campaigns"] or 0,
                    "scheduled_campaigns": totals["scheduled_campaigns"] or 0,
                    "completed_campaigns": totals["completed_campaigns"] or 0,
                    "active_dispatching": totals["active_dispatching"] or 0,
                    "total_targeted_devices": totals["total_targeted_devices"] or 0,
                    "total_submitted": submitted,
                    "total_confirmed_delivered": delivered,
                    "total_failed": totals["total_failed"] or 0,
                    "total_invalid_tokens": totals["total_invalid_tokens"] or 0,
                    "total_opened": opened,
                    "total_clicked": clicked,
                    "open_rate": round((opened / denom) * 100.0, 2) if denom > 0 else 0.0,
                    "click_rate": round((clicked / denom) * 100.0, 2) if denom > 0 else 0.0,
                    "opted_out_users": opted_out_users,
                },
                "devices": {
                    "active_total": device_stats["active_total"] or 0,
                    "active_android": device_stats["active_android"] or 0,
                    "active_ios": device_stats["active_ios"] or 0,
                    "inactive_invalidated": device_stats["inactive_invalidated"] or 0,
                },
                "recent_campaigns": recent_campaigns,
                "recent_failures": recent_failures,
            },
            message="Promotional push overview retrieved.",
        )


class AdminCustomerSegmentListCreateView(APIView):
    """
    GET /api/v1/notifications/admin/segments/
    POST /api/v1/notifications/admin/segments/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        seed_predefined_segments()
        qs = CustomerSegment.objects.filter(is_active=True)
        seg_type = request.query_params.get("segment_type")
        if seg_type:
            qs = qs.filter(segment_type=seg_type.upper())
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))

        refresh_counts = request.query_params.get("refresh") == "true"
        segments = list(qs.select_related("created_by"))
        if refresh_counts:
            now = timezone.now()
            for seg in segments:
                est = evaluate_audience(segment=seg, sample_limit=0)
                seg.last_estimated_users = est.eligible_customers_count
                seg.last_estimated_devices = est.eligible_devices_count
                seg.last_estimated_at = now
                seg.save(update_fields=["last_estimated_users", "last_estimated_devices", "last_estimated_at", "updated_at"])

        return success_response(
            data=CustomerSegmentSerializer(segments, many=True).data,
            message="Customer segments retrieved.",
        )

    def post(self, request):
        serializer = CustomerSegmentSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                "Invalid customer segment configuration.",
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        segment = serializer.save(
            created_by=request.user,
            updated_by=request.user,
            segment_type=serializer.validated_data.get("segment_type", SegmentType.CUSTOM),
            is_system=False,
        )
        est = evaluate_audience(segment=segment, sample_limit=0)
        segment.last_estimated_users = est.eligible_customers_count
        segment.last_estimated_devices = est.eligible_devices_count
        segment.last_estimated_at = timezone.now()
        segment.save(update_fields=["last_estimated_users", "last_estimated_devices", "last_estimated_at", "updated_at"])

        AuditService.log_event(
            action="PUSH_SEGMENT_CREATED",
            user=request.user,
            details={"segment_id": str(segment.id), "name": segment.name},
        )
        return success_response(
            data=CustomerSegmentSerializer(segment).data,
            message="Customer segment created.",
            status_code=status.HTTP_201_CREATED,
        )


class AdminCustomerSegmentDetailView(APIView):
    """
    GET / PATCH / DELETE /api/v1/notifications/admin/segments/<uuid:pk>/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, pk):
        seg = CustomerSegment.objects.filter(pk=pk).first()
        if not seg:
            return error_response("Customer segment not found.", status_code=status.HTTP_404_NOT_FOUND)
        est = evaluate_audience(segment=seg, sample_limit=10)
        seg.last_estimated_users = est.eligible_customers_count
        seg.last_estimated_devices = est.eligible_devices_count
        seg.last_estimated_at = timezone.now()
        seg.save(update_fields=["last_estimated_users", "last_estimated_devices", "last_estimated_at", "updated_at"])
        data = CustomerSegmentSerializer(seg).data
        data["estimate"] = {
            "eligible_customers_count": est.eligible_customers_count,
            "eligible_devices_count": est.eligible_devices_count,
            "android_devices_count": est.android_devices_count,
            "ios_devices_count": est.ios_devices_count,
            "opted_out_excluded_count": est.opted_out_excluded_count,
            "no_active_token_excluded_count": est.no_active_token_excluded_count,
            "sample_customers": est.sample_customers,
        }
        return success_response(data=data, message="Segment details retrieved.")

    def patch(self, request, pk):
        seg = CustomerSegment.objects.filter(pk=pk).first()
        if not seg:
            return error_response("Customer segment not found.", status_code=status.HTTP_404_NOT_FOUND)
        serializer = CustomerSegmentSerializer(seg, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response("Invalid segment update.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)
        seg = serializer.save(updated_by=request.user)
        est = evaluate_audience(segment=seg, sample_limit=0)
        seg.last_estimated_users = est.eligible_customers_count
        seg.last_estimated_devices = est.eligible_devices_count
        seg.last_estimated_at = timezone.now()
        seg.save(update_fields=["last_estimated_users", "last_estimated_devices", "last_estimated_at", "updated_at"])
        return success_response(data=CustomerSegmentSerializer(seg).data, message="Segment updated.")

    def delete(self, request, pk):
        seg = CustomerSegment.objects.filter(pk=pk).first()
        if not seg:
            return error_response("Customer segment not found.", status_code=status.HTTP_404_NOT_FOUND)
        if seg.is_system:
            return error_response("Predefined system segments cannot be deleted.", status_code=status.HTTP_400_BAD_REQUEST)
        seg.is_active = False
        seg.updated_by = request.user
        seg.save(update_fields=["is_active", "updated_at", "updated_by"])
        return success_response(data={"id": str(pk)}, message="Segment archived.")


class AdminAudiencePreviewView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/audience-preview/
    Computes live eligible customer & Android/iOS device counts for any segment + custom rules.
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request):
        segment_id = request.data.get("segment") or request.data.get("segment_id") or None
        predefined_key = str(request.data.get("predefined_key") or "").strip()
        filter_logic = str(request.data.get("filter_logic") or request.data.get("inline_filter_logic") or FilterLogic.AND).upper()
        filter_rules = request.data.get("filter_rules") or request.data.get("inline_filter_rules") or {}
        target_platform = str(request.data.get("target_platform") or CampaignTargetPlatform.ALL).upper()
        category = str(request.data.get("category") or CampaignCategory.OFFERS).upper()

        segment = None
        if segment_id:
            segment = CustomerSegment.objects.filter(pk=segment_id).first()
            if not segment:
                return error_response("Selected customer segment not found.", status_code=status.HTTP_404_NOT_FOUND)

        est = evaluate_audience(
            segment=segment,
            predefined_key=predefined_key,
            inline_filter_logic=filter_logic,
            inline_filter_rules=filter_rules if isinstance(filter_rules, dict) else {},
            target_platform=target_platform,
            category=category,
            sample_limit=10,
        )

        if segment:
            segment.last_estimated_users = est.eligible_customers_count
            segment.last_estimated_devices = est.eligible_devices_count
            segment.last_estimated_at = timezone.now()
            segment.save(update_fields=["last_estimated_users", "last_estimated_devices", "last_estimated_at", "updated_at"])

        return success_response(
            data={
                "eligible_customers_count": est.eligible_customers_count,
                "eligible_devices_count": est.eligible_devices_count,
                "android_devices_count": est.android_devices_count,
                "ios_devices_count": est.ios_devices_count,
                "opted_out_excluded_count": est.opted_out_excluded_count,
                "no_active_token_excluded_count": est.no_active_token_excluded_count,
                "sample_customers": est.sample_customers,
            },
            message="Audience preview calculated.",
        )


class AdminPushCampaignListCreateView(APIView):
    """
    GET / POST /api/v1/notifications/admin/push-campaigns/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        qs = PushCampaign.objects.select_related("segment", "created_by").all()
        status_param = (request.query_params.get("status") or "").strip().upper()
        if status_param:
            qs = qs.filter(status=status_param)
        category_param = (request.query_params.get("category") or "").strip().upper()
        if category_param:
            qs = qs.filter(category=category_param)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(title__icontains=search) | Q(body__icontains=search))
        start_dt, end_dt = _parse_date_range(request)
        if start_dt:
            qs = qs.filter(created_at__gte=start_dt)
        if end_dt:
            qs = qs.filter(created_at__lte=end_dt)

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = PushCampaignSerializer(page, many=True)
        return paginated_response(paginator, serializer.data, message="Push campaigns retrieved.")

    def post(self, request):
        serializer = PushCampaignSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                "Invalid campaign payload.",
                details=serializer.errors,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        campaign = serializer.save(
            created_by=request.user,
            updated_by=request.user,
            status=CampaignStatus.DRAFT,
        )

        # Calculate initial estimate snapshot on creation
        est = evaluate_audience(
            segment=campaign.segment,
            inline_filter_logic=campaign.inline_filter_logic,
            inline_filter_rules=campaign.inline_filter_rules,
            target_platform=campaign.target_platform,
            category=campaign.category,
            sample_limit=0,
        )
        campaign.eligible_customers_count = est.eligible_customers_count
        campaign.targeted_devices_count = est.eligible_devices_count
        campaign.audience_snapshot = est.to_snapshot()
        campaign.save(
            update_fields=[
                "eligible_customers_count",
                "targeted_devices_count",
                "audience_snapshot",
                "updated_at",
            ]
        )

        AuditService.log_event(
            action="PUSH_CAMPAIGN_CREATED",
            user=request.user,
            details={"campaign_id": str(campaign.id), "name": campaign.name},
        )

        dispatch_action = str(request.data.get("dispatch_action") or "").strip().lower()
        if dispatch_action == "send_now":
            campaign, _ = queue_campaign_for_dispatch(campaign, actor=request.user, force_immediate=True)
            msg = "Campaign created and queued for immediate push delivery."
        elif dispatch_action == "schedule":
            campaign, _ = queue_campaign_for_dispatch(campaign, actor=request.user, force_immediate=False)
            msg = "Campaign created and scheduled."
        else:
            msg = "Push campaign saved as draft."

        return success_response(
            data=PushCampaignSerializer(campaign).data,
            message=msg,
            status_code=status.HTTP_201_CREATED,
        )


class AdminPushCampaignDetailView(APIView):
    """
    GET / PATCH / DELETE /api/v1/notifications/admin/push-campaigns/<uuid:pk>/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, pk):
        campaign = PushCampaign.objects.select_related("segment", "created_by").filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        return success_response(data=PushCampaignSerializer(campaign).data, message="Campaign retrieved.")

    def patch(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        if campaign.status not in (CampaignStatus.DRAFT, CampaignStatus.SCHEDULED):
            return error_response(
                "Only DRAFT or SCHEDULED campaigns can be edited.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        serializer = PushCampaignSerializer(campaign, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response("Invalid campaign update.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)
        campaign = serializer.save(updated_by=request.user)
        est = evaluate_audience(
            segment=campaign.segment,
            inline_filter_logic=campaign.inline_filter_logic,
            inline_filter_rules=campaign.inline_filter_rules,
            target_platform=campaign.target_platform,
            category=campaign.category,
            sample_limit=0,
        )
        campaign.eligible_customers_count = est.eligible_customers_count
        campaign.targeted_devices_count = est.eligible_devices_count
        campaign.audience_snapshot = est.to_snapshot()
        campaign.save(update_fields=["eligible_customers_count", "targeted_devices_count", "audience_snapshot", "updated_at"])
        return success_response(data=PushCampaignSerializer(campaign).data, message="Campaign updated.")

    def delete(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        if campaign.status not in (CampaignStatus.DRAFT, CampaignStatus.CANCELLED):
            return error_response("Only DRAFT or CANCELLED campaigns can be deleted.", status_code=status.HTTP_400_BAD_REQUEST)
        campaign.delete()
        return success_response(data={"id": str(pk)}, message="Draft campaign deleted.")


class AdminPushCampaignSendView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/<uuid:pk>/send/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        if campaign.status in (
            CampaignStatus.QUEUED,
            CampaignStatus.PROCESSING,
            CampaignStatus.COMPLETED,
            CampaignStatus.PARTIALLY_COMPLETED,
        ):
            return error_response(
                f"Campaign is already {campaign.status} and cannot be dispatched twice.",
                status_code=status.HTTP_409_CONFLICT,
            )
        if campaign.status == CampaignStatus.CANCELLED:
            return error_response("Cancelled campaigns cannot be sent.", status_code=status.HTTP_400_BAD_REQUEST)

        campaign.schedule_mode = CampaignScheduleMode.IMMEDIATE
        campaign.save(update_fields=["schedule_mode", "updated_at"])
        campaign, queued = queue_campaign_for_dispatch(campaign, actor=request.user, force_immediate=True)
        if not queued:
            return error_response("Campaign dispatch was already triggered.", status_code=status.HTTP_409_CONFLICT)

        return success_response(
            data=PushCampaignSerializer(campaign).data,
            message="Promotional push campaign queued for async dispatch.",
        )


class AdminPushCampaignScheduleView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/<uuid:pk>/schedule/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        if campaign.status not in (CampaignStatus.DRAFT, CampaignStatus.SCHEDULED):
            return error_response("Only DRAFT or SCHEDULED campaigns can be scheduled.", status_code=status.HTTP_400_BAD_REQUEST)

        raw_dt = request.data.get("scheduled_at")
        serializer = PushCampaignSerializer(
            campaign,
            data={"schedule_mode": CampaignScheduleMode.SCHEDULED, "scheduled_at": raw_dt, "timezone_name": "Asia/Kolkata"},
            partial=True,
        )
        if not serializer.is_valid():
            return error_response("Invalid schedule timestamp.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)
        campaign = serializer.save(updated_by=request.user)
        campaign, _ = queue_campaign_for_dispatch(campaign, actor=request.user, force_immediate=False)
        return success_response(
            data=PushCampaignSerializer(campaign).data,
            message="Campaign scheduled in Asia/Kolkata timezone.",
        )


class AdminPushCampaignCancelView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/<uuid:pk>/cancel/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        with transaction.atomic():
            campaign = PushCampaign.objects.select_for_update().filter(pk=pk).first()
            if not campaign:
                return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
            if campaign.status in (CampaignStatus.COMPLETED, CampaignStatus.PARTIALLY_COMPLETED, CampaignStatus.CANCELLED):
                return error_response(
                    f"Campaign with status {campaign.status} cannot be cancelled.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            campaign.status = CampaignStatus.CANCELLED
            campaign.cancelled_at = timezone.now()
            campaign.cancelled_by = request.user
            campaign.save(update_fields=["status", "cancelled_at", "cancelled_by", "updated_at"])

        AuditService.log_event(
            action="PUSH_CAMPAIGN_CANCELLED",
            user=request.user,
            details={"campaign_id": str(campaign.id), "name": campaign.name},
        )
        return success_response(data=PushCampaignSerializer(campaign).data, message="Campaign cancelled.")


class AdminPushCampaignRetryFailedView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/<uuid:pk>/retry-failed/
    Re-queues failed recipients (excluding permanently invalidated tokens).
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)

        failed_recips = list(
            CampaignRecipient.objects.filter(
                campaign=campaign,
                status=RecipientStatus.FAILED,
                device_token__is_active=True,
            ).values_list("id", flat=True)
        )
        if not failed_recips:
            return success_response(data={"requeued_count": 0}, message="No active failed recipients to retry.")

        id_strs = [str(rid) for rid in failed_recips]
        CampaignRecipient.objects.filter(id__in=id_strs).update(
            status=RecipientStatus.QUEUED,
            updated_at=timezone.now(),
        )
        campaign.status = CampaignStatus.PROCESSING
        campaign.save(update_fields=["status", "updated_at"])

        from apps.notifications.tasks import dispatch_campaign_batch_task

        for i in range(0, len(id_strs), 100):
            dispatch_campaign_batch_task.delay(str(campaign.id), id_strs[i : i + 100])

        AuditService.log_event(
            action="PUSH_CAMPAIGN_RETRY_FAILED",
            user=request.user,
            details={"campaign_id": str(campaign.id), "requeued_count": len(id_strs)},
        )
        return success_response(data={"requeued_count": len(id_strs)}, message="Failed recipients re-queued.")


class AdminPushCampaignPollReceiptsView(APIView):
    """
    POST /api/v1/notifications/admin/push-campaigns/<uuid:pk>/poll-receipts/
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, pk):
        campaign = PushCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)
        ticket_ids = list(
            CampaignRecipient.objects.filter(
                campaign=campaign,
                status=RecipientStatus.SENT,
            )
            .exclude(provider_message_id="")
            .values_list("provider_message_id", flat=True)[:300]
        )
        result = reconcile_expo_receipts(ticket_ids=ticket_ids) if ticket_ids else {"checked": 0, "confirmed_delivered": 0, "failed": 0, "invalidated": 0}
        return success_response(data=result, message="Push receipts reconciled.")


class AdminPushCampaignReportView(APIView):
    """
    GET /api/v1/notifications/admin/push-campaigns/<uuid:pk>/report/
    Detailed campaign funnel report, platform breakdown, error codes & recipient list.
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, pk):
        campaign = PushCampaign.objects.select_related("segment", "created_by").filter(pk=pk).first()
        if not campaign:
            return error_response("Push campaign not found.", status_code=status.HTTP_404_NOT_FOUND)

        plat_breakdown = list(
            CampaignRecipient.objects.filter(campaign=campaign)
            .values("platform")
            .annotate(
                total=Count("id"),
                submitted=Count("id", filter=Q(status__in=[RecipientStatus.SENT, RecipientStatus.DELIVERED])),
                confirmed_delivered=Count("id", filter=Q(status=RecipientStatus.DELIVERED)),
                failed=Count("id", filter=Q(status=RecipientStatus.FAILED)),
                opened=Count("id", filter=Q(opened_at__isnull=False)),
                clicked=Count("id", filter=Q(clicked_at__isnull=False)),
            )
        )
        error_breakdown = list(
            CampaignRecipient.objects.filter(campaign=campaign, status=RecipientStatus.FAILED)
            .exclude(error_code="")
            .values("error_code")
            .annotate(count=Count("id"))
            .order_by("-count")[:10]
        )

        recips_qs = CampaignRecipient.objects.select_related("user").filter(campaign=campaign)
        r_status = (request.query_params.get("recipient_status") or "").strip().upper()
        if r_status:
            recips_qs = recips_qs.filter(status=r_status)
        r_plat = (request.query_params.get("platform") or "").strip().lower()
        if r_plat:
            recips_qs = recips_qs.filter(platform=r_plat)

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(recips_qs, request, view=self)
        recipients_data = CampaignRecipientSerializer(page, many=True).data

        return success_response(
            data={
                "campaign": PushCampaignSerializer(campaign).data,
                "platform_breakdown": plat_breakdown,
                "error_breakdown": error_breakdown,
                "recipients": {
                    "count": paginator.page.paginator.count,
                    "results": recipients_data,
                },
            },
            message="Campaign delivery report retrieved.",
        )


class AdminPushDeliveryReportsView(APIView):
    """
    GET /api/v1/notifications/admin/push-campaigns/reports/
    Global delivery attempts & error breakdown filterable by date range / campaign / status / platform.
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        start_dt, end_dt = _parse_date_range(request)
        attempts_qs = PushDeliveryAttempt.objects.select_related("campaign").all()
        if start_dt:
            attempts_qs = attempts_qs.filter(created_at__gte=start_dt)
        if end_dt:
            attempts_qs = attempts_qs.filter(created_at__lte=end_dt)

        campaign_id = (request.query_params.get("campaign_id") or "").strip()
        if campaign_id:
            attempts_qs = attempts_qs.filter(campaign_id=campaign_id)
        att_status = (request.query_params.get("status") or "").strip().upper()
        if att_status:
            attempts_qs = attempts_qs.filter(status=att_status)

        error_summary = list(
            attempts_qs.filter(status__in=["FAILED", "INVALID_TOKEN"])
            .exclude(error_code="")
            .values("error_code", "provider")
            .annotate(count=Count("id"))
            .order_by("-count")[:12]
        )

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(attempts_qs, request, view=self)
        return success_response(
            data={
                "error_summary": error_summary,
                "attempts": {
                    "count": paginator.page.paginator.count,
                    "results": PushDeliveryAttemptSerializer(page, many=True).data,
                },
            },
            message="Push delivery reports retrieved.",
        )


class AdminNotificationGlobalSettingsView(APIView):
    """
    GET / PATCH /api/v1/notifications/admin/push-settings/
    Manages frequency caps, quiet hours, batch config, device health & DB location facets.
    """

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        solo = NotificationGlobalSetting.get_solo()
        device_summary = PushDeviceToken.objects.aggregate(
            active_total=Count("id", filter=Q(is_active=True)),
            android_active=Count("id", filter=Q(is_active=True, platform=PushPlatform.ANDROID)),
            ios_active=Count("id", filter=Q(is_active=True, platform=PushPlatform.IOS)),
            expo_tokens=Count("id", filter=Q(is_active=True, provider="expo")),
            fcm_tokens=Count("id", filter=Q(is_active=True, provider="fcm")),
            apns_tokens=Count("id", filter=Q(is_active=True, provider="apns")),
            invalidated_total=Count("id", filter=Q(is_active=False)),
        )
        recent_devices = list(
            PushDeviceToken.objects.select_related("user")
            .order_by("-last_seen_at")[:25]
            .values(
                "id",
                "user__email",
                "user__full_name",
                "provider",
                "platform",
                "device_name",
                "app_version",
                "is_active",
                "invalidated_reason",
                "last_seen_at",
                "last_receipt_at",
            )
        )
        # Real location facets from Address & Order for custom segment builder dropdowns
        states = sorted(
            {
                s.strip()
                for s in list(Address.objects.filter(is_deleted=False).values_list("state", flat=True))
                + list(Order.objects.values_list("shipping_state", flat=True))
                if s and s.strip()
            }
        )[:100]
        cities = sorted(
            {
                c.strip()
                for c in list(Address.objects.filter(is_deleted=False).values_list("city", flat=True))
                + list(Order.objects.values_list("shipping_city", flat=True))
                if c and c.strip()
            }
        )[:150]

        return success_response(
            data={
                "settings": NotificationGlobalSettingSerializer(solo).data,
                "provider_health": {
                    "expo_access_token_configured": bool(getattr(settings, "EXPO_ACCESS_TOKEN", "")),
                    "fcm_server_key_configured": bool(getattr(settings, "FCM_SERVER_KEY", "")),
                    "celery_eager": bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)),
                    "timezone": getattr(settings, "TIME_ZONE", "Asia/Kolkata"),
                },
                "device_summary": device_summary,
                "recent_devices": recent_devices,
                "location_facets": {
                    "states": states,
                    "cities": cities,
                },
            },
            message="Notification campaign settings retrieved.",
        )

    def patch(self, request):
        solo = NotificationGlobalSetting.get_solo()
        serializer = NotificationGlobalSettingSerializer(solo, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response("Invalid settings payload.", details=serializer.errors, status_code=status.HTTP_400_BAD_REQUEST)
        solo = serializer.save(updated_by=request.user)
        AuditService.log_event(
            action="PUSH_GLOBAL_SETTINGS_UPDATED",
            user=request.user,
            details=serializer.data,
        )
        return success_response(
            data=NotificationGlobalSettingSerializer(solo).data,
            message="Notification settings updated.",
        )
