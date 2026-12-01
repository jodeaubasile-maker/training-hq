import { describe, expect, it } from 'vitest';
import { e1rm, lastPerformance, newPRs, personalRecords, progressionSuggestion, restRemaining, sessionStats, compareToPrevious } from '../../src/domain/gym';
import { EXERCISES, TEMPLATES, baselineSession } from '../../src/data/seed';
import type { Exercise, GymSession, GymSet } from '../../src/data/types';

const exMap = new Map<string, Exercise>(EXERCISES.map(([id, name, category, unit, incrementKg]) => [id, { id, name, category, unit, incrementKg, createdAt: '', updatedAt: '', source: 'seed' }]));
const bench = exMap.get('bench-press')!;
const benchT = TEMPLATES[0].exercises[0];
const s = (weight: number, reps: number, rir: number | null = null): GymSet => ({ weight, reps, rir, done: true });

describe('gym', () => {
  it('session stats of the 30 Nov baseline', () => {
    expect(sessionStats(baselineSession(), exMap)).toEqual({ sets: 26, reps: 249, volumeKg: 9195, timedSec: 180 });
  });
  it('ignores sets not marked done', () => {
    const sess = baselineSession();
    sess.exercises[0].sets[0].done = false;
    expect(sessionStats(sess, exMap).volumeKg).toBe(9195 - 560);
  });
  it('e1rm (Epley)', () => {
    expect(e1rm(70, 8)).toBe(88.7);
    expect(e1rm(100, 1)).toBe(100);
  });
  it('suggests increase when top of range with RIR >= 2', () => {
    expect(progressionSuggestion(benchT, bench, [s(70, 10, 2), s(70, 10, 2), s(70, 10, 3), s(70, 10, 2)], null)).toMatchObject({ action: 'increase', toKg: 72.5 });
  });
  it('without RIR needs two sessions at top of range', () => {
    const top = [s(70, 10), s(70, 10), s(70, 10), s(70, 10)];
    expect(progressionSuggestion(benchT, bench, top, top)).toMatchObject({ action: 'increase', toKg: 72.5 });
    const once = progressionSuggestion(benchT, bench, top, null);
    expect(once.action).toBe('hold');
    expect(once.reason).toMatch(/repeat once more/i);
  });
  it('holds when reps fall short or RIR 0', () => {
    expect(progressionSuggestion(benchT, bench, [s(70, 8), s(70, 8), s(70, 7), s(70, 6)], null).action).toBe('hold');
    expect(progressionSuggestion(benchT, bench, [s(70, 10, 2), s(70, 10, 0), s(70, 10, 2), s(70, 10, 2)], null).action).toBe('hold');
  });
  it('detects new PRs against history', () => {
    const hist = [baselineSession()];
    const next: GymSession = { ...baselineSession(), id: 'n', date: '2026-12-07', exercises: [{ exerciseId: 'bench-press', sets: [s(72.5, 8)] }] };
    const prs = newPRs(next, hist);
    expect(prs.map((p) => p.kind)).toEqual(expect.arrayContaining(['weight', 'e1rm']));
    expect(personalRecords(hist, 'bench-press').find((p) => p.kind === 'weight')!.value).toBe(70);
  });
  it('first-ever session for an exercise is not a PR', () => {
    const next: GymSession = { ...baselineSession(), id: 'n', date: '2026-12-10', exercises: [{ exerciseId: 'back-squat', sets: [s(80, 8)] }] };
    expect(newPRs(next, [baselineSession()])).toEqual([]);
  });
  it('last performance before a date', () => {
    const lp = lastPerformance([baselineSession()], 'bench-press', '2026-12-07')!;
    expect(lp.date).toBe('2026-11-30');
    expect(lp.sets).toHaveLength(4);
    expect(lastPerformance([baselineSession()], 'bench-press', '2026-11-30')).toBeNull();
  });
  it('compares to previous session', () => {
    const prev = baselineSession();
    const curr = baselineSession();
    curr.exercises[0].sets[0] = s(72.5, 8);
    expect(compareToPrevious(sessionStats(curr, exMap), sessionStats(prev, exMap))).toEqual({ volumeDelta: 20, repsDelta: 0 });
  });
  it('rest timer survives a locked screen', () => {
    expect(restRemaining(0, 120, 45_000)).toBe(75);
    expect(restRemaining(0, 120, 600_000)).toBe(0);
  });
});
