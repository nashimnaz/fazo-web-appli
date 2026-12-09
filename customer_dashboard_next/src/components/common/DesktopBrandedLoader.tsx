import React from 'react';

interface DesktopBrandedLoaderProps {
  tagline?: string;
}

/**
 * Dedicated desktop/widescreen loading layout (16:9 clinical illustration).
 */
export const DesktopBrandedLoader: React.FC<DesktopBrandedLoaderProps> = ({
  tagline = 'Everything you love, delivered.',
}) => {
  return (
    <div className="relative hidden h-full w-full items-center justify-center overflow-hidden md:flex">
      {/* Stage 1: Wide 16:9 clinical illustration fades in smoothly */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading/desktop-clinical-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center faazo-bg-fade"
      />

      {/* Stage 2 & 3: Centered official FAAZO logo + refined indicator */}
      <div className="relative z-10 flex max-w-[380px] flex-col items-center justify-center px-8 text-center">
        <div className="flex h-[64px] w-[224px] items-center justify-center faazo-logo-appear">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/faazo-logo.png"
            alt="FAAZO"
            width={224}
            height={64}
            loading="eager"
            decoding="async"
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="mt-5 flex flex-col items-center faazo-indicator-appear">
          <div
            aria-hidden="true"
            className="relative h-[2px] w-[144px] overflow-hidden rounded-full bg-[#006670]/15"
          >
            <div className="h-full w-1/2 rounded-full bg-[#006670] faazo-hairline-sweep" />
          </div>

          {tagline && (
            <p className="mt-3.5 text-[13.5px] font-medium tracking-[0.025em] text-[#2D6066]">
              {tagline}
            </p>
          )}

          <div className="mt-4 flex items-center justify-center gap-2" aria-hidden="true">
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

export default DesktopBrandedLoader;
