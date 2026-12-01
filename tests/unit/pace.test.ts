import { describe, expect, it } from 'vitest';
import { HM_METERS, formatDuration, formatPace, kmhToPace, paceSecPerKm, paceToKmh, parsePace, riegel, speedKmh, trainingPaces } from '../../src/domain/pace';

describe('pace', () => {
  it('pace and speed from distance and duration', () => {
    expect(paceSecPerKm(10, 3060)).toBe(306);
    expect(speedKmh(10, 3060)).toBeCloseTo(11.76, 2);
  });
  it('formats pace without 60-second overflow', () => {
    expect(formatPace(284)).toBe('4:44');
    expect(formatPace(359.6)).toBe('6:00');
  });
  it('converts between pace and km/h', () => {
    expect(Number(paceToKmh(284).toFixed(2))).toBe(12.68);
    expect(kmhToPace(12)).toBe(300);
  });
  it('parses pace with colon or point', () => {
    expect(parsePace('4.44')).toBe(284);
    expect(parsePace('4:44')).toBe(284);
    expect(parsePace('x')).toBeNull();
  });
  it('riegel predicts ~1:52:32 from a 51:00 10k', () => {
    const t = Math.round(riegel(10000, 3060, HM_METERS));
    expect(t).toBe(6752);
    expect(formatDuration(t)).toBe('1:52:32');
    expect(formatDuration(3060)).toBe('51:00');
  });
  it('training paces from a 51:00 10k', () => {
    expect(trainingPaces(3060)).toEqual({ easy: [350, 379], tempo: [298, 304], interval: [280, 289], hmGoalPredicted: 320 });
  });
});
