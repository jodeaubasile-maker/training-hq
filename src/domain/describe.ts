/**
 * "Describe what you ate" — turns text like "a beer and 3 oysters" into food items, matched against
 * the CIQUAL food-composition table (per 100 g). Pure functions; no network, no AI.
 */

/** One CIQUAL food, per 100 g: code, French and English names, kcal, protein, carbohydrates, fat. */
export type FoodRow = { c: string; fr: string; en: string; kcal: number; p: number; cg: number; f: number };
export type ParsedItem = { raw: string; qty: number; unit: Unit | null; words: string[] };
export type Unit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'pint' | 'glass' | 'slice' | 'bowl' | 'cup' | 'can' | 'bottle' | 'spoon';
export type Match = { food: FoodRow; score: number; confident: boolean };
export type SizeOption = { label: string; grams: number };
export type Amount =
  | { grams: number; portion?: { per: number; label: string } }
  | { grams: null; question: { kind: 'size'; options: SizeOption[] } | { kind: 'grams' } };

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe');
const singular = (w: string) => (w.length > 3 && /[sx]$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, un: 1, une: 1, two: 2, deux: 2, three: 3, trois: 3, four: 4, quatre: 4, five: 5, cinq: 5,
  six: 6, half: 0.5, demi: 0.5, demie: 0.5, some: 1, quelques: 2, few: 2, couple: 2,
};
const UNITS: [RegExp, Unit][] = [
  [/^(g|gr|grams?|grammes?)$/, 'g'], [/^(kg|kilos?)$/, 'kg'], [/^(ml)$/, 'ml'], [/^(cl)$/, 'cl'], [/^(l|litres?|liters?)$/, 'l'],
  [/^(pints?|pintes?)$/, 'pint'], [/^(glass|glasses|verres?)$/, 'glass'], [/^(slices?|tranches?)$/, 'slice'],
  [/^(bowls?|bols?)$/, 'bowl'], [/^(cups?|tasses?|mugs?)$/, 'cup'], [/^(cans?|canettes?)$/, 'can'],
  [/^(bottles?|bouteilles?)$/, 'bottle'], [/^(spoons?|tbsp|tsp|cuilleres?|cs|cc)$/, 'spoon'],
];
const STOP = new Set(['of', 'de', 'd', 'du', 'des', 'la', 'le', 'les', 'l', 'the', 'with', 'avec', 'my', 'mon', 'ma', 'piece', 'pieces', 'morceau', 'morceaux', 'x']);

const unitOf = (w: string): Unit | null => UNITS.find(([re]) => re.test(w))?.[1] ?? null;

export function parseDescription(text: string): ParsedItem[] {
  return fold(text)
    .split(/\s*(?:,|;|\+|\band\b|\bet\b|\bwith\b|\bavec\b|\n)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw) => {
      let tokens = raw.replace(/(\d)([a-z])/g, '$1 $2').replace(/d'/g, 'de ').split(/[^a-z0-9./]+/).filter(Boolean);
      let qty: number | null = null;
      let unit: Unit | null = null;
      const words: string[] = [];
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (/^\d+([.,]\d+)?$/.test(t) || /^\d+\/\d+$/.test(t)) {
          const n = t.includes('/') ? Number(t.split('/')[0]) / Number(t.split('/')[1]) : Number(t.replace(',', '.'));
          qty = qty === null ? n : qty * n;
          continue;
        }
        if (NUMBER_WORDS[t] !== undefined && words.length === 0) { qty = qty === null ? NUMBER_WORDS[t] : qty * NUMBER_WORDS[t]; continue; }
        const u = unitOf(t);
        if (u && !unit && words.length === 0) { unit = u; continue; }
        if (STOP.has(t)) continue;
        words.push(singular(t));
      }
      tokens = [];
      return { raw: raw.trim(), qty: qty ?? 1, unit, words };
    })
    .filter((p) => p.words.length > 0);
}

const nameTokens = (f: FoodRow) => [...new Set(fold(`${f.fr} ${f.en}`).split(/[^a-z0-9]+/).filter((w) => w.length > 1).map(singular))];
const tokenCache = new WeakMap<FoodRow, { fr: string[]; en: string[]; all: string[] }>();
function tokensFor(f: FoodRow) {
  let t = tokenCache.get(f);
  if (!t) {
    const split = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1).map(singular);
    t = { fr: split(f.fr), en: split(f.en), all: nameTokens(f) };
    tokenCache.set(f, t);
  }
  return t;
}

/** Ranks foods by how many query words appear in the French or English name; shorter (more generic) names win ties. */
export function matchFood(words: string[], db: FoodRow[], limit = 6): Match[] {
  const q = words.map(singular).filter(Boolean);
  if (!q.length) return [];
  const scored: { food: FoodRow; score: number }[] = [];
  for (const food of db) {
    const t = tokensFor(food);
    const hit = (w: string) => t.all.some((n) => n === w || (w.length >= 4 && n.startsWith(w)));
    const hits = q.filter(hit).length;
    if (!hits) continue;
    // Name length counted per language, so a short French name isn't penalised for a long English one.
    const len = Math.min(t.fr.length, t.en.length);
    const firstWordBonus = q.some((w) => t.fr[0] === w || t.en[0] === w) ? 0.05 : 0;
    scored.push({ food, score: hits / q.length - 0.02 * len + firstWordBonus });
  }
  scored.sort((a, b) => b.score - a.score || a.food.fr.length - b.food.fr.length);
  const top = scored.slice(0, limit);
  // Confident when clearly ahead, or when it is the strictly shortest name among the full matches
  // (the plain food, with the others only adding qualifiers such as "sans alcool").
  const len = (f: FoodRow) => { const t = tokensFor(f); return Math.min(t.fr.length, t.en.length); };
  const full = scored.filter((m) => q.every((w) => tokensFor(m.food).all.some((n) => n === w || (w.length >= 4 && n.startsWith(w)))));
  const plainest = full.length > 0 && top[0] === full[0] && full.slice(1).every((m) => len(m.food) > len(full[0].food));
  return top.map((m, i) => ({ ...m, confident: i === 0 && m.score >= 0.75 && (top.length === 1 || m.score - top[1].score >= 0.15 || plainest) }));
}

const isBeer = (f: FoodRow) => /\b(biere|beer)\b/.test(fold(`${f.fr} ${f.en}`));
const isWine = (f: FoodRow) => /\b(vin|wine|champagne)\b/.test(fold(`${f.fr} ${f.en}`)) && !/vinaigre|vinegar/.test(fold(f.fr));
const BEER_SIZES: SizeOption[] = [{ label: '25 cl', grams: 250 }, { label: '33 cl', grams: 330 }, { label: '50 cl', grams: 500 }];
const WINE_SIZES: SizeOption[] = [{ label: 'Glass 12.5 cl', grams: 125 }, { label: 'Half bottle 37.5 cl', grams: 375 }, { label: 'Bottle 75 cl', grams: 750 }];

/**
 * Typical edible weight of one counted item. These are common reference portions, always shown to the user
 * as "≈ N g each" and editable before saving — not measurements.
 */
const PORTIONS: [RegExp, number, string][] = [
  [/\b(huitre|oyster)\b/, 15, 'oyster'], [/\b(oeuf|egg)\b/, 50, 'egg'], [/\b(banane|banana)\b/, 120, 'banana'],
  [/\b(pomme|apple)\b/, 150, 'apple'], [/\b(orange)\b/, 150, 'orange'], [/\b(kiwi)\b/, 75, 'kiwi'],
  [/\b(croissant)\b/, 45, 'croissant'], [/\b(pain au chocolat|chocolatine)\b/, 65, 'pain au chocolat'],
  [/\b(baguette)\b/, 250, 'baguette'], [/\b(yaourt|yogurt|yoghurt)\b/, 125, 'pot'], [/\b(clementine|mandarine)\b/, 60, 'clementine'],
  [/\b(tomate|tomato)\b/, 100, 'tomato'], [/\b(avocat|avocado)\b/, 150, 'avocado'], [/\b(datte|date)\b/, 8, 'date'],
  [/\b(amande|almond)\b/, 1.2, 'almond'], [/\b(noix|walnut)\b/, 5, 'walnut'], [/\b(biscuit|cookie)\b/, 10, 'biscuit'],
  [/\b(crevette|shrimp|prawn)\b/, 8, 'prawn'], [/\b(sushi|maki)\b/, 30, 'piece'], [/\b(saucisse|sausage)\b/, 60, 'sausage'],
];
const SLICES: [RegExp, number][] = [[/\b(pain|bread)\b/, 30], [/\b(jambon|ham)\b/, 40], [/\b(fromage|cheese)\b/, 25], [/\b(pizza)\b/, 120], [/\b(gateau|cake|tarte|pie)\b/, 100]];

export function resolveAmount(p: { qty: number; unit: Unit | null }, food: FoodRow): Amount {
  const name = fold(`${food.fr} ${food.en}`);
  const n = p.qty;
  switch (p.unit) {
    case 'g': return { grams: n };
    case 'kg': return { grams: n * 1000 };
    case 'ml': return { grams: n };
    case 'cl': return { grams: n * 10 };
    case 'l': return { grams: n * 1000 };
    case 'pint': return { grams: Math.round(n * 568) };
    case 'glass': return { grams: n * (isWine(food) ? 125 : isBeer(food) ? 250 : 200) };
    case 'can': return { grams: n * 330 };
    case 'bottle': return { grams: n * (isWine(food) ? 750 : 330) };
    case 'bowl': return { grams: n * 250 };
    case 'cup': return { grams: n * 200 };
    case 'spoon': return { grams: n * 15 };
    case 'slice': {
      const s = SLICES.find(([re]) => re.test(name));
      return s ? { grams: n * s[1], portion: { per: s[1], label: 'slice' } } : { grams: null, question: { kind: 'grams' } };
    }
  }
  if (isBeer(food)) return { grams: null, question: { kind: 'size', options: BEER_SIZES } };
  if (isWine(food)) return { grams: null, question: { kind: 'size', options: WINE_SIZES } };
  const portion = PORTIONS.find(([re]) => re.test(name));
  if (portion) return { grams: Math.round(n * portion[1] * 10) / 10, portion: { per: portion[1], label: portion[2] } };
  return { grams: null, question: { kind: 'grams' } };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
export function nutritionFor(food: FoodRow, grams: number) {
  return { kcal: Math.round((food.kcal * grams) / 100), protein: r1((food.p * grams) / 100), carbs: r1((food.cg * grams) / 100), fat: r1((food.f * grams) / 100) };
}
