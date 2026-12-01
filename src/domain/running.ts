import type { IntervalRep, Profile, Run, RunType } from '../data/types';
import { addDays, daysBetween, monthKey, weekStart, type DayKey } from './dates';
import { HM_METERS, riegel } from './pace';

const r1 = (n: number) => Math.round(n * 10) / 10;

export function weeklyKm(runs: Run[], weeks: number, endDay: DayKey): { week: DayKey; km: number }[] {
  const last = weekStart(endDay);
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(last, -7 * (weeks - 1 - i)), km: 0 }));
  for (const r of runs) {
    const w = out.find((o) => o.week === weekStart(r.date));
    if (w) w.km = r1(w.km + r.distanceKm);
  }
  return out;
}

export function monthlyKm(runs: Run[], months: number, endDay: DayKey): { month: string; km: number }[] {
  const [y, m] = endDay.split('-').map(Number);
  const out = Array.from({ length: months }, (_, i) => {
    const d = new Date(y, m - 1 - (months - 1 - i), 1);
    return { month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, km: 0 };
  });
  for (const r of runs) {
    const b = out.find((o) => o.month === monthKey(r.date));
    if (b) b.km = r1(b.km + r.distanceKm);
  }
  return out;
}

export function avgPaceByType(runs: Run[]): Record<RunType, { date: DayKey; paceSec: number }[]> {
  const out = { easy: [], long: [], intervals: [], tempo: [], recovery: [], race: [] } as Record<RunType, { date: DayKey; paceSec: number }[]>;
  for (const r of [...runs].sort((a, b) => a.date.localeCompare(b.date))) {
    if (r.distanceKm > 0 && r.durationSec > 0) out[r.type].push({ date: r.date, paceSec: Math.round(r.durationSec / r.distanceKm) });
  }
  return out;
}

export const longestRun = (runs: Run[]): Run | null => runs.reduce<Run | null>((a, r) => (!a || r.distanceKm > a.distanceKm ? r : a), null);

const PR_DIST = [['1 km', 1], ['5 km', 5], ['10 km', 10], ['Half marathon', HM_METERS / 1000]] as const;
export type RunPR = { label: (typeof PR_DIST)[number][0]; durationSec: number; date: DayKey };

/** Fastest whole runs at each distance (run within +3% of the distance, time scaled by average pace). */
export function runPRs(runs: Run[]): RunPR[] {
  const out: RunPR[] = [];
  for (const [label, km] of PR_DIST) {
    let best: RunPR | null = null;
    for (const r of runs) {
      if (r.distanceKm < km || r.distanceKm > km * 1.03 || !r.durationSec) continue;
      const t = Math.round((r.durationSec / r.distanceKm) * km);
      if (!best || t < best.durationSec) best = { label, durationSec: t, date: r.date };
    }
    if (best) out.push(best);
  }
  return out;
}

export type Prediction = { sec: number; basis: 'run' | 'baseline'; date: DayKey | null };

/** Half-marathon estimate (Riegel) from race/tempo runs ≥ 5 km; falls back to the user-reported 10k. */
export function bestPrediction(runs: Run[], profile: Profile, today: DayKey): Prediction {
  const q = runs.filter((r) => (r.type === 'race' || r.type === 'tempo') && r.distanceKm >= 5 && r.durationSec > 0 && r.date <= today);
  const pred = (r: Run) => Math.round(riegel(r.distanceKm * 1000, r.durationSec, HM_METERS));
  const recent = q.filter((r) => daysBetween(r.date, today) <= 42);
  if (recent.length) {
    const best = recent.reduce((a, r) => (pred(r) < pred(a) ? r : a));
    return { sec: pred(best), basis: 'run', date: best.date };
  }
  if (q.length) {
    const latest = q.reduce((a, r) => (r.date > a.date ? r : a));
    return { sec: pred(latest), basis: 'run', date: latest.date };
  }
  return { sec: Math.round(riegel(10000, profile.baseline.ref10kSec, HM_METERS)), basis: 'baseline', date: null };
}

type PresetRep = Omit<IntervalRep, 'actualPaceSec' | 'done' | 'targetPaceSec'>;
const reps = (n: number, distanceM: number | null, durationSec: number | null, recoverySec: number): PresetRep[] =>
  Array.from({ length: n }, () => ({ distanceM, durationSec, recoverySec }));

export const INTERVAL_PRESETS: { id: string; name: string; kind: 'interval' | 'tempo'; reps: PresetRep[] }[] = [
  { id: '6x400', name: '6 × 400 m', kind: 'interval', reps: reps(6, 400, null, 90) },
  { id: '5x800', name: '5 × 800 m', kind: 'interval', reps: reps(5, 800, null, 120) },
  { id: '6x1k', name: '6 × 1 km', kind: 'interval', reps: reps(6, 1000, null, 90) },
  { id: '3x2k', name: '3 × 2 km', kind: 'interval', reps: reps(3, 2000, null, 120) },
  { id: '4xmile', name: '4 × 1 mile', kind: 'interval', reps: reps(4, 1609, null, 120) },
  { id: 'tempo20', name: 'Tempo 20 min', kind: 'tempo', reps: reps(1, null, 1200, 0) },
  { id: 'tempo30', name: 'Tempo 30 min', kind: 'tempo', reps: reps(1, null, 1800, 0) },
];
