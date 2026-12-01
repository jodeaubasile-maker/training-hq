import { useEffect, useState } from 'preact/hooks';
import { loadFoodTable, type FoodTable } from '../../data/foodTable';
import { matchFood, nutritionFor, parseDescription, resolveAmount, type FoodRow, type Match, type ParsedItem, type SizeOption } from '../../domain/describe';
import { NumberField } from '../../ui/fields';

type Manual = { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null };
type Item = {
  parsed: ParsedItem; matches: Match[]; food: FoodRow | null; needsPick: boolean;
  grams: number | null; sizes: SizeOption[] | null; portion: { per: number; label: string } | null;
  manual: Manual | null; search: string;
};
export type DescribedMeal = { name: string; kcal: number; protein: number; carbs: number; fat: number; grams: number | null };

const ALIAS_KEY = 'thq.describe.v1';
type Alias = { code: string; perUnit?: number };
const keyOf = (p: ParsedItem) => p.words.join(' ');
function readAliases(): Record<string, Alias> { try { return JSON.parse(localStorage.getItem(ALIAS_KEY) || '{}'); } catch { return {}; } }
function remember(p: ParsedItem, a: Alias) { try { const all = readAliases(); all[keyOf(p)] = a; localStorage.setItem(ALIAS_KEY, JSON.stringify(all)); } catch { /* convenience only */ } }

function withFood(it: Item, food: FoodRow, perUnit?: number): Item {
  const a = resolveAmount(it.parsed, food);
  if (perUnit !== undefined && a.grams === null) return { ...it, food, needsPick: false, grams: perUnit * it.parsed.qty, sizes: a.question.kind === 'size' ? a.question.options : null, portion: null };
  if (a.grams !== null) return { ...it, food, needsPick: false, grams: a.grams, sizes: null, portion: a.portion ?? null };
  return { ...it, food, needsPick: false, grams: null, sizes: a.question.kind === 'size' ? a.question.options : null, portion: null };
}

function build(parsed: ParsedItem, table: FoodTable): Item {
  const matches = matchFood(parsed.words, table.foods);
  const base: Item = { parsed, matches, food: null, needsPick: false, grams: null, sizes: null, portion: null, manual: null, search: '' };
  const alias = readAliases()[keyOf(parsed)];
  const aliased = alias && table.foods.find((f) => f.c === alias.code);
  if (aliased) return withFood(base, aliased, alias.perUnit);
  if (!matches.length) return { ...base, manual: { kcal: null, protein: null, carbs: null, fat: null } };
  if (!matches[0].confident) return { ...base, needsPick: true };
  return withFood(base, matches[0].food);
}

const totalsOf = (it: Item) => (it.manual ? { kcal: it.manual.kcal ?? 0, protein: it.manual.protein ?? 0, carbs: it.manual.carbs ?? 0, fat: it.manual.fat ?? 0 } : it.food && it.grams ? nutritionFor(it.food, it.grams) : null);
const ready = (it: Item) => (it.manual ? it.manual.kcal !== null : !!it.food && !!it.grams);
const fmtQty = (q: number) => (q === 0.5 ? '½' : String(q));

export function DescribeMeal({ onAdd }: { onAdd: (meals: DescribedMeal[]) => void }) {
  const [text, setText] = useState('');
  const [table, setTable] = useState<FoodTable | null>(null);
  const [error, setError] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => { loadFoodTable().then(setTable, () => setError('The food table isn’t available yet. Connect once so it can be saved for offline use.')); }, []);
  const set = (i: number, it: Item) => setItems((xs) => xs!.map((x, j) => (j === i ? it : x)));

  const find = () => { if (table) setItems(parseDescription(text).map((p) => build(p, table))); };
  const all = items ?? [];
  const okItems = all.filter(ready);
  const total = okItems.reduce((a, it) => { const t = totalsOf(it)!; return { kcal: a.kcal + t.kcal, protein: a.protein + t.protein, carbs: a.carbs + t.carbs, fat: a.fat + t.fat }; }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });

  const add = () => {
    onAdd(okItems.map((it) => {
      const t = totalsOf(it)!;
      const name = it.manual ? it.parsed.raw : `${it.portion && it.parsed.qty !== 1 ? `${fmtQty(it.parsed.qty)} × ` : ''}${it.food!.fr}`;
      if (!it.manual && it.food) remember(it.parsed, { code: it.food.c, ...(it.sizes ? { perUnit: it.grams! / it.parsed.qty } : {}) });
      return { name, ...t, grams: it.manual ? null : Math.round(it.grams!) };
    }));
  };

  return (
    <div class="stack" style={{ gap: 10 }}>
      <div class="field">
        <label for="describe">What did you have?</label>
        <textarea id="describe" class="input" style={{ minHeight: 64 }} placeholder="e.g. a beer and 3 oysters · 2 eggs, 1 slice of bread · 150 g skyr" value={text}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      </div>
      <button class="btn block" disabled={!text.trim() || !table} onClick={find}>{table ? 'Find' : 'Loading food table…'}</button>
      {error && <div role="alert" class="small" style={{ color: 'var(--nutrition)' }}>{error}</div>}

      {all.map((it, i) => {
        const t = totalsOf(it);
        return (
          <div class="card tight" data-testid={`describe-item-${i}`}>
            <div class="xs muted">“{it.parsed.raw}”</div>
            {it.manual ? (
              <div class="stack" style={{ gap: 8, marginTop: 6 }}>
                <div class="small" style={{ color: 'var(--nutrition)' }}>Not found in the food table. Search, or enter it yourself.</div>
                <input class="input" placeholder="Search foods" aria-label={`Search for ${it.parsed.raw}`} value={it.search} onInput={(e) => {
                  const q = (e.target as HTMLInputElement).value;
                  set(i, { ...it, search: q, matches: q.trim().length >= 3 && table ? matchFood(parseDescription(q)[0]?.words ?? [], table.foods) : [] });
                }} />
                {it.matches.length > 0 && <div class="chips">{it.matches.slice(0, 5).map((m) => <button type="button" class="chip" onClick={() => set(i, { ...withFood(it, m.food), manual: null })}>{m.food.fr}</button>)}</div>}
                <div class="grid2">
                  <NumberField id={`mk${i}`} label="Calories (kcal)" integer value={it.manual.kcal} onChange={(v) => set(i, { ...it, manual: { ...it.manual!, kcal: v } })} />
                  <NumberField id={`mp${i}`} label="Protein (g)" value={it.manual.protein} onChange={(v) => set(i, { ...it, manual: { ...it.manual!, protein: v } })} />
                </div>
              </div>
            ) : it.needsPick ? (
              <div style={{ marginTop: 6 }}>
                <div class="small" style={{ fontWeight: 650, marginBottom: 6 }}>Which one?</div>
                <div class="chips">{it.matches.slice(0, 5).map((m) => <button type="button" class="chip" onClick={() => set(i, withFood(it, m.food))}>{m.food.fr}</button>)}
                  <button type="button" class="chip" onClick={() => set(i, { ...it, needsPick: false, manual: { kcal: null, protein: null, carbs: null, fat: null } })}>None of these</button></div>
              </div>
            ) : it.food && (
              <div style={{ marginTop: 4 }}>
                <div class="row" style={{ gap: 8 }}>
                  <b style={{ flex: 1 }}>{it.food.fr}</b>
                  {it.matches.length > 1 && <button class="btn sm ghost" onClick={() => set(i, { ...it, needsPick: true })}>Change</button>}
                </div>
                {it.sizes && (
                  <div style={{ marginTop: 6 }}>
                    {!it.grams && <div class="small" style={{ fontWeight: 650, marginBottom: 6 }}>Which size?{it.parsed.qty !== 1 ? ` (×${fmtQty(it.parsed.qty)})` : ''}</div>}
                    <div class="chips">{it.sizes.map((s) => <button type="button" class={`chip ${it.grams === s.grams * it.parsed.qty ? 'on' : ''}`} onClick={() => set(i, { ...it, grams: s.grams * it.parsed.qty })}>{s.label}</button>)}</div>
                  </div>
                )}
                {it.portion && <div class="xs faint" style={{ marginTop: 4 }}>≈ {it.portion.per} g each (typical {it.portion.label}) — adjust if needed</div>}
                {(!it.sizes || it.grams) && (
                  <div class="row" style={{ marginTop: 6, gap: 8 }}>
                    <div style={{ width: 110 }}><NumberField id={`g${i}`} ariaLabel={`Grams for ${it.parsed.raw}`} value={it.grams} placeholder="grams" onChange={(v) => set(i, { ...it, grams: v })} /></div>
                    <span class="small muted">g</span>
                    <span class="spacer" />
                    {t && <span class="num small"><b>{t.kcal} kcal</b> · P {t.protein} · C {t.carbs} · F {t.fat}</span>}
                  </div>
                )}
                {!it.sizes && !it.grams && <div class="xs" style={{ color: 'var(--nutrition)', marginTop: 4 }}>How much? Enter the grams.</div>}
              </div>
            )}
          </div>
        );
      })}

      {all.length > 0 && (
        <>
          <div class="row small" data-testid="describe-total"><span class="muted">Total</span><span class="spacer" /><b class="num">{total.kcal} kcal</b><span class="num muted">&nbsp;· P {Math.round(total.protein)} · C {Math.round(total.carbs)} · F {Math.round(total.fat)}</span></div>
          <button class="btn primary block" disabled={!okItems.length} onClick={add}>Add {okItems.length} item{okItems.length === 1 ? '' : 's'}</button>
          {table && <div class="xs faint">Values per 100 g from {table.source}. Portions marked ≈ are typical estimates.</div>}
        </>
      )}
    </div>
  );
}

