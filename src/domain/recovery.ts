import type { CheckIn, DailyHealth, PlannedSession } from '../data/types';
import { addDays, type DayKey } from './dates';

export type RecoveryLevel = 'as-planned' | 'reduce' | 'active-recovery' | 'rest';
export const RECOVERY_LABEL: Record<RecoveryLevel, string> = { 'as-planned': 'Train as planned', reduce: 'Reduce intensity', 'active-recovery': 'Active recovery', rest: 'Rest day' };
const HARD_DAYS = new Set(['intervals', 'long', 'run-legs']);

function baseline(daily: DailyHealth[], key: 'restingHr' | 'hrvMs', today: DayKey): number | null {
  const prior = daily.filter((d) => d.date >= addDays(today, -7) && d.date < today && d[key] !== null).map((d) => d[key]!);
  return prior.length >= 7 ? prior.reduce((a, b) => a + b, 0) / prior.length : null;
}

/**
 * Simple, transparent rules — not a readiness score and not a diagnosis.
 * RHR/HRV only count once 7 prior days of personal data exist.
 */
export function recoverySuggestion(input: { checkin: CheckIn | null; daily: DailyHealth[]; recentHard: DayKey[]; today: DayKey; plannedToday: PlannedSession | undefined }): { level: RecoveryLevel; reasons: string[] } | null {
  const { checkin: c, daily, today } = input;
  const rhrBase = baseline(daily, 'restingHr', today);
  const hrvBase = baseline(daily, 'hrvMs', today);
  if (!c && rhrBase === null && hrvBase === null) return null;
  const now = daily.find((d) => d.date === today);
  const reasons: string[] = [];
  if (c?.fatigue != null && c.fatigue >= 4) reasons.push(`Fatigue ${c.fatigue}/5`);
  if (c?.soreness != null && c.soreness >= 4) reasons.push(`Soreness ${c.soreness}/5`);
  if (c?.sleepQuality != null && c.sleepQuality <= 2) reasons.push(`Sleep quality ${c.sleepQuality}/5`);
  if (c?.motivation != null && c.motivation <= 1) reasons.push(`Motivation ${c.motivation}/5`);
  if (now?.sleepH != null && now.sleepH < 6) reasons.push(`Sleep ${Math.round(now.sleepH * 10) / 10} h`);
  if (rhrBase !== null && now?.restingHr != null && now.restingHr > rhrBase + 5) reasons.push(`Resting HR ${Math.round(now.restingHr - rhrBase)} bpm above your 7-day average`);
  if (hrvBase !== null && now?.hrvMs != null && now.hrvMs < hrvBase * 0.85) reasons.push(`HRV ${Math.round((1 - now.hrvMs / hrvBase) * 100)}% below your 7-day average`);
  const hard48 = input.recentHard.filter((d) => d >= addDays(today, -2) && d < today).length;
  if (hard48 >= 2 && input.plannedToday && HARD_DAYS.has(input.plannedToday.dayType)) reasons.push('Two hard sessions in the last 48 h before another hard day');
  const level: RecoveryLevel = c?.fatigue === 5 || c?.soreness === 5 || reasons.length >= 4 ? 'rest' : reasons.length >= 2 ? 'active-recovery' : reasons.length === 1 ? 'reduce' : 'as-planned';
  return { level, reasons };
}
