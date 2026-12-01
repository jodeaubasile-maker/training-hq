import type { DayKey } from '../domain/dates';

export type Source = 'manual' | 'apple-health' | 'seed' | 'import';
export type Base = { id: string; createdAt: string; updatedAt: string; source: Source };
export type N = number | null;

export type Profile = Base & {
  sex: 'male' | 'female';
  birthYear: number;
  heightCm: number;
  baseline: { date: DayKey; weightKg: number; bodyFatPct: number; muscleKg: number; ref10kSec: number; note: string };
  goals: { weightKg: [number, number]; bodyFatPct: number; raceName: string; raceDate: DayKey; raceTargetSec: number };
};

export type Settings = Base & { foodDbEnabled: boolean; lastBackupAt: string | null; restDefaultSec: number; schemaVersion: number };

export type ExerciseUnit = 'kg' | 'bodyweight' | 'seconds';
export type Exercise = Base & { name: string; category: 'push' | 'pull' | 'legs' | 'core' | 'arms' | 'shoulders'; unit: ExerciseUnit; incrementKg: number };

export type TemplateExercise = { exerciseId: string; sets: number; repMin: number; repMax: number; restSec: number };
export type WorkoutTemplate = Base & { name: string; day: number | null; exercises: TemplateExercise[] };

export type GymSet = { weight: N; reps: N; rir: N; done: boolean; note?: string };
export type GymExercise = { exerciseId: string; sets: GymSet[] };
export type GymSession = Base & {
  date: DayKey; templateId: string | null; status: 'in-progress' | 'done';
  startedAt: string; finishedAt: string | null; exercises: GymExercise[]; notes: string;
};

export type RunType = 'easy' | 'long' | 'intervals' | 'tempo' | 'recovery' | 'race';
export const RUN_TYPES: { value: RunType; label: string }[] = [
  { value: 'easy', label: 'Easy' }, { value: 'long', label: 'Long' }, { value: 'intervals', label: 'Intervals' },
  { value: 'tempo', label: 'Tempo' }, { value: 'recovery', label: 'Recovery' }, { value: 'race', label: 'Race' },
];
export type IntervalRep = { distanceM: N; durationSec: N; targetPaceSec: N; recoverySec: number; actualPaceSec: N; done: boolean };
export type Run = Base & {
  date: DayKey; distanceKm: number; durationSec: number; type: RunType; mode: 'outdoor' | 'treadmill';
  avgHr: N; maxHr: N; elevationM: N; rpe: N; notes: string; intervals: IntervalRep[] | null; pendingDetails: boolean; startedAt?: string | null;
};

export type Ride = Base & {
  date: DayKey; durationSec: number; distanceKm: N; avgSpeedKmh: N; avgHr: N; powerW: N;
  intensity: 'easy' | 'moderate' | 'hard' | null; calories: N; indoor: boolean; notes: string; pendingDetails?: boolean; startedAt?: string | null;
};

export type BodyMetric = Base & { at: string; date: DayKey; weightKg: N; bodyFatPct: N; muscleKg: N; leanKg: N; visceral: N; waterPct: N; boneKg: N; /** v2: muscle as % of body weight, as some scales report it. Never converted to kg. */ musclePct?: N };

export type DailyHealth = Base & { date: DayKey; steps: N; walkRunKm: N; activeKcal: N; restingKcal: N; restingHr: N; hrvMs: N; sleepH: N };

export type Food = Base & { name: string; kcal: number; protein: number; carbs: number; fat: number; per: 'serving' | '100g'; barcode: string | null; favourite: boolean };
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Meal = Base & { date: DayKey; time: string; slot: MealSlot; name: string; kcal: number; protein: number; carbs: number; fat: number; foodId: string | null; grams: N };
export type Water = Base & { date: DayKey; ml: number };

export type CheckIn = Base & { date: DayKey; sleepQuality: N; fatigue: N; soreness: N; motivation: N; hunger: N; notes: string };

export type DayType = 'upper' | 'intervals' | 'recovery' | 'run-legs' | 'rest' | 'long';
export type PlannedRun = { type: RunType; distanceKm: N; detail: string; targetPaceSec: [number, number] | null };
export type PlannedSession = Base & { date: DayKey; dayType: DayType; title: string; templateId: string | null; run: PlannedRun | null; edited: boolean; completedRef: string | null };
export type WeeklyDay = { dayType: DayType; title: string; templateId: string | null; kcal: number };
export type WeeklyTemplate = Base & { days: WeeklyDay[] };

export type ImportLog = Base & { at: string; kind: 'health' | 'restore'; summary: string };
export type MigrationSnapshot = Base & { at: string; fromVersion: number; json: string };
