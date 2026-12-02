import { Star } from 'lucide-react';

export function EmptyProductRating({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 text-[10px] font-medium text-slate-500 ${className}`} aria-label="0.0 out of 5, 0 Reviews">
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => <Star key={star} className="h-3 w-3 fill-none stroke-slate-400" />)}
      </span>
      <span className="whitespace-nowrap">0.0 · 0 Reviews</span>
    </span>
  );
}
