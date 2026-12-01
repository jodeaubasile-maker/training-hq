import { beforeEach, describe, expect, it } from 'vitest';
import { db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty, SEED_DATE } from '../../src/data/seed';

beforeEach(async () => {
  await resetDbForTests();
  await openDb();
});

describe('seedIfEmpty', () => {
  it('seeds once', async () => {
    expect(await seedIfEmpty()).toBe(true);
    expect(await seedIfEmpty()).toBe(false);
    expect(await db.gymSessions.count()).toBe(1);
  });

  it('30 Nov session matches the baseline', async () => {
    await seedIfEmpty();
    const [s] = await db.gymSessions.toArray();
    expect(s.date).toBe('2026-11-30');
    expect(SEED_DATE).toBe('2026-11-30');
    expect(s.status).toBe('done');
    expect(s.notes).toBe('Good feelings');
    const ex = await db.exercises.toArray();
    const name = (id: string) => ex.find((e) => e.id === id)!.name;
    expect(s.exercises.map((e) => name(e.exerciseId))).toEqual([
      'Bench press', 'Seated cable row', 'Incline dumbbell press', 'Lat pulldown',
      'Lateral raises', 'Cable triceps extension', 'Dumbbell biceps curl', 'Plank',
    ]);
    expect(s.exercises[0].sets).toHaveLength(4);
    expect(s.exercises[0].sets.every((x) => x.weight === 70 && x.reps === 8)).toBe(true);
    const pulldown = s.exercises[3].sets;
    expect(pulldown).toHaveLength(3);
    expect(pulldown.every((x) => x.weight === 65 && x.reps === 10 && x.note === 'reported 10–12')).toBe(true);
    const plank = s.exercises[7];
    expect(ex.find((e) => e.id === plank.exerciseId)!.unit).toBe('seconds');
    expect(plank.sets.every((x) => x.weight === null && x.reps === 60)).toBe(true);
    expect(s.exercises.flatMap((e) => e.sets).every((x) => x.done && x.rir === null)).toBe(true);
    expect(s.source).toBe('seed');
  });

  it('profile baseline', async () => {
    await seedIfEmpty();
    const p = (await db.profile.get('me'))!;
    expect(p).toMatchObject({
      heightCm: 180, birthYear: 1990, sex: 'male', source: 'seed',
      baseline: { weightKg: 85.7, bodyFatPct: 21, muscleKg: 45.3, ref10kSec: 3060 },
      goals: { weightKg: [82, 83], bodyFatPct: 18, raceDate: '2027-02-14', raceTargetSec: 6000 },
    });
  });

  it('seeded body metric', async () => {
    await seedIfEmpty();
    const m = await db.bodyMetrics.toArray();
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ date: '2026-11-30', weightKg: 85.7, bodyFatPct: 21, muscleKg: 45.3, source: 'seed' });
  });

  it('weekly template kcal and day types', async () => {
    await seedIfEmpty();
    const wt = (await db.weeklyTemplate.get('default'))!;
    expect(wt.days.map((d) => d.kcal)).toEqual([2500, 2750, 2350, 2750, 2300, 2500, 2900]);
    expect(wt.days.map((d) => d.dayType)).toEqual(['upper', 'intervals', 'recovery', 'run-legs', 'rest', 'upper', 'long']);
  });

  it('Lower and Upper B templates exist with no seeded sessions', async () => {
    await seedIfEmpty();
    const lower = (await db.templates.get('tpl-lower'))!;
    const upperB = (await db.templates.get('tpl-upper-b'))!;
    expect(lower.exercises).toHaveLength(6);
    expect(upperB.exercises).toHaveLength(7);
    const sessions = await db.gymSessions.toArray();
    expect(sessions.every((s) => s.templateId === 'tpl-upper-a')).toBe(true);
  });
});
