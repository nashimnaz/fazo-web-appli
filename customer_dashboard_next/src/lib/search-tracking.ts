'use client';

import { api } from '@/lib/api';

const SEARCH_ORIGIN_STORAGE_KEY = 'faazo_search_origin';
const SEARCH_ORIGIN_TTL_MS = 5 * 60 * 1000;

interface SearchOriginState {
  productRef: string;
  query: string;
  ts: number;
}

/**
 * Record a customer click on a product inside search results or header autocomplete
 * and stash transient non-PII origin context so the target PDP can count post-search visits.
 */
export function trackSearchClick(
  productIdOrSlug: string,
  query: string,
  resultRank: number = 0
): void {
  if (typeof window === 'undefined' || !productIdOrSlug) return;
  const trimmedQuery = (query || '').trim();

  try {
    const origin: SearchOriginState = {
      productRef: String(productIdOrSlug),
      query: trimmedQuery,
      ts: Date.now(),
    };
    window.sessionStorage.setItem(SEARCH_ORIGIN_STORAGE_KEY, JSON.stringify(origin));
  } catch {
    // Ignore storage quota / private mode issues cleanly
  }

  api
    .post('homepage/most-searched/track/', {
      product_id: String(productIdOrSlug),
      event_type: 'search_click',
      query: trimmedQuery,
      result_rank: resultRank,
    })
    .catch(() => {});
}

/**
 * Record a post-search product detail visit/selection once when the customer lands
 * on the product page from a recent search click.
 */
export function trackPostSearchVisitIfApplicable(
  productSlugOrId?: string | null,
  resolvedProductId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(SEARCH_ORIGIN_STORAGE_KEY);
    if (!raw) return;

    const parsed: SearchOriginState = JSON.parse(raw);
    const isFresh = parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts <= SEARCH_ORIGIN_TTL_MS;
    if (!isFresh) {
      window.sessionStorage.removeItem(SEARCH_ORIGIN_STORAGE_KEY);
      return;
    }

    const candidates = [productSlugOrId, resolvedProductId].filter(Boolean).map(String);
    if (!candidates.includes(String(parsed.productRef))) {
      return;
    }

    window.sessionStorage.removeItem(SEARCH_ORIGIN_STORAGE_KEY);
    api
      .post('homepage/most-searched/track/', {
        product_id: resolvedProductId || productSlugOrId,
        event_type: 'search_visit',
        query: parsed.query || '',
      })
      .catch(() => {});
  } catch {
    // Ignore malformed storage state
  }
}
