import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, openDb, resetDbForTests } from '../../src/data/db';
import { seedIfEmpty } from '../../src/data/seed';
import { applyImport, parseHealthPayload, previewImport } from '../../src/data/healthImport';

const text = readFileSync('tests/fixtures/health-payload.json', 'utf8');

beforeEach(async () => { await resetDbForTests(); await openDb(); await seedIfEmpty(); });

describe('parseHealthPayload', () => {
  it('accepts the fixture and normalises messy values', () => {
    const r = parseHealthPayload(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.samples.find((s) => s.type === 'weight' && s.date === '2026-12-03')!.value).toBe(85.4);
    expect(r.samples.find((s) => s.type === 'weight' && s.date === '2026-12-05')!.value).toBe(85.2);
    expect(r.samples.find((s) => s.type === 'bodyFat')!.value).toBeCloseTo(20.8, 5);
    expect(r.samples.find((s) => s.type === 'sleep')!).toMatchObject({ date: '2026-12-07' });
    expect(r.samples.find((s) => s.type === 'sleep')!.value).toBeCloseTo(6.87, 2);
    expect(r.samples.find((s) => s.type === 'activeEnergy')!.value).toBe(600);
    expect(r.samples.find((s) => s.type === 'steps' && s.date === '2026-12-07')!.value).toBe(2104);
  });
  it('rejects a newer payload version', () => {
    const r = parseHealthPayload(JSON.stringify({ source: 'thq-shortcut', version: 2, samples: [] }));
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/newer version/);
  });
  it('rejects garbage', () => {
    expect(parseHealthPayload('hello').ok).toBe(false);
    expect(parseHealthPayload('{"source":"other"}').ok).toBe(false);
  });
  it('converts pounds and miles', () => {
    const r = parseHealthPayload(JSON.stringify({ source: 'thq-shortcut', version: 1, samples: [
      { type: 'weight', start: '2026-12-01T07:00:00Z', end: '2026-12-01T07:00:00Z', value: '187.4 lb', unit: 'lb' },
      { type: 'walkRunDistance', start: '2026-12-01T00:00:00Z', end: '2026-12-01T23:00:00Z', value: 3, unit: 'mi' },
    ] }));
    expect(r.ok && r.samples[0].value).toBeCloseTo(85.0, 1);
    expect(r.ok && r.samples[1].value).toBeCloseTo(4.83, 2);
  });
});

describe('import', () => {
  it('previews and applies, then is idempotent', async () => {
    const r = parseHealthPayload(text);
    if (!r.ok) throw new Error('parse');
    const p = await previewImport(r.samples);
    expect(p).toMatchObject({ bodyNew: 3, bodyDuplicate: 0, daysUpdated: 7, workoutsNew: 1, workoutsDuplicate: 0 });
    await applyImport(r.samples);
    const body = (await db.bodyMetrics.toArray()).filter((b) => b.source === 'apple-health');
    expect(body).toHaveLength(3);
    expect(body.find((b) => b.date === '2026-12-07')).toMatchObject({ weightKg: 85, bodyFatPct: 20.8, leanKg: 67.3 });
    const run = (await db.runs.toArray())[0];
    expect(run).toMatchObject({ date: '2026-12-06', distanceKm: 8.2, durationSec: 2650, avgHr: 148, pendingDetails: true, source: 'apple-health' });
    const count = await db.bodyMetrics.count();
    const again = await applyImport(r.samples);
    expect(again).toMatchObject({ bodyNew: 0, bodyDuplicate: 3, daysUpdated: 0, workoutsNew: 0, workoutsDuplicate: 1 });
    expect(await db.bodyMetrics.count()).toBe(count);
    expect(await db.runs.count()).toBe(1);
    expect(await db.importLog.count()).toBe(2);
  });
  it('never overwrites manual daily values', async () => {
    await db.dailyHealth.put({ id: '2026-12-02:manual', createdAt: '', updatedAt: '', source: 'manual', date: '2026-12-02', steps: 9000, walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, hrvMs: null, sleepH: null });
    const r = parseHealthPayload(text);
    if (!r.ok) throw new Error('parse');
    await applyImport(r.samples);
    expect((await db.dailyHealth.get('2026-12-02:manual'))!.steps).toBe(9000);
    expect((await db.dailyHealth.get('2026-12-02:apple-health'))!.steps).toBe(10234);
  });
});

describe('review fixes', () => {
  const one = (type: string, value: string, unit: string) => parseHealthPayload(JSON.stringify({ source: 'thq-shortcut', version: 1, samples: [{ type, start: '2026-12-01T00:00:00+01:00', end: '2026-12-01T23:00:00+01:00', value, unit }] }));
  it('reads dot-grouped thousands for count types', () => {
    const s = one('steps', '12.011', 'count');
    expect(s.ok && s.samples[0].value).toBe(12011);
    const e = one('activeEnergy', '2.510', 'kJ');
    expect(e.ok && e.samples[0].value).toBe(600);
    const c = one('steps', '1.234,0', 'count');
    expect(c.ok && c.samples[0].value).toBe(1234);
  });
  it('still reads decimal weights', () => {
    const w = one('weight', '85.4', 'kg');
    expect(w.ok && w.samples[0].value).toBe(85.4);
  });
  it('a workout matching a manually logged run is not imported twice', async () => {
    await db.runs.put({ id: 'manual-run', createdAt: '', updatedAt: '', source: 'manual', date: '2026-12-06', distanceKm: 8.2, durationSec: 2650, type: 'long', mode: 'outdoor', avgHr: null, maxHr: null, elevationM: null, rpe: 6, notes: '', intervals: null, pendingDetails: false });
    const r = parseHealthPayload(text);
    if (!r.ok) throw new Error('parse');
    const s = await applyImport(r.samples);
    expect(s.workoutsNew).toBe(0);
    expect(s.workoutsDuplicate).toBe(1);
    expect(await db.runs.count()).toBe(1);
    const run = (await db.runs.get('manual-run'))!;
    expect(run).toMatchObject({ type: 'long', rpe: 6, avgHr: 148 });
    expect(run.startedAt).toBeTruthy();
  });
});
