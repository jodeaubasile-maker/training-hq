import { describe, expect, it } from 'vitest';
import { generatePlan, rebuildPlan, repacePlan } from '../../src/domain/hmPlan';
import { trainingPaces } from '../../src/domain/pace';
import { defaultWeeklyTemplate } from '../../src/data/seed';
import { weekday } from '../../src/domain/dates';

const paces = trainingPaces(3060);
const plan = generatePlan('2026-12-01', '2027-02-14', defaultWeeklyTemplate(), paces);
const on = (d: string) => plan.find((p) => p.date === d)!;

describe('generatePlan', () => {
  it('covers Monday of the start week through race day', () => {
    expect(plan[0].date).toBe('2026-11-30');
    expect(plan[plan.length - 1].date).toBe('2027-02-14');
    expect(plan).toHaveLength(77);
    expect(on('2027-02-14').run).toMatchObject({ type: 'race', distanceKm: 21.1, targetPaceSec: [284, 284] });
  });
  it('long runs progress per plan', () => {
    expect(on('2026-12-06').run).toMatchObject({ type: 'long', distanceKm: 12, targetPaceSec: paces.easy });
    expect(on('2027-01-31').run!.distanceKm).toBe(18.5);
  });
  it('week 9 Tuesday is 3 × 3 km at goal pace', () => {
    expect(on('2027-01-26').run!.detail).toContain('3 × 3 km');
    expect(on('2027-01-26').run!.targetPaceSec).toEqual([284, 284]);
    expect(on('2026-12-01').run).toMatchObject({ type: 'intervals', targetPaceSec: paces.interval });
  });
  it('long run never jumps more than 2 km over the last non-cutback week', () => {
    const longs = plan.filter((p) => weekday(p.date) === 6 && p.run?.type === 'long').map((p) => p.run!.distanceKm!);
    let ref = longs[0];
    for (let i = 1; i < longs.length; i++) {
      if (longs[i] < longs[i - 1]) continue; // cutback / taper
      expect(longs[i] - ref).toBeLessThanOrEqual(2);
      ref = longs[i];
    }
  });
  it('Thursday carries lower body until taper; race week has no strength', () => {
    expect(on('2026-12-03')).toMatchObject({ dayType: 'run-legs', templateId: 'tpl-lower' });
    expect(on('2027-02-11').templateId).toBeNull();
    expect(on('2027-02-13').templateId).toBeNull();
    expect(on('2027-02-09').run!.detail).toContain('4 × 400 m');
  });
  it('fewer weeks → takes the last N long-run entries', () => {
    const short = generatePlan('2027-01-27', '2027-02-14', defaultWeeklyTemplate(), paces);
    expect(short[0].date).toBe('2027-01-25');
    expect(short.find((p) => p.date === '2027-01-31')!.run!.distanceKm).toBe(18.5);
  });
});

describe('rebuild / repace', () => {
  it('rebuild keeps edited, completed and past sessions', () => {
    const existing = plan.map((p) => ({ ...p }));
    const edited = existing.find((p) => p.date === '2026-12-10')!;
    edited.edited = true; edited.title = 'My custom';
    const fresh = generatePlan('2026-12-08', '2027-02-14', defaultWeeklyTemplate(), trainingPaces(2900));
    const out = rebuildPlan(existing, fresh, '2026-12-08');
    expect(out.find((p) => p.date === '2026-12-10')!.title).toBe('My custom');
    expect(out.find((p) => p.date === '2026-12-01')!.run!.targetPaceSec).toEqual(paces.interval);
    expect(out.find((p) => p.date === '2026-12-15')!.run!.targetPaceSec).toEqual(trainingPaces(2900).interval);
    expect(new Set(out.map((p) => p.date)).size).toBe(out.length);
  });
  it('repace updates only future, unedited sessions', () => {
    const existing = plan.map((p) => ({ ...p, run: p.run ? { ...p.run } : null }));
    existing.find((p) => p.date === '2026-12-15')!.edited = true;
    const fast = trainingPaces(2900);
    const out = repacePlan(existing, fast, '2026-12-08');
    expect(out.find((p) => p.date === '2026-12-15')!.run!.targetPaceSec).toEqual(paces.interval);
    expect(out.find((p) => p.date === '2026-12-01')!.run!.targetPaceSec).toEqual(paces.interval);
    expect(out.find((p) => p.date === '2026-12-22')!.run!.targetPaceSec).toEqual(fast.interval);
    expect(out.find((p) => p.date === '2027-01-26')!.run!.targetPaceSec).toEqual([284, 284]);
  });
});
