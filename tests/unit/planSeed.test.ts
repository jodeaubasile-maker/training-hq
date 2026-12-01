import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import '../../src/data/plan';
import { rebuildFromToday } from '../../src/data/plan';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T10:00:00'));
  await resetDbForTests();
  await openDb();
});
afterEach(() => vi.useRealTimers());

it('seeding generates the half-marathon plan once', async () => {
  await seedIfEmpty();
  expect(await db.plan.count()).toBe(77);
  expect((await db.plan.get('plan-2027-02-14'))!.run!.type).toBe('race');
  await seedIfEmpty();
  expect(await db.plan.count()).toBe(77);
});

it('rebuild from today keeps user edits', async () => {
  await seedIfEmpty();
  await db.plan.update('plan-2026-12-10', { edited: true, title: 'Mine' });
  vi.setSystemTime(new Date('2026-12-08T10:00:00'));
  await rebuildFromToday();
  expect((await db.plan.get('plan-2026-12-10'))!.title).toBe('Mine');
  expect(await db.plan.count()).toBe(77);
});
