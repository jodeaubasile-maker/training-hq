import { describe, expect, it } from 'vitest';
import { addDays, dayKey, dayRange, daysBetween, weekStart, weekday } from '../../src/domain/dates';

describe('dates', () => {
  it('dayKey uses local (Madrid) date just after midnight', () => {
    expect(dayKey(new Date('2026-12-06T23:30:00Z'))).toBe('2026-12-07');
  });
  it('weekStart is Monday', () => {
    expect(weekStart('2026-12-01')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
  });
  it('weekday is 0 for Monday, 6 for Sunday', () => {
    expect(weekday('2026-11-30')).toBe(0);
    expect(weekday('2026-12-06')).toBe(6);
  });
  it('addDays crosses month and DST boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(addDays('2026-12-01', -2)).toBe('2026-11-29');
  });
  it('daysBetween and dayRange', () => {
    expect(daysBetween('2026-12-01', '2027-02-14')).toBe(75);
    expect(dayRange('2026-11-30', '2026-12-02')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
});
