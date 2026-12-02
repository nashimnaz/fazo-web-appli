'use client';

import { ShowcaseProductCarousel } from '@/components/store/ShowcaseProductCarousel';
import type { ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';
import { useStore } from '@/contexts/StoreContext';
import { useGuestGuard } from '@/hooks/useGuestGuard';
import { getAbsoluteImageUrl } from '@/lib/api';

export interface HomepageCombo {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string | null;
  original_price: string;
  combo_price: string;
  effective_price: string;
  discount_percentage: number | null;
}

export interface HomepageComboSection {
  enabled: boolean;
  combos: HomepageCombo[];
}

function toShowcaseProduct(combo: HomepageCombo): ShowcaseProductItem {
  return {
    id: combo.id,
    product_slug: combo.slug,
    product_name: combo.title,
    product_image: combo.image,
    short_description: combo.description,
    detailHref: `/combo-deals/${combo.slug}`,
    actionLabel: 'View Combo',
    disableImageZoom: true,
    hideRating: true,
    pricing: {
      mrp: Number(combo.original_price),
      selling_price: Number(combo.effective_price),
      effective_price: Number(combo.effective_price),
      discount_percentage: combo.discount_percentage,
    },
  };
}

export function ComboDealsCarousel({ combos, preview = false, wishlistFor }: {
  combos: HomepageCombo[];
  preview?: boolean;
  wishlistFor?: (product: ShowcaseProductItem) => { selected: boolean; toggle: () => void };
}) {
  return (
    <ShowcaseProductCarousel
      sectionTitle="Combo Deals"
      sectionSubtitle="Get more value with specially curated dental product combos."
      bgColor="#F6FCF7"
      viewAllUrl={preview ? '' : '/combo-deals'}
      viewAllLabel="View All Combos"
      disableNavigation={preview}
      products={combos.map(toShowcaseProduct)}
      emptyMessage="No combo deals are available right now."
      wishlistFor={wishlistFor}
    />
  );
}

export default function HomepageComboDeals({ combos }: { combos: HomepageCombo[] }) {
  const { wishlistItems, setWishlistItems, openLoginModal, showToast } = useStore();
  const { guardAction } = useGuestGuard(openLoginModal, showToast);

  return (
    <ComboDealsCarousel combos={combos} wishlistFor={(product) => {
      const selected = wishlistItems.some((item) => item.id === product.id);
      return {
        selected,
        toggle: () => {
          const item = {
            id: product.id,
            name: product.product_name,
            slug: product.product_slug,
            category: 'Combo Deal',
            isCombo: true,
            qty: 1,
            image: getAbsoluteImageUrl(product.product_image),
            price: product.pricing!.effective_price,
            originalPrice: product.pricing!.mrp,
          };
          if (!guardAction({ type: 'wishlist-toggle', payload: { item } })) return;
          setWishlistItems((items) => selected ? items.filter((existing) => existing.id !== item.id) : [...items, item]);
          showToast(selected ? 'Removed from Wishlist' : 'Added to Wishlist');
        },
      };
    }} />
  );
}
