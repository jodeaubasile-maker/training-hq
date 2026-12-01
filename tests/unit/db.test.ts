import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, SCHEMAS, db, openDb, resetDbForTests } from '../../src/data/db';
import { repo } from '../../src/data/repos';

beforeEach(async () => {
  await resetDbForTests();
});

describe('db', () => {
  it('snapshots existing data before a schema upgrade', async () => {
    await openDb();
    await repo(db.runs).put({ date: '2026-12-01', distanceKm: 5, durationSec: 1500 } as never);
    db.close();
    const next = { ...SCHEMAS, 3: { ...SCHEMAS[2], extraTestStore: 'id' } };
    const upgraded = await openDb(next);
    expect(upgraded.verno).toBe(3);
    const snaps = await upgraded.migrationSnapshots.toArray();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].fromVersion).toBe(2);
    expect(snaps[0].json).toContain('"distanceKm":5');
  });

  it('does not snapshot a brand-new database', async () => {
    const d = await openDb();
    expect(await d.migrationSnapshots.count()).toBe(0);
    expect(await Dexie.exists(DB_NAME)).toBe(true);
  });

  it('put stamps ids/timestamps and keeps source on update', async () => {
    await openDb();
    const r = repo(db.runs);
    const a = await r.put({ date: '2026-12-01', distanceKm: 5, durationSec: 1500, source: 'apple-health' } as never);
    expect(a.id).toBeTruthy();
    expect(a.createdAt).toBeTruthy();
    const b = await r.put({ id: a.id, notes: 'nice' } as never);
    expect(b.source).toBe('apple-health');
    expect(b.distanceKm).toBe(5);
    expect(b.createdAt).toBe(a.createdAt);
    const c = await r.put({ date: '2026-12-02', distanceKm: 3, durationSec: 900 } as never);
    expect(c.source).toBe('manual');
    expect((await r.range('2026-12-01', '2026-12-01')).map((x) => x.id)).toEqual([a.id]);
  });
});
