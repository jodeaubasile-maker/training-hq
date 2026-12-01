import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { rebuildFromToday } from '../../data/plan';
import { allTemplates, dayPlan, weeklyTemplate } from '../../data/queries';
import { repo, useLive } from '../../data/repos';
import type { DayType, PlannedSession, WeeklyTemplate } from '../../data/types';
import { addDays, dayRange, formatDay, weekStart } from '../../domain/dates';
import { fmt } from '../../domain/numbers';
import { formatPace, RACE_DATE } from '../../domain/pace';
import { NumberField } from '../../ui/fields';
import { IconBack, IconChevron } from '../../ui/icons';
import { Card, Chip, Sheet } from '../../ui/kit';
import { useToday } from '../../ui/useToday';

export const DAY_TYPES: { value: DayType; label: string }[] = [
  { value: 'upper', label: 'Upper body' }, { value: 'intervals', label: 'Intervals' }, { value: 'recovery', label: 'Recovery' },
  { value: 'run-legs', label: 'Run + legs' }, { value: 'rest', label: 'Rest' }, { value: 'long', label: 'Long run' },
];
const planRepo = repo(db.plan);
const range = (r: [number, number] | null) => (r ? (r[0] === r[1] ? `${formatPace(r[0])} /km` : `${formatPace(r[0])}–${formatPace(r[1])} /km`) : '');

function DayEditor({ day, onClose }: { day: PlannedSession; onClose: () => void }) {
  const templates = useLive(allTemplates, []);
  const [d, setD] = useState(structuredClone(day));
  return (
    <div class="stack">
      <div class="field"><label for="ptitle">Title</label><input id="ptitle" class="input" value={d.title} onInput={(e) => setD({ ...d, title: (e.target as HTMLInputElement).value })} /></div>
      <div class="field"><span class="flabel">Day type</span><div class="chips">{DAY_TYPES.map((t) => <Chip on={d.dayType === t.value} onClick={() => setD({ ...d, dayType: t.value })}>{t.label}</Chip>)}</div></div>
      {d.run && <NumberField id="pdist" label="Run distance (km)" value={d.run.distanceKm} onChange={(v) => setD({ ...d, run: { ...d.run!, distanceKm: v } })} />}
      {d.run && <div class="field"><label for="pdetail">Run details</label><input id="pdetail" class="input" value={d.run.detail} onInput={(e) => setD({ ...d, run: { ...d.run!, detail: (e.target as HTMLInputElement).value } })} /></div>}
      <div class="field"><span class="flabel">Strength workout</span>
        <div class="chips">
          <Chip on={!d.templateId} onClick={() => setD({ ...d, templateId: null })}>None</Chip>
          {(templates ?? []).map((t) => <Chip on={d.templateId === t.id} onClick={() => setD({ ...d, templateId: t.id })}>{t.name}</Chip>)}
        </div>
      </div>
      <button class="btn primary block" onClick={async () => { await planRepo.put({ ...d, edited: true }); onClose(); }}>Save day</button>
    </div>
  );
}

function WeeklyEditor({ onClose }: { onClose: () => void }) {
  const wt = useLive(weeklyTemplate, []);
  const templates = useLive(allTemplates, []);
  const [draft, setDraft] = useState<WeeklyTemplate | null>(null);
  const w = draft ?? wt;
  if (!w) return null;
  const set = (i: number, patch: Partial<WeeklyTemplate['days'][number]>) => { const days = structuredClone(w.days); Object.assign(days[i], patch); setDraft({ ...w, days }); };
  return (
    <div class="stack">
      <p class="small muted">Your default week. Calorie targets follow the day type. Use “Rebuild plan” afterwards to apply changes to future plan days (edited days are kept).</p>
      {w.days.map((day, i) => (
        <Card class="tight">
          <div class="row" style={{ marginBottom: 8 }}><b style={{ width: 44 }}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</b>
            <input class="input" aria-label={`Day ${i + 1} title`} value={day.title} onInput={(e) => set(i, { title: (e.target as HTMLInputElement).value })} /></div>
          <div class="chips" style={{ marginBottom: 8 }}>{DAY_TYPES.map((t) => <Chip on={day.dayType === t.value} onClick={() => set(i, { dayType: t.value })}>{t.label}</Chip>)}</div>
          <div class="row">
            <select class="input" aria-label={`Day ${i + 1} workout`} value={day.templateId ?? ''} onChange={(e) => set(i, { templateId: (e.target as HTMLSelectElement).value || null })}>
              <option value="">No strength workout</option>
              {(templates ?? []).map((t) => <option value={t.id}>{t.name}</option>)}
            </select>
            <div style={{ width: 120 }}><NumberField ariaLabel={`Day ${i + 1} kcal`} integer value={day.kcal} onChange={(v) => v && set(i, { kcal: v })} /></div>
          </div>
        </Card>
      ))}
      <button class="btn primary block" onClick={async () => { if (draft) await repo(db.weeklyTemplate).put(draft); onClose(); }}>Save weekly structure</button>
    </div>
  );
}

export function PlanPane() {
  const t = useToday();
  const [week, setWeek] = useState(weekStart(t));
  const [edit, setEdit] = useState<PlannedSession | null>(null);
  const [weekly, setWeekly] = useState(false);
  const [rebuild, setRebuild] = useState(false);
  const days = useLive(async () => {
    const out = [];
    for (const date of dayRange(week, addDays(week, 6))) {
      const dp = await dayPlan(date);
      const runs = await db.runs.where('date').equals(date).toArray();
      const gyms = (await db.gymSessions.where('date').equals(date).toArray()).filter((g) => g.status === 'done');
      const rides = await db.rides.where('date').equals(date).toArray();
      out.push({ dp, runs, gyms, rides });
    }
    return out;
  }, [week]);
  const maxWeek = weekStart(RACE_DATE);
  return (
    <div class="stack">
      <div class="row">
        <button class="icon-btn" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}><IconBack /></button>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>{week === weekStart(t) ? 'This week' : `Week of ${formatDay(week, 'dm')}`}</div>
          <div class="xs muted">{formatDay(week, 'dm')} – {formatDay(addDays(week, 6), 'dm')}</div>
        </div>
        <button class="icon-btn" aria-label="Next week" disabled={week >= maxWeek} onClick={() => setWeek(addDays(week, 7))}><IconChevron /></button>
      </div>
      {(days ?? []).map(({ dp, runs, gyms, rides }) => {
        const p = dp.planned;
        const title = p ? p.title : dp.weekly.title;
        const done = (p?.run && runs.length > 0) || ((p?.templateId ?? dp.weekly.templateId) && gyms.length > 0) || (dp.weekly.dayType === 'recovery' && rides.length > 0);
        const isToday = dp.date === t;
        return (
          <button type="button" class="card tight" data-testid={`plan-day-${dp.date}`} style={{ textAlign: 'left', width: '100%', borderColor: isToday ? 'var(--accent)' : undefined, opacity: dp.date < t && !done ? 0.6 : 1 }}
            onClick={() => p && setEdit(p)}>
            <div class="row" style={{ alignItems: 'flex-start' }}>
              <div style={{ width: 46 }}>
                <div class="xs muted" style={{ fontWeight: 700 }}>{formatDay(dp.date).split(' ')[0].toUpperCase()}</div>
                <div class="num" style={{ fontSize: 20, fontWeight: 750 }}>{dp.date.slice(8).replace(/^0/, '')}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 650 }}>{title}</div>
                {p?.run && <div class="small muted">{p.run.distanceKm ? `${fmt(p.run.distanceKm, 1).replace(/\.0$/, '')} km · ` : ''}{range(p.run.targetPaceSec)}</div>}
                {p?.run?.detail && <div class="xs faint">{p.run.detail}</div>}
                <div class="row" style={{ gap: 6, marginTop: 4 }}>
                  {isToday && <span class="badge accent">Today</span>}
                  {done && <span class="badge accent">✓ Done</span>}
                  {p?.edited && <span class="badge">Edited</span>}
                </div>
              </div>
            </div>
          </button>
        );
      })}
      <div class="grid2">
        <button class="btn" onClick={() => setWeekly(true)}>Edit weekly structure</button>
        <button class="btn" onClick={() => setRebuild(true)}>Rebuild plan</button>
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit ? formatDay(edit.date, 'long') : ''}>{edit && <DayEditor day={edit} onClose={() => setEdit(null)} />}</Sheet>
      <Sheet open={weekly} onClose={() => setWeekly(false)} title="Weekly structure"><WeeklyEditor onClose={() => setWeekly(false)} /></Sheet>
      <Sheet open={rebuild} onClose={() => setRebuild(false)} title="Rebuild plan from today?">
        <p class="muted">Future days are regenerated from your weekly structure and current paces. Keeps your edited and completed sessions.</p>
        <div class="grid2"><button class="btn" onClick={() => setRebuild(false)}>Cancel</button><button class="btn primary" onClick={async () => { await rebuildFromToday(); setRebuild(false); }}>Rebuild</button></div>
      </Sheet>
    </div>
  );
}
