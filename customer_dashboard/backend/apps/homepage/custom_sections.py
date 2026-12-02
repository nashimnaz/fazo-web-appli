from django.db import transaction
from django.db.models import Count, F, Window
from django.db.models.functions import RowNumber
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.common.permissions import IsAdmin
from apps.common.responses import success_response
from apps.common.viewsets import BaseModelViewSet
from apps.products.models import Product

from .models import CustomProductSection, CustomProductSectionProduct
from .serializers import serialize_trending_entry
from .trending_service import eligible_products_queryset


HOME_CARD_LIMIT = 5


def published_sections():
    return CustomProductSection.objects.filter(is_enabled=True, status=CustomProductSection.Status.PUBLISHED)


def eligible_selections():
    return CustomProductSectionProduct.objects.filter(
        product_id__in=eligible_products_queryset().filter(pricing__isnull=False).order_by().values("pk"),
    )


def product_cards(selections, request):
    products = eligible_products_queryset().filter(pricing__isnull=False).in_bulk({
        row.product_id for row in selections
    })
    cards = {}
    for pk, product in products.items():
        card = serialize_trending_entry({"product": product}, request)
        for field in ("mrp", "selling_price", "effective_price"):
            card["pricing"][field] = float(card["pricing"][field])
        cards[pk] = card
    return cards


def cards_for(selections, request):
    cards = product_cards(selections, request)
    return [
        {**cards[row.product_id], "sort_order": row.display_order}
        for row in selections if row.product_id in cards
    ]


class PublicSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomProductSection
        fields = ("id", "title", "subtitle", "slug", "background_color", "placement")


class CustomSectionAdminSerializer(serializers.ModelSerializer):
    selected_count = serializers.IntegerField(read_only=True)
    product_ids = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False)
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=180)

    class Meta:
        model = CustomProductSection
        fields = (*PublicSettingsSerializer.Meta.fields, "status", "is_enabled", "display_order",
                  "updated_at", "selected_count", "product_ids")

    def validate_product_ids(self, ids):
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Select each product once.")
        if Product.objects.filter(pk__in=ids).count() != len(ids):
            raise serializers.ValidationError("One or more selected products no longer exist.")
        return ids

    def validate(self, attrs):
        slug = attrs.get("slug", getattr(self.instance, "slug", "")) or slugify(attrs.get("title", ""))[:180].rstrip("-")
        if not slug:
            raise serializers.ValidationError({"slug": "Enter a slug using letters or numbers."})
        matches = CustomProductSection.objects.filter(slug=slug)
        if self.instance:
            matches = matches.exclude(pk=self.instance.pk)
        if matches.exists():
            raise serializers.ValidationError({"slug": "This collection URL is already in use."})
        attrs["slug"] = slug
        return attrs

    @staticmethod
    def save_selection(section, ids):
        if ids is None:
            return
        section.selections.all().delete()
        CustomProductSectionProduct.objects.bulk_create([
            CustomProductSectionProduct(section=section, product_id=pk, display_order=index)
            for index, pk in enumerate(ids)
        ], batch_size=400)

    @transaction.atomic
    def create(self, attrs):
        ids = attrs.pop("product_ids", None)
        section = super().create(attrs)
        self.save_selection(section, ids)
        return section

    @transaction.atomic
    def update(self, instance, attrs):
        ids = attrs.pop("product_ids", None)
        instance = CustomProductSection.objects.select_for_update().get(pk=instance.pk)
        section = super().update(instance, attrs)
        self.save_selection(section, ids)
        return section


class CustomSectionAdminViewSet(BaseModelViewSet):
    permission_classes = [IsAuthenticated, IsAdmin]
    serializer_class = CustomSectionAdminSerializer
    queryset = CustomProductSection.objects.annotate(selected_count=Count("selections"))
    ordering = ("display_order", "created_at", "pk")

    @action(detail=False, methods=["post"])
    def preview(self, request):
        ids = serializers.ListField(child=serializers.UUIDField()).run_validation(request.data.get("product_ids"))
        eligible = set(eligible_products_queryset().filter(
            pricing__isnull=False, pk__in=ids,
        ).values_list("pk", flat=True))
        ordered_ids = [pk for pk in dict.fromkeys(ids) if pk in eligible][:HOME_CARD_LIMIT]
        rows = [CustomProductSectionProduct(product_id=pk, display_order=index) for index, pk in enumerate(ordered_ids)]
        return success_response(data=cards_for(rows, request))

    def retrieve(self, request, *args, **kwargs):
        section = self.get_object()
        rows = list(section.selections.select_related("product").order_by("display_order", "pk"))
        eligible = set(eligible_selections().filter(section=section).values_list("product_id", flat=True))
        return success_response(data={
            **self.get_serializer(section).data,
            "products": [
                {"id": str(row.product_id), "name": row.product.name, "sku": row.product.sku,
                 "eligible": row.product_id in eligible}
                for row in rows
            ],
            "preview": cards_for([row for row in rows if row.product_id in eligible][:HOME_CARD_LIMIT], request),
        })


class CustomSectionsHomepage(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        sections = list(published_sections())
        rows = list(eligible_selections().filter(section__in=sections).annotate(
            row_number=Window(
                expression=RowNumber(), partition_by=[F("section_id")],
                order_by=[F("display_order").asc(), F("pk").asc()],
            ),
        ).filter(row_number__lte=HOME_CARD_LIMIT).order_by("section_id", "display_order", "pk"))
        cards_by_section = {}
        cards_by_product = product_cards(rows, request)
        for row in rows:
            card = cards_by_product.get(row.product_id)
            if card:
                cards_by_section.setdefault(row.section_id, []).append({**card, "sort_order": row.display_order})
        return success_response(data=[
            {"settings": PublicSettingsSerializer(section).data, "products": cards_by_section[section.pk]}
            for section in sections if section.pk in cards_by_section
        ])


class CustomSectionCollection(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        section = get_object_or_404(published_sections(), slug=slug)
        rows = list(eligible_selections().filter(section=section))
        return success_response(data={
            "settings": PublicSettingsSerializer(section).data,
            "products": cards_for(rows, request),
        })
