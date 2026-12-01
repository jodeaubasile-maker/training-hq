import { beforeEach, expect, it } from 'vitest';
import { db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import { startSession, updateSession } from '../../src/screens/training/gymActions';

beforeEach(async () => {
  await resetDbForTests();
  await openDb();
  await seedIfEmpty();
});

it('concurrent set edits are both kept (no lost update)', async () => {
  const tpl = (await db.templates.get('tpl-upper-a'))!;
  const s = await startSession(tpl, '2026-12-07');
  await Promise.all([
    updateSession(s.id, (x) => { x.exercises[0].sets[0].weight = 72.5; }),
    updateSession(s.id, (x) => { x.exercises[0].sets[0].done = true; }),
    updateSession(s.id, (x) => { x.notes = 'felt strong'; }),
  ]);
  const after = (await db.gymSessions.get(s.id))!;
  expect(after.exercises[0].sets[0]).toMatchObject({ weight: 72.5, done: true });
  expect(after.notes).toBe('felt strong');
});

it('startSession prefills from last performance', async () => {
  const tpl = (await db.templates.get('tpl-upper-a'))!;
  const s = await startSession(tpl, '2026-12-07');
  expect(s.exercises[0].sets.map((x) => [x.weight, x.reps, x.done])).toEqual([[70, 8, false], [70, 8, false], [70, 8, false], [70, 8, false]]);
});
