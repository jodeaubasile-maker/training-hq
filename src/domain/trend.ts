import type { DailyHealth } from '../data/types';
import { addDays, daysBetween, monthKey, weekStart, type DayKey } from './dates';

export type Point = { date: DayKey; value: number };

function dailyMeans(points: Point[]): Point[] {
  const m = new Map<DayKey, number[]>();
  for (const p of points) if (Number.isFinite(p.value)) (m.get(p.date) ?? m.set(p.date, []).get(p.date)!).push(p.value);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, value: v.reduce((a, b) => a + b, 0) / v.length }));
}

/** Exponential moving average over measured days only (no gap filling). */
export function ewma(points: Point[], alpha = 0.25): Point[] {
  let prev: number | null = null;
  return dailyMeans(points).map((p) => {
    prev = prev === null ? p.value : alpha * p.value + (1 - alpha) * prev;
    return { date: p.date, value: prev };
  });
}

function slopePerWeek(points: Point[]): number {
  if (points.length < 2) return 0;
  const x0 = points[0].date;
  const xs = points.map((p) => daysBetween(x0, p.date));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, p) => a + p.value, 0) / points.length;
  let num = 0, den = 0;
  points.forEach((p, i) => { num += (xs[i] - mx) * (p.value - my); den += (xs[i] - mx) ** 2; });
  return den ? (num / den) * 7 : 0;
}

export type TrendSummary = { current: number | null; deltaWeek: number | null; direction: 'down' | 'stable' | 'up' | null; n: number; slopePerWeek: number | null };

export function trendSummary(points: Point[], today: DayKey, days = 14): TrendSummary {
  const upTo = dailyMeans(points).filter((p) => p.date <= today);
  const windowPts = upTo.filter((p) => p.date > addDays(today, -days));
  if (windowPts.length < 3) return { current: null, deltaWeek: null, direction: null, n: windowPts.length, slopePerWeek: null };
  const sm = ewma(upTo);
  const current = sm[sm.length - 1].value;
  const weekAgo = [...sm].reverse().find((p) => p.date <= addDays(today, -7));
  const slope = slopePerWeek(windowPts);
  return {
    current, n: windowPts.length, slopePerWeek: slope,
    deltaWeek: weekAgo ? Math.round((current - weekAgo.value) * 100) / 100 : null,
    direction: Math.abs(slope) < 0.1 ? 'stable' : slope < 0 ? 'down' : 'up',
  };
}

export const bmi = (weightKg: number, heightCm: number) => Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;

const DAILY_FIELDS = ['steps', 'walkRunKm', 'activeKcal', 'restingKcal', 'restingHr', 'hrvMs', 'sleepH'] as const;
export type DailyField = (typeof DAILY_FIELDS)[number];
export type MergedDaily = { date: DayKey } & Record<DailyField, number | null> & { sources: Partial<Record<DailyField, string>> };

/** Per field and day: a manual value wins; otherwise the most recently updated source. */
export function mergeDaily(rows: DailyHealth[]): Record<DayKey, MergedDaily> {
  const out: Record<DayKey, MergedDaily> = {};
  const sorted = [...rows].sort((a, b) => (a.source === 'manual' ? 1 : 0) - (b.source === 'manual' ? 1 : 0) || a.updatedAt.localeCompare(b.updatedAt));
  for (const r of sorted) {
    const m = (out[r.date] ??= { date: r.date, steps: null, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null, sources: {} });
    for (const f of DAILY_FIELDS) if (r[f] !== null && r[f] !== undefined) { m[f] = r[f]; m.sources[f] = r.source; }
  }
  return out;
}

export type Range = 'D' | 'W' | 'M' | 'Y';
/** Groups points for charting: D = daily (30 d), W = weekly means (26 w), M = monthly (24 m), Y = yearly. */
export function bucket(points: Point[], range: Range, today: DayKey): { key: string; value: number }[] {
  const daily = dailyMeans(points).filter((p) => p.date <= today);
  const keyOf = (d: DayKey) => (range === 'D' ? d : range === 'W' ? weekStart(d) : range === 'M' ? monthKey(d) : d.slice(0, 4));
  const from = range === 'D' ? addDays(today, -29) : range === 'W' ? addDays(weekStart(today), -7 * 25) : range === 'M' ? `${Number(today.slice(0, 4)) - 2}-${today.slice(5, 7)}-01` : '0000';
  const g = new Map<string, number[]>();
  for (const p of daily) if (p.date >= from) (g.get(keyOf(p.date)) ?? g.set(keyOf(p.date), []).get(keyOf(p.date))!).push(p.value);
  return [...g.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => ({ key, value: v.reduce((a, b) => a + b, 0) / v.length }));
}
