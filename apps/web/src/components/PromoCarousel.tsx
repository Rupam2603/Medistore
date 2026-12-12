'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api';

export interface PromoBannerItem {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  badge?: string | null;
  imageUrl: string;
  ctaLabel?: string | null;
  ctaLink?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export function PromoCarousel({ banners }: { banners: PromoBannerItem[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    if (active >= banners.length) {
      setActive(0);
    }
  }, [banners.length, active]);

  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length, paused]);

  if (banners.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200/70 bg-white/60 px-5 py-4">
        <span className="inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-800">
          Licensed Pharmacy • West Bengal
        </span>
        <h1 className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
          Verified Medicines, Delivered Same Day
        </h1>
      </div>
    );
  }

  const prev = () => setActive((i) => (i - 1 + banners.length) % banners.length);
  const next = () => setActive((i) => (i + 1) % banners.length);

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-white/80 bg-white/75 shadow-[0_6px_24px_rgba(15,23,42,0.05)] touch-pan-y"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touchStartX === null || banners.length <= 1) return;
        const delta = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
        if (delta > 40) prev();
        else if (delta < -40) next();
        setTouchStartX(null);
      }}
    >
      <div
        className="flex transition-transform duration-700 ease-out"
        style={{ transform: `translateX(-${active * 100}%)` }}
      >
        {banners.map((banner) => {
          const hasCaption = Boolean(banner.title || banner.subtitle || banner.badge || banner.ctaLabel);
          return (
            <div key={banner.id} className="w-full shrink-0 flex flex-col">
              <div className="relative h-40 sm:h-48 md:h-52 w-full overflow-hidden bg-slate-100">
                <img
                  src={resolveMediaUrl(banner.imageUrl)}
                  alt={banner.title || 'Promotional Offer'}
                  className="h-full w-full object-cover object-center block"
                />
              </div>

              {hasCaption && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 border-t border-slate-200/60 bg-white/85 backdrop-blur px-3 sm:px-4 py-2.5 sm:py-2">
                  <div className="flex flex-wrap sm:flex-nowrap flex-1 items-center gap-1.5 sm:gap-2 min-w-0">
                    {banner.badge && (
                      <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2 sm:px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                        {banner.badge}
                      </span>
                    )}
                    {banner.title && (
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-1">
                        {banner.title}
                      </span>
                    )}
                    {banner.subtitle && (
                      <span className="hidden lg:inline text-xs text-slate-500 truncate">
                        • {banner.subtitle}
                      </span>
                    )}
                  </div>
                  {banner.ctaLabel && (
                    <a
                      href={banner.ctaLink || '#catalogue'}
                      className="inline-flex shrink-0 self-start sm:self-auto items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 transition"
                    >
                      {banner.ctaLabel}
                      <ArrowRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {banners.length > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            aria-label="Previous promotion"
            className="hidden sm:flex absolute left-2.5 top-[42%] -translate-y-1/2 z-20 h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 backdrop-blur text-slate-800 shadow-sm hover:bg-white transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Next promotion"
            className="hidden sm:flex absolute right-2.5 top-[42%] -translate-y-1/2 z-20 h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 backdrop-blur text-slate-800 shadow-sm hover:bg-white transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 bg-white/80 py-1.5">
            {banners.map((b, idx) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActive(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === active ? 'w-5 bg-slate-900' : 'w-1.5 bg-slate-300 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
