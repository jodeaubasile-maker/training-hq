import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { repo } from '../../data/repos';
import type { BodyMetric, DailyHealth } from '../../data/types';
import { today } from '../../domain/dates';
import { NumberField } from '../../ui/fields';
import { Sheet } from '../../ui/kit';

export const bodyRepo = repo(db.bodyMetrics);
export const dailyRepo = repo(db.dailyHealth);

const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function BodyMetricSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: BodyMetric }) {
  const [m, setM] = useState<Partial<BodyMetric>>(initial ?? { date: today() });
  const [time, setTime] = useState(initial ? new Date(initial.at).toTimeString().slice(0, 5) : nowTime());
  const set = (p: Partial<BodyMetric>) => setM((x) => ({ ...x, ...p }));
  const any = ['weightKg', 'bodyFatPct', 'muscleKg', 'leanKg', 'visceral', 'waterPct', 'boneKg'].some((k) => (m as Record<string, unknown>)[k] != null);
  return (
    <Sheet open={open} onClose={onClose} title={initial ? 'Edit measurement' : 'Add measurement'}>
      <div class="stack">
        <div class="grid2">
          <div class="field"><label for="mdate">Date</label><input id="mdate" type="date" class="input" value={m.date} onInput={(e) => set({ date: (e.target as HTMLInputElement).value })} /></div>
          <div class="field"><label for="mtime">Time</label><input id="mtime" type="time" class="input" value={time} onInput={(e) => setTime((e.target as HTMLInputElement).value)} /></div>
        </div>
        <div class="grid2">
          <NumberField id="mw" label="Weight (kg)" value={m.weightKg ?? null} onChange={(v) => set({ weightKg: v })} />
          <NumberField id="mbf" label="Body fat (%)" value={m.bodyFatPct ?? null} onChange={(v) => set({ bodyFatPct: v })} />
          <NumberField id="mmm" label="Muscle mass (kg)" value={m.muscleKg ?? null} onChange={(v) => set({ muscleKg: v })} />
          <NumberField id="mlean" label="Lean mass (kg)" value={m.leanKg ?? null} onChange={(v) => set({ leanKg: v })} />
          <NumberField id="mvis" label="Visceral fat" value={m.visceral ?? null} onChange={(v) => set({ visceral: v })} />
          <NumberField id="mwat" label="Water (%)" value={m.waterPct ?? null} onChange={(v) => set({ waterPct: v })} />
          <NumberField id="mbone" label="Bone mass (kg)" value={m.boneKg ?? null} onChange={(v) => set({ boneKg: v })} />
        </div>
        <p class="xs faint">Fill in only what your scale shows. Empty fields stay empty.</p>
        <button class="btn primary block" disabled={!any || !m.date} onClick={async () => {
          const [h, mi] = (time || '08:00').split(':').map(Number);
          const [y, mo, d] = m.date!.split('-').map(Number);
          const at = new Date(y, mo - 1, d, h, mi).toISOString();
          await bodyRepo.put({ weightKg: null, bodyFatPct: null, muscleKg: null, leanKg: null, visceral: null, waterPct: null, boneKg: null, ...m, at });
          onClose();
        }}>Save measurement</button>
        {initial && <button class="btn ghost danger block" onClick={async () => { await bodyRepo.remove(initial.id); onClose(); }}>Delete measurement</button>}
      </div>
    </Sheet>
  );
}

export function DailySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [date, setDate] = useState(today());
  const [d, setD] = useState<Partial<DailyHealth>>({});
  const set = (p: Partial<DailyHealth>) => setD((x) => ({ ...x, ...p }));
  return (
    <Sheet open={open} onClose={onClose} title="Add daily metrics">
      <div class="stack">
        <div class="field"><label for="ddate">Date</label><input id="ddate" type="date" class="input" value={date} onInput={(e) => setDate((e.target as HTMLInputElement).value)} /></div>
        <div class="grid2">
          <NumberField id="dsteps" label="Steps" integer value={d.steps ?? null} onChange={(v) => set({ steps: v })} />
          <NumberField id="dsleep" label="Sleep (hours)" value={d.sleepH ?? null} onChange={(v) => set({ sleepH: v })} />
          <NumberField id="drhr" label="Resting HR (bpm)" integer value={d.restingHr ?? null} onChange={(v) => set({ restingHr: v })} />
          <NumberField id="dhrv" label="HRV (ms)" integer value={d.hrvMs ?? null} onChange={(v) => set({ hrvMs: v })} />
          <NumberField id="dact" label="Active energy (kcal)" integer value={d.activeKcal ?? null} onChange={(v) => set({ activeKcal: v })} />
          <NumberField id="drest" label="Resting energy (kcal)" integer value={d.restingKcal ?? null} onChange={(v) => set({ restingKcal: v })} />
        </div>
        <button class="btn primary block" onClick={async () => {
          const id = `${date}:manual`;
          const existing = await db.dailyHealth.get(id);
          const clean = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== undefined));
          await dailyRepo.put({ steps: null, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null, ...(existing ?? {}), ...clean, id, date, source: 'manual' });
          setD({});
          onClose();
        }}>Save daily metrics</button>
      </div>
    </Sheet>
  );
}
