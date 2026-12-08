"""
FAAZO – Return State Machine Service

Enforces controlled, forward-only status transitions for ReturnRequest.
- Prevents illegal or arbitrary API status modifications.
- Records append-only ReturnEvent audit entries.
- Emits central NotificationService notifications on major transitions.
- Executes within transaction.atomic() with select_for_update() row locking.
"""

import logging
from typing import Optional, Dict, Any, List
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.authentication.services.audit_service import AuditService
from apps.notifications.services.notification_service import NotificationService
from apps.notifications.models import NotificationType
from apps.returns.models import (
    ReturnRequest,
    ReturnStatus,
    ReturnEvent,
    ReturnRequestType,
)

logger = logging.getLogger("faazo.returns")


class ReturnStateMachineService:
    """
    Centralized state transition authority for ReturnRequest.
    """

    ALLOWED_TRANSITIONS: Dict[ReturnStatus, List[ReturnStatus]] = {
        ReturnStatus.REQUESTED: [
            ReturnStatus.UNDER_REVIEW,
            ReturnStatus.APPROVED,
            ReturnStatus.REJECTED,
            ReturnStatus.CANCELLED,
        ],
        ReturnStatus.UNDER_REVIEW: [
            ReturnStatus.APPROVED,
            ReturnStatus.REJECTED,
            ReturnStatus.CANCELLED,
        ],
        ReturnStatus.APPROVED: [
            ReturnStatus.REVERSE_SHIPMENT_CREATED,
            ReturnStatus.PICKUP_PENDING,
            ReturnStatus.PICKUP_SCHEDULED,
            ReturnStatus.ITEM_RECEIVED,
            ReturnStatus.REJECTED,
        ],
        ReturnStatus.REVERSE_SHIPMENT_CREATED: [
            ReturnStatus.PICKUP_SCHEDULED,
            ReturnStatus.PICKUP_ATTEMPTED,
            ReturnStatus.PICKED_UP,
            ReturnStatus.PICKUP_FAILED,
            ReturnStatus.CANCELLED,
        ],
        ReturnStatus.PICKUP_PENDING: [
            ReturnStatus.REVERSE_SHIPMENT_CREATED,
            ReturnStatus.PICKUP_SCHEDULED,
            ReturnStatus.PICKUP_ATTEMPTED,
            ReturnStatus.PICKED_UP,
            ReturnStatus.ITEM_RECEIVED,
        ],
        ReturnStatus.PICKUP_SCHEDULED: [
            ReturnStatus.PICKUP_ATTEMPTED,
            ReturnStatus.PICKED_UP,
            ReturnStatus.RETURN_IN_TRANSIT,
            ReturnStatus.RETURN_DELIVERED,
            ReturnStatus.ITEM_RECEIVED,
            ReturnStatus.PICKUP_FAILED,
            ReturnStatus.CANCELLED,
        ],
        ReturnStatus.PICKUP_ATTEMPTED: [
            ReturnStatus.PICKED_UP,
            ReturnStatus.RETURN_IN_TRANSIT,
            ReturnStatus.PICKUP_SCHEDULED,
            ReturnStatus.PICKUP_FAILED,
            ReturnStatus.VERIFICATION_FAILED,
        ],
        ReturnStatus.PICKED_UP: [
            ReturnStatus.RETURN_IN_TRANSIT,
            ReturnStatus.RETURN_DELIVERED,
            ReturnStatus.ITEM_RECEIVED,
            ReturnStatus.RETURN_LOST,
        ],
        ReturnStatus.RETURN_IN_TRANSIT: [
            ReturnStatus.RETURN_DELIVERED,
            ReturnStatus.ITEM_RECEIVED,
            ReturnStatus.RETURN_LOST,
        ],
        ReturnStatus.RETURN_DELIVERED: [
            ReturnStatus.VERIFICATION_PENDING,
            ReturnStatus.QC_PENDING,
            ReturnStatus.ITEM_RECEIVED,
            ReturnStatus.VERIFICATION_PASSED,
            ReturnStatus.QC_PASSED,
            ReturnStatus.VERIFICATION_FAILED,
            ReturnStatus.QC_FAILED,
        ],
        ReturnStatus.ITEM_RECEIVED: [
            ReturnStatus.QC_PENDING,
            ReturnStatus.VERIFICATION_PENDING,
            ReturnStatus.QC_PASSED,
            ReturnStatus.VERIFICATION_PASSED,
            ReturnStatus.QC_FAILED,
            ReturnStatus.VERIFICATION_FAILED,
        ],
        ReturnStatus.QC_PENDING: [
            ReturnStatus.QC_PASSED,
            ReturnStatus.QC_FAILED,
        ],
        ReturnStatus.VERIFICATION_PENDING: [
            ReturnStatus.VERIFICATION_PASSED,
            ReturnStatus.VERIFICATION_FAILED,
            ReturnStatus.QC_PASSED,
            ReturnStatus.QC_FAILED,
        ],
        ReturnStatus.QC_PASSED: [
            ReturnStatus.REFUND_PENDING,
            ReturnStatus.REPLACEMENT_PENDING,
            ReturnStatus.REPLACEMENT_APPROVED,
        ],
        ReturnStatus.VERIFICATION_PASSED: [
            ReturnStatus.REFUND_PENDING,
            ReturnStatus.REPLACEMENT_PENDING,
            ReturnStatus.REPLACEMENT_APPROVED,
            ReturnStatus.QC_PASSED,
        ],
        ReturnStatus.REFUND_PENDING: [
            ReturnStatus.REFUND_PROCESSING,
            ReturnStatus.REFUNDED,
        ],
        ReturnStatus.REFUND_PROCESSING: [
            ReturnStatus.REFUNDED,
            ReturnStatus.REFUND_PENDING,
        ],
        ReturnStatus.REFUNDED: [
            ReturnStatus.COMPLETED,
        ],
        ReturnStatus.REPLACEMENT_PENDING: [
            ReturnStatus.REPLACEMENT_APPROVED,
            ReturnStatus.REPLACEMENT_PROCESSING,
            ReturnStatus.NEW_SHIPMENT_CREATED,
            ReturnStatus.REPLACEMENT_SHIPPED,
        ],
        ReturnStatus.REPLACEMENT_APPROVED: [
            ReturnStatus.REPLACEMENT_PROCESSING,
            ReturnStatus.NEW_SHIPMENT_CREATED,
            ReturnStatus.NEW_SHIPMENT_IN_TRANSIT,
            ReturnStatus.REPLACEMENT_SHIPPED,
        ],
        ReturnStatus.REPLACEMENT_PROCESSING: [
            ReturnStatus.NEW_SHIPMENT_CREATED,
            ReturnStatus.NEW_SHIPMENT_IN_TRANSIT,
            ReturnStatus.REPLACEMENT_SHIPPED,
        ],
        ReturnStatus.NEW_SHIPMENT_CREATED: [
            ReturnStatus.NEW_SHIPMENT_IN_TRANSIT,
            ReturnStatus.REPLACEMENT_SHIPPED,
            ReturnStatus.DELIVERED,
        ],
        ReturnStatus.NEW_SHIPMENT_IN_TRANSIT: [
            ReturnStatus.DELIVERED,
            ReturnStatus.REPLACEMENT_SHIPPED,
            ReturnStatus.COMPLETED,
        ],
        ReturnStatus.REPLACEMENT_SHIPPED: [
            ReturnStatus.DELIVERED,
            ReturnStatus.COMPLETED,
        ],
        ReturnStatus.DELIVERED: [
            ReturnStatus.COMPLETED,
        ],
        ReturnStatus.QC_FAILED: [],
        ReturnStatus.VERIFICATION_FAILED: [],
        ReturnStatus.PICKUP_FAILED: [
            ReturnStatus.PICKUP_SCHEDULED,
            ReturnStatus.CANCELLED,
        ],
        ReturnStatus.RETURN_LOST: [],
        ReturnStatus.REJECTED: [],
        ReturnStatus.COMPLETED: [],
        ReturnStatus.CANCELLED: [],
    }

    STATUS_NOTIFICATION_MAP = {
        ReturnStatus.REQUESTED: NotificationType.RETURN_REQUESTED,
        ReturnStatus.UNDER_REVIEW: NotificationType.RETURN_REQUESTED,
        ReturnStatus.APPROVED: NotificationType.RETURN_APPROVED,
        ReturnStatus.REJECTED: NotificationType.RETURN_REJECTED,
        ReturnStatus.REVERSE_SHIPMENT_CREATED: NotificationType.ORDER_PACKED,
        ReturnStatus.PICKUP_SCHEDULED: NotificationType.ORDER_SHIPPED,
        ReturnStatus.PICKED_UP: NotificationType.ORDER_SHIPPED,
        ReturnStatus.RETURN_IN_TRANSIT: NotificationType.ORDER_SHIPPED,
        ReturnStatus.RETURN_DELIVERED: NotificationType.ORDER_PACKED,
        ReturnStatus.ITEM_RECEIVED: NotificationType.ORDER_PACKED,
        ReturnStatus.QC_PASSED: NotificationType.ORDER_PACKED,
        ReturnStatus.VERIFICATION_PASSED: NotificationType.ORDER_PACKED,
        ReturnStatus.QC_FAILED: NotificationType.ORDER_CANCELLED,
        ReturnStatus.VERIFICATION_FAILED: NotificationType.ORDER_CANCELLED,
        ReturnStatus.REFUND_PENDING: NotificationType.REFUND_INITIATED,
        ReturnStatus.REFUNDED: NotificationType.REFUND_COMPLETED,
        ReturnStatus.REPLACEMENT_APPROVED: NotificationType.ORDER_PACKED,
        ReturnStatus.NEW_SHIPMENT_CREATED: NotificationType.ORDER_PACKED,
        ReturnStatus.NEW_SHIPMENT_IN_TRANSIT: NotificationType.ORDER_SHIPPED,
        ReturnStatus.REPLACEMENT_SHIPPED: NotificationType.ORDER_SHIPPED,
        ReturnStatus.DELIVERED: NotificationType.ORDER_DELIVERED,
        ReturnStatus.COMPLETED: NotificationType.ORDER_DELIVERED,
    }


    @classmethod
    def transition_to(
        cls,
        return_request_id: str,
        target_status: ReturnStatus,
        actor=None,
        notes: str = "",
        rejection_reason: str = "",
    ) -> ReturnRequest:
        """
        Executes a controlled state transition on a ReturnRequest.
        """
        with transaction.atomic():
            return_req = (
                ReturnRequest.objects.select_for_update()
                .select_related("customer", "order")
                .get(pk=return_request_id)
            )

            current_status = return_req.status

            if current_status == target_status:
                logger.info(f"[ReturnStateMachine] Return {return_request_id} already in status {target_status}. No-op.")
                return return_req

            allowed_next = cls.ALLOWED_TRANSITIONS.get(current_status, [])
            if target_status not in allowed_next:
                raise ValidationError(
                    f"Illegal return transition from '{current_status}' to '{target_status}'. Allowed: {allowed_next}"
                )

            # Update ReturnRequest attributes
            return_req.status = target_status
            if rejection_reason and target_status == ReturnStatus.REJECTED:
                return_req.rejection_reason = rejection_reason
            if notes and not return_req.admin_notes:
                return_req.admin_notes = notes

            return_req.save()

            # Create ReturnEvent audit entry
            ReturnEvent.objects.create(
                return_request=return_req,
                from_status=current_status,
                to_status=target_status,
                actor=actor,
                notes=notes or rejection_reason or f"Transitioned from {current_status} to {target_status}",
            )

            # Record system AuditLog
            AuditService.log_event(
                user=actor,
                action="RETURN_STATUS_TRANSITION",
                status="SUCCESS",
                ip_address=None,
                details={
                    "return_id": str(return_req.id),
                    "order_id": str(return_req.order.id),
                    "from_status": current_status,
                    "to_status": target_status,
                    "notes": notes,
                },
            )

            # Trigger NotificationService after transaction commit with complete context & phone resolution
            notif_type = cls.STATUS_NOTIFICATION_MAP.get(target_status)
            if notif_type:
                try:
                    from apps.notifications.models import DeliveryChannel
                    from apps.notifications.services.order_events import (
                        dispatch_notification_safe,
                        resolve_customer_name,
                        resolve_customer_phone,
                    )

                    c_name = resolve_customer_name(return_req.customer, order=return_req.order)
                    cust_phone = resolve_customer_phone(return_req.customer, order=return_req.order)
                    ord_num = return_req.order.order_number or str(return_req.order.id)[:8]
                    refund_amt = str(getattr(return_req, "total_refund_amount", "") or "")
                    refund_obj = getattr(return_req, "refund", None)
                    if refund_obj and getattr(refund_obj, "amount", None):
                        refund_amt = str(refund_obj.amount)
                    razorpay_rfnd_id = getattr(refund_obj, "razorpay_refund_id", "") if refund_obj else ""

                    dispatch_notification_safe(
                        user_id=str(return_req.customer.id),
                        notification_type=notif_type,
                        idempotency_key=f"return_{return_req.id}_{target_status}",
                        title=f"Return Status Update: {return_req.get_status_display()}",
                        message=f"Your return request for Order #{ord_num} is now: {return_req.get_status_display()}.",
                        action_url="/orders/returns",
                        channels=[
                            DeliveryChannel.IN_APP,
                            DeliveryChannel.PUSH,
                            DeliveryChannel.EMAIL,
                            DeliveryChannel.SMS,
                        ],
                        metadata={
                            "return_id": str(return_req.id),
                            "order_id": str(return_req.order.id),
                            "status": target_status,
                            "order_number": ord_num,
                            "refund_amount": refund_amt,
                        },
                        context={
                            "customer_name": c_name,
                            "first_name": c_name,
                            "order_number": ord_num,
                            "return_window": "7 days",
                            "phone": cust_phone,
                            "refund_amount": refund_amt,
                            "amount": refund_amt,
                            "total_amount": refund_amt,
                            "razorpay_refund_id": razorpay_rfnd_id or "",
                        },
                    )
                except Exception as exc:
                    logger.warning(f"[ReturnStateMachine] Notification dispatch failed: {exc}")

            logger.info(f"[ReturnStateMachine] Successfully transitioned Return {return_request_id} from {current_status} to {target_status}.")
            return return_req
