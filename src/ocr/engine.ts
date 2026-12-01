/**
 * On-device screenshot reading with Tesseract (WASM). Nothing leaves the phone: the engine files are
 * served by the app itself (public/ocr) and cached offline after the first use.
 */
import { createWorker, type Worker } from 'tesseract.js';
import type { DayKey } from '../domain/dates';
import { detectScreen, parseHealthScreen, parseScaleHeader, reconcileNumber, SCALE_RANGES, type HealthField } from './parse';

export type ScaleResult = { kind: 'scale'; date: DayKey | null; time: string | null; weightKg: number | null; bodyFatPct: number | null; waterPct: number | null; musclePct: number | null };
export type HealthResult = { kind: 'health'; field: HealthField; label: string; value: number; date: DayKey };
export type ErrorResult = { kind: 'error'; error: string };
export type ScreenshotResult = ScaleResult | HealthResult | ErrorResult;

type Box = { x0: number; y0: number; x1: number; y1: number };
type Word = { text: string; bbox: Box };

let workerP: Promise<Worker> | null = null;

function getWorker(onStatus?: (s: string) => void): Promise<Worker> {
  if (!workerP) {
    const base = new URL('./ocr/', location.href.split('#')[0]).href;
    onStatus?.('Preparing the text reader (first time downloads about 5 MB)…');
    workerP = createWorker('fra', 1, {
      workerPath: base + 'worker.min.js',
      corePath: base,
      langPath: base,
      gzip: true,
      workerBlobURL: false,
    }).catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

/** Soft "ink" map: dark text (mode 'dark') or white text on colour (mode 'light') becomes black on white. */
function inkCanvas(img: ImageBitmap, mode: 'dark' | 'light' | 'gray' | 'invert', scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], gr = px[i + 1], b = px[i + 2];
    const L = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
    const sat = (Math.max(r, gr, b) - Math.min(r, gr, b)) / 255;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const ink = mode === 'gray' ? 1 - L : mode === 'invert' ? L : mode === 'dark' ? clamp((0.55 - L) / 0.4) : clamp((L - 0.62) / 0.3) * clamp((0.35 - sat) / 0.2);
    const v = Math.round(255 * (1 - ink));
    px[i] = px[i + 1] = px[i + 2] = v;
    px[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Normalises screenshots to ~1400 px wide: the size at which Tesseract read the scale app's thin digits reliably. */
function baseScale(img: ImageBitmap) {
  return Math.max(0.75, Math.min(2, 1386 / img.width));
}

async function fullText(w: Worker, canvas: HTMLCanvasElement, psm: string): Promise<{ text: string; words: Word[] }> {
  await w.setParameters({ tessedit_pageseg_mode: psm as never, tessedit_char_whitelist: '' });
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  const words: Word[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ text: x.text, bbox: x.bbox })))));
  return { text: data.text, words };
}

/** Reads one number from a region twice (single line keeps the comma; digits-only keeps the digits) and reconciles. */
async function readNumber(w: Worker, canvas: HTMLCanvasElement, rect: { left: number; top: number; width: number; height: number }, range: [number, number]) {
  const r = {
    left: Math.max(0, Math.round(rect.left)), top: Math.max(0, Math.round(rect.top)),
    width: Math.round(Math.min(rect.width, canvas.width - Math.max(0, rect.left))), height: Math.round(Math.min(rect.height, canvas.height - Math.max(0, rect.top))),
  };
  if (r.width < 8 || r.height < 8) return null;
  await w.setParameters({ tessedit_pageseg_mode: '7' as never, tessedit_char_whitelist: '0123456789,.' });
  const line = (await w.recognize(canvas, { rectangle: r })).data.text.trim();
  await w.setParameters({ tessedit_pageseg_mode: '13' as never, tessedit_char_whitelist: '0123456789' });
  const digits = (await w.recognize(canvas, { rectangle: r })).data.text.trim();
  if ((globalThis as { __ocrDebug?: boolean }).__ocrDebug) console.log('OCRDBG read', JSON.stringify(r), JSON.stringify(line), JSON.stringify(digits), canvas.width);
  return reconcileNumber(line, digits, range);
}

/**
 * Finds the crop for a value shown above a label: the nearest text the full-page pass found above the label in the
 * same column (whatever it was read as), widened so a partly-read number is fully inside; geometric fallback otherwise.
 */
function regionAbove(label: Word, words: Word[], W: number, opts: { colFrac: number; maxUp: number; fallbackUp: number; fallbackH: number; skip?: RegExp }) {
  const cx = (label.bbox.x0 + label.bbox.x1) / 2, h = label.bbox.y1 - label.bbox.y0;
  const above = words
    .filter((x) => x !== label && x.text.trim() && !(opts.skip?.test(x.text.trim())))
    .filter((x) => Math.abs((x.bbox.x0 + x.bbox.x1) / 2 - cx) < W * opts.colFrac && x.bbox.y1 <= label.bbox.y0 + 2 && x.bbox.y1 > label.bbox.y0 - h * opts.maxUp)
    .sort((a, b) => b.bbox.y1 - a.bbox.y1);
  // Prefer the nearest text containing digits; otherwise the topmost (a unit line like "%" sits below the number).
  const hit = above.find((x) => /\d/.test(x.text)) ?? above[above.length - 1];
  if (hit) {
    const bh = hit.bbox.y1 - hit.bbox.y0;
    const bcx = (hit.bbox.x0 + hit.bbox.x1) / 2;
    const width = Math.max(hit.bbox.x1 - hit.bbox.x0 + bh * 1.2, W * 0.1);
    return { left: bcx - width / 2, top: hit.bbox.y0 - bh * 0.35, width, height: bh * 1.7 };
  }
  return { left: cx - W * 0.13, top: label.bbox.y0 - h * opts.fallbackUp, width: W * 0.26, height: h * opts.fallbackH };
}

async function readScale(w: Worker, light: HTMLCanvasElement, dark: HTMLCanvasElement, text: string, words: Word[], darkWords: Word[]): Promise<ScaleResult> {
  const W = light.width;
  const header = parseScaleHeader(text);
  const find = (re: RegExp) => words.find((x) => re.test(x.text));
  const percent = /^[%°]+$/;
  const valueAbove = async (re: RegExp, range: [number, number]) => {
    const a = find(re);
    if (!a) return null;
    return readNumber(w, light, regionAbove(a, words, W, { colFrac: 0.13, maxUp: 9, fallbackUp: 7.2, fallbackH: 2.7, skip: percent }), range);
  };
  const bodyFatPct = await valueAbove(/^Graisse/i, SCALE_RANGES.bodyFatPct);
  const waterPct = await valueAbove(/^Eau$/i, SCALE_RANGES.waterPct);
  const musclePct = await valueAbove(/^Muscles?/i, SCALE_RANGES.musclePct);
  // Weight: the biggest number on screen that is a plausible weight (the centre dial), read on whichever pass saw it.
  let weightKg: number | null = null;
  const big = [...words.map((x) => ({ x, c: light })), ...darkWords.map((x) => ({ x, c: dark }))]
    .filter(({ x }) => /\d/.test(x.text) && reconcileNumber(x.text, x.text, SCALE_RANGES.weightKg) !== null)
    .sort((a, b) => (b.x.bbox.y1 - b.x.bbox.y0) - (a.x.bbox.y1 - a.x.bbox.y0));
  for (const { x, c } of big.slice(0, 2)) {
    const bh = x.bbox.y1 - x.bbox.y0, cx = (x.bbox.x0 + x.bbox.x1) / 2, width = x.bbox.x1 - x.bbox.x0 + bh * 1.2;
    weightKg = await readNumber(w, c, { left: cx - width / 2, top: x.bbox.y0 - bh * 0.35, width, height: bh * 1.7 }, SCALE_RANGES.weightKg);
    if (weightKg !== null) break;
  }
  return { kind: 'scale', ...header, weightKg, bodyFatPct, waterPct, musclePct };
}

export async function readScreenshot(file: Blob, onStatus?: (s: string) => void): Promise<ScreenshotResult> {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file); } catch { return { kind: 'error', error: 'This file isn’t an image.' }; }
  const w = await getWorker(onStatus);
  onStatus?.('Reading…');
  const s = baseScale(img);
  const light = inkCanvas(img, 'light', s);
  const lightPass = await fullText(w, light, '11');
  if (detectScreen(lightPass.text) === 'scale') {
    const dark = inkCanvas(img, 'dark', s);
    const darkPass = await fullText(w, dark, '11');
    if ((globalThis as { __ocrDebug?: boolean }).__ocrDebug) console.log('OCRDBG light', JSON.stringify(lightPass.words.map((x) => [x.text, x.bbox])), 'dark', JSON.stringify(darkPass.words.map((x) => [x.text, x.bbox])));
    return readScale(w, light, dark, lightPass.text, lightPass.words, darkPass.words);
  }
  // Apple Health: plain grayscale keeps its grey labels and dates; inverted for iPhone dark mode.
  const gray = await fullText(w, inkCanvas(img, 'gray', s), '3');
  const passes = detectScreen(gray.text) === 'health' ? [gray] : [gray, await fullText(w, inkCanvas(img, 'invert', s), '3')];
  for (const pass of passes) {
    if ((globalThis as { __ocrDebug?: boolean }).__ocrDebug) console.log('OCRDBG health', JSON.stringify(pass.text));
    if (detectScreen(pass.text) !== 'health') continue;
    const r = parseHealthScreen(pass.text);
    if (r.ok) return { kind: 'health', field: r.field, label: r.label, value: r.value, date: r.date };
    return { kind: 'error', error: r.error };
  }
  return { kind: 'error', error: 'Not recognised. Use the scale app’s “Poids” screen or an Apple Health metric with a single day selected.' };
}
