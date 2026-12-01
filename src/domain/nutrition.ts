import type { DayType, Meal, PlannedSession, WeeklyTemplate } from '../data/types';
import { addDays, dayRange, weekday, type DayKey } from './dates';
import { trendSummary, type Point } from './trend';

export const PROTEIN_G = 170;
export const FAT_G = 80;
export const FAT_RANGE: [number, number] = [75, 85];
export const ALL_DAY_TYPES: DayType[] = ['upper', 'intervals', 'recovery', 'run-legs', 'rest', 'long'];

export type Targets = { kcal: number; protein: number; fat: number; fatRange: [number, number]; carbs: number };

/** Day target from the planned day type (via the weekly template's kcal for that type); weekday fallback. */
export function dayTargets(k: DayKey, wt: WeeklyTemplate, plan?: PlannedSession | null): Targets {
  const byType = plan ? wt.days.find((d) => d.dayType === plan.dayType) : undefined;
  const kcal = (byType ?? wt.days[weekday(k)]).kcal;
  return { kcal, protein: PROTEIN_G, fat: FAT_G, fatRange: FAT_RANGE, carbs: Math.max(0, Math.round((kcal - PROTEIN_G * 4 - FAT_G * 9) / 4)) };
}

export function dayTotals(meals: Meal[]) {
  return meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

export type KcalSuggestion = { deltaKcal: number; dayTypes: DayType[]; reason: string };

/**
 * Weekly suggestion — the user accepts or ignores it. Never cuts run-heavy days
 * (intervals, run-legs, long); only trims recovery/rest days when progress has stalled.
 */
export function kcalSuggestion(input: { weighIns: Point[]; today: DayKey; weeksStalled: number; adherence: number; hungerAvg: number | null; poorRecoveryDays: number }): KcalSuggestion | null {
  const recent = input.weighIns.filter((p) => p.date > addDays(input.today, -14) && p.date <= input.today);
  if (recent.length < 5) return null;
  const rate = trendSummary(input.weighIns, input.today).slopePerWeek ?? 0;
  if (rate < -0.6) return { deltaKcal: 150, dayTypes: ALL_DAY_TYPES, reason: `Losing about ${Math.abs(rate).toFixed(1)} kg/week — faster than 0.5 kg/week risks muscle and performance` };
  const stalled = rate > -0.1 && input.weeksStalled >= 3;
  if (stalled && input.adherence >= 0.8 && (input.hungerAvg === null || input.hungerAvg < 4) && input.poorRecoveryDays === 0) {
    return { deltaKcal: -100, dayTypes: ['recovery', 'rest'], reason: 'Weight trend flat for 3+ weeks with good logging — small trim on recovery and rest days only' };
  }
  if (stalled) return { deltaKcal: 0, dayTypes: [], reason: 'Trend is flat, but hunger or recovery says hold for now' };
  return { deltaKcal: 0, dayTypes: [], reason: 'On track — no change' };
}

export function weeklySummary(meals: Meal[], wt: WeeklyTemplate, plan: PlannedSession[], weekStartKey: DayKey) {
  const days = dayRange(weekStartKey, addDays(weekStartKey, 6)).map((date) => {
    const tot = dayTotals(meals.filter((m) => m.date === date));
    const logged = meals.some((m) => m.date === date);
    return { date, kcal: logged ? tot.kcal : null, protein: logged ? tot.protein : null, target: dayTargets(date, wt, plan.find((p) => p.date === date)).kcal };
  });
  const logged = days.filter((d) => d.kcal !== null);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return {
    days,
    loggedDays: logged.length,
    avgKcal: avg(logged.map((d) => d.kcal!)),
    avgProtein: avg(logged.map((d) => d.protein!)),
    proteinDaysHit: logged.filter((d) => d.protein! >= PROTEIN_G - 10).length,
  };
}
