import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import MostSearchedProductsClient from '@/components/store/MostSearchedProductsClient';

export const metadata: Metadata = {
  title: 'Most Searched Products | FAAZO Dental Marketplace',
  description: 'Discover the dental products professionals are searching for across clinical handpieces, restorative materials, and dental equipment.',
  keywords: [
    'Most Searched Dental Products',
    'Popular Dental Equipment Searches',
    'FAAZO Most Searched',
  ],
  openGraph: {
    title: 'Most Searched Products | FAAZO',
    description: 'Discover the dental products professionals are searching for.',
    type: 'website',
    url: 'https://faazo.in/most-searched',
    siteName: 'FAAZO Dental Marketplace',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Most Searched Products | FAAZO',
    description: 'Discover the dental products professionals are searching for.',
  },
};

export default function MostSearchedProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <MostSearchedProductsClient />
    </Suspense>
  );
}
