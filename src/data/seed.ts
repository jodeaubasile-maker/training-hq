import { db, SCHEMA_VERSION } from './db';
import type { Exercise, GymSession, GymSet, Profile, Settings, TemplateExercise, WeeklyTemplate, WorkoutTemplate } from './types';

/**
 * Baseline built into the app by the user's decision (public repo):
 * profile, goals and the first recorded workout of 30 Nov 2026.
 */
export const SEED_DATE = '2026-11-30';
export const TPL_UPPER_A = 'tpl-upper-a';
export const TPL_LOWER = 'tpl-lower';
export const TPL_UPPER_B = 'tpl-upper-b';

const stamp = () => {
  const now = new Date().toISOString();
  return { createdAt: now, updatedAt: now, source: 'seed' as const };
};

type ExDef = [id: string, name: string, category: Exercise['category'], unit: Exercise['unit'], incrementKg: number];
export const EXERCISES: ExDef[] = [
  ['bench-press', 'Bench press', 'push', 'kg', 2.5],
  ['seated-cable-row', 'Seated cable row', 'pull', 'kg', 2.5],
  ['incline-db-press', 'Incline dumbbell press', 'push', 'kg', 2],
  ['lat-pulldown', 'Lat pulldown', 'pull', 'kg', 2.5],
  ['lateral-raise', 'Lateral raises', 'shoulders', 'kg', 1],
  ['cable-triceps-ext', 'Cable triceps extension', 'arms', 'kg', 2.5],
  ['db-biceps-curl', 'Dumbbell biceps curl', 'arms', 'kg', 1],
  ['plank', 'Plank', 'core', 'seconds', 0],
  ['back-squat', 'Back squat', 'legs', 'kg', 2.5],
  ['romanian-deadlift', 'Romanian deadlift', 'legs', 'kg', 2.5],
  ['bulgarian-split-squat', 'Bulgarian split squat', 'legs', 'kg', 2],
  ['leg-curl', 'Leg curl', 'legs', 'kg', 2.5],
  ['calf-raise', 'Calf raise', 'legs', 'kg', 2.5],
  ['dead-bug', 'Dead bug', 'core', 'bodyweight', 0],
  ['overhead-press', 'Overhead press', 'shoulders', 'kg', 2.5],
  ['pull-up', 'Pull-up (or assisted)', 'pull', 'bodyweight', 0],
  ['db-bench-press', 'Dumbbell bench press', 'push', 'kg', 2],
  ['chest-supported-row', 'Chest-supported row', 'pull', 'kg', 2],
  ['face-pull', 'Face pull', 'shoulders', 'kg', 2.5],
  ['hanging-knee-raise', 'Hanging knee raise', 'core', 'bodyweight', 0],
  ['side-plank', 'Side plank', 'core', 'seconds', 0],
  ['deadlift', 'Deadlift', 'legs', 'kg', 5],
  ['leg-press', 'Leg press', 'legs', 'kg', 5],
  ['hip-thrust', 'Hip thrust', 'legs', 'kg', 5],
  ['walking-lunge', 'Walking lunge', 'legs', 'kg', 2],
  ['incline-bench-press', 'Incline bench press', 'push', 'kg', 2.5],
  ['dips', 'Dips', 'push', 'bodyweight', 0],
  ['barbell-row', 'Barbell row', 'pull', 'kg', 2.5],
  ['cable-crunch', 'Cable crunch', 'core', 'kg', 2.5],
  ['hammer-curl', 'Hammer curl', 'arms', 'kg', 1],
];

const te = (exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number): TemplateExercise => ({ exerciseId, sets, repMin, repMax, restSec });

export const TEMPLATES: Omit<WorkoutTemplate, 'createdAt' | 'updatedAt' | 'source'>[] = [
  { id: TPL_UPPER_A, name: 'Upper A', day: 0, exercises: [
    te('bench-press', 4, 8, 10, 120), te('seated-cable-row', 4, 10, 12, 120), te('incline-db-press', 3, 10, 12, 75),
    te('lat-pulldown', 3, 10, 12, 75), te('lateral-raise', 3, 15, 20, 75), te('cable-triceps-ext', 3, 12, 15, 75),
    te('db-biceps-curl', 3, 12, 15, 75), te('plank', 3, 60, 60, 60),
  ] },
  { id: TPL_LOWER, name: 'Lower', day: 3, exercises: [
    te('back-squat', 3, 6, 8, 120), te('romanian-deadlift', 3, 8, 8, 120), te('bulgarian-split-squat', 3, 8, 8, 75),
    te('leg-curl', 3, 10, 12, 75), te('calf-raise', 3, 12, 15, 75), te('dead-bug', 3, 10, 10, 60),
  ] },
  { id: TPL_UPPER_B, name: 'Upper B + core', day: 5, exercises: [
    te('overhead-press', 3, 6, 8, 120), te('pull-up', 3, 6, 10, 120), te('db-bench-press', 3, 10, 10, 75),
    te('chest-supported-row', 3, 10, 10, 75), te('face-pull', 3, 15, 15, 75), te('hanging-knee-raise', 3, 12, 12, 60),
    te('side-plank', 3, 40, 40, 60),
  ] },
];

const sets = (n: number, weight: number | null, reps: number, note?: string): GymSet[] =>
  Array.from({ length: n }, () => ({ weight, reps, rir: null, done: true, ...(note ? { note } : {}) }));

export function baselineSession(): GymSession {
  return {
    id: 'seed-session-2026-11-30', ...stamp(), date: SEED_DATE, templateId: TPL_UPPER_A, status: 'done',
    startedAt: '2026-11-30T18:00:00.000Z', finishedAt: '2026-11-30T19:15:00.000Z', notes: 'Good feelings',
    exercises: [
      { exerciseId: 'bench-press', sets: sets(4, 70, 8) },
      { exerciseId: 'seated-cable-row', sets: sets(4, 61, 10) },
      { exerciseId: 'incline-db-press', sets: sets(3, 18, 10) },
      { exerciseId: 'lat-pulldown', sets: sets(3, 65, 10, 'reported 10–12') },
      { exerciseId: 'lateral-raise', sets: sets(3, 9, 15) },
      { exerciseId: 'cable-triceps-ext', sets: sets(3, 22, 12) },
      { exerciseId: 'db-biceps-curl', sets: sets(3, 23, 12) },
      { exerciseId: 'plank', sets: sets(3, null, 60) },
    ],
  };
}

export function defaultWeeklyTemplate(): WeeklyTemplate {
  return {
    id: 'default', ...stamp(),
    days: [
      { dayType: 'upper', title: 'Upper-body strength', templateId: TPL_UPPER_A, kcal: 2500 },
      { dayType: 'intervals', title: 'Running intervals', templateId: null, kcal: 2750 },
      { dayType: 'recovery', title: 'Recovery bike + mobility', templateId: null, kcal: 2350 },
      { dayType: 'run-legs', title: 'Easy run + lower-body strength', templateId: TPL_LOWER, kcal: 2750 },
      { dayType: 'rest', title: 'Rest', templateId: null, kcal: 2300 },
      { dayType: 'upper', title: 'Upper body + core', templateId: TPL_UPPER_B, kcal: 2500 },
      { dayType: 'long', title: 'Long run', templateId: null, kcal: 2900 },
    ],
  };
}

export function baselineProfile(): Profile {
  return {
    id: 'me', ...stamp(), sex: 'male', birthYear: 1990, heightCm: 180,
    baseline: { date: SEED_DATE, weightKg: 85.7, bodyFatPct: 21, muscleKg: 45.3, ref10kSec: 3060, note: 'Approximate, user-reported' },
    goals: { weightKg: [82, 83], bodyFatPct: 18, raceName: 'Barcelona Half Marathon', raceDate: '2027-02-14', raceTargetSec: 6000 },
  };
}

/** Hook for the plan generator (wired in by the plan module) so seed stays dependency-light. */
let planSeeder: ((wt: WeeklyTemplate, ref10kSec: number) => Promise<void>) | null = null;
export const registerPlanSeeder = (fn: typeof planSeeder) => { planSeeder = fn; };

export async function seedIfEmpty(): Promise<boolean> {
  if (await db.profile.count()) return false;
  const s = stamp();
  const wt = defaultWeeklyTemplate();
  const profile = baselineProfile();
  await db.transaction('rw', [db.profile, db.settings, db.exercises, db.templates, db.gymSessions, db.bodyMetrics, db.weeklyTemplate], async () => {
    await db.profile.put(profile);
    const settings: Settings = { id: 'app', ...s, foodDbEnabled: false, lastBackupAt: null, restDefaultSec: 90, schemaVersion: SCHEMA_VERSION };
    await db.settings.put(settings);
    await db.exercises.bulkPut(EXERCISES.map(([id, name, category, unit, incrementKg]) => ({ id, ...s, name, category, unit, incrementKg })));
    await db.templates.bulkPut(TEMPLATES.map((t) => ({ ...t, ...s })));
    await db.gymSessions.put(baselineSession());
    await db.bodyMetrics.put({ id: 'seed-body-2026-11-30', ...s, at: '2026-11-30T08:00:00.000Z', date: SEED_DATE, weightKg: 85.7, bodyFatPct: 21, muscleKg: 45.3, leanKg: null, visceral: null, waterPct: null, boneKg: null });
    await db.weeklyTemplate.put(wt);
  });
  if (planSeeder) await planSeeder(wt, profile.baseline.ref10kSec);
  return true;
}
