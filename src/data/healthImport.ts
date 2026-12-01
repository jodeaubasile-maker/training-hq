import { db } from './db';
import { newId } from './repos';
import type { BodyMetric, DailyHealth, Ride, Run } from './types';
import { dayKey, type DayKey } from '../domain/dates';
import { parseDecimal } from '../domain/numbers';

/** Payload produced by the "TRAINING HQ Sync" iOS Shortcut (see docs/apple-health.md). */
export const PAYLOAD_SOURCE = 'thq-shortcut';
export const PAYLOAD_VERSION = 1;

export type SampleType = 'steps' | 'walkRunDistance' | 'activeEnergy' | 'restingEnergy' | 'weight' | 'bodyFat' | 'leanMass' | 'restingHR' | 'hrv' | 'sleep' | 'workout';
const TYPES: SampleType[] = ['steps', 'walkRunDistance', 'activeEnergy', 'restingEnergy', 'weight', 'bodyFat', 'leanMass', 'restingHR', 'hrv', 'sleep', 'workout'];
export type HealthSample = { type: SampleType; start: string; end: string; value: number | string; unit?: string; meta?: Record<string, unknown> };
export type NormalizedSample = { type: SampleType; start: Date; end: Date; date: DayKey; value: number; meta: Record<string, unknown> };
export type ImportSummary = { bodyNew: number; bodyDuplicate: number; daysUpdated: number; workoutsNew: number; workoutsDuplicate: number; skipped: { type: string; reason: string }[] };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** ISO, "7 Dec 2026 at 07:02" and "07/12/2026, 07:02" (day first) — the formats Shortcuts produces. */
export function parseShortcutDate(s: string): Date | null {
  const t = String(s).trim();
  let m = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})(?:\s*(?:at|,)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const mo = MONTHS.indexOf(m[2].toLowerCase());
    if (mo < 0) return null;
    return new Date(Number(m[3]), mo, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  }
  m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4}),?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normaliseValue(type: SampleType, raw: number | string, unitIn?: string): number | null {
  const text = String(raw).toLowerCase();
  const unit = (unitIn ?? '').toLowerCase() || (text.match(/[a-z%/]+/)?.[0] ?? '');
  // Whole-number types: "12.011" / "12,011" / "12 011" are thousands groupings (regional formats), not decimals.
  const grouped = String(raw).trim().replace(/\s*[a-zA-Z%/]+$/, '').match(/^(\d{1,3})((?:[.,\s\u00A0\u202F]\d{3})+)$/);
  const countType = type === 'steps' || type === 'activeEnergy' || type === 'restingEnergy';
  let v = countType && grouped ? Number(grouped[1] + grouped[2].replace(/[^\d]/g, '')) : parseDecimal(raw);
  if (v === null) return null;
  switch (type) {
    case 'weight': case 'leanMass': if (unit.startsWith('lb') || text.includes('lb')) v *= 0.45359237; break;
    case 'walkRunDistance': if (unit === 'mi' || text.includes('mi')) v *= 1.609344; else if (unit === 'm') v /= 1000; break;
    case 'activeEnergy': case 'restingEnergy': if (unit === 'kj' || text.includes('kj')) v /= 4.184; v = Math.round(v); break;
    case 'bodyFat': if (v <= 1) v *= 100; break;
    case 'sleep': if (unit.startsWith('min') || text.includes('min')) v /= 60; else if (unit === 's' || unit === 'sec') v /= 3600; break;
  }
  return Math.round(v * 1000) / 1000;
}

export function parseHealthPayload(text: string): { ok: true; samples: NormalizedSample[] } | { ok: false; error: string } {
  let json: unknown;
  try { json = JSON.parse(text.trim()); } catch { return { ok: false, error: "That isn't a TRAINING HQ Sync payload. Run the Shortcut again, then tap Sync." }; }
  const p = json as { source?: string; version?: number; samples?: HealthSample[] };
  if (!p || p.source !== PAYLOAD_SOURCE || !Array.isArray(p.samples)) return { ok: false, error: "That isn't a TRAINING HQ Sync payload. Run the Shortcut again, then tap Sync." };
  if (Number(p.version) > PAYLOAD_VERSION) return { ok: false, error: 'This payload was made by a newer version of the Shortcut. Update TRAINING HQ first.' };
  const samples: NormalizedSample[] = [];
  for (const s of p.samples) {
    if (!TYPES.includes(s.type)) continue;
    const start = parseShortcutDate(s.start);
    const end = parseShortcutDate(s.end ?? s.start) ?? start;
    if (!start || !end) continue;
    const value = s.type === 'workout' ? 0 : normaliseValue(s.type, s.value, s.unit);
    if (value === null) continue;
    samples.push({ type: s.type, start, end, date: dayKey(s.type === 'sleep' ? end : start), value, meta: s.meta ?? {} });
  }
  return { ok: true, samples };
}

const DAILY_MAP: Partial<Record<SampleType, { field: keyof DailyHealth; agg: 'sum' | 'mean'; dp: number }>> = {
  steps: { field: 'steps', agg: 'sum', dp: 0 }, walkRunDistance: { field: 'walkRunKm', agg: 'sum', dp: 2 },
  activeEnergy: { field: 'activeKcal', agg: 'sum', dp: 0 }, restingEnergy: { field: 'restingKcal', agg: 'sum', dp: 0 },
  restingHR: { field: 'restingHr', agg: 'mean', dp: 0 }, hrv: { field: 'hrvMs', agg: 'mean', dp: 0 }, sleep: { field: 'sleepH', agg: 'sum', dp: 2 },
};
const BODY_MAP: Partial<Record<SampleType, keyof BodyMetric>> = { weight: 'weightKg', bodyFat: 'bodyFatPct', leanMass: 'leanKg' };
const minute = (d: Date) => new Date(Math.floor(d.getTime() / 60000) * 60000).toISOString();
const rnd = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;

async function run(samples: NormalizedSample[], write: boolean): Promise<ImportSummary> {
  const sum: ImportSummary = { bodyNew: 0, bodyDuplicate: 0, daysUpdated: 0, workoutsNew: 0, workoutsDuplicate: 0, skipped: [] };
  const now = new Date().toISOString();
  const base = { createdAt: now, updatedAt: now, source: 'apple-health' as const };
  const dailyW: DailyHealth[] = [], bodyW: BodyMetric[] = [], runsW: Run[] = [], ridesW: Ride[] = [];

  // Daily aggregates → one imported row per day; manual rows are separate and untouched.
  const days = new Map<DayKey, Map<keyof DailyHealth, number[]>>();
  for (const s of samples) {
    const m = DAILY_MAP[s.type];
    if (!m) continue;
    const day = days.get(s.date) ?? days.set(s.date, new Map()).get(s.date)!;
    (day.get(m.field) ?? day.set(m.field, []).get(m.field)!).push(s.value);
  }
  for (const [date, fields] of days) {
    const id = `${date}:apple-health`;
    const existing = await db.dailyHealth.get(id);
    const row: DailyHealth = existing ? { ...existing } : { id, ...base, date, steps: null, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null };
    let changed = !existing;
    for (const [field, vals] of fields) {
      const m = Object.values(DAILY_MAP).find((x) => x!.field === field)!;
      const v = rnd(m.agg === 'sum' ? vals.reduce((a, b) => a + b, 0) : vals.reduce((a, b) => a + b, 0) / vals.length, m.dp);
      if (row[field] !== v) { (row as Record<string, unknown>)[field] = v; changed = true; }
    }
    if (changed) { sum.daysUpdated++; dailyW.push({ ...row, updatedAt: now }); }
  }

  // Body composition: samples at the same minute merge into one measurement.
  const groups = new Map<string, NormalizedSample[]>();
  for (const s of samples) if (BODY_MAP[s.type]) (groups.get(minute(s.start)) ?? groups.set(minute(s.start), []).get(minute(s.start))!).push(s);
  for (const [at, ss] of groups) {
    const id = `ah-body-${at}`;
    const existing = await db.bodyMetrics.get(id);
    const vals = Object.fromEntries(ss.map((s) => [BODY_MAP[s.type]!, rnd(s.value, 2)]));
    if (existing && Object.entries(vals).every(([k, v]) => (existing as Record<string, unknown>)[k] === v)) { sum.bodyDuplicate++; continue; }
    sum.bodyNew++;
    bodyW.push({ id, ...base, at, date: ss[0].date, weightKg: null, bodyFatPct: null, muscleKg: null, leanKg: null, visceral: null, waterPct: null, boneKg: null, ...(existing ?? {}), ...vals, updatedAt: now } as BodyMetric);
  }

  // Workouts → pending runs/rides the user completes with type and effort.
  const existingRuns = await db.runs.toArray();
  const knownStarts = [...existingRuns, ...(await db.rides.toArray())].map((x) => x.startedAt).filter(Boolean).map((x) => new Date(x!).getTime());
  const enriched: Run[] = [];
  for (const s of samples.filter((x) => x.type === 'workout')) {
    const activity = String(s.meta.activity ?? '').toLowerCase();
    const durationSec = Math.round((s.end.getTime() - s.start.getTime()) / 1000);
    if (knownStarts.some((t) => Math.abs(t - s.start.getTime()) <= 120_000)) { sum.workoutsDuplicate++; continue; }
    const distanceKm = s.meta.distanceKm !== undefined ? parseDecimal(s.meta.distanceKm as string) : null;
    const avgHr = s.meta.avgHr !== undefined ? parseDecimal(s.meta.avgHr as string) : null;
    if (activity.includes('run')) {
      if (!distanceKm) { sum.skipped.push({ type: 'workout', reason: 'Run without distance' }); continue; }
      // Same run already logged by hand: enrich it instead of counting the kilometres twice.
      const match = existingRuns.find((r) => r.date === s.date && !r.startedAt && Math.abs(r.distanceKm - distanceKm) <= distanceKm * 0.05);
      if (match) {
        sum.workoutsDuplicate++;
        match.startedAt = s.start.toISOString();
        if (match.avgHr === null && avgHr) match.avgHr = Math.round(avgHr);
        enriched.push({ ...match, updatedAt: now });
        knownStarts.push(s.start.getTime());
        continue;
      }
      runsW.push({ id: newId(), ...base, date: s.date, startedAt: s.start.toISOString(), distanceKm, durationSec, type: 'easy', mode: activity.includes('indoor') || activity.includes('treadmill') ? 'treadmill' : 'outdoor', avgHr: avgHr ? Math.round(avgHr) : null, maxHr: null, elevationM: null, rpe: null, notes: '', intervals: null, pendingDetails: true });
    } else if (activity.includes('cycl') || activity.includes('bik')) {
      ridesW.push({ id: newId(), ...base, date: s.date, startedAt: s.start.toISOString(), durationSec, distanceKm, avgSpeedKmh: distanceKm ? rnd(distanceKm / (durationSec / 3600), 1) : null, avgHr: avgHr ? Math.round(avgHr) : null, powerW: null, intensity: null, calories: null, indoor: activity.includes('indoor'), notes: '', pendingDetails: true });
    } else { sum.skipped.push({ type: 'workout', reason: `Activity “${s.meta.activity ?? 'unknown'}” not tracked` }); continue; }
    sum.workoutsNew++;
    knownStarts.push(s.start.getTime());
  }

  if (write) {
    await db.transaction('rw', [db.dailyHealth, db.bodyMetrics, db.runs, db.rides, db.importLog], async () => {
      await db.dailyHealth.bulkPut(dailyW);
      await db.bodyMetrics.bulkPut(bodyW);
      await db.runs.bulkPut([...runsW, ...enriched]);
      await db.rides.bulkPut(ridesW);
      await db.importLog.add({ id: newId(), ...base, at: now, kind: 'health', summary: `${sum.bodyNew} body, ${sum.daysUpdated} days, ${sum.workoutsNew} workouts` });
    });
  }
  return sum;
}

export const previewImport = (samples: NormalizedSample[]) => run(samples, false);
export const applyImport = (samples: NormalizedSample[]) => run(samples, true);
