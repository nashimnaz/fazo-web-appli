# FAAZO production storefront reference

Captured 2 December 2026 from [faazo.cloud](https://faazo.cloud/) in signed-out browser sessions. Desktop viewport was 1440 × 1000 CSS px. Mobile viewport was 390 × 844 CSS px. The homepage screenshots are full-page captures. Other screenshots show the viewport or interaction state named below. Carousel frames and catalog counts can change with the live storefront.

## Homepage in display order

The section order matched across the desktop and mobile captures. The hero is a rotating carousel, so its first visible frame can differ.

| Order | Section | Observed design and background |
| --- | --- | --- |
| 1 | Hero | Dental equipment imagery on muted teal artwork. Observed frames include “Precision / Performance / Perfection” and “Advanced dental solutions … for modern practices.” Both include **Explore Products**. |
| 2 | Shop by Category | `#F8FAFC`. Eight image-led categories in order: Dental Handpieces, Imaging & Diagnostics, Dental Instruments, Endodontic Equipment, Dental Chairs, Restorative Materials, LED Curing Lights, Ultrasonic Scalers. Desktop grid and mobile horizontal browsing. |
| 3 | Trust strip | `#F8FAFC` section with genuine products, India delivery, clinic trust and support claims, plus **Explore Now**. Compact horizontal layout on desktop and stacked on mobile. |
| 4 | Best Sellers | Slate `#F8FAFC` base with a layered gradient. “Crafted for Precision. Preferred by Experts.” Product imagery, descriptions, prices and review summaries. Desktop showcase and compact mobile carousel. |
| 5 | New Arrivals | `#FEF9E7`. Seven products observed. **View All** opens [/new-arrivals](https://faazo.cloud/new-arrivals). |
| 6 | Webinar and event banner | White section around the promotional artwork. |
| 7 | Top Brands (Shop by Brand) | White logo rail. **View All** opens [/brands](https://faazo.cloud/brands). Individual wordmarks open brand storefronts. |
| 8 | Trending Products | `#FEF9E7`. Five products observed. **View All** opens [/trending](https://faazo.cloud/trending). |
| 9 | Most Searched Products | `#FEF9E7`. Six products observed. **View All** opens [/most-searched](https://faazo.cloud/most-searched). |
| 10 | Clinical equipment promo banner | White wrapper. Banner links to [/products](https://faazo.cloud/products). |
| 11 | Combo Deals | `#F6FCF7`. Two observed bundles: Endodontic Motor & Apex Locator Combo and Composite & Adhesive Combo. **View All Combos** opens [/combo-deals](https://faazo.cloud/combo-deals). |
| 12 | Special Offers | `#F6FCF7`. Three observed cards: GC Fuji IX GP Extra Restorative Pack, NSK Pana-Max2 and Woodpecker PT5. **View All Offers** opens [/offers](https://faazo.cloud/offers). |
| 13 | Custom Product Section | White. **NSK** heading, **Best Selling Brand** subtitle and **View More** link. See below. |
| 14 | Recommended for You | Transparent section wrapper. Three observed cards and **View All Recommendations** linking to the catalog. |
| 15 | Store benefits | Transparent wrapper. Includes Curated Range, Best Value and Secure Shopping. |
| 16 | Footer | `#0B0B0B`. Shop, company, support, contact and policy links. |

## Header, search and responsive navigation

The fixed desktop header is approximately 124 CSS px high at the capture width. Its white first row contains the FAAZO logo, **Search for...**, **Log In**, **Wishlist**, **Cart** and **Notifications**. Its second row starts with **Categories**, then Special Offers, Bestsellers, New Arrivals, Combo Deals and Brands. Categories opens a searchable category panel. The header also exposes support and company menus. Search results have a dedicated catalog view. A search for “woodpecker” returned five products with filters and sort controls.

At 390 px the header uses a compact FAAZO mark, search and icons above a horizontal shortcut row. A fixed bottom bar provides Home, Categories, Explore, Account and Bag access through the mobile storefront controls shown in the screenshots. Product and brand rails scroll horizontally. Catalog and collection lists use a two-column grid and a **Filters** control. Product detail puts the gallery above purchase information.

## Custom Product Sections

The feature specification calls for admin-defined headings, subtitles and background colours, with admin-selected products in curated order. The homepage displays up to five selected products. **View More** opens a standalone collection page for the section. Collection pages are reached from the section and are absent from the main navigation.

The live example observed on both viewports was **NSK** with **Best Selling Brand**, a white background, and three product cards in this order:

1. NSK Pana-Max2 Standard Head Air Turbine
2. NSK FX Plus ARV Airotor Handpiece Standard Head
3. NSK Prophy-Mate Neo Air Polishing System

**View More** linked to [/collections/nsk](https://faazo.cloud/collections/nsk). The collection displayed the heading and subtitle, three products, filters and **Curated Order (Default)** sorting. [/brands/nsk](https://faazo.cloud/brands/nsk) is the separate brand storefront linked from Top Brands. The public deployment verified the three-product example and the route. Admin controls, the five-product limit at full capacity, and other configured background colours could not be exercised through the public storefront.

## Product cards and review behavior

Dimensions are measured card bounds in CSS pixels for the sampled layout. Carousel measurements apply to an individual slide.

| Card | Desktop | Mobile |
| --- | ---: | ---: |
| New Arrivals, Trending, Most Searched, Special Offers and NSK | 190 × 352 | 194 × 348 |
| Combo Deals | 190 × 309 | 194 × 304 |
| Main catalog grid | 288 × 497 | 177 × 393 |

Homepage product cards combine an image, section badge where applicable, rating and review count, title, description, price, comparison price and discount. Catalog cards add brand and category, stock state, Bag and Buy Now actions.

Only genuine admin-approved customer reviews contribute to the rating and review count. Products with no approved reviews show **0.0** and **0 Reviews**, with no fabricated ratings or dummy reviews. The signed-out production samples showed `0.0 · 0 Reviews` on product cards, `0.0 (0 Reviews)` in the sampled product detail and `REVIEWS (0)` in its tabs. Review approval itself and a product with a nonzero approved rating were outside the observed public sample.

## Listing and product detail

- [/products](https://faazo.cloud/products) showed 25 products, with 20 on its first page. The desktop grid had three columns and sidebar filters for category, brand, price, customer rating and stock. Mobile used two columns and exposed filters from the toolbar. Both showed sort and pagination. [/categories](https://faazo.cloud/categories) resolved to the catalog during capture.
- The [NSK Pana-Max2 detail](https://faazo.cloud/products/nsk-pana-max2-standard-head-air-turbine) showed breadcrumbs, an image gallery, brand, SKU, review summary, current and comparison prices, discount, stock, quantity, Add to Cart and Buy Now, wishlist and share. Below were Description, Features, Specifications, Downloads and Reviews tabs, related equipment and a compact purchase bar.
- [/best-sellers](https://faazo.cloud/best-sellers) showed a curated listing shell with zero results in the captured signed-out session. The homepage Best Sellers showcase separately showed six items.
- The dedicated listings showed seven New Arrivals, seven Trending Products, six Most Searched Products, two Combo Deals and three Special Offers. The homepage Trending rail contained five products. The Brands index showed brand tiles with catalog counts. Special Offers used a featured product banner above its filtered grid. Some listing images appeared as placeholders during capture.

## Cart, checkout and customer account

- [/cart](https://faazo.cloud/cart) showed **Sign in to View Your Cart**, **Sign In to Continue** and **Continue Shopping** on both viewports.
- [/checkout](https://faazo.cloud/checkout) returned a signed-out visitor to the homepage and opened the login modal. Checkout forms, shipping, payment and order confirmation screens require a customer session and were unavailable in this capture.
- The desktop login modal opened from the header. [/profile](https://faazo.cloud/profile) returned the guest to the homepage with the login modal. [/forgot-password](https://faazo.cloud/forgot-password) showed a recovery form. [/account](https://faazo.cloud/account) returned **Page Not Found** when accessed directly.
- [/wishlist](https://faazo.cloud/wishlist) displayed an empty wishlist, [/orders](https://faazo.cloud/orders) displayed **No Orders Found**, and [/notifications](https://faazo.cloud/notifications) displayed **Sign in Required** in the guest browser. Authenticated account details, addresses, saved items, populated carts, orders and notifications were unavailable.

## Screenshot index

### Homepage and promotions

- [`desktop-home.png`](production-storefront-screenshots/desktop-home.png)
- [`mobile-home.png`](production-storefront-screenshots/mobile-home.png)
- [`desktop-home-webinar-banner.png`](production-storefront-screenshots/desktop-home-webinar-banner.png)
- [`desktop-home-equipment-banner.png`](production-storefront-screenshots/desktop-home-equipment-banner.png)
- [`desktop-home-custom-nsk.png`](production-storefront-screenshots/desktop-home-custom-nsk.png)
- [`mobile-home-custom-nsk.png`](production-storefront-screenshots/mobile-home-custom-nsk.png)

### Navigation and search

- [`desktop-categories-navigation.png`](production-storefront-screenshots/desktop-categories-navigation.png)
- [`desktop-search-results.png`](production-storefront-screenshots/desktop-search-results.png)

### Catalog and product

- [`desktop-products.png`](production-storefront-screenshots/desktop-products.png)
- [`mobile-products.png`](production-storefront-screenshots/mobile-products.png)
- [`desktop-product.png`](production-storefront-screenshots/desktop-product.png)
- [`mobile-product.png`](production-storefront-screenshots/mobile-product.png)
- [`desktop-collection-nsk.png`](production-storefront-screenshots/desktop-collection-nsk.png)
- [`mobile-collection-nsk.png`](production-storefront-screenshots/mobile-collection-nsk.png)

### Storefront destinations

- [`desktop-best-sellers.png`](production-storefront-screenshots/desktop-best-sellers.png)
- [`desktop-new-arrivals.png`](production-storefront-screenshots/desktop-new-arrivals.png)
- [`desktop-trending.png`](production-storefront-screenshots/desktop-trending.png)
- [`desktop-most-searched.png`](production-storefront-screenshots/desktop-most-searched.png)
- [`desktop-brands.png`](production-storefront-screenshots/desktop-brands.png)
- [`desktop-combo-deals.png`](production-storefront-screenshots/desktop-combo-deals.png)
- [`desktop-offers.png`](production-storefront-screenshots/desktop-offers.png)

### Cart, checkout and account

- [`desktop-cart.png`](production-storefront-screenshots/desktop-cart.png)
- [`mobile-cart.png`](production-storefront-screenshots/mobile-cart.png)
- [`desktop-checkout.png`](production-storefront-screenshots/desktop-checkout.png)
- [`desktop-login.png`](production-storefront-screenshots/desktop-login.png)
- [`mobile-login.png`](production-storefront-screenshots/mobile-login.png)
- [`desktop-forgot-password.png`](production-storefront-screenshots/desktop-forgot-password.png)
- [`desktop-profile.png`](production-storefront-screenshots/desktop-profile.png)
- [`desktop-account.png`](production-storefront-screenshots/desktop-account.png)
