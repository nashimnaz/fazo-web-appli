'use client';

import React, { useState } from 'react';
import { getAbsoluteImageUrl } from '@/lib/api';
import {
  BrandColtene,
  BrandDentsply,
  BrandIvoclar,
  BrandNSK,
  BrandPlanmeca,
  BrandWoodpecker,
} from './DentalIcons';

interface BrandLogoGraphicProps {
  name: string;
  slug?: string;
  logoUrl?: string | null;
  className?: string;
}

function renderBuiltInBrandLogo(name: string, slug?: string) {
  const key = `${slug || ''} ${name || ''}`.toLowerCase();

  if (key.includes('waldent')) {
    return (
      <svg viewBox="0 0 120 72" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full max-h-14">
        <path d="M26 14 L38 42 L50 18 L60 18 L72 42 L84 14 H95 L77 52 H67 L55 29 L43 52 H33 L15 14 H26 Z" fill="#1E4B9E" opacity="0.22" />
        <path d="M28 12 L41 44 L54 18 L66 18 L79 44 L92 12 H102 L84 52 H74 L60 26 L46 52 H36 L18 12 H28 Z" fill="#17479E" />
        <text x="60" y="66" textAnchor="middle" fill="#17479E" fontSize="11" fontWeight="800" fontFamily="sans-serif" letterSpacing="1.2">
          • WALDENT •
        </text>
      </svg>
    );
  }

  if (key.includes('nsk')) {
    return <BrandNSK />;
  }

  if (key.includes('dentsply')) {
    return <BrandDentsply />;
  }

  if (key.includes('woodpecker')) {
    return <BrandWoodpecker />;
  }

  if (key.includes('ivoclar')) {
    return <BrandIvoclar />;
  }

  if (key.includes('planmeca')) {
    return <BrandPlanmeca />;
  }

  if (key.includes('coltene')) {
    return <BrandColtene />;
  }

  if (key === 'gc' || key.includes('gc dental') || key.startsWith('gc ')) {
    return (
      <svg viewBox="0 0 120 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full max-h-10">
        <rect x="8" y="18" width="10" height="4" transform="skewX(-18)" fill="#0F7B4F" />
        <text x="58" y="29" textAnchor="middle" fill="#0F7B4F" fontSize="24" fontWeight="900" fontStyle="italic" fontFamily="sans-serif">
          &apos;GC&apos;
        </text>
        <rect x="94" y="18" width="10" height="4" transform="skewX(-18)" fill="#0F7B4F" />
      </svg>
    );
  }

  if (key.includes('3m')) {
    return (
      <svg viewBox="0 0 100 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full max-h-11">
        <text x="50" y="34" textAnchor="middle" fill="#DC2626" fontSize="34" fontWeight="900" fontFamily="sans-serif" letterSpacing="-2">
          3M
        </text>
      </svg>
    );
  }

  if (key.includes('vatech')) {
    return (
      <svg viewBox="0 0 120 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full max-h-10">
        <path d="M10 12 L20 32 L30 12 H24 L20 22 L16 12 H10 Z" fill="#006670" />
        <text x="72" y="28" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="900" fontFamily="sans-serif" letterSpacing="1.4">
          VATECH
        </text>
      </svg>
    );
  }

  if (key.includes('mani')) {
    return (
      <svg viewBox="0 0 110 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full max-h-10">
        <rect x="8" y="10" width="94" height="24" rx="4" fill="#0B3B75" />
        <text x="55" y="27" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="900" fontFamily="sans-serif" letterSpacing="2">
          MANI
        </text>
      </svg>
    );
  }

  // Stylized brand monogram emblem for any other catalog brand without an uploaded raster logo
  const initials = (name || 'B')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="w-12 h-12 rounded-xl bg-[#006670]/10 border border-[#006670]/20 flex items-center justify-center">
      <span className="text-base font-black tracking-wider text-[#006670] font-display">
        {initials || 'FZ'}
      </span>
    </div>
  );
}

/**
 * Displays a crisp brand logo image (from uploaded override/catalog logo URL)
 * or falls back cleanly to crisp built-in vector logos without rendering plain text names.
 */
export const BrandLogoGraphic: React.FC<BrandLogoGraphicProps> = ({
  name,
  slug,
  logoUrl,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = logoUrl && !imgFailed ? getAbsoluteImageUrl(logoUrl) : '';

  if (resolvedUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolvedUrl}
        alt={name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-105 ${className}`}
      />
    );
  }

  return (
    <div className={`w-full h-full flex items-center justify-center ${className}`}>
      {renderBuiltInBrandLogo(name, slug)}
    </div>
  );
};
