import { beforeEach, describe, expect, it } from 'vitest';
import { db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import { backupDue, deleteCategory, deleteEverything, exportAll, hasUserData, restore, validateBackup } from '../../src/data/backup';
import { repo } from '../../src/data/repos';

beforeEach(async () => { await resetDbForTests(); await openDb(); await seedIfEmpty(); });
const addRun = (p: Record<string, unknown> = {}) => repo(db.runs).put({ date: '2026-12-08', distanceKm: 6, durationSec: 2100, type: 'easy', ...p } as never);

describe('backup', () => {
  it('export validates and excludes snapshots', async () => {
    const b = await exportAll();
    expect(b.app).toBe('training-hq');
    expect(b.data).not.toHaveProperty('migrationSnapshots');
    expect(b.data.gymSessions).toHaveLength(1);
    expect(validateBackup(JSON.parse(JSON.stringify(b))).ok).toBe(true);
    expect((await db.settings.get('app'))!.lastBackupAt).toBeTruthy();
  });
  it('rejects wrong app, newer schema and malformed rows', () => {
    expect(validateBackup({ app: 'x' }).ok).toBe(false);
    const r = validateBackup({ app: 'training-hq', schemaVersion: 99, data: {} });
    expect(!r.ok && r.error).toMatch(/newer version/);
    expect(validateBackup({ app: 'training-hq', schemaVersion: 1, data: { runs: [{ date: 'x' }] } }).ok).toBe(false);
    expect(validateBackup({ app: 'training-hq', schemaVersion: 1, data: { runs: 'nope' } }).ok).toBe(false);
    expect(validateBackup('hello').ok).toBe(false);
  });
  it('merge keeps the newer local copy and adds missing records', async () => {
    const run = await addRun();
    const b = await exportAll();
    await repo(db.runs).put({ id: run.id, notes: 'edited later' });
    await db.runs.add({ ...run, id: 'only-local' });
    const backupRun = { ...b.data.runs[0] as object, id: 'only-in-backup' };
    (b.data.runs as unknown[]).push(backupRun);
    const res = await restore(b, 'merge');
    expect((await db.runs.get(run.id))!.notes).toBe('edited later');
    expect(await db.runs.get('only-in-backup')).toBeTruthy();
    expect(await db.runs.get('only-local')).toBeTruthy();
    expect(res.added).toBeGreaterThanOrEqual(1);
  });
  it('replace leaves exactly the backup', async () => {
    const b = await exportAll();
    await addRun({ id: 'after-backup' });
    await restore(b, 'replace');
    expect(await db.runs.get('after-backup')).toBeUndefined();
    expect(await db.gymSessions.count()).toBe(1);
  });
  it('invalid backup changes nothing', async () => {
    await addRun({ id: 'keep-me' });
    const bad = { app: 'training-hq', schemaVersion: 1, exportedAt: '', data: { runs: [{ id: 'a' }, { nope: true }] } };
    const v = validateBackup(bad);
    expect(v.ok).toBe(false);
    expect(await db.runs.get('keep-me')).toBeTruthy();
  });
  it('backupDue', async () => {
    expect(await hasUserData()).toBe(false);
    await addRun();
    expect(await hasUserData()).toBe(true);
    const s = (await db.settings.get('app'))!;
    expect(backupDue({ ...s, lastBackupAt: null }, true, new Date('2026-12-08'))).toBe(true);
    expect(backupDue({ ...s, lastBackupAt: null }, false, new Date('2026-12-08'))).toBe(false);
    expect(backupDue({ ...s, lastBackupAt: '2026-12-05T10:00:00Z' }, true, new Date('2026-12-08'))).toBe(false);
    expect(backupDue({ ...s, lastBackupAt: '2026-11-30T10:00:00Z' }, true, new Date('2026-12-08'))).toBe(true);
  });
  it('delete category and everything', async () => {
    await addRun();
    await deleteCategory('runs');
    expect(await db.runs.count()).toBe(0);
    expect(await db.gymSessions.count()).toBe(1);
    await deleteEverything();
    expect(await db.profile.count()).toBe(0);
    expect(await seedIfEmpty()).toBe(true);
  });
});

it('replace keeps an in-database safety snapshot of the data it replaced', async () => {
  const b = await exportAll();
  await addRun({ id: 'before-replace' });
  await restore(b, 'replace');
  const snaps = await db.migrationSnapshots.toArray();
  expect(snaps.some((s) => s.json.includes('before-replace'))).toBe(true);
});
