import React from 'react';

interface MobileBrandedLoaderProps {
  tagline?: string;
}

/**
 * Dedicated mobile-browser loading layout (9:16 portrait clinical illustration
 * with safe-area padding and dvh viewport lock to prevent mobile scroll/shifts).
 */
export const MobileBrandedLoader: React.FC<MobileBrandedLoaderProps> = ({
  tagline = 'Everything you love, delivered.',
}) => {
  return (
    <div
      className="relative flex h-[100dvh] w-full max-w-[100vw] items-center justify-center overflow-hidden md:hidden"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(20px, env(safe-area-inset-left))',
        paddingRight: 'max(20px, env(safe-area-inset-right))',
      }}
    >
      {/* Stage 1: Portrait 9:16 clinical background fades in cleanly */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading/mobile-clinical-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center faazo-bg-fade"
      />

      {/* Stage 2 & 3: Responsive mobile logo proportions & lightweight indicator */}
      <div className="relative z-10 flex w-full max-w-[260px] flex-col items-center justify-center text-center">
        <div className="flex h-[50px] w-[176px] items-center justify-center sm:h-[54px] sm:w-[192px] faazo-logo-appear">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/faazo-logo.png"
            alt="FAAZO"
            width={192}
            height={54}
            loading="eager"
            decoding="async"
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="mt-4 flex flex-col items-center faazo-indicator-appear">
          <div
            aria-hidden="true"
            className="relative h-[2px] w-[112px] overflow-hidden rounded-full bg-[#006670]/15"
          >
            <div className="h-full w-1/2 rounded-full bg-[#006670] faazo-hairline-sweep" />
          </div>

          {tagline && (
            <p className="mt-3 text-[12.5px] font-medium tracking-[0.02em] text-[#2D6066] sm:text-[13px]">
              {tagline}
            </p>
          )}

          <div className="mt-3.5 flex items-center justify-center gap-1.5" aria-hidden="true">
            <span
              className="h-[6px] w-[6px] rounded-full bg-[#006670] faazo-dot-pulse"
              style={{ animationDelay: '0ms' }}
            />
            <span
              className="h-[6px] w-[6px] rounded-full bg-[#006670] faazo-dot-pulse"
              style={{ animationDelay: '180ms' }}
            />
            <span
              className="h-[6px] w-[6px] rounded-full bg-[#006670] faazo-dot-pulse"
              style={{ animationDelay: '360ms' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default MobileBrandedLoader;
