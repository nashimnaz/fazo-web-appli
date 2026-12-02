'use client';

import { getAbsoluteImageUrl } from '@/lib/api';
import { useGuestGuard } from '@/hooks/useGuestGuard';
import { useStore } from '@/contexts/StoreContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { ShowcaseProductCarousel } from './ShowcaseProductCarousel';
import type { ShowcaseProductItem } from './ShowcaseProductCard';

export interface CustomSectionSettings {
  id: string;
  title: string;
  subtitle: string;
  slug: string;
  background_color: string;
  placement: 'daily-offers' | 'new-arrivals' | 'showcases' | 'end';
}

export interface CustomSection {
  settings: CustomSectionSettings;
  products: ShowcaseProductItem[];
}

function cardItem(product: ShowcaseProductItem) {
  return {
    id: product.product_id || product.id,
    name: product.product_name,
    slug: product.product_slug,
    category: product.category_name || '',
    category_name: product.category_name || '',
    image: getAbsoluteImageUrl(product.product_image),
    price: Number(product.pricing?.effective_price ?? product.pricing?.selling_price ?? 0),
    originalPrice: Number(product.pricing?.mrp ?? 0),
    qty: 1,
  };
}

export function CustomSectionCarousel({ section, preview = false, actions }: {
  section: CustomSection;
  preview?: boolean;
  actions?: {
    cart: (product: ShowcaseProductItem) => void;
    wishlist: (product: ShowcaseProductItem) => { selected: boolean; toggle: () => void };
  };
}) {
  const { settings, products } = section;
  return (
    <ShowcaseProductCarousel
      sectionTitle={settings.title}
      sectionSubtitle={settings.subtitle}
      viewAllUrl={settings.slug ? `/collections/${settings.slug}` : ''}
      viewAllLabel="View More"
      bgColor={settings.background_color}
      products={products}
      disableNavigation={preview}
      actionFor={actions || preview ? (product) => ({ label: 'Add to Cart', run: () => actions?.cart(product) }) : undefined}
      wishlistFor={actions?.wishlist ?? (preview ? () => ({ selected: false, toggle: () => {} }) : undefined)}
      emptyMessage={preview ? 'Select eligible products to preview the carousel.' : undefined}
    />
  );
}

export function CustomProductSections({ sections, placement }: {
  sections: CustomSection[];
  placement: CustomSectionSettings['placement'];
}) {
  const store = useStore();
  const { guardAction } = useGuestGuard(store.openLoginModal, store.showToast);
  const { isInWishlist, toggleWishlist } = useWishlist();
  return sections.filter(({ settings }) => settings.placement === placement).map((section) => (
    <CustomSectionCarousel key={section.settings.id} section={section} actions={{
      cart: (product) => {
        const item = cardItem(product);
        if (guardAction({ type: 'add-to-cart', payload: { item } })) store.addItemToCart(item);
      },
      wishlist: (product) => {
        const item = cardItem(product);
        return {
          selected: isInWishlist(item.id),
          toggle: () => { void toggleWishlist(item); },
        };
      },
    }} />
  ));
}
