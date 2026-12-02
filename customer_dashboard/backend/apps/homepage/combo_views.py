from django.db.models import Exists, OuterRef, Prefetch, Q
from rest_framework import serializers
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.combos.models import ComboDeal, ComboDealProduct, ComboDealStatus
from apps.combos.serializers import ComboDealReadSerializer
from apps.common.permissions import IsAdmin
from apps.common.responses import success_response
from apps.products.models import ProductStatus

from .models import HomepageComboSettings


MAX_DISPLAY = 24
MAX_SELECTION = 100


def eligible_combos():
    items = ComboDealProduct.objects.filter(combo_deal=OuterRef("pk"))
    unavailable_items = items.exclude(product__status=ProductStatus.ACTIVE, product__is_deleted=False)
    return ComboDeal.objects.filter(
        Exists(items),
        ~Exists(unavailable_items),
        status=ComboDealStatus.ACTIVE,
        inventory__gt=0,
        combo_price__gt=0,
    )


def with_card_data(queryset):
    return queryset.prefetch_related(
        "images",
        Prefetch("combo_products", queryset=ComboDealProduct.objects.select_related("product")),
    )


class HomepageComboCardSerializer(ComboDealReadSerializer):
    description = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = ComboDeal
        fields = (
            "id", "slug", "title", "description", "image", "original_price",
            "combo_price", "effective_price", "discount_percentage",
        )

    def get_description(self, combo):
        return combo.short_description or ", ".join(
            item.product.name for item in combo.combo_products.all()
        )

    def get_image(self, combo):
        gallery = next(iter(combo.images.all()), None)
        return self.get_thumbnail(combo) or (
            self.context["request"].build_absolute_uri(gallery.image.url)
            if gallery and gallery.image else self.get_banner(combo)
        )


class HomepageComboSettingsSerializer(serializers.Serializer):
    enabled = serializers.BooleanField()
    limit = serializers.IntegerField(min_value=1, max_value=MAX_DISPLAY)
    combo_ids = serializers.ListField(
        child=serializers.UUIDField(), allow_null=True, max_length=MAX_SELECTION,
    )

    def validate_combo_ids(self, ids):
        if ids is None:
            return None
        if len(set(ids)) != len(ids):
            raise serializers.ValidationError("Select each combo once.")
        if eligible_combos().filter(pk__in=ids).count() != len(ids):
            raise serializers.ValidationError("Remove combos that are no longer eligible for the homepage.")
        return [str(pk) for pk in ids]


def get_settings():
    return HomepageComboSettings.objects.filter(pk=1).first() or HomepageComboSettings()


def selected_combos(ids, limit):
    queryset = with_card_data(eligible_combos())
    if ids is None:
        return queryset.filter(is_featured=True)[:limit]
    matches = {str(combo.pk): combo for combo in queryset.filter(pk__in=ids)}
    return [matches[pk] for pk in ids if pk in matches][:limit]


def serialize_combos(combos, request):
    return HomepageComboCardSerializer(combos, many=True, context={"request": request}).data


class HomepageComboView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        settings = get_settings()
        combos = selected_combos(settings.combo_ids, settings.limit) if settings.enabled else []
        return success_response(data={"enabled": settings.enabled, "combos": serialize_combos(combos, request)})


class HomepageComboAdminView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        if "search" in request.query_params:
            query = request.query_params["search"].strip()
            matches = eligible_combos().filter(Q(title__icontains=query) | Q(slug__icontains=query))
            return success_response(data=serialize_combos(with_card_data(matches)[:25], request))
        settings = get_settings()
        selected = serialize_combos(selected_combos(settings.combo_ids, MAX_SELECTION if settings.combo_ids is not None else MAX_DISPLAY), request)
        featured = selected if settings.combo_ids is None else serialize_combos(selected_combos(None, MAX_DISPLAY), request)
        return success_response(data={
            "settings": HomepageComboSettingsSerializer(settings).data,
            "selected": selected,
            "featured": featured,
        })

    def put(self, request):
        serializer = HomepageComboSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        settings, _ = HomepageComboSettings.objects.update_or_create(pk=1, defaults=serializer.validated_data)
        return success_response(data=HomepageComboSettingsSerializer(settings).data)
