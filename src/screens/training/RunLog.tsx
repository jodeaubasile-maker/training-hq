import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { repo, useLive } from '../../data/repos';
import { RUN_TYPES, type Run, type RunType } from '../../data/types';
import { today } from '../../domain/dates';
import { parseDuration } from '../../domain/numbers';
import { formatDuration, formatPace, paceSecPerKm, speedKmh } from '../../domain/pace';
import { navigate } from '../../router';
import { NumberField } from '../../ui/fields';
import { IconBack } from '../../ui/icons';
import { Card, Chip, Segmented, Sheet } from '../../ui/kit';

export const runs = repo(db.runs);

export function RunForm({ initial, onSaved, title }: { initial: Partial<Run>; onSaved: (r: Run) => void; title: string }) {
  const [r, setR] = useState<Partial<Run>>({ date: today(), type: 'easy', mode: 'outdoor', notes: '', avgHr: null, maxHr: null, elevationM: null, rpe: null, intervals: null, pendingDetails: false, ...initial });
  const [dur, setDur] = useState(initial.durationSec ? formatDuration(initial.durationSec) : '');
  const [confirmDel, setConfirmDel] = useState(false);
  const durSec = parseDuration(dur);
  const valid = (r.distanceKm ?? 0) > 0 && (durSec ?? 0) > 0;
  const set = (p: Partial<Run>) => setR((x) => ({ ...x, ...p }));
  const pace = valid ? formatPace(paceSecPerKm(r.distanceKm!, durSec!)) + ' /km' : '—';
  const speed = valid ? speedKmh(r.distanceKm!, durSec!).toFixed(1) + ' km/h' : '—';
  const save = async () => {
    if (!valid) return;
    const saved = await runs.put({ ...r, durationSec: durSec!, pendingDetails: false } as Partial<Run>);
    onSaved(saved);
  };
  return (
    <div class="stack">
      <header class="header">
        <div class="row" style={{ gap: 10 }}>
          <a class="icon-btn" href="#/training?tab=run" aria-label="Back"><IconBack /></a>
          <h1 style={{ fontSize: 26 }}>{title}</h1>
        </div>
      </header>
      {r.pendingDetails && <div class="banner">Imported from Apple Health — add the run type and how it felt.</div>}
      <div class="field"><label for="rdate">Date</label><input id="rdate" type="date" class="input" value={r.date} onInput={(e) => set({ date: (e.target as HTMLInputElement).value })} /></div>
      <div class="field"><span class="flabel">Type</span><div class="chips">{RUN_TYPES.map((t) => <Chip on={r.type === t.value} onClick={() => set({ type: t.value as RunType })}>{t.label}</Chip>)}</div></div>
      <Segmented label="Where" value={r.mode ?? 'outdoor'} onChange={(v) => set({ mode: v })} options={[{ value: 'outdoor', label: 'Outdoor' }, { value: 'treadmill', label: 'Treadmill' }]} />
      <div class="grid2">
        <NumberField id="rdist" label="Distance (km)" value={r.distanceKm ?? null} onChange={(v) => set({ distanceKm: v ?? undefined })} />
        <div class="field"><label for="rdur">Duration</label><input id="rdur" class="input" inputMode="numeric" placeholder="mm:ss or h:mm:ss" value={dur} onInput={(e) => setDur((e.target as HTMLInputElement).value)} /></div>
      </div>
      <Card class="tight">
        <div class="grid2" style={{ textAlign: 'center' }}>
          {r.mode === 'treadmill' ? (
            <><div><div class="num" style={{ fontSize: 26, fontWeight: 750 }} data-testid="live-speed">{speed}</div><div class="xs muted">Average speed</div></div>
              <div><div class="num" style={{ fontSize: 26, fontWeight: 750, color: 'var(--run)' }} data-testid="live-pace">{pace}</div><div class="xs muted">Average pace</div></div></>
          ) : (
            <><div><div class="num" style={{ fontSize: 26, fontWeight: 750, color: 'var(--run)' }} data-testid="live-pace">{pace}</div><div class="xs muted">Average pace</div></div>
              <div><div class="num" style={{ fontSize: 26, fontWeight: 750 }} data-testid="live-speed">{speed}</div><div class="xs muted">Average speed</div></div></>
          )}
        </div>
      </Card>
      <div class="grid3">
        <NumberField id="ravg" label="Avg HR" integer value={r.avgHr ?? null} onChange={(v) => set({ avgHr: v })} />
        <NumberField id="rmax" label="Max HR" integer value={r.maxHr ?? null} onChange={(v) => set({ maxHr: v })} />
        <NumberField id="relev" label="Elev. (m)" integer value={r.elevationM ?? null} onChange={(v) => set({ elevationM: v })} />
      </div>
      <div class="field"><span class="flabel">Effort (RPE 1–10)</span>
        <div class="chips">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <Chip on={r.rpe === n} onClick={() => set({ rpe: r.rpe === n ? null : n })}>{n}</Chip>)}</div>
      </div>
      <div class="field"><label for="rnotes">Notes</label><textarea id="rnotes" class="input" value={r.notes} onInput={(e) => set({ notes: (e.target as HTMLTextAreaElement).value })} /></div>
      <button class="btn primary block" disabled={!valid} onClick={save}>Save run</button>
      {r.id && <button class="btn ghost danger block" onClick={() => setConfirmDel(true)}>Delete run</button>}
      <Sheet open={confirmDel} onClose={() => setConfirmDel(false)} title="Delete this run?">
        <div class="grid2"><button class="btn" onClick={() => setConfirmDel(false)}>Keep</button>
          <button class="btn danger" onClick={async () => { await runs.remove(r.id!); navigate('/training?tab=run'); }}>Delete</button></div>
      </Sheet>
    </div>
  );
}

export function RunLogScreen({ id }: { id?: string }) {
  const existing = useLive(async () => (id ? (await db.runs.get(id)) ?? null : null), [id]);
  if (id && existing === undefined) return <div class="muted">Loading…</div>;
  if (id && existing === null) return <div class="empty">Run not found.</div>;
  return <RunForm key={id ?? 'new'} initial={existing ?? {}} title={id ? 'Edit run' : 'Log a run'} onSaved={() => navigate('/training?tab=run')} />;
}
