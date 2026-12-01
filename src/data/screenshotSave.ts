import { db } from './db';
import { repo } from './repos';
import type { BodyMetric, DailyHealth } from './types';
import type { DayKey } from '../domain/dates';
import type { HealthField } from '../ocr/parse';

export type ScaleReading = { date: DayKey; time: string | null; weightKg: number | null; bodyFatPct: number | null; waterPct: number | null; musclePct: number | null };

/** Saves a user-confirmed scale reading. The same date+time updates the earlier save instead of duplicating it. */
export async function saveScaleReading(r: ScaleReading): Promise<BodyMetric> {
  const [y, m, d] = r.date.split('-').map(Number);
  const [hh, mm] = (r.time ?? '08:00').split(':').map(Number);
  const at = new Date(y, m - 1, d, hh, mm).toISOString();
  const id = `shot-${at}`;
  const existing = await db.bodyMetrics.get(id);
  return repo(db.bodyMetrics).put({
    ...(existing ?? { muscleKg: null, leanKg: null, visceral: null, boneKg: null }),
    id, at, date: r.date, source: 'manual',
    weightKg: r.weightKg, bodyFatPct: r.bodyFatPct, waterPct: r.waterPct, musclePct: r.musclePct,
  });
}

/** Merges confirmed daily values into that day's manual row, keeping fields it doesn't mention. */
export async function saveDailyValues(date: DayKey, values: Partial<Record<HealthField, number>>): Promise<void> {
  const id = `${date}:manual`;
  const existing = await db.dailyHealth.get(id);
  await repo(db.dailyHealth).put({
    steps: null, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null,
    ...(existing ?? {}), ...values, id, date, source: 'manual',
  } as Partial<DailyHealth>);
}
