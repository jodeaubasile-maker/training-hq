import type { Exercise, GymSession, GymSet, TemplateExercise } from '../data/types';
import type { DayKey } from './dates';

export type SessionStats = { sets: number; reps: number; volumeKg: number; timedSec: number };

export function sessionStats(s: GymSession, exercises: Map<string, Exercise>): SessionStats {
  const out: SessionStats = { sets: 0, reps: 0, volumeKg: 0, timedSec: 0 };
  for (const ex of s.exercises) {
    const unit = exercises.get(ex.exerciseId)?.unit ?? 'kg';
    for (const set of ex.sets) {
      if (!set.done) continue;
      out.sets++;
      if (unit === 'seconds') out.timedSec += set.reps ?? 0;
      else {
        out.reps += set.reps ?? 0;
        if (unit === 'kg') out.volumeKg += (set.weight ?? 0) * (set.reps ?? 0);
      }
    }
  }
  out.volumeKg = Math.round(out.volumeKg * 10) / 10;
  return out;
}

export const e1rm = (weight: number, reps: number) => (reps <= 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10);

export type PRKind = 'weight' | 'e1rm' | 'set-volume';
export type PR = { exerciseId: string; kind: PRKind; value: number; date: DayKey };

const scoredSets = (sets: GymSet[]) => sets.filter((x) => x.done && (x.weight ?? 0) > 0 && (x.reps ?? 0) > 0);

function bestOf(sets: GymSet[]): Record<PRKind, number> | null {
  const ok = scoredSets(sets);
  if (!ok.length) return null;
  return {
    weight: Math.max(...ok.map((x) => x.weight!)),
    e1rm: Math.max(...ok.map((x) => e1rm(x.weight!, x.reps!))),
    'set-volume': Math.max(...ok.map((x) => x.weight! * x.reps!)),
  };
}

const done = (h: GymSession[]) => h.filter((s) => s.status === 'done').sort((a, b) => a.date.localeCompare(b.date));

export function personalRecords(history: GymSession[], exerciseId: string): PR[] {
  const best = new Map<PRKind, PR>();
  for (const s of done(history)) {
    for (const ex of s.exercises.filter((e) => e.exerciseId === exerciseId)) {
      const b = bestOf(ex.sets);
      if (!b) continue;
      for (const k of Object.keys(b) as PRKind[]) {
        const cur = best.get(k);
        if (!cur || b[k] > cur.value) best.set(k, { exerciseId, kind: k, value: b[k], date: s.date });
      }
    }
  }
  return [...best.values()];
}

/** PRs set by `session` that strictly beat every earlier session. An exercise's first-ever session sets no PR. */
export function newPRs(session: GymSession, history: GymSession[]): PR[] {
  const earlier = history.filter((h) => h.id !== session.id && h.date <= session.date);
  const out: PR[] = [];
  for (const ex of session.exercises) {
    const b = bestOf(ex.sets);
    if (!b) continue;
    const prev = personalRecords(earlier, ex.exerciseId);
    if (!prev.length) continue;
    for (const p of prev) if (b[p.kind] > p.value) out.push({ exerciseId: ex.exerciseId, kind: p.kind, value: b[p.kind], date: session.date });
  }
  return out;
}

export function lastPerformance(history: GymSession[], exerciseId: string, before: DayKey): { date: DayKey; sets: GymSet[] } | null {
  const sessions = done(history).filter((s) => s.date < before).reverse();
  for (const s of sessions) {
    const ex = s.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((x) => x.done));
    if (ex) return { date: s.date, sets: ex.sets.filter((x) => x.done) };
  }
  return null;
}

export type Suggestion = { action: 'increase' | 'hold'; toKg: number | null; reason: string };

/** Suggestion only — never applied automatically. */
export function progressionSuggestion(t: TemplateExercise, ex: Exercise, last: GymSet[], prev: GymSet[] | null): Suggestion {
  if (ex.unit !== 'kg' || !last.length) return { action: 'hold', toKg: null, reason: 'No weighted history yet' };
  const working = last.filter((x) => x.done);
  const topWeight = Math.max(...working.map((x) => x.weight ?? 0));
  const atTop = (sets: GymSet[]) => sets.length >= t.sets && sets.every((x) => (x.reps ?? 0) >= t.repMax);
  if (working.some((x) => x.rir === 0)) return { action: 'hold', toKg: null, reason: 'A set was at failure (RIR 0) — hold the weight' };
  if (!atTop(working)) return { action: 'hold', toKg: null, reason: `Build to ${t.sets} × ${t.repMax} before adding weight` };
  const rirKnown = working.every((x) => x.rir !== null);
  if (rirKnown && working.every((x) => (x.rir ?? 0) >= 2)) {
    return { action: 'increase', toKg: topWeight + ex.incrementKg, reason: `All sets at ${t.repMax} reps with 2+ in reserve` };
  }
  if (!rirKnown && prev && atTop(prev.filter((x) => x.done))) {
    return { action: 'increase', toKg: topWeight + ex.incrementKg, reason: `Top of range two sessions running` };
  }
  if (rirKnown) return { action: 'hold', toKg: null, reason: 'Top of range but close to failure — hold' };
  return { action: 'hold', toKg: null, reason: 'Top of range — repeat once more (or log RIR) before adding weight' };
}

export function compareToPrevious(curr: SessionStats, prev: SessionStats | null): { volumeDelta: number; repsDelta: number } | null {
  if (!prev) return null;
  return { volumeDelta: Math.round((curr.volumeKg - prev.volumeKg) * 10) / 10, repsDelta: curr.reps - prev.reps };
}

export const restRemaining = (startedAtMs: number, durationSec: number, nowMs: number) =>
  Math.max(0, Math.ceil(durationSec - (nowMs - startedAtMs) / 1000));
