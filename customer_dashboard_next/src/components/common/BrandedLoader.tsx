import React from 'react';

interface BrandedLoaderProps {
  tagline?: string;
  fadingOut?: boolean;
  className?: string;
}

const DESKTOP_CORNERS = [
  {
    key: 'tl',
    className: 'top-0 left-0',
    backgroundPosition: 'left top',
    mask: 'radial-gradient(ellipse 92% 90% at 0% 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 74%, transparent 98%)',
  },
  {
    key: 'tr',
    className: 'top-0 right-0',
    backgroundPosition: 'right top',
    mask: 'radial-gradient(ellipse 92% 90% at 100% 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 74%, transparent 98%)',
  },
  {
    key: 'bl',
    className: 'bottom-0 left-0',
    backgroundPosition: 'left bottom',
    mask: 'radial-gradient(ellipse 92% 90% at 0% 100%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 74%, transparent 98%)',
  },
  {
    key: 'br',
    className: 'bottom-0 right-0',
    backgroundPosition: 'right bottom',
    mask: 'radial-gradient(ellipse 92% 90% at 100% 100%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 74%, transparent 98%)',
  },
] as const;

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
      {/* Mobile / Portrait: full-bleed attached illustration */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/loading-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="md:hidden absolute inset-0 h-full w-full object-cover object-center pointer-events-none faazo-bg-settle"
      />

      {/* Desktop / Wide Screens: radial-feathered corner strips from exact loading-bg.jpg so illustrations frame the screen without distortion */}
      <div
        aria-hidden="true"
        className="hidden md:block absolute inset-0 pointer-events-none faazo-bg-settle"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, #F5FBFB 38%, #EDF8F8 82%, #E6F5F5 100%)',
        }}
      >
        {DESKTOP_CORNERS.map((corner) => (
          <div
            key={corner.key}
            className={`absolute ${corner.className} pointer-events-none`}
            style={{
              width: 'clamp(200px, 21vw, 340px)',
              height: 'clamp(260px, 49vh, 520px)',
              backgroundImage: "url('/images/loading-bg.jpg')",
              backgroundRepeat: 'no-repeat',
              backgroundSize: '205% auto',
              backgroundPosition: corner.backgroundPosition,
              WebkitMaskImage: corner.mask,
              maskImage: corner.mask,
            }}
          />
        ))}
      </div>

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
