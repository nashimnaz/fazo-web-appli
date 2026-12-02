import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import NewArrivalsClient from '@/components/store/NewArrivalsClient';

export const metadata: Metadata = {
  title: 'New Arrivals | FAAZO Dental Marketplace',
  description: 'Explore the latest additions to our dental catalogue. Premium dental equipment, handpieces, and clinical essentials.',
  keywords: [
    'New Arrivals',
    'Dental Products',
    'New Dental Equipment',
    'Latest Clinical Essentials',
    'FAAZO Marketplace',
  ],
  openGraph: {
    title: 'New Arrivals | FAAZO',
    description: 'Explore the latest additions to our dental catalogue.',
    type: 'website',
    url: 'https://faazo.in/new-arrivals',
    siteName: 'FAAZO Dental Marketplace',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'New Arrivals | FAAZO',
    description: 'Explore the latest additions to our dental catalogue.',
  },
};

export default function NewArrivalsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <NewArrivalsClient />
    </Suspense>
  );
}
