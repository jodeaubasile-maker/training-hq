import { describe, expect, it } from 'vitest';
import { bmi, bucket, ewma, mergeDaily, trendSummary } from '../../src/domain/trend';
import type { DailyHealth } from '../../src/data/types';

const pts = (vals: number[], start = 1) => vals.map((v, i) => ({ date: `2026-12-${String(start + i).padStart(2, '0')}`, value: v }));

describe('trend', () => {
  it('ewma with alpha 0.25', () => {
    const out = ewma(pts([85.7, 85.3, 85.9]));
    expect(out).toHaveLength(3);
    expect(Number(out[2].value.toFixed(2))).toBe(85.68);
  });
  it('averages same-day duplicates before smoothing, no gap filling', () => {
    const out = ewma([{ date: '2026-12-01', value: 85 }, { date: '2026-12-01', value: 86 }, { date: '2026-12-05', value: 85.5 }]);
    expect(out.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-05']);
    expect(out[0].value).toBe(85.5);
  });
  it('needs 3 points for a trend', () => {
    expect(trendSummary(pts([85.7, 85.3]), '2026-12-02').current).toBeNull();
  });
  it('flat data is stable', () => {
    const s = trendSummary(pts(Array(14).fill(85)), '2026-12-14');
    expect(s.direction).toBe('stable');
    expect(s.current).toBe(85);
    expect(s.deltaWeek).toBe(0);
  });
  it('falling weight reads down', () => {
    const s = trendSummary(pts(Array.from({ length: 14 }, (_, i) => 86 - i * 0.1)), '2026-12-14');
    expect(s.direction).toBe('down');
    expect(s.deltaWeek!).toBeLessThan(0);
  });
  it('bmi', () => { expect(bmi(85.7, 180)).toBe(26.5); });
  it('mergeDaily: manual wins per field, health fills gaps', () => {
    const base = { createdAt: '', updatedAt: '2026-12-01T10:00:00Z', walkRunKm: null, activeKcal: null, restingKcal: null, restingHr: null, sleepH: null };
    const rows: DailyHealth[] = [
      { ...base, id: '2026-12-01:manual', source: 'manual', date: '2026-12-01', steps: 9000, hrvMs: null },
      { ...base, id: '2026-12-01:apple-health', source: 'apple-health', date: '2026-12-01', steps: 9500, hrvMs: 48, updatedAt: '2026-12-02T10:00:00Z' },
    ];
    const m = mergeDaily(rows)['2026-12-01'];
    expect(m.steps).toBe(9000);
    expect(m.hrvMs).toBe(48);
  });
  it('bucket weekly averages', () => {
    const w = bucket(pts([84, 86, 85, 85, 85, 85, 85, 80], 7), 'W', '2026-12-14');
    expect(w.map((x) => x.key)).toContain('2026-12-07');
    expect(w.find((x) => x.key === '2026-12-07')!.value).toBeCloseTo(85, 5);
    expect(w.find((x) => x.key === '2026-12-14')!.value).toBe(80);
  });
});
