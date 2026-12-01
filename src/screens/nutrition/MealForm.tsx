import { useEffect, useRef, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { foodApi } from '../../data/foodApi';
import { repo, useLive } from '../../data/repos';
import type { Food, Meal, MealSlot } from '../../data/types';
import type { DayKey } from '../../domain/dates';
import { addDays } from '../../domain/dates';
import { NumberField } from '../../ui/fields';
import { Chip, Segmented, Sheet } from '../../ui/kit';
import { DescribeMeal } from './DescribeMeal';

export const meals = repo(db.meals);
export const foods = repo(db.foods);
export const SLOTS: { value: MealSlot; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' }, { value: 'lunch', label: 'Lunch' }, { value: 'dinner', label: 'Dinner' }, { value: 'snack', label: 'Snack' },
];

type Draft = { name: string; kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; foodId: string | null; grams: number | null };
const empty: Draft = { name: '', kcal: null, protein: null, carbs: null, fat: null, foodId: null, grams: null };
const r1 = (n: number) => Math.round(n * 10) / 10;

function scaled(f: Food, amount: number): Draft {
  const k = f.per === '100g' ? amount / 100 : amount;
  return { name: f.name, kcal: Math.round(f.kcal * k), protein: r1(f.protein * k), carbs: r1(f.carbs * k), fat: r1(f.fat * k), foodId: f.id, grams: f.per === '100g' ? amount : null };
}

function FoodPick({ food, onPick }: { food: Food; onPick: (d: Draft) => void }) {
  const [amount, setAmount] = useState<number | null>(food.per === '100g' ? 100 : 1);
  return (
    <div class="card tight stack" style={{ gap: 8 }}>
      <div style={{ fontWeight: 650 }}>{food.name}</div>
      <div class="xs muted">{food.kcal} kcal · P {food.protein} · C {food.carbs} · F {food.fat} per {food.per === '100g' ? '100 g' : 'serving'}</div>
      <div class="row">
        <div style={{ flex: 1 }}><NumberField ariaLabel={food.per === '100g' ? 'Grams' : 'Servings'} value={amount} onChange={setAmount} /></div>
        <span class="small muted">{food.per === '100g' ? 'g' : 'serving(s)'}</span>
        <button class="btn sm primary" disabled={!amount} onClick={() => onPick(scaled(food, amount!))}>Use</button>
      </div>
    </div>
  );
}

function Scanner({ onCode }: { onCode: (c: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      try {
        const Det = (window as unknown as { BarcodeDetector?: new (o: unknown) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector!;
        const det = new Det({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current!.srcObject = stream;
        await video.current!.play();
        while (!stop) {
          const codes = await det.detect(video.current!);
          if (codes[0]) { onCode(codes[0].rawValue); break; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch (e) { setErr(String((e as Error).message ?? e)); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return err ? <div class="small muted">Camera unavailable: {err}</div> : <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 12 }} />;
}

export function MealSheet({ date, slot: initialSlot, onClose }: { date: DayKey; slot: MealSlot; onClose: () => void }) {
  const settings = useLive(() => db.settings.get('app'), []);
  const saved = useLive(() => db.foods.toArray(), []);
  const recent = useLive(async () => (await db.meals.orderBy('date').reverse().limit(60).toArray()), []);
  const yesterday = useLive(() => db.meals.where('date').equals(addDays(date, -1)).toArray(), [date]);
  const [mode, setMode] = useState<'describe' | 'quick' | 'mine' | 'search'>('describe');
  const [slot, setSlot] = useState<MealSlot>(initialSlot);
  const [d, setD] = useState<Draft>(empty);
  const [saveFood, setSaveFood] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Food[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState<Food | null>(null);
  const [scan, setScan] = useState(false);
  const canScan = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const add = async () => {
    if (!d.name.trim() || d.kcal === null) return;
    let foodId = d.foodId;
    if (saveFood && !foodId) {
      const f = await foods.put({ name: d.name.trim(), kcal: d.kcal, protein: d.protein ?? 0, carbs: d.carbs ?? 0, fat: d.fat ?? 0, per: 'serving', barcode: null, favourite: true });
      foodId = f.id;
    }
    const now = new Date();
    await meals.put({ date, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, slot, name: d.name.trim(), kcal: Math.round(d.kcal), protein: d.protein ?? 0, carbs: d.carbs ?? 0, fat: d.fat ?? 0, foodId, grams: d.grams });
    onClose();
  };

  const search = async (byCode?: string) => {
    setBusy(true); setErr(''); setResults(null);
    try {
      if (byCode) { const f = await foodApi.byBarcode(byCode); setResults(f ? [f] : []); }
      else setResults(await foodApi.search(q));
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  const savedNames = new Set((saved ?? []).map((f) => f.name));
  const recentUnique = (recent ?? []).filter((m, i, a) => !savedNames.has(m.name) && a.findIndex((x) => x.name === m.name) === i).slice(0, 8);
  const ySlot = (yesterday ?? []).filter((m) => m.slot === slot);

  return (
    <Sheet open onClose={onClose} title="Add food">
      <div class="stack">
        <div class="chips">{SLOTS.map((s) => <Chip on={slot === s.value} onClick={() => setSlot(s.value)}>{s.label}</Chip>)}</div>
        <Segmented label="Source" value={mode} onChange={(m) => { setMode(m); setPicked(null); }} options={[{ value: 'describe', label: 'Describe' }, { value: 'quick', label: 'Quick add' }, { value: 'mine', label: 'My foods' }, ...(settings?.foodDbEnabled ? [{ value: 'search' as const, label: 'Search' }] : [])]} />

        {mode === 'describe' && (
          <DescribeMeal onAdd={async (list) => {
            const now = new Date();
            const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            for (const m of list) await meals.put({ date, time, slot, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, foodId: null, grams: m.grams });
            onClose();
          }} />
        )}

        {mode === 'mine' && (
          <div class="stack" style={{ gap: 8 }}>
            {ySlot.length > 0 && (
              <button class="btn block" onClick={async () => { for (const m of ySlot) await meals.put({ ...m, id: undefined, createdAt: undefined, updatedAt: undefined, date, source: 'manual' } as Partial<Meal>); onClose(); }}>
                Copy yesterday's {SLOTS.find((s) => s.value === slot)!.label.toLowerCase()} ({ySlot.length})
              </button>
            )}
            {picked ? <FoodPick food={picked} onPick={(x) => { setD(x); setMode('quick'); setPicked(null); }} /> : null}
            {(saved ?? []).length === 0 && recentUnique.length === 0 && <div class="empty">Foods you save or log appear here.</div>}
            {(saved ?? []).sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name)).map((f) => (
              <button class="btn block" style={{ justifyContent: 'space-between' }} onClick={() => { if (f.per === 'serving') { setD(scaled(f, 1)); setMode('quick'); } else setPicked(f); }}><span>{f.favourite ? '★ ' : ''}{f.name}</span><span class="xs muted">{f.kcal} kcal/{f.per === '100g' ? '100 g' : 'serving'}</span></button>
            ))}
            {recentUnique.length > 0 && <div class="xs muted" style={{ marginTop: 6 }}>Recent</div>}
            {recentUnique.map((m) => (
              <button class="btn block" style={{ justifyContent: 'space-between' }} onClick={() => { setD({ name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, foodId: m.foodId, grams: m.grams }); setMode('quick'); }}>
                <span>{m.name}</span><span class="xs muted">{m.kcal} kcal</span>
              </button>
            ))}
          </div>
        )}

        {mode === 'search' && (
          <div class="stack" style={{ gap: 8 }}>
            <div class="row"><input class="input" placeholder="Search Open Food Facts" aria-label="Search foods" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && q && search()} /><button class="btn" disabled={!q || busy} onClick={() => search()}>Search</button></div>
            <div class="row"><input class="input" inputMode="numeric" placeholder="Barcode" aria-label="Barcode" onChange={(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (v) search(v); }} />{canScan && <button class="btn" onClick={() => setScan(!scan)}>{scan ? 'Stop' : 'Scan'}</button>}</div>
            {scan && <Scanner onCode={(c) => { setScan(false); search(c); }} />}
            <div class="xs faint">Searches are sent to Open Food Facts. No health data is sent.</div>
            {busy && <div class="muted small">Searching…</div>}
            {err && <div class="small" style={{ color: 'var(--danger)' }}>{err}</div>}
            {picked && <FoodPick food={picked} onPick={(x) => { setD(x); setMode('quick'); setPicked(null); }} />}
            {results?.length === 0 && <div class="empty">No results.</div>}
            {results?.map((f) => (
              <button class="btn block" style={{ justifyContent: 'space-between', textAlign: 'left' }} onClick={async () => { const s = await foods.put(f); setPicked(s); }}>
                <span>{f.name}</span><span class="xs muted">{f.kcal} kcal/100 g</span>
              </button>
            ))}
          </div>
        )}

        {mode === 'quick' && (
          <div class="stack" style={{ gap: 10 }}>
            <div class="field"><label for="fname">Name</label><input id="fname" class="input" value={d.name} onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} /></div>
            <div class="grid2">
              <NumberField id="fkcal" label="Calories (kcal)" integer value={d.kcal} onChange={(v) => set({ kcal: v })} />
              <NumberField id="fp" label="Protein (g)" value={d.protein} onChange={(v) => set({ protein: v })} />
              <NumberField id="fc" label="Carbs (g)" value={d.carbs} onChange={(v) => set({ carbs: v })} />
              <NumberField id="ff" label="Fat (g)" value={d.fat} onChange={(v) => set({ fat: v })} />
            </div>
            {!d.foodId && <label class="row small" style={{ gap: 10, minHeight: 40 }}><input type="checkbox" checked={saveFood} onChange={(e) => setSaveFood((e.target as HTMLInputElement).checked)} style={{ width: 22, height: 22 }} /> Save to My foods</label>}
            <button class="btn primary block" disabled={!d.name.trim() || d.kcal === null} onClick={add}>Add food</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
