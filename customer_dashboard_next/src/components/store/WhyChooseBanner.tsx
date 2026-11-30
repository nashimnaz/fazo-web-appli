'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Truck, Users, Headphones, ArrowRight } from 'lucide-react';

const WhyChooseBanner: React.FC = () => {
  return (
    <>
      {/* Desktop view */}
      <section className="hidden md:block w-full py-4 px-6 select-none bg-[#F8FAFC]">
        <div className="relative max-w-[1160px] mx-auto overflow-hidden rounded-[2rem] bg-[#EAF8F8] backdrop-blur-2xl py-3 px-6 lg:py-3.5 lg:px-8 border border-[#E2E8F0]/80 shadow-[0_8px_24px_-8px_rgba(0,95,99,0.06)] ring-1 ring-slate-900/5">

          {/* Ambient Glass Glow Orbs */}
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-[#005F63]/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-48 h-48 bg-[#45AFED]/15 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-16 bg-[#0B7C80]/10 rounded-full blur-2xl pointer-events-none" />

          {/* Content Track */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 w-full">
            <div className="flex flex-wrap items-center gap-x-6 lg:gap-x-8 gap-y-2 text-slate-800 text-[13px] font-semibold">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#005F63]/10 flex items-center justify-center border border-[#005F63]/20 shadow-2xs">
                  <ShieldCheck className="w-4 h-4 text-[#005F63] stroke-[2.2]" />
                </div>
                <span className="text-slate-800 font-bold tracking-tight">100% Genuine Products</span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#005F63]/10 flex items-center justify-center border border-[#005F63]/20 shadow-2xs">
                  <Truck className="w-4 h-4 text-[#005F63] stroke-[2.2]" />
                </div>
                <span className="text-slate-800 font-bold tracking-tight">Pan India Delivery</span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#005F63]/10 flex items-center justify-center border border-[#005F63]/20 shadow-2xs">
                  <Users className="w-4 h-4 text-[#005F63] stroke-[2.2]" />
                </div>
                <span className="text-slate-800 font-bold tracking-tight">Trusted by 500+ Clinics</span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#005F63]/10 flex items-center justify-center border border-[#005F63]/20 shadow-2xs">
                  <Headphones className="w-4 h-4 text-[#005F63] stroke-[2.2]" />
                </div>
                <span className="text-slate-800 font-bold tracking-tight">Expert Customer Support</span>
              </div>
            </div>

            {/* Glass CTA Button */}
            <Link
              href="/products"
              className="group inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#005F63] hover:bg-[#0B7C80] text-white text-xs sm:text-sm font-bold shadow-[0_3px_14px_0_rgba(0,95,99,0.2)] hover:shadow-[0_5px_18px_0_rgba(0,95,99,0.28)] transition-all duration-300 select-none cursor-pointer shrink-0"
            >
              <span>Explore Now</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>

      {/* Mobile view */}
      <section className="block md:hidden w-full py-4 px-4 select-none bg-[#F8FAFC]" id="why-choose-banner-mobile">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-emerald-50/90 via-white/85 to-teal-50/90 backdrop-blur-xl p-4 border border-white/90 shadow-[0_8px_24px_-6px_rgba(0,102,112,0.06)] ring-1 ring-slate-900/5">

          {/* Mobile Ambient Orbs */}
          <div className="absolute -top-16 -left-16 w-36 h-36 bg-[#006670]/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-36 h-36 bg-emerald-400/15 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-start gap-3 text-slate-800 text-xs font-semibold w-full">
            <div className="flex items-center gap-2.5 w-full">
              <div className="w-7 h-7 rounded-lg bg-[#006670]/10 flex items-center justify-center border border-[#006670]/20">
                <ShieldCheck className="w-3.5 h-3.5 text-[#006670] stroke-[2.2]" />
              </div>
              <span className="text-slate-800 font-bold">100% Genuine Products</span>
            </div>

            <div className="flex items-center gap-2.5 w-full">
              <div className="w-7 h-7 rounded-lg bg-[#006670]/10 flex items-center justify-center border border-[#006670]/20">
                <Truck className="w-3.5 h-3.5 text-[#006670] stroke-[2.2]" />
              </div>
              <span className="text-slate-800 font-bold">Pan India Delivery</span>
            </div>

            <div className="flex items-center gap-2.5 w-full">
              <div className="w-7 h-7 rounded-lg bg-[#006670]/10 flex items-center justify-center border border-[#006670]/20">
                <Users className="w-3.5 h-3.5 text-[#006670] stroke-[2.2]" />
              </div>
              <span className="text-slate-800 font-bold">Trusted by 500+ Clinics</span>
            </div>

            <div className="flex items-center gap-2.5 w-full">
              <div className="w-7 h-7 rounded-lg bg-[#006670]/10 flex items-center justify-center border border-[#006670]/20">
                <Headphones className="w-3.5 h-3.5 text-[#006670] stroke-[2.2]" />
              </div>
              <span className="text-slate-800 font-bold">Expert Customer Support</span>
            </div>

            <Link
              href="/products"
              className="group inline-flex items-center justify-center gap-2 w-full mt-1 px-4 py-2 rounded-full bg-[#005F63] text-white text-xs font-bold shadow-[0_3px_12px_0_rgba(0,102,112,0.18)] transition-all select-none cursor-pointer"
            >
              <span>Explore Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
};

export default WhyChooseBanner;
