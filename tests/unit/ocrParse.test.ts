import { describe, expect, it } from 'vitest';
import { detectScreen, parseFrenchDate, parseHealthScreen, parseScaleHeader, reconcileNumber, SCALE_RANGES } from '../../src/ocr/parse';

// OCR text samples shaped like real Tesseract output from the user's screens, with values changed.
const HEALTH_DISTANCE = `18:21 ul 7 474
€ _ Distance (marche etcourse) +
J s M 6M A

TOTAL

6, 8 km

28 nov. 2026
Tendance Non disponible
Points clés Tout afficher`;

const HEALTH_RANGE = `Pas
J S M 6M A
MOYENNE
9 412 pas
25 nov. – 1 déc. 2026`;

describe('reconcileNumber', () => {
  it('uses the single-line reading when its digits agree', () => {
    expect(reconcileNumber('19,7', '197', SCALE_RANGES.bodyFatPct)).toBe(19.7);
  });
  it('places the decimal from the plausible range when the comma is lost', () => {
    expect(reconcileNumber('', '197', SCALE_RANGES.bodyFatPct)).toBe(19.7);
    expect(reconcileNumber('', '42', SCALE_RANGES.musclePct)).toBe(42);
  });
  it('prefers the digits-only reading when the single-line one misread a digit', () => {
    expect(reconcileNumber('37,5', '575', SCALE_RANGES.waterPct)).toBe(57.5);
  });
  it('returns null when nothing plausible', () => {
    expect(reconcileNumber('', '', SCALE_RANGES.waterPct)).toBeNull();
    expect(reconcileNumber('9', '9', SCALE_RANGES.waterPct)).toBeNull();
  });
  it('accepts the comma reading when the digits read contains it plus stray marks', () => {
    expect(reconcileNumber('19,7', '10197', SCALE_RANGES.bodyFatPct)).toBe(19.7);
  });
  it('falls back to the single-line reading when the digits-only one is implausible', () => {
    expect(reconcileNumber('41', '4', SCALE_RANGES.musclePct)).toBe(41);
  });
  it('weight', () => {
    expect(reconcileNumber('83,9', '839', SCALE_RANGES.weightKg)).toBe(83.9);
  });
});

describe('dates', () => {
  it('parses French short dates', () => {
    expect(parseFrenchDate('28 nov. 2026')).toBe('2026-11-28');
    expect(parseFrenchDate('1 déc. 2026')).toBe('2026-12-01');
    expect(parseFrenchDate('3 janv. 2027')).toBe('2027-01-03');
    expect(parseFrenchDate('14 févr. 2027')).toBe('2027-02-14');
    expect(parseFrenchDate('nope')).toBeNull();
  });
});

describe('detectScreen', () => {
  it('detects the scale and health screens', () => {
    expect(detectScreen('Poids 01/12/2026 Graisse c... Eau Muscles')).toBe('scale');
    expect(detectScreen(HEALTH_DISTANCE)).toBe('health');
    expect(detectScreen('random photo')).toBe('unknown');
  });
});

describe('parseScaleHeader', () => {
  it('takes the selected date and the measurement time, ignoring the status-bar clock', () => {
    expect(parseScaleHeader('18:22 al\nPoids\n02/12/2026\n07:58\n-0,6\nkg')).toEqual({ date: '2026-12-02', time: '07:58' });
  });
  it('missing date gives nulls', () => {
    expect(parseScaleHeader('Poids')).toEqual({ date: null, time: null });
  });
});

describe('parseHealthScreen', () => {
  it('distance with a split decimal', () => {
    expect(parseHealthScreen(HEALTH_DISTANCE)).toEqual({ ok: true, field: 'walkRunKm', label: 'Distance (marche et course)', value: 6.8, date: '2026-11-28' });
  });
  it('steps with thin-space thousands', () => {
    const t = 'Pas\nTOTAL\n8 412 pas\n30 nov. 2026';
    expect(parseHealthScreen(t)).toMatchObject({ ok: true, field: 'steps', value: 8412, date: '2026-11-30' });
  });
  it('sleep in hours and minutes', () => {
    const t = 'Sommeil\nTEMPS DE SOMMEIL\n7 h 12 min\n1 déc. 2026';
    expect(parseHealthScreen(t)).toMatchObject({ ok: true, field: 'sleepH', value: 7.2, date: '2026-12-01' });
  });
  it('resting heart rate, HRV and energy', () => {
    expect(parseHealthScreen('Fréquence cardiaque au repos\nMOYENNE\n54 BPM\n1 déc. 2026')).toMatchObject({ field: 'restingHr', value: 54 });
    expect(parseHealthScreen('Variabilité de la fréquence cardiaque\nMOYENNE\n47 ms\n1 déc. 2026')).toMatchObject({ field: 'hrvMs', value: 47 });
    expect(parseHealthScreen('Énergie active\nTOTAL\n612 kcal\n1 déc. 2026')).toMatchObject({ field: 'activeKcal', value: 612 });
    expect(parseHealthScreen('Énergie au repos\nTOTAL\n1 845 kcal\n1 déc. 2026')).toMatchObject({ field: 'restingKcal', value: 1845 });
  });
  it('a week range is refused with guidance', () => {
    const r = parseHealthScreen(HEALTH_RANGE);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/tap a single day/i);
  });
  it('unknown metric is refused', () => {
    expect(parseHealthScreen('Étages montés\nTOTAL\n12 étages\n1 déc. 2026').ok).toBe(false);
  });
});
