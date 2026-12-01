import { describe, expect, it } from 'vitest';
import { buildInsights, type InsightContext } from '../../src/domain/insights';
import { addDays } from '../../src/domain/dates';
import type { Meal, PlannedSession, Run } from '../../src/data/types';

const T = '2026-12-21'; // Monday
const run = (date: string, km: number, type: Run['type'] = 'easy'): Run => ({ id: date + km + type, createdAt: '', updatedAt: '', source: 'manual', date, distanceKm: km, durationSec: km * 330, type, mode: 'outdoor', avgHr: null, maxHr: null, elevationM: null, rpe: null, notes: '', intervals: null, pendingDetails: false });
const meal = (date: string, protein: number): Meal => ({ id: date + protein, createdAt: '', updatedAt: '', source: 'manual', date, time: '12:00', slot: 'lunch', name: 'x', kcal: 600, protein, carbs: 0, fat: 0, foodId: null, grams: null });
const planned = (date: string, dayType: PlannedSession['dayType'], title = 'Intervals'): PlannedSession => ({ id: date, createdAt: '', updatedAt: '', source: 'seed', date, dayType, title, templateId: null, run: null, edited: false, completedRef: null });
const ctx = (p: Partial<InsightContext>): InsightContext => ({ today: T, runs: [], weighIns: [], meals: [], targets: () => ({ protein: 170 }), plan: [], gym: [], ...p });

describe('insights', () => {
  it('nothing without data', () => {
    expect(buildInsights(ctx({}))).toEqual([]);
  });
  it('weekly running volume change', () => {
    const runs = [run('2026-12-08', 9), run('2026-12-10', 8), run('2026-12-15', 10), run('2026-12-17', 9)];
    const i = buildInsights(ctx({ runs }));
    expect(i.find((x) => x.id === 'run-volume')!.text).toContain('up 12%');
    expect(i.find((x) => x.id === 'run-volume')!.text).toContain('17.0 → 19.0 km');
  });
  it('no volume insight with only one prior week', () => {
    expect(buildInsights(ctx({ runs: [run('2026-12-15', 10)] })).find((x) => x.id === 'run-volume')).toBeUndefined();
  });
  it('weight trend needs 5 weigh-ins', () => {
    const four = Array.from({ length: 4 }, (_, i) => ({ date: addDays(T, -i * 3), value: 85 }));
    expect(buildInsights(ctx({ weighIns: four })).find((x) => x.id === 'weight-trend')).toBeUndefined();
    const six = Array.from({ length: 6 }, (_, i) => ({ date: addDays(T, -i * 2), value: 85 }));
    expect(buildInsights(ctx({ weighIns: six })).find((x) => x.id === 'weight-trend')!.text).toBe('Weight stable over the last 14 days');
  });
  it('protein target hits over the last 7 days', () => {
    const vals = [170, 165, 120, 171, 180, 90, 175];
    const meals = vals.map((p, i) => meal(addDays(T, -7 + i), p));
    expect(buildInsights(ctx({ meals })).find((x) => x.id === 'protein')!.text).toBe('Protein target hit on 5 of 7 days');
  });
  it('consecutive hard sessions before a hard day', () => {
    const runs = [run('2026-12-19', 8, 'tempo'), run('2026-12-20', 14, 'long')];
    const i = buildInsights(ctx({ runs, plan: [planned(T, 'intervals')] })).find((x) => x.id === 'consecutive-hard')!;
    expect(i.tone).toBe('caution');
    expect(i.text).toMatch(/Two hard sessions in 48 h/);
  });
  it('no hard-session warning when today is easy', () => {
    const runs = [run('2026-12-19', 8, 'tempo'), run('2026-12-20', 14, 'long')];
    expect(buildInsights(ctx({ runs, plan: [planned(T, 'rest', 'Rest')] })).find((x) => x.id === 'consecutive-hard')).toBeUndefined();
  });
  it('caps at 4 and puts cautions first', () => {
    const runs = [run('2026-12-08', 9), run('2026-12-10', 8), run('2026-12-15', 10), run('2026-12-17', 9), run('2026-12-19', 8, 'tempo'), run('2026-12-20', 14, 'long')];
    const weighIns = Array.from({ length: 6 }, (_, i) => ({ date: addDays(T, -i * 2), value: 85 }));
    const meals = [170, 165, 120, 171, 180, 90, 175].map((p, i) => meal(addDays(T, -7 + i), p));
    const plan = [planned(T, 'intervals'), { ...planned('2026-12-20', 'long', 'Long run'), run: { type: 'long' as const, distanceKm: 14, detail: '', targetPaceSec: null } }];
    const out = buildInsights(ctx({ runs, weighIns, meals, plan }));
    expect(out.length).toBeLessThanOrEqual(4);
    expect(out[0].tone).toBe('caution');
  });
});
