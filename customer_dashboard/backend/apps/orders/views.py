import csv
import uuid
from decimal import Decimal
from django.db import transaction
from django.db.models import Exists, OuterRef, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from apps.common.responses import success_response, error_response
from apps.common.permissions import IsAdmin
from apps.inventory.models import ProductInventory
from apps.notifications.models import NotificationType, DeliveryChannel
from apps.notifications.services.notification_service import NotificationService
from .models import Order, OrderItem, OrderStatus, OrderStatusHistory
from .serializers import OrderSerializer


def _parse_pagination(request, default_page_size: int = 10, max_page_size: int = 100):
    try:
        page = max(1, int(request.query_params.get("page", 1)))
    except (ValueError, TypeError):
        page = 1
    try:
        page_size = int(request.query_params.get("page_size", default_page_size))
        page_size = max(1, min(page_size, max_page_size))
    except (ValueError, TypeError):
        page_size = default_page_size
    return page, page_size


def _get_order_by_pk_or_number(pk_str, user=None, is_admin=False):
    """
    Helper to look up Order by either UUID primary key, order_number, or invoice_number.
    """
    pk_str = str(pk_str).strip()
    try:
        uuid.UUID(pk_str)
        query = Q(pk=pk_str)
    except (ValueError, TypeError, AttributeError):
        query = Q(order_number__iexact=pk_str) | Q(invoice_number__iexact=pk_str)

    qs = Order.objects.prefetch_related(
        'items__product__images',
        'shipping_address',
        'status_history__changed_by'
    )
    if not is_admin and user and user.is_authenticated:
        qs = qs.filter(user=user)

    return qs.filter(query).first()

class OrderListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        orders = Order.objects.filter(user=user).prefetch_related(
            'items__product__images', 
            'shipping_address',
            'status_history__changed_by',
            'shipments',
        )

        # Filters (keep pre-pickup SHIPPED orders aligned with "processing")
        actually_shipped_states = [
            "picked_up",
            "reached_hub",
            "in_transit",
            "out_for_delivery",
            "delivered",
        ]
        status_filter = request.query_params.get('status')
        if status_filter and status_filter != 'all':
            from apps.shipping.models import Shipment
            active_shipments = Shipment.objects.filter(order=OuterRef("pk")).exclude(shipment_status="cancelled")
            shipped_shipments = active_shipments.filter(shipment_status__in=actually_shipped_states)

            if status_filter == 'processing':
                orders = orders.filter(
                    Q(status='processing') |
                    (Q(status='shipped') & Exists(active_shipments) & ~Exists(shipped_shipments))
                )
            elif status_filter == 'shipped':
                orders = orders.filter(status='shipped').exclude(
                    Exists(active_shipments) & ~Exists(shipped_shipments)
                )
            else:
                orders = orders.filter(status=status_filter)

        search_query = request.query_params.get('search')
        if search_query:
            orders = orders.filter(
                Q(order_number__icontains=search_query) |
                Q(items__product__name__icontains=search_query)
            ).distinct()

        # Simple manual pagination
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 10))
        total = orders.count()
        
        start = (page - 1) * page_size
        end = start + page_size
        orders_page = orders[start:end]

        serializer = OrderSerializer(orders_page, many=True)
        
        pagination_data = {
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": (total + page_size - 1) // page_size
        }
        
        return success_response(
            data=serializer.data,
            message="Orders retrieved successfully.",
            status_code=status.HTTP_200_OK,
            meta={"pagination": pagination_data}
        )


class OrderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        is_admin = getattr(request.user, 'role', '') == 'admin' or getattr(request.user, 'is_staff', False)
        order = _get_order_by_pk_or_number(pk, user=request.user, is_admin=is_admin)
        if not order:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)

        serializer = OrderSerializer(order)
        return success_response(data=serializer.data)


class OrderCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        cancellation_reason = request.data.get("reason", "").strip()
        if not cancellation_reason:
            return error_response("Cancellation reason is required.", status_code=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                is_admin = getattr(request.user, 'role', '') == 'admin' or getattr(request.user, 'is_staff', False)
                order = _get_order_by_pk_or_number(pk, user=request.user, is_admin=is_admin)
                if not order:
                    return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)

                # Check if order can be cancelled (before shipment)
                if order.status in [OrderStatus.SHIPPED, OrderStatus.DELIVERED]:
                    return error_response(
                        f"Cannot cancel order because it has already been {order.status}.",
                        status_code=status.HTTP_400_BAD_REQUEST
                    )
                
                if order.status == OrderStatus.CANCELLED:
                    return error_response("Order is already cancelled.", status_code=status.HTTP_400_BAD_REQUEST)

                old_status = order.status

                # Update order fields
                order.status = OrderStatus.CANCELLED
                order.cancellation_reason = cancellation_reason
                order.cancelled_at = timezone.now()
                order.cancelled_by = request.user
                order.save()

                # Record status history audit log
                OrderStatusHistory.objects.create(
                    order=order,
                    status=OrderStatus.CANCELLED,
                    changed_by=request.user,
                    notes=f"Cancelled by customer. Reason: {cancellation_reason}"
                )

                # Release inventory reservations
                if old_status in [OrderStatus.PROCESSING, OrderStatus.PACKED, OrderStatus.PENDING_PAYMENT]:
                    from apps.inventory.services import release_items_stock
                    release_items_stock(order.items.all())

                from apps.notifications.models import NotificationType
                from apps.notifications.services.order_events import dispatch_order_lifecycle_notification
                dispatch_order_lifecycle_notification(
                    order,
                    NotificationType.ORDER_CANCELLED,
                    idempotency_key=f"order_cancelled_{order.id}",
                    extra_context={"reason": cancellation_reason},
                )

                serializer = OrderSerializer(order)
                return success_response(
                    data=serializer.data,
                    message="Order cancelled successfully, inventory reservation released."
                )

        except Order.DoesNotExist:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)


# ── ADMIN OPERATIONS ──

class AdminOrderListView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        orders = Order.objects.prefetch_related(
            'items__product__images', 
            'shipping_address',
            'status_history__changed_by',
            'user'
        )

        # Filters
        status_filter = request.query_params.get('status')
        if status_filter and status_filter != 'all':
            orders = orders.filter(status=status_filter)

        search_query = request.query_params.get('search')
        if search_query:
            orders = orders.filter(
                Q(order_number__icontains=search_query) |
                Q(user__full_name__icontains=search_query) |
                Q(user__email__icontains=search_query) |
                Q(items__product__name__icontains=search_query)
            ).distinct()

        # Date range
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        if start_date:
            orders = orders.filter(created_at__date__gte=start_date)
        if end_date:
            orders = orders.filter(created_at__date__lte=end_date)

        # Stats summary calculations
        stats = {
            "total_orders": orders.count(),
            "pending_payment": orders.filter(status=OrderStatus.PENDING_PAYMENT).count(),
            "processing": orders.filter(status=OrderStatus.PROCESSING).count(),
            "packed": orders.filter(status=OrderStatus.PACKED).count(),
            "shipped": orders.filter(status=OrderStatus.SHIPPED).count(),
            "delivered": orders.filter(status=OrderStatus.DELIVERED).count(),
            "cancelled": orders.filter(status=OrderStatus.CANCELLED).count(),
            "total_sales": float(
                orders.filter(
                    status__in=[
                        OrderStatus.PROCESSING,
                        OrderStatus.PACKED,
                        OrderStatus.SHIPPED,
                        OrderStatus.DELIVERED,
                    ]
                ).aggregate(total=Sum('total_amount'))['total'] or 0.0
            )
        }

        # Pagination
        page, page_size = _parse_pagination(request, default_page_size=10, max_page_size=100)
        total = orders.count()

        start = (page - 1) * page_size
        end = start + page_size
        orders_page = orders[start:end]

        serializer = OrderSerializer(orders_page, many=True)

        pagination_data = {
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": (total + page_size - 1) // page_size
        }

        return success_response(
            data=serializer.data,
            message="Admin orders list retrieved.",
            meta={"stats": stats, "pagination": pagination_data}
        )


class AdminOrderDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, pk):
        order = _get_order_by_pk_or_number(pk, user=request.user, is_admin=True)
        if not order:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)

        serializer = OrderSerializer(order)
        return success_response(data=serializer.data)

    def patch(self, request, pk):
        """Update Order Status with forward-only rule checks & inventory sync."""
        new_status = request.data.get("status")
        notes = request.data.get("notes", "").strip()
        tracking_number = request.data.get("tracking_number")
        shipping_carrier = request.data.get("shipping_carrier")
        estimated_delivery_date = request.data.get("estimated_delivery_date")

        if not new_status:
            return error_response("status is a required field.", status_code=status.HTTP_400_BAD_REQUEST)

        if new_status not in OrderStatus.values:
            return error_response(f"Invalid status: {new_status}.", status_code=status.HTTP_400_BAD_REQUEST)

        target = _get_order_by_pk_or_number(pk, user=request.user, is_admin=True)
        if not target:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)

        try:
            with transaction.atomic():
                order = Order.objects.select_for_update().get(pk=target.pk)
                old_status = order.status

                if old_status == new_status:
                    # Update tracking or estimated date details without status changes
                    if tracking_number is not None:
                        order.tracking_number = tracking_number
                    if shipping_carrier is not None:
                        order.shipping_carrier = shipping_carrier
                    if estimated_delivery_date is not None:
                        order.estimated_delivery_date = estimated_delivery_date
                    order.save()
                    return success_response(data=OrderSerializer(order).data, message="Order details updated.")

                # Forward-only status validation
                status_hierarchy = {
                    OrderStatus.PENDING_PAYMENT: 0,
                    OrderStatus.PROCESSING: 1,
                    OrderStatus.PACKED: 2,
                    OrderStatus.SHIPPED: 3,
                    OrderStatus.DELIVERED: 4,
                    OrderStatus.CANCELLED: 5,
                }

                # Disallow reversing status flow (except cancellation to/from terminal states)
                if old_status == OrderStatus.CANCELLED or old_status == OrderStatus.DELIVERED:
                    return error_response(
                        f"Cannot modify order status in final state: '{old_status}'.",
                        status_code=status.HTTP_400_BAD_REQUEST
                    )

                if new_status != OrderStatus.CANCELLED:
                    if status_hierarchy[new_status] <= status_hierarchy[old_status]:
                        return error_response(
                            f"Forward-only transition rule failure: Cannot change status from {old_status} to {new_status}.",
                            status_code=status.HTTP_400_BAD_REQUEST
                        )

                # Set timing fields
                if new_status == OrderStatus.PACKED:
                    order.packed_at = timezone.now()
                elif new_status == OrderStatus.SHIPPED:
                    order.shipped_at = timezone.now()
                    if tracking_number:
                        order.tracking_number = tracking_number
                    if shipping_carrier:
                        order.shipping_carrier = shipping_carrier
                elif new_status == OrderStatus.DELIVERED:
                    order.delivered_at = timezone.now()
                elif new_status == OrderStatus.CANCELLED:
                    order.cancelled_at = timezone.now()
                    order.cancelled_by = request.user
                    order.cancellation_reason = notes or "Cancelled by admin"

                order.status = new_status
                order.save()

                if new_status == OrderStatus.DELIVERED:
                    from apps.warranty.services import create_warranty_registrations
                    create_warranty_registrations(order)

                # Audit History Log
                OrderStatusHistory.objects.create(
                    order=order,
                    status=new_status,
                    changed_by=request.user,
                    notes=notes or f"Status changed from {old_status} to {new_status}."
                )

                # Inventory & Notification Synchronization on Transitions
                from apps.notifications.services.order_events import dispatch_order_lifecycle_notification
                ord_num = order.order_number or str(order.id)[:8]

                if new_status == OrderStatus.PACKED:
                    dispatch_order_lifecycle_notification(
                        order,
                        NotificationType.ORDER_PACKED,
                        idempotency_key=f"order_packed_{order.id}",
                    )
                elif new_status == OrderStatus.SHIPPED and old_status in [OrderStatus.PROCESSING, OrderStatus.PACKED]:
                    for item in order.items.all():
                        inventory = getattr(item.product, "inventory", None)
                        if inventory:
                            inventory.current_stock = max(0, inventory.current_stock - item.quantity)
                            inventory.reserved_stock = max(0, inventory.reserved_stock - item.quantity)
                            inventory.save()

                    dispatch_order_lifecycle_notification(
                        order,
                        NotificationType.ORDER_SHIPPED,
                        idempotency_key=f"order_shipped_{order.id}",
                        title="Order Shipped",
                        message=f"Your order #{ord_num} has been shipped.",
                    )
                elif new_status == OrderStatus.DELIVERED:
                    dispatch_order_lifecycle_notification(
                        order,
                        NotificationType.ORDER_DELIVERED,
                        idempotency_key=f"order_delivered_{order.id}",
                    )
                elif new_status == OrderStatus.CANCELLED:
                    if old_status in [OrderStatus.PROCESSING, OrderStatus.PACKED, OrderStatus.PENDING_PAYMENT]:
                        for item in order.items.all():
                            inventory = getattr(item.product, "inventory", None)
                            if inventory:
                                inventory.reserved_stock = max(0, inventory.reserved_stock - item.quantity)
                                inventory.save()
                    dispatch_order_lifecycle_notification(
                        order,
                        NotificationType.ORDER_CANCELLED,
                        idempotency_key=f"order_cancelled_{order.id}",
                        extra_context={"reason": order.cancellation_reason or "Cancelled by admin"},
                    )

                return success_response(
                    data=OrderSerializer(order).data,
                    message=f"Order status updated from {old_status} to {new_status}."
                )

        except Order.DoesNotExist:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)


class AdminOrderExportView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        orders = Order.objects.select_related('user', 'shipping_address').prefetch_related('items__product').all()

        # Simple CSV format response
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="faazo_orders_export_{timezone.now().strftime("%Y%m%d_%H%M%S")}.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'Order ID', 'Order Number', 'Invoice Number', 'Date', 'Customer Name', 
            'Customer Email', 'Status', 'Payment Method', 'Selling Subtotal', 
            'GST Amount', 'Shipping Fee', 'Total Amount', 'Items Count'
        ])

        for order in orders:
            writer.writerow([
                str(order.id),
                order.order_number or "",
                order.invoice_number or "",
                order.created_at.strftime('%Y-%m-%d %H:%M:%S'),
                order.user.full_name,
                order.user.email,
                order.status,
                order.payment_method,
                order.selling_subtotal,
                order.gst_amount,
                order.shipping_fee,
                order.total_amount,
                order.items.count()
            ])

        return response


class OrderInvoiceView(APIView):
    """
    GET /api/v1/orders/<pk>/invoice/

    Download official computer-generated GST Tax Invoice PDF for an order.
    Customers can download their own order invoices; Admin users can download any invoice.
    Accepts Order UUID, order_number, or invoice_number.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        from .invoice import generate_gst_invoice_pdf

        is_admin = getattr(request.user, 'role', '') == 'admin' or getattr(request.user, 'is_staff', False)
        order = _get_order_by_pk_or_number(pk, user=request.user, is_admin=is_admin)

        if not order:
            return error_response("Order not found.", status_code=status.HTTP_404_NOT_FOUND)

        pdf_bytes = generate_gst_invoice_pdf(order)
        inv_num = order.invoice_number or f"INV-{order.order_number}"
        filename = f"FAAZO-Invoice-{inv_num}.pdf"

        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response
