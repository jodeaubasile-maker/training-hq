export type DayKey = string; // local YYYY-MM-DD

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date | string): DayKey {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon local time of a day key — safe against DST shifts when adding days. */
export function keyToDate(k: DayKey): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export const today = (): DayKey => dayKey(new Date());

export function addDays(k: DayKey, n: number): DayKey {
  const d = keyToDate(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** 0 = Monday … 6 = Sunday */
export function weekday(k: DayKey): number {
  return (keyToDate(k).getDay() + 6) % 7;
}

export const weekStart = (k: DayKey): DayKey => addDays(k, -weekday(k));

export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / 86_400_000);
}

export function dayRange(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export const monthKey = (k: DayKey): string => k.slice(0, 7);

const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const weekdayName = (k: DayKey, short = false) => (short ? WD[weekday(k)].slice(0, 3) : WD[weekday(k)]);
export function formatDay(k: DayKey, style: 'long' | 'short' | 'dm' = 'short'): string {
  const d = keyToDate(k);
  if (style === 'long') return `${WD[weekday(k)]} ${d.getDate()} ${MO[d.getMonth()]}`;
  if (style === 'dm') return `${d.getDate()} ${MO[d.getMonth()].slice(0, 3)}`;
  return `${WD[weekday(k)].slice(0, 3)} ${d.getDate()} ${MO[d.getMonth()].slice(0, 3)}`;
}
export const monthName = (m: string, short = true) => { const n = MO[Number(m.slice(5, 7)) - 1]; return short ? n.slice(0, 3) : n; };
