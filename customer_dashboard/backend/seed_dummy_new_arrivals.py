import os
import shutil
from decimal import Decimal
from django.core.files import File
from django.contrib.auth import get_user_model
from django.conf import settings
from apps.brands.models import Brand
from apps.categories.models import Category
from apps.products.models import Product, ProductImage, ProductStatus
from apps.pricing.models import ProductPricing
from apps.inventory.models import ProductInventory
from apps.homepage.models import NewArrivalProduct, NewArrivalSetting

User = get_user_model()
user = User.objects.filter(role="admin").first() or User.objects.first()

PUBLIC_IMAGES_DIR = os.path.abspath(
    os.path.join(settings.BASE_DIR, "..", "..", "customer_dashboard_next", "public", "images")
)

# Ensure brands exist
brands_spec = [
    ("Woodpecker", "Guilin Woodpecker Medical Instrument Co., Ltd."),
    ("Waldent", "Waldent Clinical Dental Solutions"),
    ("NSK", "Nakanishi Inc. Dental Handpieces"),
    ("Dentsply Sirona", "Global Dental Consumables & Endodontics"),
    ("GC Dental", "GC Corporation Preventive & Restorative Dentistry"),
    ("Planmeca", "Planmeca Digital Dental Units"),
]
brands_map = {}
for b_name, b_desc in brands_spec:
    b_obj, _ = Brand.objects.get_or_create(
        name=b_name,
        defaults={
            "description": b_desc,
            "warranty_months_default": 12,
            "is_active": True,
        },
    )
    brands_map[b_name] = b_obj

# Ensure categories exist
cats_spec = [
    "Dental Handpieces",
    "Endodontic Equipment",
    "Ultrasonic Scalers",
    "LED Curing Lights",
    "Dental Chairs",
    "Restorative Materials",
]
cats_map = {}
for idx, c_name in enumerate(cats_spec, start=1):
    c_obj, _ = Category.objects.get_or_create(
        name=c_name,
        parent=None,
        defaults={
            "sort_order": idx,
            "description": f"Clinical {c_name} for dental practices.",
            "is_active": True,
        },
    )
    cats_map[c_name] = c_obj

# 10 dummy dental products with real images from public/images
dummy_products = [
    {
        "sku": "DUM-WAL-ENDOPRO-01",
        "name": "Waldent EndoPro Cordless Endomotor",
        "brand": "Waldent",
        "category": "Endodontic Equipment",
        "short_description": "Cordless endodontic motor providing precise root canal preparation with torque auto-reverse.",
        "mrp": Decimal("30000.00"),
        "selling_price": Decimal("12405.00"),


        "image": "classy_implant_motor.jpg",
        "new_arrival": True,
    },
    {
        "sku": "DUM-WDP-APEX-02",
        "name": "Woodpecker Smart-Pex Apex Locator + MiniMotor",
        "brand": "Woodpecker",
        "category": "Endodontic Equipment",
        "short_description": "Smart-Pex apex locator integrated with brushless minimotor for accurate working length control.",
        "mrp": Decimal("78200.00"),
        "selling_price": Decimal("26240.00"),


        "image": "bestseller_locator.png",
        "new_arrival": True,
    },
    {
        "sku": "DUM-NSK-FXPLUS-03",
        "name": "NSK FX Plus ARV Airotor Handpiece Standard Head",
        "brand": "NSK",
        "category": "Dental Handpieces",
        "short_description": "High-speed air turbine handpiece with anti-retraction valve and ceramic ball bearings.",
        "mrp": Decimal("20000.00"),
        "selling_price": Decimal("11995.00"),


        "image": "nsk_timax_z95l.png",
        "new_arrival": True,
    },
    {
        "sku": "DUM-WDP-LEDH-04",
        "name": "Woodpecker iLED Plus Cordless Curing Light",
        "brand": "Woodpecker",
        "category": "LED Curing Lights",
        "short_description": "1-second cure broadband LED light curing unit up to 2500 mW/cm2 clinical output.",
        "mrp": Decimal("14500.00"),
        "selling_price": Decimal("7890.00"),


        "image": "woodpecker_curing_studio.png",
        "new_arrival": True,
    },
    {
        "sku": "DUM-WDP-UDSP-05",
        "name": "Woodpecker UDS-P LED Ultrasonic Piezo Scaler",
        "brand": "Woodpecker",
        "category": "Ultrasonic Scalers",
        "short_description": "Detachable autoclavable piezo handpiece with scaling, perio, and endo clinical modes.",
        "mrp": Decimal("18500.00"),
        "selling_price": Decimal("9450.00"),


        "image": "woodpecker_scaler_studio.png",
        "new_arrival": True,
    },
    {
        "sku": "DUM-NSK-PROPHY-06",
        "name": "NSK Prophy-Mate Neo Air Polishing System",
        "brand": "NSK",
        "category": "Ultrasonic Scalers",
        "short_description": "Lightweight ergonomic air polishing handpiece for rapid biofilm and stain removal.",
        "mrp": Decimal("32000.00"),
        "selling_price": Decimal("21900.00"),


        "image": "nsk_prophy_studio.png",
        "new_arrival": True,
    },
    {
        "sku": "DUM-GC-MOUSSE-07",
        "name": "GC Tooth Mousse Topical Remineralizing Cream",
        "brand": "GC Dental",
        "category": "Restorative Materials",
        "short_description": "Sugar-free Recaldent CPP-ACP topical dental creme for enamel remineralization.",
        "mrp": Decimal("1650.00"),
        "selling_price": Decimal("1195.00"),


        "image": "bestseller_materials.png",
        "new_arrival": False,
    },
    {
        "sku": "DUM-PLM-CHAIR-08",
        "name": "Planmeca Compact i Classic Dental Chair Unit",
        "brand": "Planmeca",
        "category": "Dental Chairs",
        "short_description": "Ergonomic side-lifting dental treatment unit with LED operating light and balanced arms.",
        "mrp": Decimal("425000.00"),
        "selling_price": Decimal("349000.00"),


        "image": "planmeca_chair_portrait.png",
        "new_arrival": False,
    },
    {
        "sku": "DUM-DEN-TURB-09",
        "name": "Dentsply Sirona Midwest Stylus Plus Handpiece",
        "brand": "Dentsply Sirona",
        "category": "Dental Handpieces",
        "short_description": "Precision high-speed turbine offering balanced acoustic control and dynamic speed.",
        "mrp": Decimal("28900.00"),
        "selling_price": Decimal("19499.00"),


        "image": "bestseller_handpiece.png",
        "new_arrival": False,
    },
    {
        "sku": "DUM-WAL-CURE-10",
        "name": "Waldent Orthodontic High-Power Curing Unit",
        "brand": "Waldent",
        "category": "LED Curing Lights",
        "short_description": "Dual wavelength cordless composite curing unit engineered for clinical restorations.",
        "mrp": Decimal("9500.00"),
        "selling_price": Decimal("4990.00"),


        "image": "bestseller_curing.png",
        "new_arrival": False,
    },
]

created_products = []
selected_for_new_arrivals = []

for item in dummy_products:
    prod, created = Product.objects.update_or_create(
        sku=item["sku"],
        defaults={
            "name": item["name"],
            "brand": brands_map[item["brand"]],
            "category": cats_map[item["category"]],
            "short_description": item["short_description"],
            "long_description": item["short_description"],
            "status": ProductStatus.ACTIVE,
            "is_deleted": False,


            "created_by": user,
            "updated_by": user,
        },
    )

    # Set pricing
    pricing, _ = ProductPricing.objects.get_or_create(product=prod)
    pricing.mrp = item["mrp"]
    pricing.selling_price = item["selling_price"]
    pricing.offer_price = None
    pricing.save()

    # Set inventory
    inv, _ = ProductInventory.objects.get_or_create(product=prod)
    inv.current_stock = 25
    inv.save()

    # Attach image if none exists yet
    if not prod.images.exists():
        src_img_path = os.path.join(PUBLIC_IMAGES_DIR, item["image"])
        if os.path.exists(src_img_path):
            with open(src_img_path, "rb") as f:
                p_img = ProductImage(
                    product=prod,
                    alt_text=item["name"],
                    sort_order=1,
                    is_primary=True,
                )
                p_img.image.save(item["image"], File(f), save=True)
        else:
            print(f"WARNING: Image not found: {src_img_path}")

    created_products.append(prod)
    if item["new_arrival"]:
        selected_for_new_arrivals.append(prod)

# Reset New Arrivals to exactly the 6 selected dummy products
NewArrivalProduct.objects.all().delete()
for idx, p in enumerate(selected_for_new_arrivals[:6], start=1):
    NewArrivalProduct.objects.create(
        product=p,
        sort_order=idx,
        is_active=True,
    )

# Ensure NewArrivalSetting is active
setting = NewArrivalSetting.get_settings()
setting.is_active = True
if not setting.bg_color or setting.bg_color == "#F4FBF9":
    setting.bg_color = "#FEF9E7"
setting.save()

print(f"Total active products: {Product.objects.filter(status='active', is_deleted=False).count()}")
print(f"Total New Arrivals selected: {NewArrivalProduct.objects.count()}")
for na in NewArrivalProduct.objects.order_by("sort_order"):
    img_url = na.product.primary_image.image.url if na.product.primary_image else "NO IMAGE"
    print(f"  {na.sort_order}. {na.product.name} | SKU={na.product.sku} | Img={img_url}")
