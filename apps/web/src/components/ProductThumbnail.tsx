import React from 'react';
import { Pill } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api';

interface ProductThumbnailProps {
  src?: string | null;
  alt: string;
  className?: string;
}

/** Displays a clean product photo inside a subtle frosted frame with fallback icon. */
export function ProductThumbnail({ src, alt, className = 'h-36 w-full' }: ProductThumbnailProps) {
  const resolved = resolveMediaUrl(src);
  if (!resolved) {
    return (
      <div className={`flex items-center justify-center rounded-2xl border border-slate-200/60 bg-white/50 text-slate-300 ${className}`}>
        <Pill className="h-7 w-7" />
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center overflow-hidden rounded-2xl bg-transparent p-2 ${className}`}>
      <img
        src={resolved}
        alt={alt}
        className="h-full w-full object-contain mix-blend-multiply"
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
