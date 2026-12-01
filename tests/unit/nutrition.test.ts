import { beforeEach, describe, expect, it } from 'vitest';
import { dayTargets, dayTotals, kcalSuggestion, weeklySummary } from '../../src/domain/nutrition';
import { defaultWeeklyTemplate } from '../../src/data/seed';
import { generatePlan } from '../../src/domain/hmPlan';
import { trainingPaces } from '../../src/domain/pace';
import { addDays } from '../../src/domain/dates';
import type { Meal } from '../../src/data/types';
import { openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import { FoodDbDisabledError, foodApi } from '../../src/data/foodApi';

const wt = defaultWeeklyTemplate();
const plan = generatePlan('2026-12-01', '2027-02-14', wt, trainingPaces(3060));
const P = (d: string) => plan.find((p) => p.date === d);
const meal = (date: string, kcal: number, protein: number): Meal => ({ id: date + kcal + protein, createdAt: '', updatedAt: '', source: 'manual', date, time: '12:00', slot: 'lunch', name: 'x', kcal, protein, carbs: 0, fat: 0, foodId: null, grams: null });
const weighIns = (n: number, start: number, perDay: number, end = '2026-12-14') => Array.from({ length: n }, (_, i) => ({ date: addDays(end, -(n - 1 - i) * 2), value: start + perDay * 2 * i }));

describe('targets', () => {
  it('Tuesday intervals → 2750 kcal, 338 g carbs', () => {
    const t = dayTargets('2026-12-01', wt, P('2026-12-01'));
    expect(t).toEqual({ kcal: 2750, protein: 170, fat: 80, fatRange: [75, 85], carbs: 338 });
  });
  it('Sunday long → 2900; falls back to weekday without a plan', () => {
    expect(dayTargets('2026-12-06', wt, P('2026-12-06')).kcal).toBe(2900);
    expect(dayTargets('2026-12-04', wt).kcal).toBe(2300);
  });
  it('totals', () => {
    expect(dayTotals([meal('2026-12-01', 650, 55), meal('2026-12-01', 350, 30)])).toEqual({ kcal: 1000, protein: 85, carbs: 0, fat: 0 });
  });
});

describe('kcalSuggestion', () => {
  const base = { today: '2026-12-14', weeksStalled: 0, adherence: 0.9, hungerAvg: 2, poorRecoveryDays: 0 };
  it('null with fewer than 5 weigh-ins in 14 days', () => {
    expect(kcalSuggestion({ ...base, weighIns: weighIns(4, 86, -0.1) })).toBeNull();
  });
  it('fast loss → +150 on all day types', () => {
    const s = kcalSuggestion({ ...base, weighIns: weighIns(7, 86, -0.8 / 7) })!;
    expect(s.deltaKcal).toBe(150);
    expect(s.dayTypes).toEqual(expect.arrayContaining(['upper', 'intervals', 'recovery', 'run-legs', 'rest', 'long']));
  });
  it('stalled 3 weeks with good adherence → −100 on recovery and rest only', () => {
    const s = kcalSuggestion({ ...base, weeksStalled: 3, weighIns: weighIns(7, 85, 0) })!;
    expect(s.deltaKcal).toBe(-100);
    expect(s.dayTypes).toEqual(['recovery', 'rest']);
  });
  it('no cut when hungry', () => {
    expect(kcalSuggestion({ ...base, weeksStalled: 3, hungerAvg: 4, weighIns: weighIns(7, 85, 0) })!.deltaKcal).toBe(0);
  });
  it('no cut with poor recovery', () => {
    expect(kcalSuggestion({ ...base, weeksStalled: 3, poorRecoveryDays: 2, weighIns: weighIns(7, 85, 0) })!.deltaKcal).toBe(0);
  });
});

describe('weeklySummary', () => {
  it('counts protein days within 10 g of 170', () => {
    const meals = ['2026-11-30', '2026-12-01', '2026-12-02'].map((d, i) => meal(d, 2400, [170, 159, 160][i]));
    const s = weeklySummary(meals, wt, plan, '2026-11-30');
    expect(s.proteinDaysHit).toBe(2);
    expect(s.days).toHaveLength(7);
    expect(s.days[1].target).toBe(2750);
  });
});

describe('foodApi', () => {
  beforeEach(async () => { await resetDbForTests(); await openDb(); await seedIfEmpty(); });
  it('refuses to call out when the food database is off', async () => {
    await expect(foodApi.search('banana')).rejects.toBeInstanceOf(FoodDbDisabledError);
  });
});
