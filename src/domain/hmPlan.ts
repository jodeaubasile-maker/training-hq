import type { PlannedRun, PlannedSession, RunType, WeeklyTemplate } from '../data/types';
import { addDays, dayRange, daysBetween, weekStart, weekday, type DayKey } from './dates';
import { TARGET_PACE_SEC, type TrainingPaces } from './pace';

const WEEKS = 11;
const LONG_KM = [12, 13, 14, 11, 15, 16, 17, 14, 18.5, 13];
const INTERVALS = ['6 × 400 m', '5 × 800 m', '6 × 800 m', '5 × 800 m', '5 × 1 km', '3 × 2 km', '6 × 1 km', '4 × 1 km', '3 × 3 km @ goal pace', '4 × 1 km', '4 × 400 m sharpener'];
const EASY_KM = [6, 6, 7, 6, 7, 8, 8, 6, 8, 6, 5];
const GOAL: [number, number] = [TARGET_PACE_SEC, TARGET_PACE_SEC];

const run = (type: RunType, distanceKm: number | null, detail: string, targetPaceSec: [number, number] | null): PlannedRun => ({ type, distanceKm, detail, targetPaceSec });

/** Dated half-marathon plan from Monday of the start week to race day (§8.6). */
export function generatePlan(start: DayKey, race: DayKey, wt: WeeklyTemplate, paces: TrainingPaces): PlannedSession[] {
  const first = weekStart(start);
  const nWeeks = Math.min(WEEKS, Math.floor(daysBetween(first, weekStart(race)) / 7) + 1);
  const offset = WEEKS - nWeeks;
  const now = new Date().toISOString();
  return dayRange(first, race).map((date) => {
    const w = offset + Math.floor(daysBetween(first, date) / 7); // 0-based index into the 11-week tables
    const raceWeek = w === WEEKS - 1;
    const day = wt.days[weekday(date)];
    const base = { id: `plan-${date}`, createdAt: now, updatedAt: now, source: 'seed' as const, date, dayType: day.dayType, edited: false, completedRef: null };
    if (date === race) return { ...base, dayType: 'long', title: 'Barcelona Half Marathon', templateId: null, run: run('race', 21.1, 'Race day — goal 1:40:00', GOAL) };
    if (raceWeek && date === addDays(race, -1)) return { ...base, dayType: 'rest', title: 'Rest or easy 20 min shakeout', templateId: null, run: null };
    switch (day.dayType) {
      case 'intervals': {
        const d = INTERVALS[w];
        const goalPace = d.includes('goal pace') || raceWeek;
        return { ...base, title: `Intervals · ${d}`, templateId: null, run: run('intervals', null, `${d} with 10–15 min warm-up and cool-down`, goalPace ? GOAL : paces.interval) };
      }
      case 'long':
        return { ...base, title: `Long run · ${LONG_KM[w]} km`, templateId: null, run: run('long', LONG_KM[w], 'Conversational effort', paces.easy) };
      case 'run-legs': {
        const km = EASY_KM[w];
        if (raceWeek) return { ...base, title: `Easy ${km} km + 4 strides`, templateId: null, run: run('easy', km, 'Keep it relaxed', paces.easy) };
        const light = w === WEEKS - 2;
        return { ...base, title: light ? `Easy ${km} km + light legs` : `Easy ${km} km + lower body`, templateId: day.templateId, run: run('easy', km, light ? 'Legs: reduce sets, no heavy loading' : 'Easy run before lower body', paces.easy) };
      }
      case 'recovery':
        return { ...base, title: day.title, templateId: day.templateId, run: null };
      case 'upper':
        return { ...base, title: raceWeek ? `${day.title} (light)` : day.title, templateId: day.templateId, run: null };
      default:
        return { ...base, title: day.title, templateId: day.templateId, run: null };
    }
  });
}

/** Rebuild: keeps sessions in the past, edited, or completed; replaces the rest from `fresh`. */
export function rebuildPlan(existing: PlannedSession[], fresh: PlannedSession[], today: DayKey): PlannedSession[] {
  const byDate = new Map<DayKey, PlannedSession>();
  for (const f of fresh) byDate.set(f.date, f);
  for (const e of existing) if (e.date < today || e.edited || e.completedRef || !byDate.has(e.date)) byDate.set(e.date, e);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Updates pace targets of future, unedited sessions after fitness changes. Goal-pace and race sessions keep 4:44. */
export function repacePlan(existing: PlannedSession[], paces: TrainingPaces, today: DayKey): PlannedSession[] {
  return existing.map((p) => {
    if (p.date < today || p.edited || !p.run || p.run.type === 'race' || p.run.targetPaceSec?.[0] === TARGET_PACE_SEC) return p;
    const t = p.run.type === 'intervals' ? paces.interval : p.run.type === 'tempo' ? paces.tempo : paces.easy;
    return { ...p, run: { ...p.run, targetPaceSec: t } };
  });
}
