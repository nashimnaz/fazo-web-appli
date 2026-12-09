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
      className={`fixed inset-0 z-[300] flex items-center justify-center overflow-hidden bg-[#F3FAFA] select-none transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${className}`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Attached soft teal & white illustrated background */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
      />

      {/* Centered FAAZO Logo, Tagline & Minimal Teal Dots */}
      <div className="relative z-10 flex max-w-[290px] flex-col items-center justify-center px-6 text-center">
        <div className="flex h-[46px] w-[168px] items-center justify-center sm:h-[54px] sm:w-[196px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/faazo-logo.png"
            alt="FAAZO Logo"
            width={196}
            height={54}
            loading="eager"
            decoding="async"
            className="max-h-full max-w-full object-contain"
          />
        </div>

        {tagline && (
          <p className="mt-3.5 text-[13px] font-medium tracking-[0.02em] text-[#2D6066] sm:text-[13.5px]">
            {tagline}
          </p>
        )}

        <div className="mt-5 flex items-center justify-center gap-2" aria-hidden="true">
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '160ms' }}
          />
          <span
            className="h-[7px] w-[7px] rounded-full bg-[#006670] faazo-dot-pulse"
            style={{ animationDelay: '320ms' }}
          />
        </div>
      </div>
    </div>
  );
};

export default BrandedLoader;
