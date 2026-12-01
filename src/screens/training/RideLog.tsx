import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { repo, useLive } from '../../data/repos';
import type { Ride } from '../../data/types';
import { today } from '../../domain/dates';
import { parseDuration } from '../../domain/numbers';
import { formatDuration } from '../../domain/pace';
import { navigate } from '../../router';
import { NumberField } from '../../ui/fields';
import { IconBack } from '../../ui/icons';
import { Chip, Segmented, Sheet } from '../../ui/kit';

export const rides = repo(db.rides);

function RideForm({ initial }: { initial: Partial<Ride> }) {
  const [r, setR] = useState<Partial<Ride>>({ date: today(), indoor: true, intensity: null, distanceKm: null, avgSpeedKmh: null, avgHr: null, powerW: null, calories: null, notes: '', ...initial });
  const [dur, setDur] = useState(initial.durationSec ? formatDuration(initial.durationSec) : '');
  const [del, setDel] = useState(false);
  const durSec = parseDuration(dur);
  const set = (p: Partial<Ride>) => setR((x) => ({ ...x, ...p }));
  const autoSpeed = r.distanceKm && durSec ? Math.round((r.distanceKm / (durSec / 3600)) * 10) / 10 : null;
  return (
    <div class="stack">
      <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/training?tab=bike" aria-label="Back"><IconBack /></a><h1 style={{ fontSize: 26 }}>{r.id ? 'Edit ride' : 'Log a ride'}</h1></div></header>
      <div class="field"><label for="bdate">Date</label><input id="bdate" type="date" class="input" value={r.date} onInput={(e) => set({ date: (e.target as HTMLInputElement).value })} /></div>
      <Segmented label="Where" value={r.indoor ? 'in' : 'out'} onChange={(v) => set({ indoor: v === 'in' })} options={[{ value: 'in', label: 'Indoor' }, { value: 'out', label: 'Outdoor' }]} />
      <div class="grid2">
        <div class="field"><label for="bdur">Duration</label><input id="bdur" class="input" inputMode="numeric" placeholder="minutes or h:mm:ss" value={dur} onInput={(e) => setDur((e.target as HTMLInputElement).value)} /></div>
        <NumberField id="bdist" label="Distance (km)" value={r.distanceKm ?? null} onChange={(v) => set({ distanceKm: v })} />
      </div>
      <div class="grid2">
        <NumberField id="bspd" label="Avg speed (km/h)" placeholder={autoSpeed ? String(autoSpeed) : '—'} value={r.avgSpeedKmh ?? null} onChange={(v) => set({ avgSpeedKmh: v })} />
        <NumberField id="bhr" label="Avg HR" integer value={r.avgHr ?? null} onChange={(v) => set({ avgHr: v })} />
        <NumberField id="bpow" label="Power (W)" integer value={r.powerW ?? null} onChange={(v) => set({ powerW: v })} />
        <NumberField id="bkcal" label="Calories" integer value={r.calories ?? null} onChange={(v) => set({ calories: v })} />
      </div>
      <div class="field"><span class="flabel">Intensity</span><div class="chips">{(['easy', 'moderate', 'hard'] as const).map((x) => <Chip on={r.intensity === x} onClick={() => set({ intensity: r.intensity === x ? null : x })}>{x[0].toUpperCase() + x.slice(1)}</Chip>)}</div></div>
      <div class="field"><label for="bnotes">Notes</label><textarea id="bnotes" class="input" value={r.notes} onInput={(e) => set({ notes: (e.target as HTMLTextAreaElement).value })} /></div>
      <button class="btn primary block" disabled={!durSec} onClick={async () => {
        await rides.put({ ...r, durationSec: durSec!, avgSpeedKmh: r.avgSpeedKmh ?? autoSpeed, pendingDetails: false });
        navigate('/training?tab=bike');
      }}>Save ride</button>
      {r.id && <button class="btn ghost danger block" onClick={() => setDel(true)}>Delete ride</button>}
      <Sheet open={del} onClose={() => setDel(false)} title="Delete this ride?">
        <div class="grid2"><button class="btn" onClick={() => setDel(false)}>Keep</button><button class="btn danger" onClick={async () => { await rides.remove(r.id!); navigate('/training?tab=bike'); }}>Delete</button></div>
      </Sheet>
    </div>
  );
}

export function RideLogScreen({ id }: { id?: string }) {
  const existing = useLive(async () => (id ? (await db.rides.get(id)) ?? null : null), [id]);
  if (id && existing === undefined) return <div class="muted">Loading…</div>;
  return <RideForm key={id ?? 'new'} initial={existing ?? {}} />;
}
