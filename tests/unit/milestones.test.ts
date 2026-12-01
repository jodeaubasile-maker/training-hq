import { describe, expect, it } from 'vitest';
import { compare, milestones, type ProgressData } from '../../src/domain/milestones';
import { baselineProfile } from '../../src/data/seed';
import type { Run } from '../../src/data/types';

const run = (date: string, km: number, type: Run['type'] = 'easy'): Run => ({ id: date + km, createdAt: '', updatedAt: '', source: 'manual', date, distanceKm: km, durationSec: km * 360, type, mode: 'outdoor', avgHr: null, maxHr: null, elevationM: null, rpe: null, notes: '', intervals: null, pendingDetails: false });
const empty = (): ProgressData => ({ profile: baselineProfile(), weight: [], bodyFat: [], muscle: [], runs: [], gymVolume: [], steps: [], kcal: [], protein: [], sleep: [], gymPRs: [] });

describe('compare', () => {
  it('vs baseline uses the seeded starting values', () => {
    const d = { ...empty(), weight: [{ date: '2026-12-10', value: 84.9 }] };
    const w = compare('baseline', '2026-12-10', d).find((r) => r.metric === 'Weight')!;
    expect(w).toMatchObject({ current: 84.9, previous: 85.7, unit: 'kg' });
    expect(w.delta).toBeCloseTo(-0.8, 5);
  });
  it('week with no data is all empty', () => {
    expect(compare('week', '2026-12-10', empty()).every((r) => r.current === null)).toBe(true);
  });
  it('week vs last week running km', () => {
    const d = { ...empty(), runs: [run('2026-12-02', 10), run('2026-12-08', 6), run('2026-12-09', 7)] };
    const r = compare('week', '2026-12-10', d).find((x) => x.metric === 'Running distance')!;
    expect(r).toMatchObject({ current: 13, previous: 10, delta: 3 });
  });
});

describe('milestones', () => {
  it('first 15 km run', () => {
    const m = milestones({ ...empty(), runs: [run('2026-12-13', 13), run('2026-12-20', 15.2), run('2026-12-27', 16)] });
    expect(m).toContainEqual(expect.objectContaining({ title: 'First 15 km run', date: '2026-12-20' }));
    expect(m.filter((x) => x.title === 'First 15 km run')).toHaveLength(1);
  });
  it('weight and body-fat goals', () => {
    const m = milestones({ ...empty(), weight: [{ date: '2027-01-10', value: 83.4 }, { date: '2027-01-20', value: 82.9 }], bodyFat: [{ date: '2027-01-20', value: 18.9 }] });
    expect(m).toContainEqual(expect.objectContaining({ title: 'First weigh-in at 83 kg or below', date: '2027-01-20' }));
    expect(m).toContainEqual(expect.objectContaining({ title: 'Body fat at 19% or below', date: '2027-01-20' }));
  });
  it('none without data', () => {
    expect(milestones(empty())).toEqual([]);
  });
});
