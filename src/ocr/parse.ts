import type { DayKey } from '../domain/dates';
import { parseDecimal } from '../domain/numbers';

/** Plausible ranges used to place a decimal comma that OCR dropped, and to reject misreads. */
export const SCALE_RANGES = {
  weightKg: [30, 250] as [number, number],
  bodyFatPct: [3, 60] as [number, number],
  waterPct: [30, 80] as [number, number],
  musclePct: [15, 80] as [number, number],
};

const inRange = (v: number, [a, b]: [number, number]) => v >= a && v <= b;
const digitsOf = (s: string) => s.replace(/\D/g, '');

/**
 * Combines two OCR readings of the same number: a single-line read (keeps the comma, sometimes
 * misreads a digit) and a digits-only read (reliable digits, loses the comma).
 */
export function reconcileNumber(lineText: string, digitsText: string, range: [number, number]): number | null {
  const line = /\d/.test(lineText) ? parseDecimal(lineText) : null;
  const d = digitsOf(digitsText);
  if (line !== null && inRange(line, range) && (!d || d.includes(digitsOf(lineText)))) return line;
  if (d) {
    for (const div of [1, 10, 100]) {
      const v = Number(d) / div;
      if (inRange(v, range)) return v;
    }
  }
  return line !== null && inRange(line, range) ? line : null;
}

const MONTHS: Record<string, number> = { janv: 1, jan: 1, fevr: 2, fev: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, aout: 8, sept: 9, sep: 9, oct: 10, nov: 11, dec: 12 };
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pad = (n: number) => String(n).padStart(2, '0');

/** "1 déc. 2026" → "2026-12-01" */
export function parseFrenchDate(s: string): DayKey | null {
  const m = fold(s).match(/(\d{1,2})\s+([a-z]{3,5})\.?\s+(\d{4})/);
  if (!m) return null;
  const mo = MONTHS[m[2]] ?? MONTHS[m[2].slice(0, 4)] ?? MONTHS[m[2].slice(0, 3)];
  if (!mo) return null;
  return `${m[3]}-${pad(mo)}-${pad(Number(m[1]))}`;
}

export type ScreenKind = 'scale' | 'health' | 'unknown';
export function detectScreen(text: string): ScreenKind {
  const t = fold(text);
  if (/poids/.test(t) && /(graisse|muscles|\beau\b)/.test(t)) return 'scale';
  if (/(total|moyenne|temps de sommeil)/.test(t) || METRICS.some((m) => m.title.test(t))) return 'health';
  return 'unknown';
}

/** Selected date (dd/mm/yyyy, last one shown) and measurement time; the first line's status-bar clock is ignored. */
export function parseScaleHeader(text: string): { date: DayKey | null; time: string | null } {
  const dates = [...text.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)];
  const last = dates[dates.length - 1];
  const date = last ? `${last[3]}-${last[2]}-${last[1]}` : null;
  const afterDate = last ? text.slice(last.index! + last[0].length) : text.split('\n').slice(1).join('\n');
  const t = afterDate.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  return { date, time: t ? `${pad(Number(t[1]))}:${t[2]}` : null };
}

export type HealthField = 'steps' | 'walkRunKm' | 'activeKcal' | 'restingKcal' | 'restingHr' | 'hrvMs' | 'sleepH';
type Metric = { field: HealthField; label: string; title: RegExp; value: (t: string) => number | null };
const int = (s: string | undefined) => (s ? Number(digitsOf(s)) || null : null);

const METRICS: Metric[] = [
  { field: 'restingHr', label: 'Fréquence cardiaque au repos', title: /frequence cardiaque au repos/, value: (t) => int(t.match(/(\d{2,3})\s*bpm/)?.[1]) },
  { field: 'hrvMs', label: 'Variabilité de la fréquence cardiaque', title: /variabilite/, value: (t) => int(t.match(/(\d{1,3})\s*ms\b/)?.[1]) },
  { field: 'activeKcal', label: 'Énergie active', title: /energie active/, value: (t) => int(t.match(/(\d[\d\s.  ]*)\s*kcal/)?.[1]) },
  { field: 'restingKcal', label: 'Énergie au repos', title: /energie au repos/, value: (t) => int(t.match(/(\d[\d\s.  ]*)\s*kcal/)?.[1]) },
  { field: 'sleepH', label: 'Sommeil', title: /sommeil/, value: (t) => {
    const m = t.match(/(\d{1,2})\s*h\s*(?:(\d{1,2})\s*min)?/);
    return m ? Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60) * 100) / 100 : null;
  } },
  { field: 'walkRunKm', label: 'Distance (marche et course)', title: /distance\s*\(?\s*marche/, value: (t) => {
    const m = t.match(/(\d{1,3}(?:[,.]\s?\d{1,2})?)\s*km/);
    return m ? parseDecimal(m[1].replace(/\s/g, '')) : null;
  } },
  { field: 'steps', label: 'Pas', title: /(^|\n)\s*pas\s*(\n|$)|\d\s*pas\b/, value: (t) => int(t.match(/(\d[\d\s.  ]*)\s*pas\b/)?.[1]) },
];

export type HealthParse = { ok: true; field: HealthField; label: string; value: number; date: DayKey } | { ok: false; error: string };

export function parseHealthScreen(text: string): HealthParse {
  const t = fold(text);
  const metric = METRICS.find((m) => m.title.test(t));
  if (!metric) return { ok: false, error: 'This Health screen isn’t one TRAINING HQ reads (steps, distance, sleep, resting HR, HRV, active or resting energy).' };
  if (/\d{1,2}\s*[a-z]{3,5}\.?\s*[–—-]\s*\d{1,2}\s*[a-z]{3,5}\.?\s*\d{4}/.test(t) || /\d{1,2}\s*[–—-]\s*\d{1,2}\s*[a-z]{3,5}\.?\s*\d{4}/.test(t)) {
    return { ok: false, error: `${metric.label}: this shows a range of days. In Health, tap a single day's bar, then take the screenshot.` };
  }
  const date = parseFrenchDate(text);
  if (!date) return { ok: false, error: `${metric.label}: couldn't read the date. Tap a single day's bar so its date shows, then take the screenshot.` };
  const value = metric.value(t);
  if (value === null || !Number.isFinite(value)) return { ok: false, error: `${metric.label}: couldn't read the value.` };
  return { ok: true, field: metric.field, label: metric.label, value, date };
}
