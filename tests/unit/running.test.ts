import { describe, expect, it } from 'vitest';
import { INTERVAL_PRESETS, avgPaceByType, bestPrediction, longestRun, monthlyKm, runPRs, weeklyKm } from '../../src/domain/running';
import { HM_METERS, riegel } from '../../src/domain/pace';
import { baselineProfile } from '../../src/data/seed';
import type { Run } from '../../src/data/types';

const run = (date: string, distanceKm: number, durationSec: number, type: Run['type'] = 'easy'): Run => ({
  id: date + distanceKm, createdAt: '', updatedAt: '', source: 'manual', date, distanceKm, durationSec, type, mode: 'outdoor',
  avgHr: null, maxHr: null, elevationM: null, rpe: null, notes: '', intervals: null, pendingDetails: false,
});

describe('running', () => {
  it('weekly km by Monday-start weeks', () => {
    const runs = [run('2026-11-30', 5, 1800), run('2026-12-06', 10, 3600), run('2026-12-07', 8, 2900)];
    expect(weeklyKm(runs, 2, '2026-12-07')).toEqual([{ week: '2026-11-30', km: 15 }, { week: '2026-12-07', km: 8 }]);
  });
  it('monthly km', () => {
    expect(monthlyKm([run('2026-11-30', 5, 1800), run('2026-12-06', 10, 3600)], 2, '2026-12-07')).toEqual([{ month: '2026-11', km: 5 }, { month: '2026-12', km: 10 }]);
  });
  it('PRs from whole runs only, scaled to exact distance', () => {
    const prs = runPRs([run('2026-12-06', 10.2, 3060)]);
    expect(prs.find((p) => p.label === '10 km')).toEqual({ label: '10 km', durationSec: 3000, date: '2026-12-06' });
    expect(runPRs([run('2026-12-06', 9.9, 3000)]).find((p) => p.label === '10 km')).toBeUndefined();
  });
  it('a long run does not produce a 1 km PR (must be within +3%)', () => {
    expect(runPRs([run('2026-12-06', 10, 3000)]).map((p) => p.label)).toEqual(['10 km']);
  });
  it('prediction falls back to the reported baseline 10k', () => {
    expect(bestPrediction([], baselineProfile(), '2026-12-01')).toEqual({ sec: 6752, basis: 'baseline', date: null });
  });
  it('prediction from a recent tempo run', () => {
    const p = bestPrediction([run('2026-12-01', 5, 1380, 'tempo')], baselineProfile(), '2026-12-01');
    expect(p).toEqual({ sec: Math.round(riegel(5000, 1380, HM_METERS)), basis: 'run', date: '2026-12-01' });
  });
  it('an easy run never drives the prediction', () => {
    expect(bestPrediction([run('2026-12-01', 10, 2700, 'easy')], baselineProfile(), '2026-12-01').basis).toBe('baseline');
  });
  it('stale qualifying run is still used, with its date', () => {
    const p = bestPrediction([run('2026-10-01', 10, 3000, 'race')], baselineProfile(), '2026-12-20');
    expect(p.basis).toBe('run');
    expect(p.date).toBe('2026-10-01');
  });
  it('longest run and pace by type', () => {
    const runs = [run('2026-12-01', 5, 1500), run('2026-12-06', 12, 4320, 'long')];
    expect(longestRun(runs)!.distanceKm).toBe(12);
    expect(longestRun([])).toBeNull();
    expect(avgPaceByType(runs).long).toEqual([{ date: '2026-12-06', paceSec: 360 }]);
  });
  it('interval presets include 5 × 800 m', () => {
    const p = INTERVAL_PRESETS.find((x) => x.id === '5x800')!;
    expect(p.reps).toHaveLength(5);
    expect(p.reps[0]).toMatchObject({ distanceM: 800, recoverySec: 120 });
  });
});
