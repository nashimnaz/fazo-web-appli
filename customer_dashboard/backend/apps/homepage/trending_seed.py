"""
Shared idempotent seeder for Trending Products (catalogue expansion, 5 curated
trending items, light-yellow #FEF9E7 styling, and replacing homepage NSK slot).
Uses `get_model(app_label, model_name)` so both Django migrations and management
commands execute through a single source of truth.
"""

from decimal import Decimal
from pathlib import Path
from django.core.files import File
from django.db.models import Q
from django.utils.text import slugify


TRENDING_CATALOG_PRODUCTS = [
    {
        "sku": "TRD-3M-FILTEK-01",
        "name": "3M Filtek Z350 XT Universal Composite Kit",
        "brand": "3M Oral Care",
        "brand_desc": "3M Health Care Dental Restorative Solutions",
        "category": "Restorative Materials",
        "mrp": Decimal("18500.00"),
        "selling_price": Decimal("13850.00"),


        "stock": 30,
        "image": "bestseller_materials.png",
        "short_description": "Nanofiller universal composite resin kit offering lifelike esthetics and superior polish retention.",
        "trending": True,
    },
    {
        "sku": "TRD-IVO-BLUEPHASE-02",
        "name": "Ivoclar Bluephase N G4 LED Curing Unit",
        "brand": "Ivoclar",
        "brand_desc": "Ivoclar Vivadent Clinical Dental Systems",
        "category": "LED Curing Lights",
        "mrp": Decimal("62000.00"),
        "selling_price": Decimal("48900.00"),


        "stock": 18,
        "image": "bestseller_curing.png",
        "short_description": "Intelligent polywave LED polymerization light with active cure-distance feedback assistant.",
        "trending": True,
    },
    {
        "sku": "TRD-DEN-PROTAPER-03",
        "name": "Dentsply Sirona X-Smart IQ Cordless Motor",
        "brand": "Dentsply Sirona",
        "brand_desc": "Global Dental Consumables & Endodontics",
        "category": "Endodontic Equipment",
        "mrp": Decimal("94000.00"),
        "selling_price": Decimal("74500.00"),


        "stock": 14,
        "image": "category_equipment.png",
        "short_description": "Continuous and reciprocating cordless endodontic handpiece with real-time torque monitoring.",
        "trending": True,
    },
    {
        "sku": "TRD-VATECH-RVG-04",
        "name": "Vatech EzSensor HD Digital Intraoral RVG",
        "brand": "Vatech",
        "brand_desc": "Vatech Dental Digital Radiography & Imaging",
        "category": "Imaging & Diagnostics",
        "mrp": Decimal("145000.00"),
        "selling_price": Decimal("108900.00"),


        "stock": 12,
        "image": "category_imaging.png",
        "short_description": "Ultra-thin CMOS intraoral X-ray sensor with high-definition diagnostics and rounded patient edges.",
        "trending": True,
    },
    {
        "sku": "TRD-MANI-SURG-05",
        "name": "Mani Micro-Precision Surgical Instrument Cassette",
        "brand": "Mani",
        "brand_desc": "Mani Inc. Precision Dental Instruments",
        "category": "Dental Instruments",
        "mrp": Decimal("16200.00"),
        "selling_price": Decimal("11490.00"),


        "stock": 28,
        "image": "category_instruments.png",
        "short_description": "12-piece surgical stainless extraction and periodontal micro-instrument kit in autoclavable tray.",
        "trending": True,
    },
    {
        "sku": "TRD-PLM-SCALR-06",
        "name": "Planmeca ProX Intraoral X-Ray Wall System",
        "brand": "Planmeca",
        "brand_desc": "Planmeca Digital Dental Units",
        "category": "Imaging & Diagnostics",
        "mrp": Decimal("280000.00"),
        "selling_price": Decimal("229000.00"),


        "stock": 6,
        "image": "featured_digital_equipment.jpg",
        "short_description": "High-frequency dental X-ray unit optimized for both digital RVG sensors and phosphor plates.",
        "trending": False,
    },
    {
        "sku": "TRD-GC-FUJI-07",
        "name": "GC Fuji IX GP Extra Restorative Pack",
        "brand": "GC Dental",
        "brand_desc": "GC Corporation Preventive & Restorative Dentistry",
        "category": "Restorative Materials",
        "mrp": Decimal("5200.00"),
        "selling_price": Decimal("3890.00"),


        "stock": 45,
        "image": "category_materials.png",
        "short_description": "Fast-setting high-strength glass ionomer restorative cement with sustained fluoride release.",
        "trending": False,
    },
    {
        "sku": "TRD-WDP-PT5-08",
        "name": "Woodpecker PT5 Periodontal Piezo Scaler",
        "brand": "Woodpecker",
        "brand_desc": "Guilin Woodpecker Medical Instrument Co., Ltd.",
        "category": "Ultrasonic Scalers",
        "mrp": Decimal("36000.00"),
        "selling_price": Decimal("27900.00"),


        "stock": 20,
        "image": "bestseller_scaler.png",
        "short_description": "Dual water-supply ultrasonic therapy system with heated water irrigation for comfort scaling.",
        "trending": False,
    },
]


def seed_trending_catalog_and_selection(get_model) -> tuple[int, int]:
    """
    Create/update 8 catalog products, select 5 for Trending Products with
    light-yellow background (#FEF9E7), and hide homepage NSK promotional banners.
    Returns (catalog_products_count, trending_selected_count).
    """
    Product = get_model("products", "Product")
    ProductImage = get_model("products", "ProductImage")
    ProductPricing = get_model("pricing", "ProductPricing")
    ProductInventory = get_model("inventory", "ProductInventory")
    Brand = get_model("brands", "Brand")
    Category = get_model("categories", "Category")
    User = get_model("users", "User")

    TrendingProductSetting = get_model("homepage", "TrendingProductSetting")
    TrendingCuratedProduct = get_model("homepage", "TrendingCuratedProduct")
    BrandDeal = get_model("homepage", "BrandDeal")
    FeaturedCollection = get_model("homepage", "FeaturedCollection")

    repo_root = Path(__file__).resolve().parents[4]
    public_images_dir = repo_root / "customer_dashboard_next" / "public" / "images"

    admin_user = User.objects.filter(role="admin").first() or User.objects.first()

    selected_trending = []
    for idx, item in enumerate(TRENDING_CATALOG_PRODUCTS, start=1):
        brand_slug = slugify(item["brand"])
        brand_obj = Brand.objects.filter(Q(name__iexact=item["brand"]) | Q(slug=brand_slug)).first()
        if not brand_obj:
            brand_obj = Brand.objects.create(
                name=item["brand"],
                slug=brand_slug,
                description=item["brand_desc"],
                warranty_months_default=12,
                is_active=True,
            )

        cat_slug = slugify(item["category"])
        cat_obj = Category.objects.filter(Q(name__iexact=item["category"]) | Q(slug=cat_slug)).first()
        if not cat_obj:
            cat_obj = Category.objects.create(
                name=item["category"],
                slug=cat_slug,
                sort_order=idx + 10,
                description=f"Clinical {item['category']} for dental practices.",
                is_active=True,
            )

        prod_slug = slugify(item["name"])
        defaults = {
            "name": item["name"],
            "slug": prod_slug,
            "brand": brand_obj,
            "category": cat_obj,
            "short_description": item["short_description"],
            "long_description": item["short_description"],
            "status": "active",
            "is_deleted": False,


        }
        if admin_user:
            defaults["created_by"] = admin_user
            defaults["updated_by"] = admin_user

        prod, _ = Product.objects.update_or_create(sku=item["sku"], defaults=defaults)

        pricing, _ = ProductPricing.objects.get_or_create(
            product=prod,
            defaults={
                "mrp": item["mrp"],
                "selling_price": item["selling_price"],
            },
        )
        pricing.mrp = item["mrp"]
        pricing.selling_price = item["selling_price"]
        pricing.offer_price = None
        pricing.save()

        inv, _ = ProductInventory.objects.get_or_create(
            product=prod,
            defaults={"current_stock": item["stock"]},
        )
        inv.current_stock = item["stock"]
        inv.save()

        if not ProductImage.objects.filter(product=prod).exists():
            img_path = public_images_dir / item["image"]
            if img_path.exists():
                with open(img_path, "rb") as img_file:
                    p_img = ProductImage(
                        product=prod,
                        alt_text=item["name"],
                        sort_order=1,
                        is_primary=True,
                    )
                    p_img.image.save(item["image"], File(img_file), save=True)

        if item["trending"] and len(selected_trending) < 5:
            selected_trending.append(prod)

    # Configure Trending Products section: same light yellow background (#FEF9E7), 5 products, NSK slot
    setting = TrendingProductSetting.objects.first()
    if not setting:
        setting = TrendingProductSetting.objects.create(
            title="Trending Products",
            subtitle="Discover what dental professionals are shopping for.",
            is_active=True,
            display_order=2,
            bg_color="#FEF9E7",
            show_badge=True,
            badge_text="TRENDING",
            max_products=5,
            view_all_url="/trending",
            selection_mode="hybrid",
            max_pinned_products=5,
        )
    else:
        setting.is_active = True
        setting.bg_color = "#FEF9E7"
        setting.display_order = 2
        setting.max_products = 5
        setting.max_pinned_products = 5
        setting.show_badge = True
        setting.badge_text = setting.badge_text or "TRENDING"
        setting.selection_mode = "hybrid"
        setting.save()

    # Replace curated pinned selections cleanly with the 5 chosen Trending products
    TrendingCuratedProduct.objects.filter(rule_type="pinned").delete()
    for order_idx, p in enumerate(selected_trending, start=1):
        TrendingCuratedProduct.objects.update_or_create(
            product=p,
            rule_type="pinned",
            defaults={
                "sort_order": order_idx,
                "is_active": True,
                "custom_badge": "",
            },
        )

    # Replace homepage NSK BrandDeal / FeaturedCollection banner sections cleanly without deleting records
    BrandDeal.objects.filter(
        Q(brand__name__icontains="nsk")
        | Q(brand__slug__icontains="nsk")
        | Q(title__icontains="nsk")
        | Q(name__icontains="nsk")
    ).update(show_on_homepage=False)

    FeaturedCollection.objects.filter(
        Q(title__icontains="nsk")
        | Q(badge_text__icontains="nsk")
        | Q(description__icontains="nsk")
    ).update(is_visible=False)

    return len(TRENDING_CATALOG_PRODUCTS), len(selected_trending)
