import { describe, expect, it } from 'vitest';
import { recoverySuggestion } from '../../src/domain/recovery';
import { addDays } from '../../src/domain/dates';
import type { CheckIn, DailyHealth } from '../../src/data/types';

const T = '2026-12-14';
const ci = (p: Partial<CheckIn>): CheckIn => ({ id: 'c', createdAt: '', updatedAt: '', source: 'manual', date: T, sleepQuality: 4, fatigue: 2, soreness: 2, motivation: 4, hunger: 3, notes: '', ...p });
const day = (date: string, p: Partial<DailyHealth>): DailyHealth => ({ id: date, createdAt: '', updatedAt: '', source: 'apple-health', date, steps: null, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null, ...p });
const base = { daily: [] as DailyHealth[], recentHard: [] as string[], today: T, plannedToday: undefined };
const rhrDays = (n: number, v: number) => Array.from({ length: n }, (_, i) => day(addDays(T, -(i + 1)), { restingHr: v }));

describe('recoverySuggestion', () => {
  it('null without check-in or baseline', () => {
    expect(recoverySuggestion({ ...base, checkin: null })).toBeNull();
  });
  it('all good → as planned', () => {
    expect(recoverySuggestion({ ...base, checkin: ci({}) })).toEqual({ level: 'as-planned', reasons: [] });
  });
  it('one flag → reduce', () => {
    expect(recoverySuggestion({ ...base, checkin: ci({ soreness: 4 }) })).toEqual({ level: 'reduce', reasons: ['Soreness 4/5'] });
  });
  it('two flags → active recovery', () => {
    expect(recoverySuggestion({ ...base, checkin: ci({ fatigue: 4, sleepQuality: 2 }) })!.level).toBe('active-recovery');
  });
  it('fatigue 5 → rest', () => {
    expect(recoverySuggestion({ ...base, checkin: ci({ fatigue: 5 }) })!.level).toBe('rest');
  });
  it('RHR ignored with only 6 days of baseline', () => {
    const daily = [...rhrDays(6, 52), day(T, { restingHr: 60 })];
    expect(recoverySuggestion({ ...base, daily, checkin: ci({}) })!.level).toBe('as-planned');
  });
  it('RHR flag applies with 7 days of baseline', () => {
    const daily = [...rhrDays(7, 52), day(T, { restingHr: 58 })];
    const r = recoverySuggestion({ ...base, daily, checkin: ci({}) })!;
    expect(r.level).toBe('reduce');
    expect(r.reasons[0]).toMatch(/Resting HR 6 bpm above your 7-day average/);
  });
  it('baseline data alone can give a suggestion without a check-in', () => {
    const daily = [...rhrDays(7, 52), day(T, { restingHr: 52 })];
    expect(recoverySuggestion({ ...base, daily, checkin: null })!.level).toBe('as-planned');
  });
  it('two hard sessions in 48 h before a hard day', () => {
    const plannedToday = { dayType: 'intervals' } as never;
    const r = recoverySuggestion({ ...base, checkin: ci({}), recentHard: [addDays(T, -2), addDays(T, -1)], plannedToday })!;
    expect(r.level).toBe('reduce');
    expect(r.reasons[0]).toMatch(/hard sessions/);
  });
  it('short sleep from Health counts', () => {
    expect(recoverySuggestion({ ...base, daily: [day(T, { sleepH: 5.2 })], checkin: ci({}) })!.reasons).toContain('Sleep 5.2 h');
  });
});
