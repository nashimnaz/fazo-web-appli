'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { ChevronRight, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { ShopByBrandCard, ShopByBrandItem } from './ShopByBrandCard';
import { ShopByBrandSectionSettings } from './ShopByBrand';

export default function ShopByBrandClient() {
  const [settings, setSettings] = useState<ShopByBrandSectionSettings>({
    title: 'Shop by Brand',
    show_product_count: true,
    bg_color: '#FAFAF7',
  });
  const [brands, setBrands] = useState<ShopByBrandItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'az' | 'products'>('order');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('homepage/shop-by-brand/all/')
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data ?? res.data;
        if (payload && typeof payload === 'object') {
          if (payload.settings) setSettings(payload.settings);
          if (Array.isArray(payload.brands)) setBrands(payload.brands);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredBrands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = brands.filter((b) =>
      q ? b.brand_name.toLowerCase().includes(q) : true
    );
    if (sortBy === 'az') {
      return [...list].sort((a, b) => a.brand_name.localeCompare(b.brand_name));
    }
    if (sortBy === 'products') {
      return [...list].sort((a, b) => (b.product_count || 0) - (a.product_count || 0));
    }
    return list;
  }, [brands, searchQuery, sortBy]);

  return (
    <div
      className="min-h-screen pb-24 pt-[108px] lg:pt-[144px] select-none font-sans text-slate-800"
      style={{ backgroundColor: settings.bg_color || '#FAFAF7' }}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500 mb-5">
          <Link href="/" className="hover:text-[#006670] transition-colors font-medium">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-slate-900">{settings.title || 'Shop by Brand'}</span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#006670] shrink-0" />
            <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-black text-slate-900 tracking-tight font-display">
              {settings.title || 'Shop by Brand'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Find a brand..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'order' | 'az' | 'products')}
              aria-label="Sort brands"
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006670]"
            >
              <option value="order">Featured Order</option>
              <option value="az">Name: A to Z</option>
              <option value="products">Most Products</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {[...Array(12)].map((_, idx) => (
              <div
                key={idx}
                className="h-[136px] bg-white rounded-xl border border-slate-200/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredBrands.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <p className="text-sm font-bold text-slate-800">No matching brands available</p>
            <p className="text-xs text-slate-500 mt-1">
              {searchQuery
                ? 'Try a different brand name or clear your search filter.'
                : 'No brands with active published products are currently configured.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {filteredBrands.map((brandItem, idx) => (
              <ShopByBrandCard
                key={`${brandItem.id}-${idx}`}
                item={brandItem}
                showProductCount={settings.show_product_count !== false}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
