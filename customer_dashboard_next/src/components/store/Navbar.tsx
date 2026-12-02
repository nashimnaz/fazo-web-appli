'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CategoryMegaMenu from './CategoryMegaMenu';
import { useCategories } from '../../hooks/useCategories';
import {
  Search,
  User,
  ShoppingCart,
  Heart,
  Bell,
  ChevronDown,
  X,
  Menu,
  ArrowRight,
  Shield,
  FileText,
  Phone,
  Briefcase,
  Compass,
  LogOut,
  CheckCircle2,
  Package,
  Handshake
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useWishlist } from '@/contexts/WishlistContext';
import { api } from '../../lib/api';
import { trackSearchClick } from '../../lib/search-tracking';
import NotificationBell from './NotificationBell';

// FAAZO logo component
export const FaazoLogo: React.FC<{
  className?: string;
  style?: React.CSSProperties;
  onlyIcon?: boolean;
}> = ({ className = "", style, onlyIcon = false }) => {
  if (onlyIcon) {
    return (
      <div
        className={`w-[32px] h-[30px] max-w-[32px] max-h-[30px] flex-shrink-0 flex items-center justify-start overflow-hidden relative ${className}`}
        style={{ width: 32, height: 30, maxWidth: 32, maxHeight: 30, overflow: 'hidden', ...style }}
      >
        <img
          src="/images/faazo-logo.png"
          alt="FAAZO Logo"
          width={136}
          height={38}
          className="h-[92%] max-w-none object-contain absolute left-0"
          style={{ width: 'auto', maxHeight: '28px', maxWidth: 'none', objectFit: 'contain' }}
        />
      </div>
    );
  }

  return (
    <div
      className={`w-[110px] h-[30px] lg:w-[136px] lg:h-[38px] max-w-[140px] max-h-[38px] flex-shrink-0 flex items-center justify-start overflow-hidden ${className}`}
      style={{ maxHeight: 38, maxWidth: 140, overflow: 'hidden', ...style }}
    >
      <img
        src="/images/faazo-logo.png"
        alt="FAAZO Logo"
        width={136}
        height={38}
        className="h-[92%] w-auto object-contain flex-shrink-0"
        style={{ maxHeight: '36px', maxWidth: '136px', width: 'auto', height: 'auto', objectFit: 'contain' }}
      />
    </div>
  );
};

// Dropdown Content definitions
interface DropdownItem {
  name: string;
  desc: string;
  href: string;
}





const supportDropdown: DropdownItem[] = [
  { name: 'Support Center', desc: 'FAQs, order tracking, returns, and instant self-service.', href: '/support' },
  { name: 'Warranty Registration', desc: 'Register hardware and inspect active coverages.', href: '/warranty' },
  { name: 'Service & Repairs', desc: 'Book direct on-site servicing and component repairs.', href: '/contact' },
  { name: 'Contact Support', desc: 'Emergency 24/7 technical hotline & WhatsApp support.', href: '/contact' }
];

const aboutDropdown: DropdownItem[] = [
  { name: 'Our Story', desc: 'How we engineer clinical excellence.', href: '#about' },
  { name: 'Why FAAZO', desc: 'Uncompromising certifications and partner network.', href: '#about' },
  { name: 'Dealer Portal', desc: 'Partner network, bulk procurement & dealership.', href: '/dealer' },
  { name: 'Contact Us', desc: 'National headquarters, experience center & inquiries.', href: '/contact' }
];

export interface MockCartItem {
  id: string;
  name: string;
  category: string;
  price: number;
  qty: number;
  image: string;
}

interface NavbarProps {
  cartItems: MockCartItem[];
  setCartItems: React.Dispatch<React.SetStateAction<MockCartItem[]>>;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  setActiveProductId: (id: string | null) => void;
  setCurrentView: (view: any) => void;
  setSelectedCategory: (category: string | null) => void;
  wishlistItems: MockCartItem[];
  onOpenLoginModal: () => void;
  setActiveComboId?: (id: string | null) => void;
  setDashboardSection?: (section: 'dashboard' | 'profile' | 'clinic' | 'addresses' | 'orders' | 'wishlist' | 'warranty' | 'support' | 'security') => void;
}

const Navbar: React.FC<NavbarProps> = ({
  cartItems,
  setCartItems,
  isCartOpen,
  setIsCartOpen,
  setActiveProductId,
  setCurrentView,
  setSelectedCategory,
  wishlistItems,
  onOpenLoginModal,
  setDashboardSection,
  setActiveComboId
}) => {
  const router = useRouter();
  const { user, isAuthenticated, logout, setPendingAction } = useAuth();
  const { wishlistCount } = useWishlist();
  const categoriesList = useCategories();

  // Derive avatar initials and display name
  const avatarInitials = user?.full_name
    ? user.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
    : 'U';
  const displayFirstName = user?.full_name?.split(' ')[0] ?? 'Account';
  const [scrolled, setScrolled] = useState(false);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Notifications & Search states
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Mega dropdown Category states

  interface NotificationItem {
    id: string;
    title: string;
    body: string;
    time: string;
    route: 'home' | 'portfolio' | 'listing' | 'detail' | 'cart' | 'wishlist' | 'checkout' | 'order-success' | 'my-orders';
    read: boolean;
  }

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif-1',
      title: 'Order Status Update',
      body: 'Your order FZ-2026-8945 has been processed and is ready for dispatch.',
      time: 'Just now',
      route: 'my-orders',
      read: false
    },
    {
      id: 'notif-2',
      title: 'Warranty Registered',
      body: 'NSK Pana-Max Handpiece serial code registered successfully.',
      time: '2 hours ago',
      route: 'my-orders',
      read: false
    },
    {
      id: 'notif-3',
      title: 'Price Drop Alert',
      body: 'Werther Silent Compressor price dropped. View spec updates.',
      time: '1 day ago',
      route: 'home',
      read: true
    }
  ]);

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const [dynamicSearchResults, setDynamicSearchResults] = useState<any[]>([]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setDynamicSearchResults([]);
      return;
    }
    const delayDebounce = setTimeout(() => {
      const fetchProducts = api.get(`products/suggestions/?q=${encodeURIComponent(searchQuery)}`);
      const fetchCombos = api.get(`combos/?search=${encodeURIComponent(searchQuery)}&page_size=3`);

      Promise.all([fetchProducts, fetchCombos])
        .then(([prodRes, comboRes]) => {
          const prodData = prodRes.data?.data ?? prodRes.data?.results ?? prodRes.data ?? [];
          const comboData = comboRes.data?.data ?? comboRes.data?.results ?? comboRes.data ?? [];

          const productsMapped = prodData.map((p: any) => ({
            id: p.slug || p.id,
            title: p.name,
            category: p.category_name || 'Product',
            type: 'product'
          }));

          const combosMapped = comboData.map((c: any) => ({
            id: c.slug || c.id,
            title: c.title,
            category: 'Combo Deal',
            type: 'combo'
          }));

          setDynamicSearchResults([...productsMapped, ...combosMapped]);
        })
        .catch(() => { });
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  const filteredSearch = dynamicSearchResults;

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    closeAllMenus();
    setSearchQuery('');
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleSearchProductClick = (id: string, _category: string, type?: string, resultRank: number = 0) => {
    const activeQuery = searchQuery.trim();
    closeAllMenus();
    setSearchQuery('');
    if (type === 'combo') {
      if (setActiveComboId) {
        setActiveComboId(id);
      }
      router.push(`/combo-deals/${id}`);
    } else {
      if (activeQuery) {
        trackSearchClick(id, activeQuery, resultRank);
      }
      setActiveProductId(id);
      router.push(`/products/${id}`);
    }
  };

  // Mobile accordions state
  const [mobileAccordions, setMobileAccordions] = useState<Record<string, boolean>>({});

  // Debounce ref for menu close delays
  const closeTimeoutRef = useRef<number | null>(null);

  const safeCartItems = useMemo(() => (Array.isArray(cartItems) ? cartItems.filter(Boolean) : []), [cartItems]);
  const cartTotal = safeCartItems.reduce((acc, item) => acc + (Number(item?.price) || 0) * (Number(item?.qty) || 1), 0);

  // Handles scroll listener for the shrink effect, click outside, and Escape key
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest('.search-container-desktop') &&
        !target.closest('.search-container-mobile') &&
        !target.closest('.search-overlay-container') &&
        !target.closest('button[aria-label="Toggle Search"]')
      ) {
        setIsSearchOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };

    window.addEventListener('scroll', handleScroll);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      if (closeTimeoutRef.current) window.clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  const closeAllMenus = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setActiveMenu(null);
    setIsSearchOpen(false);
    setIsCartOpen(false);
    setIsAccountOpen(false);
    setIsNotificationsOpen(false);
  };

  const handleMegaMenuCategoryClick = (name: string, e: React.MouseEvent) => {
    e.preventDefault();
    closeAllMenus();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    router.push(`/categories/${slug}`);
    if (setSelectedCategory) setSelectedCategory(name);
    if (setCurrentView) setCurrentView('listing');
    window.scrollTo(0, 0);
  };

  const handleMouseEnter = (menuId: string) => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setActiveMenu(menuId);
    setIsAccountOpen(false);
  };

  const handleMouseLeave = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const handleDropdownMouseEnter = (menuId: string) => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setActiveMenu(menuId);
  };

  const toggleMobileAccordion = (key: string) => {
    setMobileAccordions(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  return (
    <>
      {/* Account dropdown & global Navbar CSS styles */}
      <style>{`
        .nav-account-item {
          display: flex !important;
          align-items: center !important;
          gap: 12px !important;
          padding: 10px 14px !important;
          border-radius: 12px !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          color: #334155 !important;
          background-color: transparent !important;
          border: 1.5px solid transparent !important;
          transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1) !important;
          cursor: pointer !important;
          width: 100% !important;
          text-decoration: none !important;
        }
        .nav-account-item:hover, 
        .nav-account-item:active, 
        .nav-account-item:focus {
          background-color: #E6F4F6 !important;
          border-color: rgba(0, 102, 112, 0.35) !important;
          color: #006670 !important;
          transform: translateX(4px) !important;
          box-shadow: 0 4px 12px rgba(0, 102, 112, 0.08) !important;
        }
        .nav-account-item:hover svg, 
        .nav-account-item:active svg,
        .nav-account-item:focus svg {
          color: #006670 !important;
          transform: scale(1.15) !important;
        }
        .nav-account-signout {
          display: flex !important;
          align-items: center !important;
          gap: 12px !important;
          padding: 10px 14px !important;
          border-radius: 12px !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          color: #EF4444 !important;
          background-color: transparent !important;
          border: 1.5px solid transparent !important;
          transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1) !important;
          cursor: pointer !important;
          width: 100% !important;
          text-align: left !important;
        }
        .nav-account-signout:hover, 
        .nav-account-signout:active, 
        .nav-account-signout:focus {
          background-color: #FFF1F2 !important;
          border-color: rgba(239, 68, 68, 0.35) !important;
          color: #DC2626 !important;
          transform: translateX(4px) !important;
          box-shadow: 0 4px 12px rgba(239, 68, 68, 0.08) !important;
        }
        .nav-account-signout:hover svg, 
        .nav-account-signout:active svg,
        .nav-account-signout:focus svg {
          color: #DC2626 !important;
          transform: scale(1.15) !important;
        }
      `}</style>
      {/* Background Overlay for categories mega menu, cart drawer, or mobile menu */}
      {(activeMenu === 'categories' || isCartOpen || isMobileMenuOpen) && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 transition-opacity duration-300"
          onClick={closeAllMenus}
        />
      )}

      {/* Main Premium Navbar */}
      <header
        suppressHydrationWarning
        className={`fixed top-0 left-0 right-0 z-50 w-full flex flex-col transition-all duration-300 ease-in-out select-none
          h-[100px] lg:h-[124px] ${scrolled ? 'bg-white/95 backdrop-blur-2xl border-b border-slate-200/80 shadow-[0_2px_20px_rgba(0,0,0,0.03)]' : 'bg-white border-b border-slate-200/40'}`}
      >
        {/* Row 1 (White): Logo, Search, Utilities */}
        <div className="hidden lg:block w-full bg-white border-b border-slate-100">
          <div className="max-w-7xl mx-auto w-full px-6 md:px-12 h-[76px] flex items-center justify-between gap-6">
            {/* Logo */}
            <a href="#" className="flex-shrink-0 transition-transform active:scale-95 z-50" onClick={(e) => { e.preventDefault(); closeAllMenus(); setActiveProductId(null); setCurrentView('home'); }}>
              <FaazoLogo className="transition-transform duration-300 transform" />
            </a>

            {/* Search bar */}
            <div className="search-container-desktop flex-1 max-w-[500px] xl:max-w-[620px] mx-8 relative z-50">
              <div className="flex items-center w-full h-[44px] px-4.5 rounded-full border border-[#006670]/25 bg-white hover:border-[#006670]/50 focus-within:border-[#006670]/60 hover:shadow-[0_1px_8px_rgba(0,102,112,0.08)] focus-within:shadow-[0_1px_8px_rgba(0,102,112,0.12)] transition-all duration-200 gap-3.5 relative">
                {/* Left Magnifying Glass */}
                <Search className="w-4.5 h-4.5 text-slate-400 shrink-0" />

                <input
                  type="search"
                  name="site_search"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!isSearchOpen) {
                      setIsSearchOpen(true);
                      setIsCartOpen(false);
                      setIsAccountOpen(false);
                      setActiveMenu(null);
                    }
                  }}
                  onFocus={() => {
                    setIsSearchOpen(true);
                    setIsCartOpen(false);
                    setIsAccountOpen(false);
                    setActiveMenu(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchSubmit(e);
                  }}
                  placeholder="Search for..."
                  className="flex-grow h-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 text-[14px] font-medium text-slate-800 placeholder-slate-400"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Utilities */}
            <div className="flex items-center gap-6 z-50">
              {/* Account (Log In / Account dropdown) */}
              <div
                className="relative"
                onMouseEnter={() => { if (isAuthenticated) { setIsAccountOpen(true); setActiveMenu(null); } }}
                onClick={() => {
                  if (isAuthenticated) {
                    setIsAccountOpen(!isAccountOpen);
                  } else {
                    onOpenLoginModal();
                  }
                }}
              >
                {isAuthenticated && user ? (
                  <button
                    type="button"
                    aria-label={`Account menu for ${user.full_name || 'User'}`}
                    aria-expanded={isAccountOpen}
                    className={`group flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl transition-all duration-150 cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-[#006670] focus-visible:ring-offset-1 border border-slate-200/80 bg-white hover:bg-slate-50/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${isAccountOpen ? 'bg-slate-50 border-[#006670]/40 ring-1 ring-[#006670]/20' : ''
                      }`}
                  >
                    {/* 36px circular avatar with subtle FAAZO teal background, clean white initials, subtle border, soft shadow */}
                    <div className="w-[36px] h-[36px] rounded-full bg-[#005B63] text-white font-bold text-xs tracking-wider flex items-center justify-center shrink-0 border border-[#005B63]/20 shadow-[0_1px_3px_rgba(0,91,99,0.18)] transition-transform duration-150 group-hover:scale-[1.02]">
                      {avatarInitials}
                    </div>

                    {/* User Name & Role: beside the avatar, proper vertical alignment */}
                    <div className="text-left min-w-0 max-w-[120px] sm:max-w-[140px] flex flex-col justify-center leading-tight">
                      <p
                        title={user.full_name || 'User'}
                        className="text-[12px] font-bold text-slate-800 truncate leading-snug tracking-tight group-hover:text-slate-900 transition-colors"
                      >
                        {user.full_name || displayFirstName}
                      </p>
                      <p className="text-[10px] font-medium text-slate-400 truncate leading-tight mt-0.5 capitalize">
                        {user.role === 'dealer'
                          ? 'B2B Dealer'
                          : user.role === 'admin'
                            ? 'Administrator'
                            : 'Clinic Account'}
                      </p>
                    </div>

                    {/* Small dropdown indicator icon */}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-150 shrink-0 ${isAccountOpen ? 'rotate-180 text-[#006670]' : ''
                        }`}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="flex flex-col items-center justify-center text-slate-800 hover:text-[#006670] transition-colors cursor-pointer select-none"
                  >
                    <User className="w-[20px] h-[20px] stroke-[1.8] mb-0.5" />
                    <span className="text-[10px] font-bold tracking-wider uppercase leading-none mt-0.5">
                      LOG IN
                    </span>
                  </button>
                )}

                {/* Authenticated Dropdown */}
                {isAuthenticated && isAccountOpen && user && (
                  <div
                    className="absolute right-0 top-[52px] w-72 bg-white rounded-2xl border border-slate-200/80 shadow-[0_16px_36px_rgba(15,23,42,0.10),0_2px_8px_rgba(15,23,42,0.04)] p-3.5 z-50 text-left select-none animate-in fade-in slide-in-from-top-2 duration-150"
                    onMouseLeave={() => setIsAccountOpen(false)}
                  >
                    {/* User Header Summary Card */}
                    <div className="px-3 py-2.5 bg-slate-50/80 rounded-xl border border-slate-100 mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-[#005B63] text-white font-bold text-xs tracking-wider flex items-center justify-center shrink-0 border border-[#005B63]/25 shadow-xs">
                          {avatarInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-slate-800 truncate leading-snug">
                            {user.full_name}
                          </h4>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-semibold bg-[#005B63]/10 text-[#005B63] leading-none mt-0.5">
                            {user.role === 'dealer'
                              ? 'B2B Dealer'
                              : user.role === 'admin'
                                ? 'Administrator'
                                : 'Clinic Account'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-2 font-normal">
                        {user.email}
                      </p>
                    </div>

                    <ul className="space-y-0.5">
                      {/* Dealer Portal link — only visible to dealer accounts */}
                      {user.role === 'dealer' && (
                        <li>
                          <a
                            href="#dealer-portal"
                            onClick={(e) => {
                              e.preventDefault();
                              setIsAccountOpen(false);
                              setCurrentView('dealer-portal');
                              window.scrollTo(0, 0);
                            }}
                            className="group flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#005B63] bg-teal-50/70 hover:bg-teal-100/90 hover:translate-x-1 transition-all duration-150 border border-teal-200/80 hover:border-teal-300 mb-1.5 shadow-2xs cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <Handshake className="w-4 h-4 text-[#005B63] group-hover:scale-110 transition-transform duration-150" />
                              <span>Dealer Portal</span>
                            </div>
                            <span
                              className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${user.dealer_status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : user.dealer_status === 'rejected'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                            >
                              {user.dealer_status ?? 'pending'}
                            </span>
                          </a>
                        </li>
                      )}
                      <li>
                        <a
                          href="#dashboard"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsAccountOpen(false);
                            setDashboardSection?.('dashboard');
                            setCurrentView('my-orders');
                            window.scrollTo(0, 0);
                          }}
                          className="group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#006670] hover:bg-slate-50 transition-all duration-150 cursor-pointer w-full text-left"
                        >
                          <Compass className="w-4 h-4 text-slate-400 group-hover:text-[#006670] transition-colors" />
                          <span>Clinical Dashboard</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#orders"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsAccountOpen(false);
                            setDashboardSection?.('orders');
                            setCurrentView('my-orders');
                            window.scrollTo(0, 0);
                          }}
                          className="group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#006670] hover:bg-slate-50 transition-all duration-150 cursor-pointer w-full text-left"
                        >
                          <Package className="w-4 h-4 text-slate-400 group-hover:text-[#006670] transition-colors" />
                          <span>My Orders</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#wishlist"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsAccountOpen(false);
                            setCurrentView('wishlist');
                            window.scrollTo(0, 0);
                          }}
                          className="group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#006670] hover:bg-slate-50 transition-all duration-150 cursor-pointer w-full text-left"
                        >
                          <Heart className="w-4 h-4 text-slate-400 group-hover:text-rose-500 transition-colors" />
                          <span>Wishlist</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#cart"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsAccountOpen(false);
                            setCurrentView('cart');
                            window.scrollTo(0, 0);
                          }}
                          className="group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#006670] hover:bg-slate-50 transition-all duration-150 cursor-pointer w-full text-left"
                        >
                          <ShoppingCart className="w-4 h-4 text-slate-400 group-hover:text-[#006670] transition-colors" />
                          <span>Cart</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#warranty"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsAccountOpen(false);
                            setDashboardSection?.('warranty');
                            setCurrentView('my-orders');
                            window.scrollTo(0, 0);
                          }}
                          className="group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#006670] hover:bg-slate-50 transition-all duration-150 cursor-pointer w-full text-left"
                        >
                          <Shield className="w-4 h-4 text-slate-400 group-hover:text-[#006670] transition-colors" />
                          <span>Warranty</span>
                        </a>
                      </li>
                      <li className="border-t border-slate-100 pt-1.5 mt-1.5">
                        <button
                          onClick={() => {
                            setIsAccountOpen(false);
                            logout();
                          }}
                          className="group flex items-center w-full gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50/80 transition-colors cursor-pointer text-left"
                        >
                          <LogOut className="w-4 h-4 text-rose-500 group-hover:text-rose-600 transition-colors" />
                          <span>Sign Out</span>
                        </button>
                      </li>
                    </ul>
                  </div>
                )}
              </div>

              {/* Wishlist Icon */}
              <button
                onClick={(e) => {
                  e.preventDefault();
                  closeAllMenus();
                  router.push('/wishlist');
                }}
                className="relative flex flex-col items-center justify-center text-slate-800 hover:text-rose-500 transition-colors cursor-pointer"
                aria-label="Wishlist"
              >
                <div className="relative">
                  <Heart className="w-[20px] h-[20px] stroke-[1.8] mb-0.5" />
                  <span suppressHydrationWarning className="absolute -top-1.5 -right-2.5 bg-[#004d54] text-white text-[8px] font-black rounded-full w-[14px] h-[14px] flex items-center justify-center border border-white">
                    {wishlistCount}
                  </span>
                </div>
                <span className="text-[10px] font-bold tracking-wider uppercase leading-none mt-0.5">WISHLIST</span>
              </button>

              {/* Cart Icon */}
              <button
                onClick={() => {
                  closeAllMenus();
                  if (isAuthenticated) {
                    setCurrentView('cart');
                    window.scrollTo(0, 0);
                  } else {
                    setPendingAction({ type: 'open-cart' });
                    onOpenLoginModal();
                  }
                }}
                className="relative flex flex-col items-center justify-center text-slate-800 hover:text-[#006670] transition-colors cursor-pointer"
                aria-label="Shopping Cart"
              >
                <div className="relative">
                  <ShoppingCart className="w-[20px] h-[20px] stroke-[1.8] mb-0.5" />
                  <span suppressHydrationWarning className="absolute -top-1.5 -right-2.5 bg-[#004d54] text-white text-[8px] font-black rounded-full w-[14px] h-[14px] flex items-center justify-center border border-white">
                    {safeCartItems.length}
                  </span>
                </div>
                <span className="text-[10px] font-bold tracking-wider uppercase leading-none mt-0.5">CART</span>
              </button>

              {/* Notification Center Bell */}
              <NotificationBell onOpenLoginModal={onOpenLoginModal} />
            </div>
          </div>
        </div>

        {/* Mobile Navbar Container */}
        <div suppressHydrationWarning className="flex lg:hidden w-full h-[60px] items-center justify-between px-3.5 sm:px-5 relative z-50">
          {/* Left-aligned FAAZO Logo */}
          <a href="#" className="transition-transform active:scale-95 flex items-center shrink-0" onClick={(e) => { e.preventDefault(); closeAllMenus(); setActiveProductId(null); setCurrentView('home'); }}>
            <FaazoLogo onlyIcon={true} />
          </a>

          {/* Search bar - Mobile */}
          <div className="search-container-mobile flex-1 min-w-0 mx-2.5 sm:mx-6 max-w-[360px] relative z-50">
            <div className="flex items-center w-full h-[36px] px-3.5 rounded-full border border-[#006670]/25 bg-white hover:border-[#006670]/50 focus-within:border-[#006670]/60 hover:shadow-[0_1px_8px_rgba(0,102,112,0.08)] focus-within:shadow-[0_1px_8px_rgba(0,102,112,0.12)] transition-all duration-200 gap-2 relative">
              {/* Left Magnifying Glass */}
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />

              <input
                type="search"
                name="mobile_site_search"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!isSearchOpen) {
                    setIsSearchOpen(true);
                    setIsCartOpen(false);
                    setIsAccountOpen(false);
                    setActiveMenu(null);
                  }
                }}
                onFocus={() => {
                  setIsSearchOpen(true);
                  setIsCartOpen(false);
                  setIsAccountOpen(false);
                  setActiveMenu(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearchSubmit(e);
                }}
                placeholder="Search for..."
                className="flex-grow min-w-0 h-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 text-[12px] font-medium text-slate-800 placeholder-slate-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="p-0.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Utilities on Right */}
          <div className="flex items-center gap-1 sm:gap-1.5 relative shrink-0">

            {/* Account Icon — Mobile */}
            <div className="relative block">
              {isAuthenticated && user ? (
                <>
                  {/* Avatar icon for small mobile (<640px) */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      closeAllMenus();
                      setDashboardSection?.('dashboard');
                      router.push('/profile');
                    }}
                    className="p-1 sm:hidden rounded-full transition-all duration-150 hover:bg-slate-50 cursor-pointer text-slate-700 flex items-center justify-center"
                    aria-label="My Account"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#005B63] text-white text-[10px] font-bold flex items-center justify-center shrink-0 border border-[#005B63]/20 shadow-xs">
                      {avatarInitials}
                    </span>
                  </button>

                  {/* Avatar chip for mobile tablet (>=640px) */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      closeAllMenus();
                      setDashboardSection?.('dashboard');
                      router.push('/profile');
                    }}
                    className="hidden sm:flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl border border-slate-200/80 bg-white text-slate-700 hover:border-[#006670] transition-all duration-150 cursor-pointer select-none shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                    aria-label="My Account"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#005B63] text-white text-[10px] font-bold flex items-center justify-center shrink-0 border border-[#005B63]/20 shadow-xs">
                      {avatarInitials}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-800 tracking-tight">{displayFirstName}</span>
                  </button>
                </>
              ) : (
                <>
                  {/* Guest: Login icon button for small mobile (<640px) */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setIsAccountOpen(false); onOpenLoginModal(); }}
                    className="p-1.5 sm:hidden rounded-full transition-all duration-300 hover:bg-slate-50 cursor-pointer text-slate-700 hover:text-[#006670]"
                    aria-label="Login"
                  >
                    <User className="w-[18px] h-[18px] stroke-[1.8]" />
                  </button>

                  {/* Guest: Login pill button for mobile tablet (>=640px) */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setIsAccountOpen(false); onOpenLoginModal(); }}
                    className="hidden sm:flex items-center gap-1 pl-2 pr-2.5 py-1 rounded-full border border-[#006670] text-[#006670] text-[10px] font-black uppercase tracking-wider hover:bg-[#006670] hover:text-white transition-all duration-200 cursor-pointer select-none"
                    aria-label="Login"
                  >
                    <User className="w-3 h-3" />
                    Login
                  </button>
                </>
              )}
            </div>

            {/* Wishlist Icon Trigger */}
            <button
              onClick={(e) => { e.preventDefault(); closeAllMenus(); setCurrentView('wishlist'); window.scrollTo(0, 0); }}
              className="relative p-1.5 sm:p-2 rounded-full transition-all duration-300 hover:bg-slate-50 cursor-pointer text-slate-700 hover:text-rose-500"
              aria-label="Wishlist"
            >
              <Heart className="w-[18px] h-[18px] stroke-[1.8]" />
              {wishlistCount > 0 && (
                <span suppressHydrationWarning className="absolute rounded-full bg-rose-600 text-white text-[8px] font-bold flex items-center justify-center border border-white w-[14px] h-[14px] top-[1px] right-[1px]">
                  {wishlistCount}
                </span>
              )}
            </button>

            {/* Notification Bell Icon Trigger & Dropdown */}
            <div
              className="relative"
              onClick={() => { setIsNotificationsOpen(!isNotificationsOpen); setIsAccountOpen(false); }}
            >
              <button
                className={`p-1.5 sm:p-2 rounded-full transition-all duration-300 hover:bg-slate-50 cursor-pointer text-slate-700 hover:text-[#006670]
                  ${isNotificationsOpen ? 'bg-slate-50 text-[#006670]' : ''}`}
                aria-label="Notifications"
              >
                <Bell className="w-[18px] h-[18px] stroke-[1.8]" />
                {notifications.some(n => !n.read) && (
                  <span className="absolute rounded-full bg-rose-600 w-2 h-2 top-[5px] right-[5px] sm:top-[7px] sm:right-[7px]" />
                )}
              </button>

              {isNotificationsOpen && (
                <div
                  className="absolute right-[-40px] sm:right-0 top-[48px] w-72 sm:w-80 bg-white rounded-2xl border border-slate-100 shadow-[0_15px_35px_rgba(0,0,0,0.06)] p-4 sm:p-5 z-50 text-left select-none"
                  onMouseLeave={() => { setIsNotificationsOpen(false); markAllAsRead(); }}
                >
                  <div className="border-b border-slate-100 pb-3 mb-3 flex justify-between items-center">
                    <div>
                      <span className="text-[10px] font-extrabold tracking-widest text-[#006670] uppercase block mb-1">Alerts Portal</span>
                      <h4 className="text-sm font-bold text-slate-800">Notifications</h4>
                    </div>
                    {notifications.some(n => !n.read) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); markAllAsRead(); }}
                        className="text-[9px] font-extrabold uppercase text-[#006670] hover:underline cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>

                  <div className="space-y-3 max-h-64 overflow-y-auto no-scrollbar">
                    {notifications.map(n => (
                      <div
                        key={n.id}
                        onClick={() => {
                          setIsNotificationsOpen(false);
                          setCurrentView(n.route);
                          window.scrollTo(0, 0);
                        }}
                        className={`p-2.5 rounded-xl cursor-pointer transition-colors ${n.read ? 'hover:bg-slate-50 bg-white' : 'bg-slate-50/50 border-l-2 border-[#006670]'}`}
                      >
                        <div className="flex justify-between items-start gap-1">
                          <h5 className={`text-[11px] leading-tight ${n.read ? 'font-bold text-slate-700' : 'font-extrabold text-[#006670]'}`}>{n.title}</h5>
                          <span className="text-[9px] text-slate-400 whitespace-nowrap">{n.time}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-snug mt-1 font-medium font-sans">{n.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2 (Grey/Teal Tint with border): Categories dropdown (Desktop), Sub-Navigation Links (Mobile & Desktop) */}
        <div className="w-full bg-[#f6fafb] lg:bg-[#f5f5f5] border-b border-slate-200/60 shadow-2xs">
          <div className="max-w-7xl mx-auto w-full px-3.5 sm:px-6 md:px-12 h-[36px] lg:h-[48px] flex items-center justify-center lg:justify-start gap-4 lg:gap-12">
            {/* Categories Button (Desktop) */}
            <div
              className="hidden lg:block relative py-1 group shrink-0"
              onMouseEnter={() => handleMouseEnter('categories')}
              onMouseLeave={handleMouseLeave}
            >
              <button
                onClick={(e) => {
                  e.preventDefault();
                  setActiveMenu((prev) => (prev === 'categories' ? null : 'categories'));
                }}
                className={`flex items-center gap-2 text-white text-[12px] font-extrabold uppercase tracking-widest px-5 py-2.5 rounded-sm cursor-pointer transition-colors ${activeMenu === 'categories' ? 'bg-[#006670]' : 'bg-[#004d54] hover:bg-[#006670]'
                  }`}
              >
                <Menu className="w-4 h-4" />
                <span>Categories</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${activeMenu === 'categories' ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Navigation Links — Positioned Below Navbar in Mobile View */}
            <nav className="flex items-center text-slate-800 font-sans font-semibold text-[11.5px] sm:text-[13px] tracking-[0.01em] gap-2.5 sm:gap-4.5 overflow-x-auto no-scrollbar w-full lg:w-auto py-1 justify-center lg:justify-start select-none">
              <Link href="/offers" onClick={() => { closeAllMenus(); if (setCurrentView) setCurrentView('special-offers'); }} className="hover:text-[#006670] transition-colors py-0.5 cursor-pointer font-bold shrink-0">Special Offers</Link>
              <span className="text-slate-300 select-none shrink-0">•</span>
              <Link href="/best-sellers" onClick={() => closeAllMenus()} className="hover:text-[#006670] transition-colors py-0.5 cursor-pointer font-bold shrink-0">Bestsellers</Link>
              <span className="text-slate-300 select-none shrink-0">•</span>
              <Link href="/new-arrivals" onClick={() => closeAllMenus()} className="hover:text-[#006670] transition-colors py-0.5 cursor-pointer font-bold shrink-0">New Arrivals</Link>
              <span className="text-slate-300 select-none shrink-0">•</span>
              <Link href="/combo-deals" onClick={() => { closeAllMenus(); if (setCurrentView) setCurrentView('combo-deals'); }} className="hover:text-[#006670] transition-colors py-0.5 cursor-pointer font-bold shrink-0">Combo Deals</Link>
              <span className="text-slate-300 select-none shrink-0">•</span>
              <Link href="/brands" onClick={() => closeAllMenus()} className="hover:text-[#006670] transition-colors py-0.5 cursor-pointer font-bold shrink-0">Brands</Link>
            </nav>
          </div>
        </div>

        {/* 4. Dentalkart-Style 3-Level Category Mega Menu */}
        <CategoryMegaMenu
          isOpen={activeMenu === 'categories'}
          onMouseEnter={() => handleDropdownMouseEnter('categories')}
          onMouseLeave={handleMouseLeave}
          onItemClick={handleMegaMenuCategoryClick}
          onProductClick={(productId, e) => {
            e.preventDefault();
            closeAllMenus();
            setActiveProductId(productId);
            setCurrentView('detail');
            window.scrollTo(0, 0);
          }}
        />



        {/* 7. Support Dropdown Floating Panel */}
        <div
          className={`hidden lg:block absolute left-1/2 -translate-x-1/2 w-full max-w-7xl top-[calc(100%+24px)] bg-white border border-[#EEF2F7] rounded-[22px] shadow-[0_25px_70px_rgba(15,23,42,0.10)] p-6 md:p-7 z-45 transition-all duration-300 ease-out text-left select-none
            ${activeMenu === 'support'
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
          onMouseEnter={() => handleDropdownMouseEnter('support')}
          onMouseLeave={handleMouseLeave}
        >
          <div className="grid grid-cols-12 gap-6">

            {/* Left list (8 Cols) */}
            <div className="col-span-8 border-r border-[#EEF2F7]/85 pr-6 grid grid-cols-2 gap-x-6 gap-y-3">
              <div className="col-span-2">
                <span className="text-[9px] font-black tracking-widest text-slate-400 uppercase">HELP & TECHNICAL SERVICE</span>
              </div>
              {supportDropdown.map((item, idx) => (
                <a
                  key={idx}
                  href={item.href}
                  onClick={() => setActiveMenu(null)}
                  className="group p-2 rounded-xl hover:bg-[#e6f3f5]/60 hover:shadow-[0_4px_12px_rgba(0, 43, 46,0.03)] transition-all duration-250 ease-in-out flex flex-col items-start"
                >
                  <h4 className="text-xs font-bold text-slate-800 group-hover:text-[#006670] transition-colors flex items-center gap-1 transition-transform duration-250 group-hover:translate-x-[4px]">
                    {item.name}
                    <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 translate-x-[-4px] group-hover:translate-x-0 transition-all text-[#006670]" />
                  </h4>
                  <p className="text-[10px] text-slate-400 font-sans mt-0.5 font-medium">{item.desc}</p>
                </a>
              ))}
            </div>

            {/* Right helpline panel (4 Cols) */}
            <div className="col-span-4 bg-gradient-to-br from-[#00525b] to-[#006670] text-white rounded-[18px] p-5 flex flex-col justify-between text-left">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-1.5">
                  <Shield className="w-4.5 h-4.5 text-emerald-300" />
                  Certified Support
                </h4>
                <p className="text-[10.5px] text-slate-200 mt-2 font-sans leading-relaxed font-medium">
                  Our factory-trained clinical hardware engineers ensure system calibrations and diagnostic uptime across India.
                </p>
              </div>
              <div className="mt-4 flex flex-col w-full">
                <div className="flex items-center gap-2 text-xs font-bold bg-white/10 p-2.5 rounded-xl">
                  <Phone className="w-4 h-4 text-emerald-300" />
                  <span>Support: 1800 300 4545</span>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* 8. About Dropdown Floating Panel */}
        <div
          className={`hidden lg:block absolute left-1/2 -translate-x-1/2 w-full max-w-7xl top-[calc(100%+24px)] bg-white border border-[#EEF2F7] rounded-[22px] shadow-[0_25px_70px_rgba(15,23,42,0.10)] p-6 md:p-7 z-45 transition-all duration-300 ease-out text-left select-none
            ${activeMenu === 'about'
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
          onMouseEnter={() => handleDropdownMouseEnter('about')}
          onMouseLeave={handleMouseLeave}
        >
          <div className="grid grid-cols-12 gap-6">

            {/* Left list (8 Cols) */}
            <div className="col-span-8 border-r border-[#EEF2F7]/85 pr-6 grid grid-cols-2 gap-x-6 gap-y-3">
              <div className="col-span-2">
                <span className="text-[9px] font-black tracking-widest text-slate-400 uppercase">CORPORATE OVERVIEW</span>
              </div>
              {aboutDropdown.map((item, idx) => (
                <a
                  key={idx}
                  href={item.href}
                  onClick={() => setActiveMenu(null)}
                  className="group flex items-start gap-3 p-2 rounded-xl hover:bg-[#e6f3f5]/60 hover:shadow-[0_4px_12px_rgba(0, 43, 46,0.03)] transition-all duration-250 ease-in-out"
                >
                  <div className="w-7 h-7 rounded-lg bg-teal-50 flex items-center justify-center flex-shrink-0 group-hover:bg-[#e6f3f5] transition-colors">
                    <Briefcase className="w-3.5 h-3.5 text-[#006670]" />
                  </div>
                  <div className="transition-transform duration-250 group-hover:translate-x-[4px] text-left">
                    <h4 className="text-xs font-bold text-slate-800 group-hover:text-[#006670]">{item.name}</h4>
                    <p className="text-[10px] text-slate-400 font-sans mt-0.5 font-medium">{item.desc}</p>
                  </div>
                </a>
              ))}
            </div>

            {/* Right panel highlight (4 Cols) */}
            <div className="col-span-4 bg-[#F7FAF9] rounded-[18px] p-5 border border-[#EEF2F7] flex flex-col justify-between items-start text-left">
              <div>
                <span className="text-[9px] font-black tracking-widest bg-emerald-100 text-[#006670] px-2.5 py-0.5 rounded-full uppercase font-sans">
                  FAAZO Trust
                </span>
                <h4 className="text-xs font-bold text-[#004d54] mt-3">Global Quality Certifications</h4>
                <p className="text-[10px] text-slate-400 font-sans mt-1 leading-relaxed font-medium">
                  All distributed systems and restorative composites are certified with European CE and international ISO standards.
                </p>
              </div>
              <div className="flex gap-2.5 mt-3 items-center">
                <CheckCircle2 className="w-4 h-4 text-[#006670]" />
                <span className="text-[10.5px] font-bold text-slate-600">ISO 13485:2016 Compliant</span>
              </div>
            </div>

          </div>
        </div>

      </header>

      {/* 9. Slide-down Search Suggestion Overlay */}
      {/* 9. Slide-down Search Suggestion Overlay */}
      {isSearchOpen && (
        <div
          className="fixed left-0 right-0 z-48 bg-white/95 backdrop-blur-2xl border-b border-slate-200 shadow-[0_20px_40px_rgba(0,0,0,0.06)] animate-in slide-in-from-top duration-300 ease-out text-left select-none top-[96px] lg:top-[124px] search-overlay-container"
          style={{ height: '360px' }}
        >
          <div className="max-w-3xl mx-auto px-6 pt-8 pb-10 flex flex-col justify-start h-full">


            {searchQuery.trim() ? (
              <div className="flex-grow overflow-y-auto mt-4 max-h-[180px] lg:max-h-[240px] no-scrollbar">
                {filteredSearch.length > 0 ? (
                  <div className="space-y-1.5 text-left">
                    <h4 className="text-[10px] font-black tracking-widest text-[#006670] uppercase mb-2">Matching Catalog Items ({filteredSearch.length})</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {filteredSearch.map((p, idx) => (
                        <div
                          key={p.id}
                          onClick={() => handleSearchProductClick(p.id, p.category, p.type, idx + 1)}
                          className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 hover:border-[#006670]/30 hover:bg-[#e6f3f5]/10 transition-all cursor-pointer group"
                        >
                          <div className="text-left">
                            <span className="text-[9px] font-extrabold uppercase text-slate-400 block tracking-wider leading-none mb-1">{p.category}</span>
                            <span className="text-xs font-bold text-slate-700 group-hover:text-[#006670] transition-colors">{p.title}</span>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#006670] group-hover:translate-x-0.5 transition-all" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-100/50 rounded-2xl p-6 text-center select-none shadow-xs mt-2">
                    <span className="text-xs font-bold text-slate-600 block">No Match Found for "{searchQuery}"</span>
                    <p className="text-[10.5px] text-slate-400 mt-1 font-medium font-sans">We couldn't find any products matching your query. Try searching for "handpiece", "light", "curing", or "scanner".</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6 lg:mt-0">
                <div>
                  <h4 className="text-[10px] font-black tracking-widest text-slate-400 uppercase mb-3">Popular Searches</h4>
                  <ul className="space-y-2">
                    <li>
                      <a href="#scalers" onClick={(e) => { e.preventDefault(); handleMegaMenuCategoryClick('Advanced Dental Equipment & Accessories', e); }} className="text-xs font-semibold text-slate-600 hover:text-[#006670] transition-colors flex items-center gap-1.5">
                        <ArrowRight className="w-3 h-3 text-slate-300" />
                        Woodpecker Ultrasonic Scaler
                      </a>
                    </li>
                    <li>
                      <a href="#" onClick={(e) => { e.preventDefault(); closeAllMenus(); setActiveProductId('nsk-handpiece'); setCurrentView('detail'); }} className="text-xs font-semibold text-slate-600 hover:text-[#006670] transition-colors flex items-center gap-1.5">
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300" />
                        NSK Pana-Max High Speed Handpiece
                      </a>
                    </li>
                    <li>
                      <a href="#chairs" onClick={(e) => { e.preventDefault(); handleMegaMenuCategoryClick('Dental Chairs', e); }} className="text-xs font-semibold text-slate-600 hover:text-[#006670] transition-colors flex items-center gap-1.5">
                        <ArrowRight className="w-3 h-3 text-slate-300" />
                        Ergonomic Dental Chairs & Units
                      </a>
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 className="text-[10px] font-black tracking-widest text-slate-400 uppercase mb-3">Recent Research & Catalogues</h4>
                  <ul className="space-y-2">
                    <li>
                      <a href="#research" onClick={closeAllMenus} className="text-xs font-semibold text-[#006670] hover:underline flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5" />
                        CBCT 3D Diagnostic Volumetric Safety.pdf
                      </a>
                    </li>
                    <li>
                      <a href="#catalogues" onClick={closeAllMenus} className="text-xs font-semibold text-[#006670] hover:underline flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5" />
                        FAAZO Full Product Catalogue 2026.pdf
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            )}

            <p className="text-[10px] text-slate-400 text-center font-sans">Press ESC to dismiss search window.</p>
          </div>
        </div>
      )}

      {/* 10. Slide-out Cart Drawer Overlay (Right Side) */}
      <aside
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-white shadow-[[-15px_0_35px_rgba(0,0,0,0.06)]] border-l border-slate-100 flex flex-col justify-between transition-transform duration-500 ease-out select-none
          ${isCartOpen ? 'translate-x-0' : 'translate-x-full invisible'}`}
      >
        {/* Drawer Header */}
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#006670]" />
              Clinical Cart
            </h3>
            <p className="text-[11px] text-slate-400 font-sans mt-0.5">Procuring products for your dental practice</p>
          </div>
          <button
            onClick={() => setIsCartOpen(false)}
            className="p-2 hover:bg-slate-50 rounded-full cursor-pointer text-slate-400 hover:text-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-grow overflow-y-auto p-6 space-y-4">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6">
              <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mb-4">
                <ShoppingCart className="w-8 h-8" />
              </div>
              <h4 className="text-sm font-bold text-slate-700">Your Cart is Empty</h4>
              <p className="text-xs text-slate-400 max-w-xs mt-1 font-sans">Explore our premium catalog to add clinical systems and materials to your setup.</p>
              <button
                onClick={() => { setIsCartOpen(false); }}
                className="mt-6 px-6 py-2.5 bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold rounded-full transition-all cursor-pointer shadow-sm"
              >
                Browse Products
              </button>
            </div>
          ) : (
            safeCartItems.map((item) => (
              <div key={item.id} className="flex gap-4 p-3 border border-slate-100 rounded-xl hover:shadow-[0_4px_15px_rgba(0,0,0,0.02)] transition-shadow">
                <div className="w-16 h-16 bg-[#F7FAF9] rounded-lg p-2 flex items-center justify-center flex-shrink-0 border border-slate-50">
                  {item.image && item.image.trim() !== '' ? (
                    <img src={item.image} alt={item.name} className="max-w-full max-h-full object-contain" />
                  ) : (
                    <Package className="w-6 h-6 text-slate-300" />
                  )}
                </div>
                <div className="flex-grow text-left flex flex-col justify-between py-0.5">
                  <div>
                    <span className="text-[9px] font-extrabold tracking-wider text-slate-400 uppercase font-sans">{item.category}</span>
                    <h4 className="text-xs font-bold text-slate-800 leading-snug line-clamp-1 cursor-pointer hover:text-[#006670]" onClick={() => { setIsCartOpen(false); setActiveProductId(item.id); setCurrentView('detail'); }}>{item.name}</h4>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#0F2D30] font-display">₹ {Number(item.price || 0).toLocaleString('en-IN')}</span>
                    <div className="flex items-center gap-2.5 border border-slate-100 rounded-full px-2 py-0.5 bg-slate-50">
                      <button
                        onClick={() => {
                          setCartItems(prev => (Array.isArray(prev) ? prev : []).map(c => c.id === item.id ? { ...c, qty: Math.max(1, (Number(c.qty) || 1) - 1) } : c));
                        }}
                        className="text-xs font-bold text-slate-400 hover:text-slate-700 px-1 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="text-xs font-bold text-slate-700 font-sans">{item.qty}</span>
                      <button
                        onClick={() => {
                          setCartItems(prev => (Array.isArray(prev) ? prev : []).map(c => c.id === item.id ? { ...c, qty: (Number(c.qty) || 1) + 1 } : c));
                        }}
                        className="text-xs font-bold text-slate-400 hover:text-slate-700 px-1 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setCartItems(prev => (Array.isArray(prev) ? prev.filter(c => c && c.id !== item.id) : []))}
                  className="text-xs text-slate-300 hover:text-rose-500 p-1 self-start transition-colors cursor-pointer"
                  title="Remove item"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Drawer Footer */}
        {safeCartItems.length > 0 && (
          <div className="p-6 border-t border-slate-100 bg-[#F7FAF9]">
            <div className="space-y-2 mb-4 text-left">
              <div className="flex justify-between text-xs font-bold text-slate-500 font-sans">
                <span>Items Subtotal</span>
                <span>₹ {Number(cartTotal || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-500 font-sans">
                <span>Shipping & Setup</span>
                <span className="text-emerald-500 uppercase font-black text-[10px]">Free Delivery</span>
              </div>
              <div className="border-t border-slate-200/50 pt-2 flex justify-between text-sm font-black text-slate-800">
                <span>Total Procurement Cost</span>
                <span className="text-[#006670] font-display">₹ {Number(cartTotal || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            <button
              onClick={() => { setIsCartOpen(false); setCurrentView('checkout'); window.scrollTo(0, 0); }}
              className="w-full py-3.5 rounded-full bg-[#006670] hover:bg-[#004e56] text-white text-xs tracking-wider font-extrabold uppercase transition-all shadow-md hover:shadow-premium cursor-pointer flex items-center justify-center gap-2"
            >
              Proceed to Secure Checkout
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[9px] text-slate-400 text-center font-sans mt-2">Certified medical equipment delivery with full transit warranty.</p>
          </div>
        )}
      </aside>

      {/* 11. Slide-in Mobile Navigation Drawer (Right Side) */}
      <aside
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-[320px] sm:max-w-xs bg-white shadow-2xl flex flex-col justify-between transition-transform duration-500 ease-out select-none lg:hidden
          ${isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full invisible'}`}
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <a href="#" className="transition-transform active:scale-95" onClick={(e) => { e.preventDefault(); setIsMobileMenuOpen(false); closeAllMenus(); setActiveProductId(null); setCurrentView('home'); }}>
            <FaazoLogo />
          </a>
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="p-2 hover:bg-slate-50 rounded-full cursor-pointer text-slate-400 hover:text-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable List of accordions */}
        <div className="flex-grow overflow-y-auto px-6 py-4 space-y-4">

          {/* Products Accordion */}
          <div className="border-b border-slate-100 pb-3">
            <button
              onClick={() => toggleMobileAccordion('products')}
              className="flex justify-between items-center w-full text-left font-display font-bold text-xs uppercase tracking-wider text-slate-800 py-1.5 cursor-pointer"
            >
              <span>Products</span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${mobileAccordions['products'] ? 'rotate-180' : ''}`} />
            </button>
            {mobileAccordions['products'] && (
              <div className="mt-3 pl-3 space-y-4 text-left animate-in slide-in-from-top-1 duration-200">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    closeAllMenus();
                    setCurrentView('portfolio');
                    window.scrollTo(0, 0);
                  }}
                  className="w-full flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#006670] hover:text-[#004e56] mb-2 text-left cursor-pointer"
                >
                  Explore Complete Portfolio
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {categoriesList.map(cat => (
                  <div key={cat.id}>
                    <span className="block text-[10px] font-black tracking-widest text-[#006670] uppercase mb-1.5">{cat.label}</span>
                    <ul className="space-y-1.5">
                      {cat.subCategories.map((sub, sIdx) => (
                        <li key={sIdx}>
                          <a
                            href="#products"
                            onClick={(e) => {
                              setIsMobileMenuOpen(false);
                              handleMegaMenuCategoryClick(sub.name, e);
                            }}
                            className="text-xs font-semibold text-slate-600 hover:text-[#006670] block py-1 font-sans cursor-pointer"
                          >
                            {sub.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>



          {/* Support Accordion */}
          <div className="border-b border-slate-100 pb-3">
            <button
              onClick={() => toggleMobileAccordion('support')}
              className="flex justify-between items-center w-full text-left font-display font-bold text-xs uppercase tracking-wider text-slate-800 py-1.5 cursor-pointer"
            >
              <span>Support</span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${mobileAccordions['support'] ? 'rotate-180' : ''}`} />
            </button>
            {mobileAccordions['support'] && (
              <ul className="mt-2 pl-3 space-y-2 text-left animate-in slide-in-from-top-1 duration-200">
                {supportDropdown.map((item, idx) => (
                  <li key={idx}>
                    <a
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="text-xs font-semibold text-slate-600 hover:text-[#006670] block py-1 font-sans"
                    >
                      {item.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* About Accordion */}
          <div className="border-b border-slate-100 pb-3">
            <button
              onClick={() => toggleMobileAccordion('about')}
              className="flex justify-between items-center w-full text-left font-display font-bold text-xs uppercase tracking-wider text-slate-800 py-1.5 cursor-pointer"
            >
              <span>About</span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${mobileAccordions['about'] ? 'rotate-180' : ''}`} />
            </button>
            {mobileAccordions['about'] && (
              <ul className="mt-2 pl-3 space-y-2 text-left animate-in slide-in-from-top-1 duration-200">
                {aboutDropdown.map((item, idx) => (
                  <li key={idx}>
                    <a
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="text-xs font-semibold text-slate-600 hover:text-[#006670] block py-1 font-sans"
                    >
                      {item.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

        </div>

        {/* Mobile menu account / help CTA at bottom */}
        {isAuthenticated && user ? (
          <div className="p-6 bg-slate-50 border-t border-slate-100 text-left">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-extrabold uppercase text-sm select-none">
                {user.full_name.charAt(0)}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">{user.full_name}</h4>
                <p className="text-[10px] text-slate-400 font-sans">{user.email}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  if (user.role === 'dealer') {
                    setCurrentView('dealer-portal');
                  } else {
                    setCurrentView('my-orders');
                  }
                  window.scrollTo(0, 0);
                }}
                className="flex-grow py-2 rounded-lg bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold uppercase transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                {user.role === 'dealer' ? 'Dealer Portal' : 'Go to Portal'}
              </button>
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  logout();
                }}
                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition-all cursor-pointer flex items-center justify-center"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-slate-50 border-t border-slate-100 text-left">
            <h4 className="text-xs font-bold text-slate-800 mb-1">Welcome to FAAZO</h4>
            <p className="text-[10px] text-slate-400 mb-4">Sign in to check orders, warranty, and special dentist or B2B pricing.</p>
            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenLoginModal();
              }}
              className="w-full py-2.5 rounded-full bg-[#006670] hover:bg-[#004e56] text-white text-xs font-bold uppercase transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              Sign In / Register
            </button>
          </div>
        )}
      </aside>
    </>
  );
};

export default Navbar;

