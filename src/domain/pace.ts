import type { DayKey } from './dates';

export const HM_METERS = 21097.5;
export const RACE_DATE: DayKey = '2027-02-14';
export const RACE_NAME = 'Barcelona Half Marathon';
export const TARGET_HM_SEC = 6000;
export const TARGET_PACE_SEC = 284;

export const paceSecPerKm = (distanceKm: number, durationSec: number) => durationSec / distanceKm;
export const speedKmh = (distanceKm: number, durationSec: number) => distanceKm / (durationSec / 3600);
export const paceToKmh = (secPerKm: number) => 3600 / secPerKm;
export const kmhToPace = (kmh: number) => 3600 / kmh;

export function formatPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** "4:44" or "4.44" → 284 seconds per km. */
export function parsePace(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2})[:.,'](\d{1,2})$/);
  if (!m) return null;
  const sec = Number(m[2].padEnd(2, '0'));
  if (sec >= 60) return null;
  return Number(m[1]) * 60 + sec;
}

export const riegel = (d1m: number, t1s: number, d2m: number) => t1s * Math.pow(d2m / d1m, 1.06);

/** Training pace ranges (sec/km) derived from current 10k fitness, not from the goal. */
export function trainingPaces(ref10kSec: number) {
  const p10 = ref10kSec / 10;
  const r = (a: number, b: number): [number, number] => [Math.round(p10 * a), Math.round(p10 * b)];
  return {
    easy: r(1.145, 1.24),
    tempo: r(0.975, 0.995),
    interval: r(0.915, 0.945),
    hmGoalPredicted: Math.round(riegel(10000, ref10kSec, HM_METERS) / (HM_METERS / 1000)),
  };
}
export type TrainingPaces = ReturnType<typeof trainingPaces>;
