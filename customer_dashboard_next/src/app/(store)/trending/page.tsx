import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import TrendingProductsClient from '@/components/store/TrendingProductsClient';

export const metadata: Metadata = {
  title: 'Trending Products | FAAZO Dental Marketplace',
  description: 'Discover what dental professionals are shopping for. High-demand clinical dental equipment and supplies.',
  keywords: [
    'Trending Dental Products',
    'Popular Dental Equipment',
    'FAAZO Trending',
  ],
  openGraph: {
    title: 'Trending Products | FAAZO',
    description: 'Discover what dental professionals are shopping for.',
    type: 'website',
    url: 'https://faazo.in/trending',
    siteName: 'FAAZO Dental Marketplace',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Trending Products | FAAZO',
    description: 'Discover what dental professionals are shopping for.',
  },
};

export default function TrendingProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <TrendingProductsClient />
    </Suspense>
  );
}
