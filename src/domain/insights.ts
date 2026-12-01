import type { GymSession, Meal, PlannedSession, Run } from '../data/types';
import { addDays, weekStart, type DayKey } from './dates';
import { trendSummary, type Point } from './trend';

export type Insight = { id: string; text: string; tone: 'positive' | 'neutral' | 'caution'; priority: number; basis: string };
export type InsightContext = {
  today: DayKey; runs: Run[]; weighIns: Point[]; meals: Meal[];
  targets: (k: DayKey) => { protein: number }; plan: PlannedSession[]; gym: GymSession[];
};

const HARD_RUN = new Set(['intervals', 'tempo', 'long', 'race']);
const HARD_DAY = new Set(['intervals', 'long', 'run-legs']);
const km = (runs: Run[], from: DayKey, to: DayKey) => runs.filter((r) => r.date >= from && r.date <= to).reduce((a, r) => a + r.distanceKm, 0);

function runVolumeChange(c: InsightContext): Insight | null {
  const w0 = weekStart(c.today);
  const prevStart = addDays(w0, -7), prevPrevStart = addDays(w0, -14);
  const a = km(c.runs, prevPrevStart, addDays(prevPrevStart, 6));
  const b = km(c.runs, prevStart, addDays(prevStart, 6));
  if (a <= 0 || b <= 0) return null;
  const pct = Math.round(((b - a) / a) * 100);
  const dir = pct > 0 ? `up ${pct}%` : pct < 0 ? `down ${-pct}%` : 'unchanged';
  return { id: 'run-volume', tone: pct > 10 ? 'caution' : 'neutral', priority: pct > 10 ? 70 : 40, text: `Weekly running volume ${dir} (${a.toFixed(1)} → ${b.toFixed(1)} km)`, basis: 'Last two complete weeks of logged runs' };
}

function weightTrend(c: InsightContext): Insight | null {
  const recent = c.weighIns.filter((p) => p.date > addDays(c.today, -14) && p.date <= c.today);
  if (new Set(recent.map((p) => p.date)).size < 5) return null;
  const s = trendSummary(c.weighIns, c.today);
  if (!s.direction) return null;
  const rate = Math.abs(s.slopePerWeek ?? 0).toFixed(1);
  const text = s.direction === 'stable' ? 'Weight stable over the last 14 days' : `Weight trend ${s.direction} ${rate} kg/week over 14 days`;
  const tone = s.direction === 'down' && (s.slopePerWeek ?? 0) < -0.75 ? 'caution' : s.direction === 'down' ? 'positive' : 'neutral';
  return { id: 'weight-trend', tone, priority: tone === 'caution' ? 75 : 50, text: tone === 'caution' ? `${text} — faster than planned, consider eating a little more` : text, basis: `${recent.length} weigh-ins in 14 days` };
}

function proteinHits(c: InsightContext): Insight | null {
  const days = Array.from({ length: 7 }, (_, i) => addDays(c.today, -7 + i));
  const logged = days.filter((d) => c.meals.some((m) => m.date === d));
  if (logged.length < 5) return null;
  const hit = logged.filter((d) => c.meals.filter((m) => m.date === d).reduce((a, m) => a + m.protein, 0) >= c.targets(d).protein - 10).length;
  return { id: 'protein', tone: hit >= 5 ? 'positive' : 'neutral', priority: 45, text: `Protein target hit on ${hit} of ${logged.length} days`, basis: 'Logged meals, previous 7 days' };
}

function consecutiveHard(c: InsightContext): Insight | null {
  const from = addDays(c.today, -2);
  const hard = [
    ...c.runs.filter((r) => HARD_RUN.has(r.type) && r.date >= from && r.date < c.today).map((r) => r.date),
    ...c.gym.filter((g) => g.status === 'done' && g.templateId === 'tpl-lower' && g.date >= from && g.date < c.today).map((g) => g.date),
  ];
  const todayPlan = c.plan.find((p) => p.date === c.today);
  if (hard.length < 2 || !todayPlan || !HARD_DAY.has(todayPlan.dayType)) return null;
  return { id: 'consecutive-hard', tone: 'caution', priority: 90, text: `Two hard sessions in 48 h — consider easing today's ${todayPlan.title.toLowerCase()}`, basis: 'Hard sessions on ' + hard.join(', ') };
}

function longRunOnTrack(c: InsightContext): Insight | null {
  const past = c.plan.filter((p) => p.date < c.today && p.date >= addDays(c.today, -7) && p.run?.type === 'long' && p.run.distanceKm).pop();
  if (!past) return null;
  const actual = c.runs.filter((r) => r.date === past.date).reduce((a, r) => Math.max(a, r.distanceKm), 0);
  if (!actual) return null;
  const target = past.run!.distanceKm!;
  const ok = actual >= target * 0.9;
  return { id: 'long-run', tone: ok ? 'positive' : 'neutral', priority: 55, text: ok ? `Long run on track: ${actual.toFixed(1)} of ${target} km` : `Long run shorter than planned: ${actual.toFixed(1)} of ${target} km`, basis: 'Last planned long run vs logged run' };
}

const TONE_RANK = { caution: 0, positive: 1, neutral: 2 } as const;

/** Only insights backed by recorded data; each generator returns null without its minimum data. */
export function buildInsights(c: InsightContext): Insight[] {
  return [consecutiveHard, runVolumeChange, weightTrend, longRunOnTrack, proteinHits]
    .map((f) => f(c))
    .filter((x): x is Insight => !!x)
    .sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone] || b.priority - a.priority)
    .slice(0, 4);
}
