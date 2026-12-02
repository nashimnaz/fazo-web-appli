'use client';

import { useEffect, useState } from 'react';
import { ShowcaseProductCarousel } from '@/components/store/ShowcaseProductCarousel';

export interface HomepageSpecialOffer {
  id: string;
  product_slug: string;
  product_name: string;
  heading: string;
  description: string;
  image: string;
  badge: string;
  original_price: number;
  discounted_price: number;
  average_rating: string | null;
  total_reviews: number | null;
  pricing: { discount_percentage: number | null };
  end_date: string | null;
}

export default function HomepageSpecialOffers({ offers }: { offers: HomepageSpecialOffer[] }) {
  const [expiryCheck, setExpiryCheck] = useState<number | null>(null);

  useEffect(() => {
    const expirations = offers.flatMap((offer) => offer.end_date ? [Date.parse(offer.end_date)] : []);
    let timer: ReturnType<typeof setTimeout>;
    const checkExpiry = () => {
      const now = Date.now();
      setExpiryCheck(now);
      const next = Math.min(...expirations.filter((end) => end > now));
      if (Number.isFinite(next)) timer = setTimeout(checkExpiry, Math.min(next - now, 2_147_483_647));
    };
    checkExpiry();
    return () => clearTimeout(timer);
  }, [offers]);

  const products = offers.filter((offer) => (
    expiryCheck === null || !offer.end_date || Date.parse(offer.end_date) > expiryCheck
  )).map((offer) => ({
    id: offer.id,
    product_slug: offer.product_slug,
    product_name: offer.product_name || offer.heading,
    product_image: offer.image,
    short_description: offer.description,
    custom_badge: offer.badge,
    average_rating: offer.average_rating ?? undefined,
    total_reviews: offer.total_reviews ?? 0,
    detailHref: `/products/${offer.product_slug}`,
    actionLabel: 'View Offer',
    pricing: {
      mrp: offer.original_price,
      selling_price: offer.discounted_price,
      effective_price: offer.discounted_price,
      discount_percentage: offer.pricing.discount_percentage,
    },
  }));

  return (
    <ShowcaseProductCarousel
      sectionTitle="Special Offers"
      sectionSubtitle="Explore exclusive deals on your dental essentials."
      bgColor="#F6FCF7"
      viewAllUrl="/offers"
      viewAllLabel="View All Offers"
      products={products}
    />
  );
}
