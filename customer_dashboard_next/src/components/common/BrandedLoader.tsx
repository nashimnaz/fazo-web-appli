import React from 'react';
import DesktopBrandedLoader from './DesktopBrandedLoader';
import MobileBrandedLoader from './MobileBrandedLoader';

interface BrandedLoaderProps {
  tagline?: string;
  fadingOut?: boolean;
  className?: string;
}

export const BrandedLoader: React.FC<BrandedLoaderProps> = ({
  tagline = 'Everything you love, delivered.',
  fadingOut = false,
  className = '',
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading FAAZO"
      className={`fixed inset-0 z-[300] h-[100dvh] w-full max-w-[100vw] overflow-hidden bg-[#F3FAFA] select-none transition-opacity ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${className}`}
      style={{ transitionDuration: '350ms' }}
    >
      <MobileBrandedLoader tagline={tagline} />
      <DesktopBrandedLoader tagline={tagline} />
    </div>
  );
};

export default BrandedLoader;
