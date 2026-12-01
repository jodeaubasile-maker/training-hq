import { describe, expect, it } from 'vitest';
import { parseDecimal, parseDuration } from '../../src/domain/numbers';

describe('parseDecimal', () => {
  it('accepts decimal comma and point', () => {
    expect(parseDecimal('72,5')).toBe(72.5);
    expect(parseDecimal('72.5')).toBe(72.5);
  });
  it('handles spaces as thousands separators', () => {
    expect(parseDecimal(' 1 234,5 ')).toBe(1234.5);
  });
  it('returns null for garbage and empty', () => {
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });
  it('strips trailing unit text', () => {
    expect(parseDecimal('85,4 kg')).toBe(85.4);
  });
});

describe('parseDuration', () => {
  it('parses mm:ss, h:mm:ss and plain minutes', () => {
    expect(parseDuration('51:00')).toBe(3060);
    expect(parseDuration('1:40:00')).toBe(6000);
    expect(parseDuration('45')).toBe(2700);
  });
  it('rejects nonsense', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('1:75')).toBeNull();
  });
});
