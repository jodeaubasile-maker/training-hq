import Dexie, { type Table } from 'dexie';
import type {
  BodyMetric, CheckIn, DailyHealth, Exercise, Food, GymSession, ImportLog, Meal, MigrationSnapshot,
  PlannedSession, Profile, Ride, Run, Settings, Water, WeeklyTemplate, WorkoutTemplate,
} from './types';

export const DB_NAME = 'training-hq';

/** Dexie schemas by version. Add a new version; never edit or remove an old one. */
export const SCHEMAS: Record<number, Record<string, string>> = {
  1: {
    profile: 'id',
    settings: 'id',
    exercises: 'id, name',
    templates: 'id',
    gymSessions: 'id, date, status, templateId',
    runs: 'id, date, type',
    rides: 'id, date',
    bodyMetrics: 'id, date, at',
    dailyHealth: 'id, date, source',
    foods: 'id, name, barcode',
    meals: 'id, date',
    water: 'id, date',
    checkins: 'id, date',
    weeklyTemplate: 'id',
    plan: 'id, date',
    importLog: 'id, at',
    migrationSnapshots: 'id, at',
  },
  // v2: body measurements gain optional musclePct (no index change).
  2: {
    profile: 'id',
    settings: 'id',
    exercises: 'id, name',
    templates: 'id',
    gymSessions: 'id, date, status, templateId',
    runs: 'id, date, type',
    rides: 'id, date',
    bodyMetrics: 'id, date, at',
    dailyHealth: 'id, date, source',
    foods: 'id, name, barcode',
    meals: 'id, date',
    water: 'id, date',
    checkins: 'id, date',
    weeklyTemplate: 'id',
    plan: 'id, date',
    importLog: 'id, at',
    migrationSnapshots: 'id, at',
  },
};
export const SCHEMA_VERSION = Math.max(...Object.keys(SCHEMAS).map(Number));

export class THQ extends Dexie {
  profile!: Table<Profile, string>;
  settings!: Table<Settings, string>;
  exercises!: Table<Exercise, string>;
  templates!: Table<WorkoutTemplate, string>;
  gymSessions!: Table<GymSession, string>;
  runs!: Table<Run, string>;
  rides!: Table<Ride, string>;
  bodyMetrics!: Table<BodyMetric, string>;
  dailyHealth!: Table<DailyHealth, string>;
  foods!: Table<Food, string>;
  meals!: Table<Meal, string>;
  water!: Table<Water, string>;
  checkins!: Table<CheckIn, string>;
  weeklyTemplate!: Table<WeeklyTemplate, string>;
  plan!: Table<PlannedSession, string>;
  importLog!: Table<ImportLog, string>;
  migrationSnapshots!: Table<MigrationSnapshot, string>;

  constructor(schemas = SCHEMAS) {
    super(DB_NAME);
    for (const v of Object.keys(schemas).map(Number).sort((a, b) => a - b)) this.version(v).stores(schemas[v]);
  }
}

export let db = new THQ();

/** Stores that hold user data (everything except internal snapshots). */
export const DATA_STORES = Object.keys(SCHEMAS[1]).filter((s) => s !== 'migrationSnapshots');

/** Opens the database, writing a full JSON snapshot first if an upgrade is about to happen. */
export async function openDb(schemas = SCHEMAS): Promise<THQ> {
  const target = Math.max(...Object.keys(schemas).map(Number));
  let snapshot: { fromVersion: number; json: string } | null = null;
  if (await Dexie.exists(DB_NAME)) {
    const probe = new Dexie(DB_NAME);
    try {
      await probe.open();
      if (probe.verno < target) {
        const data: Record<string, unknown[]> = {};
        for (const t of probe.tables) if (t.name !== 'migrationSnapshots') data[t.name] = await t.toArray();
        snapshot = { fromVersion: probe.verno, json: JSON.stringify({ app: 'training-hq', schemaVersion: probe.verno, exportedAt: new Date().toISOString(), data }) };
      }
    } finally {
      probe.close();
    }
  }
  if (db.isOpen()) db.close();
  db = new THQ(schemas);
  await db.open();
  if (snapshot) {
    const now = new Date().toISOString();
    await db.migrationSnapshots.add({ id: `snap-${now}`, createdAt: now, updatedAt: now, source: 'manual', at: now, ...snapshot });
    const all = await db.migrationSnapshots.orderBy('at').toArray();
    if (all.length > 3) await db.migrationSnapshots.bulkDelete(all.slice(0, all.length - 3).map((s) => s.id));
  }
  return db;
}

export async function resetDbForTests(): Promise<void> {
  if (db.isOpen()) db.close();
  await Dexie.delete(DB_NAME);
}
