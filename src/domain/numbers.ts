/** Parses user / Shortcuts numbers: "72,5", "72.5", " 1 234,5 ", "85,4 kg". */
export function parseDecimal(s: string | number | null | undefined): number | null {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (s === null || s === undefined) return null;
  let t = String(s).trim().replace(/[\s  ]/g, '');
  const m = t.match(/^[-+]?[\d.,]+/);
  if (!m) return null;
  t = m[0];
  const lastComma = t.lastIndexOf(',');
  const lastDot = t.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // the later separator is the decimal one
    t = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (lastComma > -1) {
    t = t.replace(',', '.');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** "51:00" → 3060, "1:40:00" → 6000, "45" (minutes) → 2700. */
export function parseDuration(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  if (!t.includes(':')) {
    const m = parseDecimal(t);
    return m === null || m < 0 ? null : Math.round(m * 60);
  }
  const parts = t.split(':').map((p) => p.trim());
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

export const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;
export const fmt = (n: number | null | undefined, dp = 1): string => (n === null || n === undefined || !Number.isFinite(n) ? '—' : round(n, dp).toFixed(dp));
export const fmtInt = (n: number | null | undefined): string => (n === null || n === undefined || !Number.isFinite(n) ? '—' : Math.round(n).toLocaleString('en-GB'));
