'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Autoplay } from 'swiper/modules';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { api, getAbsoluteImageUrl } from '../../lib/api';

import 'swiper/css';

interface ProductItem {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  rating?: number;
  reviews?: number;
  image: string;
}

interface MockCartItem {
  id: string;
  name: string;
  category: string;
  price: number;
  qty: number;
  image: string;
  originalPrice?: number;
  rating?: number;
}

interface BestSellersProps {
  onProductClick?: (productId: string) => void;
  onOpenLoginModal?: () => void;
  setCartItems: React.Dispatch<React.SetStateAction<MockCartItem[]>>;
  wishlistItems: MockCartItem[];
  setWishlistItems: React.Dispatch<React.SetStateAction<MockCartItem[]>>;
  showToast?: (msg: string) => void;
  initialProducts?: ProductItem[];
}



// ─── Static fallback products used when backend returns none ──────────────
const STATIC_BEST_SELLERS: ProductItem[] = [
  {
    id: 'nsk-ti-max-z900l',
    title: 'NSK Ti-Max Z900L',
    subtitle: 'High-Speed Turbine Handpiece',
    price: 24999,
    image: '/images/nsk_handpiece_portrait.png',
  },
  {
    id: 'woodpecker-uds-e',
    title: 'Woodpecker UDS-E LED',
    subtitle: 'Ultrasonic Scaler with LED',
    price: 12499,
    image: '/images/bestseller_scaler.png',
  },
  {
    id: 'dentsply-x-smart',
    title: 'Dentsply X-Smart Plus',
    subtitle: 'Endodontic Motor System',
    price: 38500,
    image: '/images/bestseller_scaler.png',
  },
];

const BestSellers: React.FC<BestSellersProps> = ({ 
  onProductClick,
  initialProducts
}) => {
  const [products, setProducts] = useState<ProductItem[]>(initialProducts || []);

  useEffect(() => {
    if (initialProducts && initialProducts.length > 0) return;
    const mapBestSeller = (b: any): ProductItem => {
      const price = b.pricing ? parseFloat(b.pricing.effective_price || b.pricing.selling_price || '0') : 0;
      const rawRating = b.average_rating ?? b.avg_rating ?? b.rating;
      const rating = rawRating !== undefined && rawRating !== null ? parseFloat(String(rawRating)) : 0;
      const rawReviews = b.total_reviews ?? b.reviews_count ?? b.review_count ?? b.reviews;
      const reviews = rawReviews !== undefined && rawReviews !== null ? parseInt(String(rawReviews), 10) : 0;
      return {
        id:       b.product_slug ?? b.product,
        title:    b.display_heading || b.product_name,
        subtitle: b.display_short_description || '',
        price:    price,
        rating:   rating,
        reviews:  reviews,
        image:    getAbsoluteImageUrl(b.display_image_url) || '/images/nsk_handpiece_portrait.png',
      };
    };

    const mapProductToBestSeller = (p: any): ProductItem => {
      const price = p.pricing ? parseFloat(p.pricing.effective_price || p.pricing.selling_price || '0') : 0;
      const rawRating = p.average_rating ?? p.avg_rating ?? p.rating;
      const rating = rawRating !== undefined && rawRating !== null ? parseFloat(String(rawRating)) : 0;
      const rawReviews = p.total_reviews ?? p.reviews_count ?? p.review_count ?? p.reviews;
      const reviews = rawReviews !== undefined && rawReviews !== null ? parseInt(String(rawReviews), 10) : 0;
      return {
        id:       p.slug,
        title:    p.name,
        subtitle: p.short_description || '',
        price:    price,
        rating:   rating,
        reviews:  reviews,
        image:    getAbsoluteImageUrl(p.primary_image) || '/images/nsk_handpiece_portrait.png',
      };
    };

    api.get('homepage/best-sellers/')
      .then(res => {
        const data = res.data?.data ?? res.data?.results ?? res.data ?? [];
        if (Array.isArray(data) && data.length > 0) {
          setProducts(data.map(mapBestSeller));
        } else {
          // Fallback to active catalog products
          api.get('products/?page_size=10')
            .then(pRes => {
              const pData = pRes.data?.data ?? pRes.data?.results ?? pRes.data ?? [];
              if (Array.isArray(pData) && pData.length > 0) {
                setProducts(pData.map(mapProductToBestSeller));
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [initialProducts]);

  const displayProducts = products.length > 0 ? products : STATIC_BEST_SELLERS;

  return (
    <>
      {/* Desktop view */}
      <section 
        className="hidden md:block w-full py-12 lg:py-16 select-none overflow-hidden relative" 
        id="products" 
        style={{ 
          perspective: '1400px',
          backgroundColor: '#F8FAFC',
          backgroundImage: `
            linear-gradient(to bottom, #F8FAFC 0%, #F8FAFC 8%, rgba(248, 250, 252, 0.12) 25%, rgba(248, 250, 252, 0.12) 75%, #F8FAFC 92%, #F8FAFC 100%),
            linear-gradient(rgba(0, 77, 84, 0.15) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 77, 84, 0.15) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 32px 32px, 32px 32px',
        }}
      >

        {/* Ambient Gradient Glow Orbs for Glassmorphic Refraction */}
        <div className="absolute top-1/4 left-1/6 w-[400px] h-[400px] rounded-full bg-gradient-to-tr from-[#006670]/20 via-teal-300/15 to-emerald-200/10 blur-[100px] pointer-events-none z-0 animate-pulse" />
        <div className="absolute bottom-1/4 right-1/6 w-[380px] h-[380px] rounded-full bg-gradient-to-br from-teal-400/15 via-[#004d54]/10 to-emerald-300/10 blur-[100px] pointer-events-none z-0" />

        <div className="max-w-[1240px] mx-auto px-4 md:px-8 text-center relative z-10">

          {/* 3D Glassmorphic Main Card Container (Static) */}
          <div className="w-full bg-white/50 backdrop-blur-2xl border border-white/90 rounded-[28px] md:rounded-[36px] shadow-[0_20px_50px_-12px_rgba(0,102,112,0.14),0_10px_25px_-8px_rgba(0,0,0,0.05),inset_0_2px_4px_rgba(255,255,255,0.95)] ring-1 ring-black/5 py-7 px-5 sm:py-8 sm:px-7 lg:py-9 lg:px-9 relative overflow-hidden group/box">
            {/* Top 3D Light Source Highlight Line */}
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none z-20" />
            <div className="absolute -top-24 -left-24 w-60 h-60 bg-white/60 rounded-full blur-2xl pointer-events-none z-0" />
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-white/60 via-white/10 to-transparent rounded-full blur-xl pointer-events-none z-0" />

            {/* Header Section */}
            <div className="mb-7 md:mb-8 relative z-10" style={{ transform: 'translateZ(20px)' }}>
              <span className="inline-block text-[10px] font-extrabold tracking-[0.22em] text-[#006670] uppercase mb-2 font-sans bg-[#006670]/10 px-3.5 py-1 rounded-full border border-[#006670]/15 shadow-2xs">
                BEST SELLERS
              </span>
              <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold text-slate-800 tracking-tight leading-tight mb-2 font-display">
                Crafted for Precision. Preferred by Experts.
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-lg mx-auto">
                Discover our most trusted products, selected by dental professionals
              </p>
            </div>

            {/* CSS Overrides for 3D Bestseller Swiper scale and depth */}
            <style>{`
              .bestseller-swiper {
                overflow: visible !important;
                perspective: 1200px;
                transform-style: preserve-3d;
              }
              .bestseller-swiper .swiper-slide {
                transform: scale(0.92) translateZ(-15px);
                transition: transform 0.5s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.5s ease;
                opacity: 0.6;
                transform-style: preserve-3d;
              }
              .bestseller-swiper .swiper-slide-active {
                transform: scale(1.04) translateZ(25px);
                opacity: 1;
                z-index: 20;
                transform-style: preserve-3d;
              }
              .bestseller-swiper .swiper-slide-active .glass-3d-card {
                box-shadow: 0 16px 36px -10px rgba(0, 95, 99, 0.2), 0 8px 20px -6px rgba(0, 0, 0, 0.06), inset 0 2px 4px rgba(255, 255, 255, 0.95);
                border-color: rgba(255, 255, 255, 0.95);
              }
              .bestseller-swiper .swiper-slide-active .slide-details {
                opacity: 1;
                transform: translateY(0);
              }
              .bestseller-swiper .slide-details {
                transition: opacity 0.4s ease, transform 0.4s ease;
              }
            `}</style>

            {/* Carousel Wrapper */}
            <div className="relative w-full px-6 md:px-8" style={{ transform: 'translateZ(25px)' }}>
              <Swiper
                modules={[Navigation, Autoplay]}
                navigation={{
                  prevEl: '.bestseller-prev',
                  nextEl: '.bestseller-next',
                }}
                autoplay={{
                  delay: 3500,
                  disableOnInteraction: false,
                }}
                loop={displayProducts.length >= 6}
                centeredSlides={true}
                slidesPerView={1.2}
                spaceBetween={16}
                breakpoints={{
                  640: {
                    slidesPerView: 2.2,
                    spaceBetween: 20,
                  },
                  1024: {
                    slidesPerView: 4,
                    spaceBetween: 22,
                  }
                }}
                className="bestseller-swiper pb-4"
              >
                {displayProducts.map((prod, idx) => (
                  <SwiperSlide key={`${prod.id}-${idx}`}>
                    <div className="flex flex-col items-center cursor-pointer group max-w-[245px] mx-auto w-full" onClick={() => onProductClick?.(prod.id)}>

                      {/* Glass 3D Image Panel */}
                      <div className="glass-3d-card w-full aspect-square bg-gradient-to-b from-white/95 to-slate-50/80 backdrop-blur-md rounded-2xl overflow-hidden border border-white/90 shadow-[0_4px_16px_rgba(0,0,0,0.04),inset_0_2px_4px_rgba(255,255,255,0.9)] transition-all duration-500 group-hover:scale-[1.02] flex items-center justify-center relative p-3">
                        <Image
                          src={prod.image || '/images/nsk_handpiece_portrait.png'}
                          alt={prod.title}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 33vw, 25vw"
                          className="object-contain p-2 transform transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                      </div>

                      {/* Centered Details */}
                      <div className="text-center mt-3 slide-details w-full px-1">
                        <h3 className="text-[13.5px] sm:text-[14.5px] font-medium text-slate-800 tracking-tight leading-snug">
                          <span className="block font-bold line-clamp-1 min-h-[20px]">{prod.title}</span>
                          <span className="block text-slate-500 mt-0.5 text-xs line-clamp-1 min-h-[16px]">{prod.subtitle}</span>
                        </h3>

                        {/* Price */}
                        <p className="text-[15px] font-extrabold text-[#0F2D30] mt-1 font-display">
                          ₹ {prod.price.toLocaleString('en-IN')}
                        </p>

                        {/* Ratings */}
                        {prod.reviews && prod.reviews > 0 && prod.rating && prod.rating > 0 ? (
                          <div className="flex items-center justify-center gap-1.5 mt-1">
                            <div className="flex items-center text-amber-400">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3 h-3 ${i < Math.round(prod.rating!)
                                      ? 'fill-amber-400 stroke-amber-400'
                                      : 'stroke-slate-300 fill-none'
                                    }`}
                                />
                              ))}
                            </div>
                            <span className="text-[11px] font-bold text-slate-700">
                              {prod.rating.toFixed(1)}
                              <span className="text-slate-400 font-medium ml-0.5">({prod.reviews})</span>
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-1 mt-1">
                            <div className="flex items-center text-slate-300">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className="w-3 h-3 stroke-slate-300 fill-none"
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-medium text-slate-400">
                              No reviews yet
                            </span>
                          </div>
                        )}
                      </div>

                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>

              {/* 3D Elevated Navigation Controls */}
              <button
                className="bestseller-prev absolute -left-2 top-[38%] -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-gradient-to-br from-[#13373B] to-[#0A2022] text-white flex items-center justify-center hover:from-[#006670] hover:to-[#004d54] transition-all shadow-[0_6px_16px_rgba(0,60,65,0.3),inset_0_1px_2px_rgba(255,255,255,0.3)] border border-white/20 active:scale-95 cursor-pointer transform hover:scale-105"
                aria-label="Previous bestseller"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
              </button>

              <button
                className="bestseller-next absolute -right-2 top-[38%] -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-gradient-to-br from-[#13373B] to-[#0A2022] text-white flex items-center justify-center hover:from-[#006670] hover:to-[#004d54] transition-all shadow-[0_6px_16px_rgba(0,60,65,0.3),inset_0_1px_2px_rgba(255,255,255,0.3)] border border-white/20 active:scale-95 cursor-pointer transform hover:scale-105"
                aria-label="Next bestseller"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

          </div>

        </div>
      </section>

      {/* Mobile view */}
      <section 
        className="block md:hidden w-full py-8 select-none overflow-hidden relative" 
        id="products-mobile"
        style={{
          backgroundColor: '#F8FAFC',
          backgroundImage: `
            linear-gradient(to bottom, #F8FAFC 0%, #F8FAFC 8%, rgba(248, 250, 252, 0.12) 25%, rgba(248, 250, 252, 0.12) 75%, #F8FAFC 92%, #F8FAFC 100%),
            linear-gradient(rgba(0, 77, 84, 0.15) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 77, 84, 0.15) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 24px 24px, 24px 24px',
        }}
      >

        {/* Ambient Gradient Glow Orb */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[260px] h-[260px] rounded-full bg-gradient-to-tr from-[#006670]/15 via-teal-300/15 to-emerald-200/10 blur-[80px] pointer-events-none z-0" />

        <div className="w-full px-4 text-center relative z-10">

          {/* Glass Container Card */}
          <div className="w-full bg-white/50 backdrop-blur-xl border border-white/80 rounded-2xl p-4 shadow-[0_8px_24px_rgba(0,102,112,0.05),0_1px_2px_rgba(255,255,255,0.8)] relative overflow-hidden">

            {/* Header Section */}
            <div className="mb-5 text-left relative z-10">
              <span className="inline-block text-[9px] font-extrabold tracking-[0.22em] text-[#006670] uppercase mb-1.5 font-sans bg-[#006670]/10 px-2.5 py-0.5 rounded-full border border-[#006670]/15">
                BEST SELLERS
              </span>
              <h2 className="text-[22px] font-bold text-slate-800 tracking-tight leading-tight mb-1 font-display">
                Crafted for Precision.<br />Preferred by Experts.
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                Discover our most trusted products.
              </p>
            </div>

            {/* Carousel Wrapper */}
            <div className="relative w-full px-0">
              <Swiper
                modules={[Autoplay]}
                autoplay={{
                  delay: 3500,
                  disableOnInteraction: false,
                }}
                loop={displayProducts.length >= 4}
                centeredSlides={true}
                slidesPerView={1.5}
                spaceBetween={12}
                allowTouchMove={true}
                grabCursor={true}
                className="bestseller-swiper pb-4"
              >
                {displayProducts.map((prod, idx) => (
                  <SwiperSlide key={`mob-${prod.id}-${idx}`}>
                    <div className="flex flex-col items-center cursor-pointer group text-center max-w-[190px] mx-auto" onClick={() => onProductClick?.(prod.id)}>
                      {/* Glass Image Panel */}
                      <div className="w-full aspect-square max-h-[170px] bg-white/85 backdrop-blur-md rounded-xl overflow-hidden border border-white/90 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all duration-500 group-hover:shadow-[0_8px_20px_rgba(0,95,99,0.08)] flex items-center justify-center relative p-2">
                        <Image
                          src={prod.image || '/images/nsk_handpiece_portrait.png'}
                          alt={prod.title}
                          fill
                          sizes="(max-width: 768px) 50vw, 33vw"
                          className="object-contain p-2 transform transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>

                      {/* Centered Details */}
                      <div className="text-center mt-2.5 slide-details w-full px-1">
                        <h3 className="text-[13px] font-medium text-slate-800 tracking-tight leading-snug">
                          <span className="block font-bold line-clamp-1 min-h-[18px]">{prod.title}</span>
                          <span className="block text-slate-500 mt-0.5 text-[11px] line-clamp-1 min-h-[15px]">{prod.subtitle}</span>
                        </h3>

                        {/* Price */}
                        <p className="text-[14px] font-extrabold text-[#0F2D30] mt-1 font-display">
                          ₹ {prod.price.toLocaleString('en-IN')}
                        </p>

                        {/* Ratings */}
                        {prod.reviews && prod.reviews > 0 && prod.rating && prod.rating > 0 ? (
                          <div className="flex items-center justify-center gap-1 mt-1">
                            <div className="flex items-center text-amber-400">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-2.5 h-2.5 ${i < Math.round(prod.rating!)
                                      ? 'fill-amber-400 stroke-amber-400'
                                      : 'stroke-slate-300 fill-none'
                                    }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-bold text-slate-700">
                              {prod.rating.toFixed(1)}
                              <span className="text-slate-400 font-medium ml-0.5">({prod.reviews})</span>
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-1 mt-1">
                            <div className="flex items-center text-slate-300">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className="w-2.5 h-2.5 stroke-slate-300 fill-none"
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-medium text-slate-400">
                              No reviews yet
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default BestSellers;
