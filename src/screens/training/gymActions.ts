import { db } from '../../data/db';
import { sessions } from '../../data/queries';
import type { GymSession, GymSet, WorkoutTemplate } from '../../data/types';
import type { DayKey } from '../../domain/dates';
import { lastPerformance } from '../../domain/gym';

export async function startSession(template: WorkoutTemplate | null, date: DayKey): Promise<GymSession> {
  const history = await db.gymSessions.where('status').equals('done').toArray();
  const exercises = (template?.exercises ?? []).map((t) => {
    const last = lastPerformance(history, t.exerciseId, date);
    const sets: GymSet[] = Array.from({ length: t.sets }, (_, i) => {
      const ref = last ? last.sets[Math.min(i, last.sets.length - 1)] : null;
      return { weight: ref?.weight ?? null, reps: ref?.reps ?? null, rir: null, done: false };
    });
    return { exerciseId: t.exerciseId, sets };
  });
  return sessions.put({ date, templateId: template?.id ?? null, status: 'in-progress', startedAt: new Date().toISOString(), finishedAt: null, exercises, notes: '' });
}

export function setRest(seconds: number) {
  try { localStorage.setItem('thq.rest', JSON.stringify({ startedAt: Date.now(), duration: seconds })); } catch { /* ignore */ }
  dispatchEvent(new Event('thq-rest'));
}
export function clearRest() {
  try { localStorage.removeItem('thq.rest'); } catch { /* ignore */ }
  dispatchEvent(new Event('thq-rest'));
}
export function readRest(): { startedAt: number; duration: number } | null {
  try { return JSON.parse(localStorage.getItem('thq.rest') || 'null'); } catch { return null; }
}

/** Applies `fn` to the latest stored copy inside a transaction, so rapid edits never overwrite each other. */
export async function updateSession(id: string, fn: (s: GymSession) => void): Promise<void> {
  await db.transaction('rw', db.gymSessions, async () => {
    const cur = await db.gymSessions.get(id);
    if (!cur) return;
    fn(cur);
    cur.updatedAt = new Date().toISOString();
    await db.gymSessions.put(cur);
  });
}
