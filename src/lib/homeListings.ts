// The home page's "Current Listings" strip. Shared by the live island
// (FeaturedListings.astro) and the build-time fallback links in index.astro so
// both pick the same homes.
import { fetchListings, publicStatus, type ApiListing } from './api';
import { awardRank } from '../data/parade';

/** Best parade award across every parade the home is in. */
const bestAward = (l: ApiListing) =>
  Math.min(awardRank(l.parade?.award), ...(l.parades ?? []).map((p) => awardRank(p.award)));

/** Parade award winners first, in medal order (stable: the rest keep office order). */
const byAward = (listings: ApiListing[]) => [...listings].sort((a, b) => bestAward(a) - bestAward(b));

/**
 * Listings flagged Featured in the office lead; any open spots are filled with
 * the newest other listings that are still for sale, so the strip stays full as
 * featured homes sell.
 */
export async function fetchHomeListings(count = 6): Promise<ApiListing[]> {
  const featured = await fetchListings({ featured: true, perPage: count });
  if (featured.length >= count) return byAward(featured).slice(0, count);

  const featuredIds = new Set(featured.map((l) => l.id));
  // The office returns available listings first, newest first.
  const fill = (await fetchListings({ perPage: count * 4 }))
    .filter((l) => !featuredIds.has(l.id) && publicStatus(l.status, l.custom_status_group) === 'available')
    .slice(0, count - featured.length);

  return [...byAward(featured), ...byAward(fill)];
}
