import { db } from './db';
import type { Food } from './types';

export class FoodDbDisabledError extends Error {
  constructor() { super('Food database is turned off in Settings'); }
}

type OffProduct = { product_name?: string; brands?: string; code?: string; nutriments?: Record<string, number> };

function toFood(p: OffProduct): Food | null {
  const n = p.nutriments ?? {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : undefined);
  if (!p.product_name || kcal === undefined) return null;
  const now = new Date().toISOString();
  return {
    id: `off-${p.code ?? p.product_name}`, createdAt: now, updatedAt: now, source: 'import',
    name: [p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' · '),
    kcal: Math.round(kcal), protein: Math.round((n.proteins_100g ?? 0) * 10) / 10, carbs: Math.round((n.carbohydrates_100g ?? 0) * 10) / 10, fat: Math.round((n.fat_100g ?? 0) * 10) / 10,
    per: '100g', barcode: p.code ?? null, favourite: false,
  };
}

async function ensureEnabled() {
  const s = await db.settings.get('app');
  if (!s?.foodDbEnabled) throw new FoodDbDisabledError();
}

/** Open Food Facts (free, no key). Only called when the user has enabled it; sends only the search text or barcode. */
export const foodApi = {
  async search(q: string): Promise<Food[]> {
    await ensureEnabled();
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=product_name,brands,code,nutriments`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Food search failed (${res.status})`);
    const data = (await res.json()) as { products?: OffProduct[] };
    return (data.products ?? []).map(toFood).filter((f): f is Food => !!f);
  },
  async byBarcode(code: string): Promise<Food | null> {
    await ensureEnabled();
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,code,nutriments`);
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: number; product?: OffProduct };
    return data.status === 1 && data.product ? toFood({ ...data.product, code }) : null;
  },
};
