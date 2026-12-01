import { liveQuery, type Table } from 'dexie';
import { useEffect, useState } from 'preact/hooks';
import type { DayKey } from '../domain/dates';
import type { Base } from './types';

export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}


export function repo<T extends Base>(table: Table<T, string>) {
  return {
    get: (id: string) => table.get(id),
    all: () => table.toArray(),
    byDate: (k: DayKey) => table.where('date').equals(k).toArray(),
    range: (from: DayKey, to: DayKey) => table.where('date').between(from, to, true, true).toArray(),
    /** Insert or merge-update. Stamps id/createdAt/updatedAt; new records default to source "manual". */
    async put(partial: Partial<T>): Promise<T> {
      const now = new Date().toISOString();
      const existing = partial.id ? await table.get(partial.id) : undefined;
      const rec = existing
        ? ({ ...existing, ...partial, id: existing.id, createdAt: existing.createdAt, source: partial.source ?? existing.source, updatedAt: now } as T)
        : ({ source: 'manual', ...partial, id: partial.id ?? newId(), createdAt: now, updatedAt: now } as T);
      await table.put(rec);
      return rec;
    },
    remove: (id: string) => table.delete(id),
  };
}

/** Live query hook: re-renders whenever the queried tables change. */
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
  }, deps);
  return value;
}
