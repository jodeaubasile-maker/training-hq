import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { DB_NAME, SCHEMAS, SCHEMA_VERSION, db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import { saveDailyValues, saveScaleReading } from '../../src/data/screenshotSave';

beforeEach(async () => { await resetDbForTests(); await openDb(); await seedIfEmpty(); });

it('schema v2 exists and upgrading from v1 keeps data and snapshots first', async () => {
  expect(SCHEMA_VERSION).toBe(2);
  db.close();
  await Dexie.delete(DB_NAME);
  await openDb({ 1: SCHEMAS[1] });
  await seedIfEmpty();
  db.close();
  const d = await openDb();
  expect(d.verno).toBe(2);
  expect(await d.gymSessions.count()).toBe(1);
  expect(await d.migrationSnapshots.count()).toBe(1);
});

it('saves a scale reading with muscle % and no muscle kg', async () => {
  await saveScaleReading({ date: '2026-12-02', time: '07:58', weightKg: 83.9, bodyFatPct: 19.7, waterPct: 58, musclePct: 42 });
  const m = (await db.bodyMetrics.where('date').equals('2026-12-02').toArray())[0];
  expect(m).toMatchObject({ weightKg: 83.9, bodyFatPct: 19.7, waterPct: 58, musclePct: 42, muscleKg: null, source: 'manual' });
  expect(new Date(m.at).getHours()).toBe(7);
});

it('saving the same reading twice updates instead of duplicating', async () => {
  const r = { date: '2026-12-02', time: '07:58', weightKg: 83.9, bodyFatPct: 19.7, waterPct: null, musclePct: null };
  await saveScaleReading(r);
  await saveScaleReading({ ...r, waterPct: 58 });
  const all = await db.bodyMetrics.where('date').equals('2026-12-02').toArray();
  expect(all).toHaveLength(1);
  expect(all[0].waterPct).toBe(58);
});

it('daily values merge into the manual row without clearing other fields', async () => {
  await saveDailyValues('2026-12-01', { steps: 9000, sleepH: 7 });
  await saveDailyValues('2026-12-01', { walkRunKm: 6.8 });
  expect(await db.dailyHealth.get('2026-12-01:manual')).toMatchObject({ steps: 9000, sleepH: 7, walkRunKm: 6.8, source: 'manual' });
});
