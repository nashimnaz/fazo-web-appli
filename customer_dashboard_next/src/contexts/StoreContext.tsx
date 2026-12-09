'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../hooks/useAuth';
import { useLocalStorage } from '../hooks/useLocalStorage';
import type { CartItem } from '../types/pendingAction';
import { api } from '../lib/api';

export interface Order {
  id: string;
  date: string;
  status: 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
  items: CartItem[];
  paymentMethod: string;
  total: number;
}

export type DashboardSection = 'dashboard' | 'profile' | 'clinic' | 'addresses' | 'orders' | 'wishlist' | 'warranty' | 'support' | 'security' | 'dealer-status';

export interface StoreContextType {
  cartItems: CartItem[];
  setCartItems: (val: React.SetStateAction<CartItem[]>) => Promise<void>;
  cartLoading: boolean;
  wishlistItems: CartItem[];
  setWishlistItems: React.Dispatch<React.SetStateAction<CartItem[]>>;
  savedForLaterItems: CartItem[];
  setSavedForLaterItems: React.Dispatch<React.SetStateAction<CartItem[]>>;
  toastMessage: string | null;
  showToast: (message: string) => void;
  isLoginModalOpen: boolean;
  setIsLoginModalOpen: (isOpen: boolean) => void;
  openLoginModal: () => void;
  checkoutSource: 'cart' | 'buy-now';
  setCheckoutSource: (source: 'cart' | 'buy-now') => void;
  buyNowItem: CartItem | null;
  setBuyNowItem: (item: CartItem | null) => void;
  completedOrderData: any | null;
  setCompletedOrderData: (data: any) => void;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  addItemToCart: (item: CartItem) => void;
  addItemToWishlist: (item: CartItem) => void;
  handleBuyNowDirect: (item: CartItem) => void;
  dashboardSection: DashboardSection;
  setDashboardSection: (section: DashboardSection) => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const router = useRouter();
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin') ?? false;
  const { isAuthenticated, isLoading: authLoading, user, pendingAction, setPendingAction } = useAuth();

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>('dashboard');

  const [checkoutSource, setCheckoutSourceState] = useState<'cart' | 'buy-now'>('cart');
  const [buyNowItem, setBuyNowItemState] = useState<CartItem | null>(null);
  const [completedOrderData, setCompletedOrderDataState] = useState<any | null>(null);

  // Hydrate session storage & cached auth cart safely on client mount to prevent SSR hydration mismatches
  useEffect(() => {
    try {
      const savedSource = sessionStorage.getItem('faazo_checkout_source');
      if (savedSource === 'buy-now' || savedSource === 'cart') {
        setCheckoutSourceState(savedSource);
      }
      const savedBuyNow = sessionStorage.getItem('faazo_buy_now_item');
      if (savedBuyNow) {
        setBuyNowItemState(JSON.parse(savedBuyNow));
      }
      const savedCompleted = sessionStorage.getItem('faazo_completed_order');
      if (savedCompleted) {
        setCompletedOrderDataState(JSON.parse(savedCompleted));
      }
      const cachedAuthCart = localStorage.getItem('faazo_auth_cart_cache');
      if (cachedAuthCart) {
        const parsed = JSON.parse(cachedAuthCart);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCartItemsState(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const setCheckoutSource = (source: 'cart' | 'buy-now') => {
    setCheckoutSourceState(source);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('faazo_checkout_source', source);
    }
  };

  const setBuyNowItem = (item: CartItem | null) => {
    setBuyNowItemState(item);
    if (typeof window !== 'undefined') {
      if (item) {
        sessionStorage.setItem('faazo_buy_now_item', JSON.stringify(item));
      } else {
        sessionStorage.removeItem('faazo_buy_now_item');
      }
    }
  };
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Cart/wishlist sync hooks
  const [localCart, setLocalCart] = useLocalStorage<CartItem[]>('faazo_cart', []);
  const [cartItems, setCartItemsState] = useState<CartItem[]>([]);
  const [cartLoading, setCartLoading] = useState(false);

  const [savedForLaterItems, setSavedForLaterItems] = useLocalStorage<CartItem[]>('faazo_saved', []);
  const [wishlistItems, setWishlistItems] = useLocalStorage<CartItem[]>('faazo_wishlist', []);
  const [orders, setOrders] = useState<Order[]>([]);

  const setCompletedOrderData = (data: any) => {
    setCompletedOrderDataState(data);
    if (typeof window !== 'undefined' && data) {
      try {
        sessionStorage.setItem('faazo_completed_order', JSON.stringify(data));
      } catch {
        // ignore
      }
    }
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3000);
  };

  const openLoginModal = () => setIsLoginModalOpen(true);

  const mapBackendCartToFrontend = (backendCart: any): CartItem[] => {
    if (!backendCart || !Array.isArray(backendCart.items)) return [];
    return backendCart.items
      .filter((item: any) => item && (item.product || item.product_id))
      .map((item: any) => {
        const prod = item.product || {};
        return {
          id: prod.slug || String(prod.id || item.product_id || item.id),
          name: prod.name || 'Clinical Product',
          category: prod.category_name || '',
          price: Number(item.price) || 0,
          qty: Math.max(1, Number(item.quantity) || 1),
          image: typeof prod.image_url === 'string' ? prod.image_url : '',
          originalPrice: Number(item.original_price) || Number(item.price) || 0,
          cartItemId: item.id,
        };
      });
  };

  const mapBackendSavedToFrontend = (backendCart: any): CartItem[] => {
    if (!backendCart || !Array.isArray(backendCart.saved_items)) return [];
    return backendCart.saved_items
      .filter((item: any) => item && (item.product || item.product_id))
      .map((item: any) => {
        const prod = item.product || {};
        return {
          id: prod.slug || String(prod.id || item.product_id || item.id),
          name: prod.name || 'Clinical Product',
          category: prod.category_name || '',
          price: Number(item.price) || 0,
          qty: Math.max(1, Number(item.quantity) || 1),
          image: typeof prod.image_url === 'string' ? prod.image_url : '',
          originalPrice: Number(item.original_price) || Number(item.price) || 0,
          cartItemId: item.id,
        };
      });
  };

  const updateAuthCartCache = (items: CartItem[]) => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('faazo_auth_cart_cache', JSON.stringify(items));
      } catch { }
    }
  };

  // Sync cart from backend or local storage (skip on /admin routes & wait for auth resolution)
  useEffect(() => {
    if (isAdminRoute || authLoading) return;
    if (isAuthenticated) {
      if (localCart.length > 0) return;
      const loadCart = async () => {
        setCartLoading(true);
        try {
          const { cartService } = await import('../lib/services/cart');
          const res = await cartService.get();
          if (res.success && res.data) {
            const mapped = mapBackendCartToFrontend(res.data);
            setCartItemsState(mapped);
            try {
              localStorage.setItem('faazo_auth_cart_cache', JSON.stringify(mapped));
            } catch { }
            setSavedForLaterItems(mapBackendSavedToFrontend(res.data));
          }
        } catch (e: any) {
          if (e?.response && e.response.status !== 401 && e.response.status !== 403) {
            console.warn('Could not load user cart:', e.message || e);
          }
        } finally {
          setCartLoading(false);
        }
      };
      loadCart();
    } else {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('faazo_auth_cart_cache');
      }
      setCartItemsState(localCart);
    }
  }, [isAuthenticated, authLoading, isAdminRoute, localCart, user?.id, user?.dealer_status]);

  // Login sync: guest cart to backend cart
  useEffect(() => {
    if (isAuthenticated && localCart.length > 0) {
      const syncCart = async () => {
        try {
          const { cartService } = await import('../lib/services/cart');
          const syncItems = localCart.map((item) => ({
            product_id: item.id,
            quantity: item.qty,
          }));
          const res = await cartService.sync(syncItems);
          if (res.success && res.data) {
            setCartItemsState(mapBackendCartToFrontend(res.data));
            setLocalCart([]);
          }
        } catch (e) {
          console.error(e);
        }
      };
      syncCart();
    }
  }, [isAuthenticated, localCart, setLocalCart]);

  const setCartItems = async (val: React.SetStateAction<CartItem[]>) => {
    const currentList = Array.isArray(cartItems) ? cartItems.filter(Boolean) : [];
    const resolvedCart = typeof val === 'function' ? (val as Function)(currentList) : val;
    const newCart = Array.isArray(resolvedCart) ? resolvedCart.filter(Boolean) : [];

    if (user?.can_purchase === false) {
      const oldQty = currentList.reduce((acc, item) => acc + (Number(item?.qty) || 1), 0);
      const newQty = newCart.reduce((acc: number, item: any) => acc + (Number(item?.qty) || 1), 0);
      if (newQty > oldQty) {
        showToast('Purchasing is disabled until your dealer application is approved.');
        return;
      }
    }

    if (!isAuthenticated) {
      setLocalCart(newCart);
      return;
    }

    if (newCart.length === 0) {
      try {
        const { cartService } = await import('../lib/services/cart');
        const res = await cartService.clear();
        if (res.success && res.data) {
          const mapped = mapBackendCartToFrontend(res.data);
          setCartItemsState(mapped);
          updateAuthCartCache(mapped);
        }
      } catch (e) {
        console.error(e);
      }
      return;
    }

    const { cartService } = await import('../lib/services/cart');

    if (newCart.length < currentList.length) {
      const removed = currentList.filter((item) => !newCart.some((n: any) => n.id === item.id));
      for (const item of removed) {
        const cartItemId = (item as any).cartItemId;
        if (cartItemId) {
          try {
            const res = await cartService.removeItem(cartItemId);
            if (res.success && res.data) {
              const mapped = mapBackendCartToFrontend(res.data);
              setCartItemsState(mapped);
              updateAuthCartCache(mapped);
            }
          } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to remove item.');
          }
        }
      }
      return;
    }

    for (const newItem of newCart) {
      const oldItem = currentList.find((item) => item.id === newItem.id);
      if (!oldItem) {
        try {
          const res = await cartService.add(newItem.id, newItem.qty);
          if (res.success && res.data) {
            const mapped = mapBackendCartToFrontend(res.data);
            setCartItemsState(mapped);
            updateAuthCartCache(mapped);
          }
        } catch (err: any) {
          showToast(err.response?.data?.message || 'Failed to add item.');
        }
      } else if (oldItem.qty !== newItem.qty) {
        const cartItemId = (oldItem as any).cartItemId;
        if (cartItemId) {
          try {
            const res = await cartService.updateItem(cartItemId, newItem.qty);
            if (res.success && res.data) {
              const mapped = mapBackendCartToFrontend(res.data);
              setCartItemsState(mapped);
              updateAuthCartCache(mapped);
            }
          } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to update quantity.');
            const res = await cartService.get();
            if (res.success && res.data) {
              const mapped = mapBackendCartToFrontend(res.data);
              setCartItemsState(mapped);
              updateAuthCartCache(mapped);
            }
          }
        }
      }
    }
  };

  // Load order history from backend when authenticated (skip on /admin routes & wait for auth resolution)
  useEffect(() => {
    if (isAdminRoute || authLoading) return;
    if (isAuthenticated) {
      const loadOrders = async () => {
        try {
          const res = await api.get('orders/');
          if (res.data && res.data.success && Array.isArray(res.data.data)) {
            const mappedOrders: Order[] = res.data.data.map((order: any) => ({
              id: order.id,
              date: new Date(order.created_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }),
              status: order.status,
              items: order.items.map((item: any) => ({
                id: item.product_slug,
                name: item.product_name,
                category: '',
                price: parseFloat(item.price),
                qty: item.quantity,
                image: item.image_url || '',
              })),
              paymentMethod: order.payment_method,
              total: parseFloat(order.total_amount),
            }));
            setOrders(mappedOrders);
          }
        } catch (e: any) {
          if (e?.response && e.response.status !== 401) {
            console.warn('Could not load user orders:', e.message || e);
          }
        }
      };
      loadOrders();
    } else {
      setOrders([]);
    }
  }, [isAuthenticated, authLoading, isAdminRoute]);

  const addItemToCart = (item: CartItem) => {
    if (user?.can_purchase === false) {
      showToast('Purchasing is disabled until your dealer application is approved.');
      return;
    }
    setCartItems((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) => (c.id === item.id ? { ...c, qty: c.qty + (item.qty || 1) } : c));
      }
      return [...prev, { ...item, qty: item.qty || 1 }];
    });
    if (!isAuthenticated && item.id) {
      api
        .post('homepage/trending/track/', {
          product_id: item.id,
          event_type: 'cart_add',
          quantity: item.qty || 1,
        })
        .catch(() => {});
    }
    showToast('Added to Cart');
  };

  const addItemToWishlist = (item: CartItem) => {
    setWishlistItems((prev) => {
      if (prev.some((w) => w.id === item.id)) return prev;
      return [...prev, { ...item, qty: 1 }];
    });
    if (!isAuthenticated && item.id) {
      api
        .post('homepage/trending/track/', {
          product_id: item.id,
          event_type: 'wishlist_add',
          quantity: 1,
        })
        .catch(() => {});
    }
    showToast('Added to Wishlist');
  };

  const handleBuyNowDirect = (item: CartItem) => {
    if (user?.can_purchase === false) {
      showToast('Purchasing is disabled until your dealer application is approved.');
      return;
    }
    setCheckoutSource('buy-now');
    setBuyNowItem(item);
    router.push('/checkout');
  };

  return (
    <StoreContext.Provider
      value={{
        cartItems,
        setCartItems,
        cartLoading,
        wishlistItems,
        setWishlistItems,
        savedForLaterItems,
        setSavedForLaterItems,
        toastMessage,
        showToast,
        isLoginModalOpen,
        setIsLoginModalOpen,
        openLoginModal,
        checkoutSource,
        setCheckoutSource,
        buyNowItem,
        setBuyNowItem,
        completedOrderData,
        setCompletedOrderData,
        orders,
        setOrders,
        addItemToCart,
        addItemToWishlist,
        handleBuyNowDirect,
        dashboardSection,
        setDashboardSection,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

const defaultStoreContext: StoreContextType = {
  cartItems: [],
  setCartItems: async () => { },
  cartLoading: false,
  wishlistItems: [],
  setWishlistItems: () => { },
  savedForLaterItems: [],
  setSavedForLaterItems: () => { },
  toastMessage: null,
  showToast: () => { },
  isLoginModalOpen: false,
  setIsLoginModalOpen: () => { },
  openLoginModal: () => { },
  checkoutSource: 'cart',
  setCheckoutSource: () => { },
  buyNowItem: null,
  setBuyNowItem: () => { },
  completedOrderData: null,
  setCompletedOrderData: () => { },
  orders: [],
  setOrders: () => { },
  addItemToCart: () => { },
  addItemToWishlist: () => { },
  handleBuyNowDirect: () => { },
  dashboardSection: 'dashboard',
  setDashboardSection: () => { },
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    return defaultStoreContext;
  }
  return context;
};
