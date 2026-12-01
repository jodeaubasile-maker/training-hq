import { useEffect, useState } from 'preact/hooks';
import { profile } from '../../data/queries';
import { useLive } from '../../data/repos';
import type { IntervalRep } from '../../data/types';
import { today } from '../../domain/dates';
import { restRemaining } from '../../domain/gym';
import { formatDuration, formatPace, kmhToPace, paceToKmh, parsePace, trainingPaces } from '../../domain/pace';
import { INTERVAL_PRESETS } from '../../domain/running';
import { navigate } from '../../router';
import { NumberField } from '../../ui/fields';
import { IconBack } from '../../ui/icons';
import { Card, Chip, Segmented } from '../../ui/kit';
import { RunForm } from './RunLog';

type Draft = { stage: 'setup' | 'run' | 'save'; presetId: string; mode: 'outdoor' | 'treadmill'; reps: IntervalRep[]; current: number; restStart: number | null; startedAt: number | null };
const KEY = 'thq.interval';
const load = (): Draft | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const store = (d: Draft | null) => { try { d ? localStorage.setItem(KEY, JSON.stringify(d)) : localStorage.removeItem(KEY); } catch { /* ignore */ } };

const repLabel = (r: IntervalRep) => (r.distanceM ? (r.distanceM >= 1000 ? `${r.distanceM / 1000} km` : `${r.distanceM} m`) : `${Math.round((r.durationSec ?? 0) / 60)} min`);
const paceAndSpeed = (sec: number | null) => (sec ? `${formatPace(sec)} /km (${paceToKmh(sec).toFixed(1)} km/h)` : '—');

export function IntervalRunScreen() {
  const prof = useLive(profile, []);
  const [d, setD] = useState<Draft>(() => load() ?? { stage: 'setup', presetId: '5x800', mode: 'outdoor', reps: [], current: 0, restStart: null, startedAt: null });
  const [targetText, setTargetText] = useState('');
  const [targetKmh, setTargetKmh] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { store(d.stage === 'setup' ? null : d); }, [d]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const paces = prof ? trainingPaces(prof.baseline.ref10kSec) : null;
  const preset = INTERVAL_PRESETS.find((p) => p.id === d.presetId)!;
  const defaultPace = paces ? (preset.kind === 'tempo' ? paces.tempo[0] : paces.interval[0]) : null;
  const targetSec = d.mode === 'treadmill' ? (targetKmh ? kmhToPace(targetKmh) : defaultPace) : (parsePace(targetText) ?? defaultPace);

  if (d.stage === 'setup') {
    return (
      <div class="stack">
        <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/training?tab=run" aria-label="Back"><IconBack /></a><h1 style={{ fontSize: 26 }}>Interval session</h1></div></header>
        <div class="field"><span class="flabel">Workout</span><div class="chips">{INTERVAL_PRESETS.map((p) => <Chip on={d.presetId === p.id} onClick={() => setD({ ...d, presetId: p.id })}>{p.name}</Chip>)}</div></div>
        <Segmented label="Where" value={d.mode} onChange={(mode) => setD({ ...d, mode })} options={[{ value: 'outdoor', label: 'Outdoor' }, { value: 'treadmill', label: 'Treadmill' }]} />
        {d.mode === 'treadmill' ? (
          <NumberField id="tkmh" label="Target speed (km/h)" placeholder={defaultPace ? paceToKmh(defaultPace).toFixed(1) : ''} value={targetKmh} onChange={setTargetKmh} />
        ) : (
          <div class="field"><label for="tpace">Target pace (min/km)</label><input id="tpace" class="input" inputMode="decimal" placeholder={defaultPace ? formatPace(defaultPace) : '4:45'} value={targetText} onInput={(e) => setTargetText((e.target as HTMLInputElement).value)} /></div>
        )}
        <Card class="tight"><div class="small muted">Target</div><div class="num" style={{ fontSize: 22, fontWeight: 700, color: 'var(--run)' }}>{paceAndSpeed(targetSec ?? null)}</div>
          {paces && <div class="xs faint" style={{ marginTop: 4 }}>Suggested from your current 10k: intervals {formatPace(paces.interval[0])}–{formatPace(paces.interval[1])} /km, tempo {formatPace(paces.tempo[0])}–{formatPace(paces.tempo[1])} /km</div>}
        </Card>
        <div class="small muted">{preset.reps.length} × {repLabel({ ...preset.reps[0], targetPaceSec: null, actualPaceSec: null, done: false })}{preset.reps[0].recoverySec ? ` · ${preset.reps[0].recoverySec} s recovery` : ''}</div>
        <button class="btn primary block" onClick={() => setD({ ...d, stage: 'run', current: 0, startedAt: Date.now(), restStart: null,
          reps: preset.reps.map((r) => ({ ...r, targetPaceSec: targetSec ? Math.round(targetSec) : null, actualPaceSec: null, done: false })) })}>Start session</button>
      </div>
    );
  }

  if (d.stage === 'run') {
    const rep = d.reps[d.current];
    const resting = d.restStart !== null ? restRemaining(d.restStart, d.reps[d.current - 1]?.recoverySec ?? 0, now) : 0;
    const setActual = (v: number | null) => {
      const reps = [...d.reps];
      reps[d.current] = { ...rep, actualPaceSec: v === null ? null : d.mode === 'treadmill' ? Math.round(kmhToPace(v)) : v };
      setD({ ...d, reps });
    };
    return (
      <div class="stack">
        <header class="header"><h1 style={{ fontSize: 26 }}>{preset.name}</h1><span class="badge accent">{d.reps.filter((r) => r.done).length}/{d.reps.length}</span></header>
        {resting > 0 && <Card class="tight"><div class="small muted">Recovery</div><div class="num" style={{ fontSize: 40, fontWeight: 750 }}>{formatDuration(resting)}</div></Card>}
        <Card class="hero" testId="rep-card">
          <div class="small muted">Rep {d.current + 1} of {d.reps.length}</div>
          <div class="num" style={{ fontSize: 44, fontWeight: 780, letterSpacing: '-0.02em' }}>{repLabel(rep)}</div>
          <div class="num" style={{ fontSize: 20, color: 'var(--run)', fontWeight: 700 }}>@ {paceAndSpeed(rep.targetPaceSec)}</div>
          <div style={{ marginTop: 14 }}>
            {d.mode === 'treadmill'
              ? <NumberField id="actual" label="Actual speed (km/h)" placeholder={rep.targetPaceSec ? paceToKmh(rep.targetPaceSec).toFixed(1) : ''} value={rep.actualPaceSec ? Number(paceToKmh(rep.actualPaceSec).toFixed(1)) : null} onChange={setActual} />
              : <div class="field"><label for="actualp">Actual pace (optional)</label><input id="actualp" class="input" inputMode="decimal" placeholder="m:ss" onChange={(e) => setActual(parsePace((e.target as HTMLInputElement).value))} /></div>}
          </div>
        </Card>
        <button class="btn primary block" style={{ minHeight: 64, fontSize: 18 }} onClick={() => {
          const reps = [...d.reps];
          reps[d.current] = { ...rep, done: true, actualPaceSec: rep.actualPaceSec ?? (d.mode === 'treadmill' ? rep.targetPaceSec : null) };
          const last = d.current === d.reps.length - 1;
          setD({ ...d, reps, current: last ? d.current : d.current + 1, restStart: last ? null : Date.now(), stage: last ? 'save' : 'run' });
        }}>Rep done</button>
        <button class="btn ghost block" onClick={() => setD({ ...d, stage: 'save' })}>End session early</button>
        <div class="list small">{d.reps.map((r, i) => <div class="item"><span class="dot" style={{ background: r.done ? 'var(--accent)' : undefined }} /><span style={{ flex: 1 }}>Rep {i + 1} · {repLabel(r)}</span><span class="num muted">{r.actualPaceSec ? formatPace(r.actualPaceSec) + ' /km' : ''}</span></div>)}</div>
      </div>
    );
  }

  const distKm = Math.round(d.reps.filter((r) => r.done).reduce((a, r) => a + (r.distanceM ?? 0), 0) / 10) / 100;
  const elapsed = d.startedAt ? Math.round((Date.now() - d.startedAt) / 1000) : 0;
  return <RunForm title="Save session" initial={{ date: today(), type: preset.kind === 'tempo' ? 'tempo' : 'intervals', mode: d.mode, intervals: d.reps, distanceKm: distKm || undefined, durationSec: elapsed > 60 ? elapsed : undefined,
    notes: `${preset.name}` }} onSaved={() => { store(null); navigate('/training?tab=run'); }} />;
}
