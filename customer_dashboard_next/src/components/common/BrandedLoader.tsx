import React from 'react';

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
      className={`fixed inset-0 z-[300] flex items-center justify-center overflow-hidden bg-[#F3FAFA] select-none transition-opacity ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${className}`}
      style={{
        transitionDuration: '400ms',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Mobile / Portrait: full-bleed clinical illustration */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="md:hidden absolute inset-0 h-full w-full object-cover object-center pointer-events-none faazo-bg-settle"
      />

      {/* Desktop / Wide Screens: full-bleed 16:9 clinical illustration */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading-bg-desktop.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="hidden md:block absolute inset-0 h-full w-full object-cover object-center pointer-events-none faazo-bg-settle"
      />

      {/* Centered Animated FAAZO Logo + Lettering, Progress Line, Description & Dots */}
      <div className="relative z-10 flex max-w-[320px] flex-col items-center justify-center px-6 text-center">
        <div className="faazo-logo-enter">
          <div className="relative flex h-[54px] w-[184px] items-center justify-center overflow-hidden sm:h-[60px] sm:w-[210px] faazo-logo-breathe">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/faazo-logo.png"
              alt="FAAZO Logo"
              width={210}
              height={60}
              loading="eager"
              decoding="async"
              className="max-h-full max-w-full object-contain"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -bottom-2 left-0 w-12 bg-white/45 faazo-logo-shimmer"
            />
          </div>
        </div>

        <div
          aria-hidden="true"
          className="mt-4 h-[2.5px] w-[136px] overflow-hidden rounded-full bg-[#006670]/15 faazo-bar-reveal"
        >
          <div className="h-full w-full rounded-full bg-[#006670] faazo-progress-fill" />
        </div>

        {tagline && (
          <div className="faazo-tagline-enter">
            <p className="mt-3.5 text-[13.5px] font-medium text-[#2D6066] sm:text-[14px] faazo-tagline-breathe">
              {tagline}
            </p>
          </div>
        )}

        <div className="mt-5 flex items-center justify-center gap-2" aria-hidden="true">
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '180ms' }}
          />
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '360ms' }}
          />
        </div>
      </div>
    </div>
  );
};

export default BrandedLoader;
