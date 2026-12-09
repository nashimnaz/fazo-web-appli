from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import DealerProductPriceViewSet, ProductPricingView

router = DefaultRouter()
router.register(r"pricing/dealer-prices", DealerProductPriceViewSet, basename="dealer-product-prices")

urlpatterns = [
    path("", include(router.urls)),
    # Nested under products: /api/v1/products/{slug}/pricing/
    path("products/<slug:slug>/pricing/", ProductPricingView.as_view(), name="product-pricing"),
]
