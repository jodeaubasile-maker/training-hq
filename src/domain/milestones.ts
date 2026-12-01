import type { Profile, Run } from '../data/types';
import { addDays, weekStart, type DayKey } from './dates';
import type { PR } from './gym';
import type { Point } from './trend';
import { weeklyKm } from './running';

export type ProgressData = {
  profile: Profile; weight: Point[]; bodyFat: Point[]; muscle: Point[]; runs: Run[]; gymVolume: Point[];
  steps: Point[]; kcal: Point[]; protein: Point[]; sleep: Point[]; gymPRs: (PR & { name: string })[];
};
export type CompareRow = { metric: string; current: number | null; previous: number | null; delta: number | null; unit: string; goodWhen: 'up' | 'down' | 'none'; digits: number };

const inRange = (pts: Point[], from: DayKey, to: DayKey) => pts.filter((p) => p.date >= from && p.date <= to).map((p) => p.value);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const total = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) : null);
const latest = (pts: Point[], to: DayKey) => { const xs = pts.filter((p) => p.date <= to).sort((a, b) => a.date.localeCompare(b.date)); return xs.length ? xs[xs.length - 1].value : null; };
const r = (n: number | null, dp: number) => (n === null ? null : Math.round(n * 10 ** dp) / 10 ** dp);

function periods(period: 'week' | 'month', today: DayKey): [DayKey, DayKey, DayKey, DayKey] {
  if (period === 'week') { const w = weekStart(today); return [w, today, addDays(w, -7), addDays(w, -1)]; }
  const m = today.slice(0, 8) + '01';
  const prevStart = (() => { const [y, mo] = today.split('-').map(Number); const d = new Date(y, mo - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; })();
  return [m, today, prevStart, addDays(m, -1)];
}

export function compare(period: 'week' | 'month' | 'baseline', today: DayKey, d: ProgressData): CompareRow[] {
  const row = (metric: string, cur: number | null, prev: number | null, unit: string, goodWhen: CompareRow['goodWhen'], digits = 1): CompareRow => {
    const c = r(cur, digits), p = r(prev, digits);
    return { metric, current: c, previous: p, delta: c !== null && p !== null ? r(c - p, digits) : null, unit, goodWhen, digits };
  };
  if (period === 'baseline') {
    const b = d.profile.baseline;
    return [
      row('Weight', latest(d.weight, today), b.weightKg, 'kg', 'down'),
      row('Body fat', latest(d.bodyFat, today), b.bodyFatPct, '%', 'down'),
      row('Muscle mass', latest(d.muscle, today), b.muscleKg, 'kg', 'up'),
    ];
  }
  const [cs, ce, ps, pe] = periods(period, today);
  const runKm = (a: DayKey, z: DayKey) => total(d.runs.filter((x) => x.date >= a && x.date <= z).map((x) => x.distanceKm));
  const easyPace = (a: DayKey, z: DayKey) => { const rs = d.runs.filter((x) => x.date >= a && x.date <= z && (x.type === 'easy' || x.type === 'long')); const km = rs.reduce((s, x) => s + x.distanceKm, 0); return km ? rs.reduce((s, x) => s + x.durationSec, 0) / km : null; };
  return [
    row('Weight', mean(inRange(d.weight, cs, ce)), mean(inRange(d.weight, ps, pe)), 'kg', 'down'),
    row('Body fat', mean(inRange(d.bodyFat, cs, ce)), mean(inRange(d.bodyFat, ps, pe)), '%', 'down'),
    row('Muscle mass', mean(inRange(d.muscle, cs, ce)), mean(inRange(d.muscle, ps, pe)), 'kg', 'up'),
    row('Running distance', runKm(cs, ce), runKm(ps, pe), 'km', 'up'),
    row('Easy pace', easyPace(cs, ce), easyPace(ps, pe), 's/km', 'down', 0),
    row('Gym volume', total(inRange(d.gymVolume, cs, ce)), total(inRange(d.gymVolume, ps, pe)), 'kg', 'up', 0),
    row('Steps (daily avg)', mean(inRange(d.steps, cs, ce)), mean(inRange(d.steps, ps, pe)), '', 'up', 0),
    row('Calories (daily avg)', mean(inRange(d.kcal, cs, ce)), mean(inRange(d.kcal, ps, pe)), 'kcal', 'none', 0),
    row('Protein (daily avg)', mean(inRange(d.protein, cs, ce)), mean(inRange(d.protein, ps, pe)), 'g', 'up', 0),
    row('Sleep (avg)', mean(inRange(d.sleep, cs, ce)), mean(inRange(d.sleep, ps, pe)), 'h', 'up'),
  ];
}

export type Milestone = { id: string; title: string; date: DayKey };

export function milestones(d: ProgressData): Milestone[] {
  const out: Milestone[] = [];
  const runs = [...d.runs].sort((a, b) => a.date.localeCompare(b.date));
  const firstRun = (km: number) => runs.find((x) => x.distanceKm >= km);
  for (const km of [10, 15, 18, 21.1]) { const f = firstRun(km); if (f) out.push({ id: `run-${km}`, title: km === 21.1 ? 'First half-marathon distance' : `First ${km} km run`, date: f.date }); }
  if (runs.length) {
    const weeks = weeklyKm(runs, 60, runs[runs.length - 1].date);
    const w30 = weeks.find((w) => w.km >= 30);
    if (w30) out.push({ id: 'week-30', title: 'First 30 km week', date: addDays(w30.week, 6) });
  }
  const firstPoint = (pts: Point[], pred: (v: number) => boolean) => [...pts].sort((a, b) => a.date.localeCompare(b.date)).find((p) => pred(p.value));
  const w83 = firstPoint(d.weight, (v) => v <= 83); if (w83) out.push({ id: 'w83', title: 'First weigh-in at 83 kg or below', date: w83.date });
  const bf19 = firstPoint(d.bodyFat, (v) => v <= 19); if (bf19) out.push({ id: 'bf19', title: 'Body fat at 19% or below', date: bf19.date });
  const bf18 = firstPoint(d.bodyFat, (v) => v <= 18); if (bf18) out.push({ id: 'bf18', title: 'Body fat goal reached: 18%', date: bf18.date });
  const protein = [...d.protein].sort((a, b) => a.date.localeCompare(b.date));
  let streak = 0, prev: DayKey | null = null;
  for (const p of protein) {
    streak = p.value >= 160 && prev && addDays(prev, 1) === p.date ? streak + 1 : p.value >= 160 ? 1 : 0;
    prev = p.date;
    if (streak === 5) { out.push({ id: 'protein5', title: '5 days in a row on protein target', date: p.date }); break; }
  }
  for (const pr of d.gymPRs.filter((x) => x.kind === 'weight')) out.push({ id: `pr-${pr.exerciseId}`, title: `${pr.name} PR: ${pr.value} kg`, date: pr.date });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
