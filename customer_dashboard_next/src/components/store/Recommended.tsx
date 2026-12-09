'use client';

import { EmptyProductRating } from '@/components/store/EmptyProductRating';
import React, { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination, Navigation, Autoplay } from 'swiper/modules';
import { ArrowRight, Star, ShoppingCart, Heart, ChevronLeft, ChevronRight, Package } from 'lucide-react';
import { useGuestGuard } from '../../hooks/useGuestGuard';
import { useWishlist } from '../../contexts/WishlistContext';
import { api, getAbsoluteImageUrl } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';

import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';

interface RecProduct {
  id: string;
  title: string;
  manufacturer: string;
  category?: string;
  rating?: number;
  reviews?: number;
  price: number;
  originalPrice?: number;
  image: string;
  discount: string;
}

interface MockCartItem {
  id: string;
  name: string;
  category: string;
  price: number;
  qty: number;
  image: string;
  originalPrice?: number;
}

interface RecommendedProps {
  onProductClick: (id: string) => void;
  onOpenLoginModal: () => void;
  setCartItems: React.Dispatch<React.SetStateAction<MockCartItem[]>>;
  wishlistItems?: MockCartItem[];
  setWishlistItems?: React.Dispatch<React.SetStateAction<MockCartItem[]>>;
  showToast?: (message: string) => void;
  initialProducts?: RecProduct[];
}

const Recommended: React.FC<RecommendedProps> = ({ 
  onProductClick,
  onOpenLoginModal,
  setCartItems,
  showToast,
  initialProducts
}) => {
  const { isAuthenticated, user } = useAuth();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const [recProducts, setRecProducts] = useState<RecProduct[]>(initialProducts || []);
  const { guardAction } = useGuestGuard(onOpenLoginModal, showToast);

  useEffect(() => {
    if (initialProducts && initialProducts.length > 0 && !isAuthenticated) return;
    const mapRecProduct = (item: any): RecProduct => {
      const price = item.pricing ? parseFloat(item.pricing.effective_price || item.pricing.selling_price || '0') : (item.price ? parseFloat(item.price) : 0);
      const mrp = item.pricing ? parseFloat(item.pricing.mrp || '0') : (item.originalPrice || item.original_price ? parseFloat(item.originalPrice || item.original_price) : undefined);
      const discountPct = item.pricing?.discount_percentage;
      const discountStr = discountPct && discountPct > 0 
        ? `${Math.round(discountPct)}% OFF` 
        : (mrp && mrp > price ? `${Math.round(((mrp - price) / mrp) * 100)}% OFF` : '');

      const rating = item.average_rating || item.avg_rating || item.rating ? parseFloat(item.average_rating || item.avg_rating || item.rating) : undefined;
      const reviews = item.total_reviews || item.reviews_count || item.review_count || item.reviews ? parseInt(item.total_reviews || item.reviews_count || item.review_count || item.reviews) : undefined;

      return {
        id:           item.product_slug ?? item.slug ?? item.product ?? String(item.id),
        title:        item.product_name ?? item.name ?? '',
        manufacturer: (item.brand_name || 'Brand').toUpperCase(),
        category:     item.category_name,
        rating:       rating && rating > 0 ? rating : undefined,
        reviews:      reviews && reviews > 0 ? reviews : undefined,
        price:        price,
        originalPrice: mrp && mrp > price ? mrp : undefined,
        image:        getAbsoluteImageUrl(item.primary_image || (item.images && item.images[0]?.image) || item.image) || '',
        discount:     discountStr,
      };
    };

    api.get('homepage/recommended/')
      .then(res => {
        const data = res.data?.data ?? res.data?.results ?? res.data ?? [];
        if (Array.isArray(data) && data.length > 0) {
          setRecProducts(data.map((item) => mapRecProduct(item)));
        } else {
          setRecProducts([]);
        }
      })
      .catch(() => {
        setRecProducts([]);
      });
  }, [initialProducts, isAuthenticated, user?.id, user?.dealer_status]);

  const toggleFavorite = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const p = recProducts.find(prod => prod.id === id);
    if (!p) return;
    const item: MockCartItem = { id: p.id, name: p.title, category: p.category || 'Clinical Equipment', price: p.price, qty: 1, image: p.image, originalPrice: p.originalPrice };
    if (!guardAction({ type: 'wishlist-toggle', payload: { item } })) return;
    await toggleWishlist({
      id: p.id,
      name: p.title,
      slug: p.id,
      price: p.price,
      image: p.image,
      category_name: p.category,
    });
  };

  const handleCartClick = (e: React.MouseEvent, prod: RecProduct) => {
    e.stopPropagation();
    const item: MockCartItem = { id: prod.id, name: prod.title, category: prod.category || 'Clinical Equipment', price: prod.price, qty: 1, image: prod.image, originalPrice: prod.originalPrice };
    if (!guardAction({ type: 'add-to-cart', payload: { item } })) return;
    setCartItems(prev => {
      const existing = prev.find(c => c.id === prod.id);
      if (existing) return prev.map(c => c.id === prod.id ? { ...c, qty: c.qty + 1 } : c);
      return [...prev, item];
    });
    if (showToast) showToast('Added to Cart');
  };

  // If no recommended products exist in database, gracefully hide the section
  if (recProducts.length === 0) {
    return null;
  }

  const displayProducts = recProducts;

  return (
    <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 py-10 md:py-14 select-none">
      {/* Pagination bullets custom CSS */}
      <style>{`
        .rec-swiper-pagination .swiper-pagination-bullet {
          background: #CBD5E1 !important;
          opacity: 1 !important;
          width: 8px !important;
          height: 4px !important;
          border-radius: 2px !important;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
          margin: 0 3px !important;
        }
        .rec-swiper-pagination .swiper-pagination-bullet-active {
          background: #006670 !important;
          width: 24px !important;
        }
      `}</style>

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8 text-left">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
            <h2 className="text-2xl sm:text-3xl md:text-[32px] font-black text-[#0B1D26] tracking-tight font-display">
              Recommended for You
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium pl-5">
            Handpicked solutions based on what professionals like you use.
          </p>
        </div>
        <a 
          href="/products" 
          className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#006670] hover:text-[#004e56] transition-colors shrink-0"
        >
          <span>View All Recommendations</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </a>
      </div>

      {/* Swiper Slider */}
      <div className="w-full relative px-0">
        <Swiper
          modules={[Pagination, Navigation, Autoplay]}
          pagination={{ clickable: true, el: '.rec-swiper-pagination' }}
          navigation={{
            prevEl: '.rec-prev',
            nextEl: '.rec-next',
          }}
          autoplay={{
            delay: 4000,
            disableOnInteraction: false,
          }}
          loop={displayProducts.length >= 10}
          spaceBetween={20}
          breakpoints={{
            0: { slidesPerView: 1.8, spaceBetween: 10 },
            480: { slidesPerView: 2.3, spaceBetween: 12 },
            640: { slidesPerView: 3.2, spaceBetween: 14 },
            768: { slidesPerView: 3, spaceBetween: 18 },
            1024: { slidesPerView: 4, spaceBetween: 20 },
            1280: { slidesPerView: 5, spaceBetween: 20 },
          }}
          className="pb-14"
        >
          {displayProducts.map((prod, idx) => (
            <SwiperSlide key={`${prod.id}-${idx}`} className="h-auto">
              <div 
                onClick={() => onProductClick(prod.id)}
                className="group relative bg-white rounded-xl p-2.5 md:rounded-[28px] md:p-3.5 border border-slate-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgba(0,95,99,0.12)] hover:border-[#006670]/30 transition-all duration-300 cursor-pointer flex flex-col justify-between h-full select-none"
              >
                {/* Image Container */}
                <div className="relative w-full aspect-[5/4] md:aspect-[4/3.6] md:h-[210px] rounded-lg md:rounded-[22px] overflow-hidden bg-slate-50 flex items-center justify-center mb-2 md:mb-3.5">
                  {prod.image ? (
                    <img 
                      src={prod.image} 
                      alt={prod.title} 
                      className="w-full h-full object-contain md:object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100/80 text-slate-400 gap-1.5 p-4">
                      <Package className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                      <span className="text-[11px] font-bold text-slate-400 font-sans tracking-wide">FAAZO</span>
                    </div>
                  )}
                  
                  {/* Discount Badge */}
                  {prod.discount && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 text-[10px] font-extrabold text-white uppercase tracking-wider bg-[#005F63] rounded-full shadow-xs z-10">
                      {prod.discount}
                    </span>
                  )}

                  {/* Wishlist Button */}
                  <button 
                    onClick={(e) => toggleFavorite(prod.id, e)}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/80 backdrop-blur-md text-slate-400 hover:text-rose-500 flex items-center justify-center transition-all duration-200 shadow-xs cursor-pointer z-10"
                    title="Add to Wishlist"
                  >
                    <Heart 
                      className={`w-4 h-4 transition-colors ${
                        isInWishlist(prod.id) 
                          ? 'fill-rose-500 stroke-rose-500 text-rose-500' 
                          : 'stroke-slate-400'
                      }`} 
                    />
                  </button>
                </div>

                {/* Product Information */}
                <div className="flex flex-col flex-1 justify-between text-left px-1">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1 font-sans">
                      {prod.manufacturer}
                    </span>
                    <h3 className="text-xs md:text-[14px] font-extrabold text-[#0B1D26] tracking-tight truncate mb-1.5 md:mb-2 font-sans" title={prod.title}>
                      {prod.title}
                    </h3>
                    
                    {/* Star Ratings (Render only if real reviews exist) */}
                    {prod.rating && prod.reviews && prod.reviews > 0 ? (
                      <div className="flex items-center gap-1 mb-2 md:mb-3">
                        <div className="flex items-center text-amber-400 gap-0.5">
                          {[...Array(Math.min(5, Math.round(prod.rating)))].map((_, i) => (
                            <Star 
                              key={i} 
                              className="w-3.5 h-3.5 fill-amber-400 stroke-amber-400" 
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-bold text-slate-400 ml-1">
                          ({prod.reviews})
                        </span>
                      </div>
                    ) : (
                      <EmptyProductRating className="mb-2" />
                    )}
                  </div>

                  {/* Pricing & Cart Button */}
                  <div className="flex items-center justify-between pt-1 mt-auto">
                    <div className="flex flex-col text-left">
                      <span className="text-base sm:text-[17px] font-black text-[#0B1D26] font-display leading-tight">
                        ₹{prod.price.toLocaleString('en-IN')}
                      </span>
                      {prod.originalPrice && (
                        <span className="text-[11px] text-slate-400 line-through font-semibold mt-0.5">
                          ₹{prod.originalPrice.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                    
                    <button
                      onClick={(e) => handleCartClick(e, prod)}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#006670] hover:bg-[#004e56] text-white flex items-center justify-center shadow-md active:scale-95 transition-all cursor-pointer shrink-0"
                      title="Add to Cart"
                    >
                      <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>

              </div>
            </SwiperSlide>
          ))}
        </Swiper>
        
        {/* Navigation Arrows */}
        <button 
          className="rec-prev absolute -left-5 sm:-left-6 top-[45%] -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white border border-slate-200/80 text-slate-700 hover:text-[#006670] hover:border-[#006670]/40 shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
          aria-label="Previous recommendation"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
        </button>

        <button 
          className="rec-next absolute -right-5 sm:-right-6 top-[45%] -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white border border-slate-200/80 text-slate-700 hover:text-[#006670] hover:border-[#006670]/40 shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
          aria-label="Next recommendation"
        >
          <ChevronRight className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* Pagination Bullets */}
        <div className="rec-swiper-pagination flex justify-center items-center gap-1.5 absolute bottom-0 left-0 right-0 z-10" />
      </div>
    </section>
  );
};

export default Recommended;
