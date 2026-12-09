"""
FAAZO – Pricing Serializers (Phase 6A)
"""

from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework import serializers
from apps.products.models import Product
from .models import DealerProductPrice, ProductPricing
from .services import is_admin_user, is_approved_dealer_user, resolve_dealer_price

User = get_user_model()


def _apply_dealer_pricing_representation(ret: dict, instance: ProductPricing, request) -> dict:
    """
    Strip dealer_price on unauthenticated/retail/pending-dealer responses.
    Resolve dealer-specific effective_price, dealer_price, discount_percentage,
    and you_save when caller is an approved dealer.
    """
    user = getattr(request, "user", None) if request else None

    if is_admin_user(user):
        return ret

    if is_approved_dealer_user(user):
        resolved_dealer, _ = resolve_dealer_price(instance, user=user, request=request)
        if resolved_dealer is not None:
            formatted = f"{resolved_dealer:.2f}"
            ret["dealer_price"] = formatted
            ret["effective_price"] = formatted
            if instance.mrp and instance.mrp > Decimal("0.00"):
                if resolved_dealer < instance.mrp:
                    ret["discount_percentage"] = round(
                        float((instance.mrp - resolved_dealer) / instance.mrp * 100), 1
                    )
                    if "you_save" in ret:
                        ret["you_save"] = f"{(instance.mrp - resolved_dealer):.2f}"
                else:
                    ret["discount_percentage"] = None
                    if "you_save" in ret:
                        ret["you_save"] = None
        else:
            ret["dealer_price"] = None
        return ret

    # Retail / guest / pending or rejected dealer: NEVER expose dealer pricing
    ret.pop("dealer_price", None)
    return ret


class ProductPricingSerializer(serializers.ModelSerializer):
    """
    Full pricing serializer for admin read/write.
    Computed fields (is_offer_active, effective_price, etc.) are read-only.
    """

    is_offer_active      = serializers.BooleanField(read_only=True)
    effective_price      = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    discount_percentage  = serializers.FloatField(read_only=True, allow_null=True)
    you_save             = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, allow_null=True)

    class Meta:
        model = ProductPricing
        fields = [
            "id",
            "mrp",
            "selling_price",
            "offer_price",
            "dealer_price",
            "gst_percentage",
            "offer_start_date",
            "offer_end_date",
            # Computed
            "is_offer_active",
            "effective_price",
            "discount_percentage",
            "you_save",
            # Timestamps
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_offer_active", "effective_price", "discount_percentage", "you_save", "created_at", "updated_at"]

    # ── Validation ────────────────────────────────────────────────────────────

    def validate(self, data):
        mrp           = data.get("mrp", getattr(self.instance, "mrp", Decimal("0")))
        selling_price = data.get("selling_price", getattr(self.instance, "selling_price", Decimal("0")))
        offer_price   = data.get("offer_price", getattr(self.instance, "offer_price", None))
        dealer_price  = data.get("dealer_price", getattr(self.instance, "dealer_price", None))
        offer_start   = data.get("offer_start_date", getattr(self.instance, "offer_start_date", None))
        offer_end     = data.get("offer_end_date", getattr(self.instance, "offer_end_date", None))

        if mrp < Decimal("0"):
            raise serializers.ValidationError({"mrp": "MRP cannot be negative."})
        if selling_price < Decimal("0"):
            raise serializers.ValidationError({"selling_price": "Selling price cannot be negative."})
        if selling_price > mrp and mrp > Decimal("0"):
            raise serializers.ValidationError({"selling_price": "Selling price cannot exceed MRP."})
        if offer_price is not None:
            if offer_price < Decimal("0"):
                raise serializers.ValidationError({"offer_price": "Offer price cannot be negative."})
            if offer_price > selling_price:
                raise serializers.ValidationError({"offer_price": "Offer price cannot exceed selling price."})
        if dealer_price is not None:
            if dealer_price < Decimal("0"):
                raise serializers.ValidationError({"dealer_price": "Dealer price cannot be negative."})
            if dealer_price > selling_price:
                raise serializers.ValidationError({"dealer_price": "Dealer price cannot exceed selling price."})
        if offer_start and offer_end and offer_start > offer_end:
            raise serializers.ValidationError({"offer_end_date": "Offer end date must be on or after the start date."})
        return data

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        return _apply_dealer_pricing_representation(ret, instance, self.context.get("request"))


class ProductPricingPublicSerializer(serializers.ModelSerializer):
    """
    Customer-safe serializer. Strips dealer_price and gst_percentage.
    Computed fields only — no write.
    """

    is_offer_active     = serializers.BooleanField(read_only=True)
    effective_price     = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    discount_percentage = serializers.FloatField(read_only=True, allow_null=True)
    you_save            = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, allow_null=True)

    class Meta:
        model = ProductPricing
        fields = [
            "mrp",
            "selling_price",
            "offer_price",
            "offer_start_date",
            "offer_end_date",
            "is_offer_active",
            "effective_price",
            "discount_percentage",
            "you_save",
        ]
        read_only_fields = fields


class ProductPricingDealerSerializer(ProductPricingPublicSerializer):
    """
    Extends public serializer with dealer_price for verified dealers.
    """

    class Meta(ProductPricingPublicSerializer.Meta):
        fields = ProductPricingPublicSerializer.Meta.fields + ["dealer_price"]
        read_only_fields = fields


class ProductPricingInlineSerializer(serializers.ModelSerializer):
    """
    Inline pricing serializer embedded in ProductListSerializer.
    Returns complete pricing details required for admin tables and product card rendering.
    """

    is_offer_active     = serializers.BooleanField(read_only=True)
    effective_price     = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    discount_percentage = serializers.FloatField(read_only=True, allow_null=True)

    class Meta:
        model = ProductPricing
        fields = [
            "mrp",
            "selling_price",
            "offer_price",
            "dealer_price",
            "gst_percentage",
            "offer_start_date",
            "offer_end_date",
            "is_offer_active",
            "effective_price",
            "discount_percentage",
        ]
        read_only_fields = fields

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        return _apply_dealer_pricing_representation(ret, instance, self.context.get("request"))


class DealerProductPriceSerializer(serializers.ModelSerializer):
    """
    Admin CRUD serializer for per-dealer × per-product custom pricing.
    """

    dealer_name = serializers.CharField(source="dealer.full_name", read_only=True)
    dealer_email = serializers.EmailField(source="dealer.email", read_only=True)
    dealer_company = serializers.SerializerMethodField()
    dealer_status = serializers.SerializerMethodField()

    product_name = serializers.CharField(source="product.name", read_only=True)
    product_slug = serializers.CharField(source="product.slug", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_mrp = serializers.SerializerMethodField()
    product_selling_price = serializers.SerializerMethodField()
    default_dealer_price = serializers.SerializerMethodField()

    dealer = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())

    class Meta:
        model = DealerProductPrice
        fields = [
            "id",
            "dealer",
            "dealer_name",
            "dealer_email",
            "dealer_company",
            "dealer_status",
            "product",
            "product_name",
            "product_slug",
            "product_sku",
            "product_mrp",
            "product_selling_price",
            "default_dealer_price",
            "dealer_price",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "dealer_name",
            "dealer_email",
            "dealer_company",
            "dealer_status",
            "product_name",
            "product_slug",
            "product_sku",
            "product_mrp",
            "product_selling_price",
            "default_dealer_price",
            "created_at",
            "updated_at",
        ]

    def get_dealer_company(self, obj) -> str:
        app = getattr(obj.dealer, "dealer_application", None)
        return app.company_name if app else ""

    def get_dealer_status(self, obj) -> str | None:
        return getattr(obj.dealer, "dealer_status", None)

    def get_product_mrp(self, obj) -> str | None:
        pricing = getattr(obj.product, "pricing", None)
        return f"{pricing.mrp:.2f}" if pricing else None

    def get_product_selling_price(self, obj) -> str | None:
        pricing = getattr(obj.product, "pricing", None)
        return f"{pricing.selling_price:.2f}" if pricing else None

    def get_default_dealer_price(self, obj) -> str | None:
        pricing = getattr(obj.product, "pricing", None)
        return f"{pricing.dealer_price:.2f}" if pricing and pricing.dealer_price is not None else None

    def validate_dealer(self, value):
        if getattr(value, "role", None) != "dealer":
            raise serializers.ValidationError("Selected account must be a dealer.")
        return value

    def validate_dealer_price(self, value):
        if value is not None and value < Decimal("0.00"):
            raise serializers.ValidationError("Dealer price cannot be negative.")
        return value

    def validate(self, attrs):
        dealer = attrs.get("dealer", getattr(self.instance, "dealer", None))
        product = attrs.get("product", getattr(self.instance, "product", None))
        dealer_price = attrs.get("dealer_price", getattr(self.instance, "dealer_price", None))

        if dealer and product:
            dup_qs = DealerProductPrice.objects.filter(dealer=dealer, product=product)
            if self.instance:
                dup_qs = dup_qs.exclude(pk=self.instance.pk)
            if dup_qs.exists():
                raise serializers.ValidationError({
                    "product": "A dealer-specific price already exists for this dealer and product."
                })

        if product and dealer_price is not None:
            pricing = getattr(product, "pricing", None)
            if pricing and pricing.selling_price > Decimal("0.00") and dealer_price > pricing.selling_price:
                raise serializers.ValidationError({
                    "dealer_price": f"Dealer price cannot exceed product selling price (₹{pricing.selling_price:.2f})."
                })

        return attrs
