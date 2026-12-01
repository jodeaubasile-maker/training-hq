import type { FoodRow } from '../domain/describe';

export type FoodTable = { source: string; version: string; foods: FoodRow[] };
let cache: Promise<FoodTable> | null = null;

/** The CIQUAL table ships with the app (public/ciqual.json) and is cached offline by the service worker. */
export function loadFoodTable(): Promise<FoodTable> {
  if (!cache) {
    cache = fetch(new URL('./ciqual.json', location.href.split('#')[0]).href)
      .then((r) => { if (!r.ok) throw new Error(`food table ${r.status}`); return r.json() as Promise<FoodTable>; })
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}
