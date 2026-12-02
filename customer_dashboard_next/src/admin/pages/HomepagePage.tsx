'use client';

import React, { useState } from 'react';
import { Image as ImageIcon, Tag, Award, TrendingUp, Compass, MessageSquare, Sparkles, Flame, Calendar, Search } from 'lucide-react';
import SectionHeader from '../components/SectionHeader';
import HeroManager from '../components/homepage/HeroManager';
import CategoryShowcaseManager from '../components/homepage/CategoryShowcaseManager';
import BrandShowcaseManager from '../components/homepage/BrandShowcaseManager';
import BestSellersManager from '../components/homepage/BestSellersManager';
import DailyOffersManager from '../components/homepage/DailyOffersManager';
import ExploreSolutionsAdmin from '../components/ExploreSolutionsAdmin';
import TestimonialsManager from '../components/homepage/TestimonialsManager';
import RecommendedManager from '../components/homepage/RecommendedManager';
import NewArrivalsManager from '../components/homepage/NewArrivalsManager';
import TrendingProductsManager from '../components/homepage/TrendingProductsManager';
import MostSearchedProductsManager from '../components/homepage/MostSearchedProductsManager';
import HomepageComboManager from '../components/homepage/HomepageComboManager';
import CustomProductSectionsManager from '../components/homepage/CustomProductSectionsManager';
import WebinarBannersManager from '../components/homepage/WebinarBannersManager';

// ─────────────────────────────────────────────────────────────────────────────
// Tab definitions
// ─────────────────────────────────────────────────────────────────────────────

type TabId =
  | 'hero'
  | 'categories'
  | 'new-arrivals'
  | 'trending'
  | 'most-searched'
  | 'combo-deals'
  | 'custom-product-sections'
  | 'webinar-banners'
  | 'daily-offers'
  | 'brands'
  | 'bestsellers'
  | 'solutions'
  | 'testimonials'
  | 'recommended';

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const TABS: Tab[] = [
  { id: 'hero', label: 'Hero', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'categories', label: 'Shop By Category', icon: <Tag className="w-4 h-4" /> },
  { id: 'new-arrivals', label: 'New Arrivals', icon: <Sparkles className="w-4 h-4 text-teal-600" /> },
  { id: 'trending', label: 'Trending Products', icon: <TrendingUp className="w-4 h-4 text-[#006670]" /> },
  { id: 'most-searched', label: 'Most Searched Products', icon: <Search className="w-4 h-4 text-[#006670]" /> },
  { id: 'combo-deals', label: 'Combo Deals', icon: <Tag className="w-4 h-4" /> },
  { id: 'custom-product-sections', label: 'Custom Product Sections', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'webinar-banners', label: 'Webinars & Events Banner', icon: <Calendar className="w-4 h-4 text-[#006670]" /> },
  { id: 'daily-offers', label: 'Daily Offers / Deals', icon: <Flame className="w-4 h-4 text-red-500 fill-current" /> },
  { id: 'brands', label: 'Brand Logos', icon: <Award className="w-4 h-4" /> },
  { id: 'bestsellers', label: 'Best Sellers', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'solutions', label: 'Explore Solutions', icon: <Compass className="w-4 h-4" /> },
  { id: 'testimonials', label: 'Testimonials', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'recommended', label: 'Recommended', icon: <Sparkles className="w-4 h-4" /> },
];

// ─────────────────────────────────────────────────────────────────────────────
// HomepagePage
// ─────────────────────────────────────────────────────────────────────────────

const HomepagePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('hero');

  const renderTab = () => {
    switch (activeTab) {
      case 'hero': return <HeroManager />;
      case 'categories': return <CategoryShowcaseManager />;
      case 'new-arrivals': return <NewArrivalsManager />;
      case 'trending': return <TrendingProductsManager />;
      case 'most-searched': return <MostSearchedProductsManager />;
      case 'combo-deals': return <HomepageComboManager />;
      case 'custom-product-sections': return <CustomProductSectionsManager />;
      case 'webinar-banners': return <WebinarBannersManager />;
      case 'daily-offers': return <DailyOffersManager />;
      case 'brands': return <BrandShowcaseManager />;
      case 'bestsellers': return <BestSellersManager />;
      case 'solutions': return <ExploreSolutionsAdmin />;
      case 'testimonials': return <TestimonialsManager />;
      case 'recommended': return <RecommendedManager />;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Homepage Management"
        subtitle="Control every section of the customer homepage. Changes go live immediately."
      />

      {/* Tab Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Tab Bar */}
        <div className="border-b border-slate-200 overflow-x-auto">
          <div className="flex min-w-max">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  flex items-center gap-2 px-5 py-3.5 text-sm font-semibold whitespace-nowrap
                  border-b-2 transition-all duration-150 cursor-pointer
                  ${activeTab === tab.id
                    ? 'border-[#006670] text-[#006670] bg-[#006670]/5'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                  }
                `}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {renderTab()}
        </div>
      </div>
    </div>
  );
};

export default HomepagePage;
