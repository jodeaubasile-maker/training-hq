import type { Table } from 'dexie';
import { DATA_STORES, db, SCHEMA_VERSION } from './db';
import { newId } from './repos';
import type { Settings } from './types';

export type Backup = { app: 'training-hq'; schemaVersion: number; exportedAt: string; data: Record<string, unknown[]> };
type Rec = { id: string; updatedAt?: string };
const table = (name: string) => (db as unknown as Record<string, Table<Rec, string>>)[name];

/** Reads everything (no side effects). */
export async function buildBackup(): Promise<Backup> {
  const data: Record<string, unknown[]> = {};
  for (const s of DATA_STORES) data[s] = await table(s).toArray();
  return { app: 'training-hq', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

export const markBackedUp = () => db.settings.update('app', { lastBackupAt: new Date().toISOString() });

export async function exportAll(): Promise<Backup> {
  const b = await buildBackup();
  await markBackedUp();
  return b;
}

export function validateBackup(json: unknown): { ok: true; backup: Backup } | { ok: false; error: string } {
  const b = json as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== 'training-hq') return { ok: false, error: 'This file is not a TRAINING HQ backup.' };
  if (typeof b.schemaVersion !== 'number') return { ok: false, error: 'Backup is missing its version.' };
  if (b.schemaVersion > SCHEMA_VERSION) return { ok: false, error: 'This backup was made by a newer version of TRAINING HQ. Update the app first.' };
  if (!b.data || typeof b.data !== 'object') return { ok: false, error: 'Backup has no data.' };
  for (const [store, rows] of Object.entries(b.data)) {
    if (!DATA_STORES.includes(store)) continue; // unknown stores from other versions are ignored
    if (!Array.isArray(rows)) return { ok: false, error: `Backup section “${store}” is damaged.` };
    if (rows.some((r) => !r || typeof r !== 'object' || typeof (r as Rec).id !== 'string')) return { ok: false, error: `Backup section “${store}” has damaged records.` };
  }
  return { ok: true, backup: b as Backup };
}

/** All-or-nothing: runs in one transaction, so a failure leaves existing data untouched. */
export async function restore(backup: Backup, mode: 'merge' | 'replace'): Promise<{ added: number; updated: number; skipped: number }> {
  const res = { added: 0, updated: 0, skipped: 0 };
  const stores = DATA_STORES.map(table);
  await db.transaction('rw', [...stores, db.migrationSnapshots], async () => {
    if (mode === 'replace') {
      // Safety copy inside the app before anything is cleared (cannot be cancelled or lost like a download).
      const data: Record<string, unknown[]> = {};
      for (const n of DATA_STORES) data[n] = await table(n).toArray();
      const at = new Date().toISOString();
      await db.migrationSnapshots.put({ id: `safety-${at}`, createdAt: at, updatedAt: at, source: 'manual', at, fromVersion: SCHEMA_VERSION, json: JSON.stringify({ app: 'training-hq', schemaVersion: SCHEMA_VERSION, exportedAt: at, data }) });
      const all = await db.migrationSnapshots.orderBy('at').toArray();
      if (all.length > 3) await db.migrationSnapshots.bulkDelete(all.slice(0, all.length - 3).map((x) => x.id));
      for (const t of stores) await t.clear();
    }
    for (const name of DATA_STORES) {
      const rows = (backup.data[name] ?? []) as Rec[];
      for (const r of rows) {
        const existing = mode === 'merge' ? await table(name).get(r.id) : undefined;
        if (!existing) { await table(name).put(r); res.added++; }
        else if ((r.updatedAt ?? '') > (existing.updatedAt ?? '')) { await table(name).put(r); res.updated++; }
        else res.skipped++;
      }
    }
    const now = new Date().toISOString();
    await db.importLog.put({ id: newId(), createdAt: now, updatedAt: now, source: 'manual', at: now, kind: 'restore', summary: `${mode}: ${res.added} added, ${res.updated} updated` });
  });
  return res;
}

export type Category = 'gym' | 'runs' | 'rides' | 'body' | 'daily' | 'nutrition' | 'checkins' | 'plan';
export const CATEGORIES: { value: Category; label: string; stores: string[] }[] = [
  { value: 'gym', label: 'Gym workouts', stores: ['gymSessions'] },
  { value: 'runs', label: 'Runs', stores: ['runs'] },
  { value: 'rides', label: 'Rides', stores: ['rides'] },
  { value: 'body', label: 'Body measurements', stores: ['bodyMetrics'] },
  { value: 'daily', label: 'Daily health (steps, sleep, HR…)', stores: ['dailyHealth'] },
  { value: 'nutrition', label: 'Meals, foods and water', stores: ['meals', 'foods', 'water'] },
  { value: 'checkins', label: 'Recovery check-ins', stores: ['checkins'] },
  { value: 'plan', label: 'Training plan', stores: ['plan'] },
];

export async function deleteCategory(cat: Category): Promise<void> {
  const stores = CATEGORIES.find((c) => c.value === cat)!.stores.map(table);
  await db.transaction('rw', stores, async () => { for (const t of stores) await t.clear(); });
}

/** Clears everything. The starting baseline is re-seeded on next launch. */
export async function deleteEverything(): Promise<void> {
  const stores = [...DATA_STORES, 'migrationSnapshots'].map(table);
  await db.transaction('rw', stores, async () => { for (const t of stores) await t.clear(); });
}

const USER_STORES = ['gymSessions', 'runs', 'rides', 'bodyMetrics', 'dailyHealth', 'meals', 'water', 'checkins', 'foods'];
export async function hasUserData(): Promise<boolean> {
  for (const s of USER_STORES) if (await table(s).filter((r) => (r as unknown as { source: string }).source !== 'seed').count()) return true;
  return false;
}

export function backupDue(settings: Settings, userData: boolean, now: Date): boolean {
  if (!userData) return false;
  if (!settings.lastBackupAt) return true;
  return now.getTime() - new Date(settings.lastBackupAt).getTime() > 7 * 86_400_000;
}

export function backupFileName(d = new Date()): string {
  return `training-hq-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
}
