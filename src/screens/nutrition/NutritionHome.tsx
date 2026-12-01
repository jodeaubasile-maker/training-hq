import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { weeklyTemplate } from '../../data/queries';
import { repo, useLive } from '../../data/repos';
import type { MealSlot } from '../../data/types';
import { addDays, formatDay, today, weekStart, weekday, weekdayName } from '../../domain/dates';
import { fmtInt } from '../../domain/numbers';
import { dayTargets, dayTotals, kcalSuggestion, weeklySummary } from '../../domain/nutrition';
import { trendSummary } from '../../domain/trend';
import { BarChart } from '../../ui/charts/BarChart';
import { IconBack, IconChevron, IconPlus, IconTrash } from '../../ui/icons';
import { Card, Header, ProgressBar, Ring, Section } from '../../ui/kit';
import { MealSheet, meals, SLOTS } from './MealForm';
import { useToday } from '../../ui/useToday';

const water = repo(db.water);
const DISMISS = 'thq.kcalSuggestionDismissed';

function Macro({ id, label, value, target, color, range }: { id: string; label: string; value: number; target: number; color: string; range?: string }) {
  return (
    <div data-testid={`macro-${id}`}>
      <div class="row small" style={{ marginBottom: 4 }}><span style={{ fontWeight: 650 }}>{label}</span><span class="spacer" /><span class="num muted">{Math.round(value)} / {range ?? target} g</span></div>
      <ProgressBar value={value} max={target} color={color} />
    </div>
  );
}

function Suggestion() {
  const t = useToday();
  const data = useLive(async () => {
    const weighIns = (await db.bodyMetrics.toArray()).filter((m) => m.weightKg !== null).map((m) => ({ date: m.date, value: m.weightKg! }));
    const checks = (await db.checkins.where('date').between(addDays(t, -6), t, true, true).toArray());
    const logged = new Set((await db.meals.where('date').between(addDays(t, -13), t, true, true).toArray()).map((m) => m.date)).size;
    const older = weighIns.filter((p) => p.date <= addDays(t, -21));
    const slope21 = trendSummary(weighIns.filter((p) => p.date > addDays(t, -21)), t, 21).slopePerWeek;
    const weeksStalled = older.length && slope21 !== null && slope21 > -0.1 ? 3 : 0;
    const hunger = checks.map((c) => c.hunger).filter((h): h is number => h !== null);
    const s = kcalSuggestion({
      weighIns, today: t, weeksStalled, adherence: logged / 14,
      hungerAvg: hunger.length ? hunger.reduce((a, b) => a + b, 0) / hunger.length : null,
      poorRecoveryDays: checks.filter((c) => (c.fatigue ?? 0) >= 4 || (c.sleepQuality ?? 5) <= 2).length,
    });
    return { s, wt: await weeklyTemplate() };
  }, [t]);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(DISMISS) === weekStart(t); } catch { return false; } });
  if (!data?.s || data.s.deltaKcal === 0 || hidden) return null;
  const { s, wt } = data;
  return (
    <Card title="Weekly calorie check">
      <div style={{ fontWeight: 650 }}>{s.deltaKcal > 0 ? `Add ${s.deltaKcal} kcal` : `Trim ${-s.deltaKcal} kcal`} {s.dayTypes.length === 6 ? 'on every day' : 'on recovery and rest days'}</div>
      <div class="small muted" style={{ margin: '4px 0 12px' }}>{s.reason}. This is a suggestion — your targets only change if you accept.</div>
      <div class="grid2">
        <button class="btn" onClick={() => { try { localStorage.setItem(DISMISS, weekStart(today())); } catch { /* */ } setHidden(true); }}>Not now</button>
        <button class="btn primary" onClick={async () => {
          await repo(db.weeklyTemplate).put({ id: wt.id, days: wt.days.map((d) => (s.dayTypes.includes(d.dayType) ? { ...d, kcal: d.kcal + s.deltaKcal } : d)) });
          try { localStorage.setItem(DISMISS, weekStart(today())); } catch { /* */ } setHidden(true);
        }}>Accept</button>
      </div>
    </Card>
  );
}

export function NutritionHome() {
  const t = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && picked < t ? picked : t;
  const setDate = (k: string) => setPicked(k >= t ? null : k);
  const [adding, setAdding] = useState<MealSlot | null>(null);
  const data = useLive(async () => {
    const wt = await weeklyTemplate();
    const plan = await db.plan.where('date').between(weekStart(date), addDays(weekStart(date), 6), true, true).toArray();
    const weekMeals = await db.meals.where('date').between(weekStart(date), addDays(weekStart(date), 6), true, true).toArray();
    return {
      wt, plan, weekMeals,
      dayMeals: weekMeals.filter((m) => m.date === date).sort((a, b) => a.time.localeCompare(b.time)),
      water: await db.water.where('date').equals(date).toArray(),
    };
  }, [date]);
  if (!data) return null;
  const planned = data.plan.find((p) => p.date === date);
  const tg = dayTargets(date, data.wt, planned);
  const tot = dayTotals(data.dayMeals);
  const remaining = tg.kcal - tot.kcal;
  const waterMl = data.water.reduce((a, w) => a + w.ml, 0);
  const wk = weeklySummary(data.weekMeals, data.wt, data.plan, weekStart(date));
  const isToday = date === t;
  return (
    <>
      <Header title="Nutrition" sub={isToday ? 'Today' : formatDay(date, 'long')} action={
        <div class="row" style={{ gap: 6 }}>
          <button class="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><IconBack /></button>
          <button class="icon-btn" aria-label="Next day" disabled={isToday} onClick={() => setDate(addDays(date, 1))}><IconChevron /></button>
        </div>} />
      <div class="stack">
        <Card class="hero">
          <div class="row" style={{ gap: 18, alignItems: 'center' }}>
            <Ring value={tot.kcal} max={tg.kcal} size={132}>
              <div data-testid="kcal-remaining">
                <div class="num" style={{ fontSize: 26, fontWeight: 780, lineHeight: 1 }}>{fmtInt(Math.abs(remaining))}</div>
                <div class="xs muted">{remaining >= 0 ? 'kcal left' : 'kcal over'}</div>
              </div>
            </Ring>
            <div class="stack" style={{ flex: 1, gap: 10 }}>
              <div data-testid="kcal-target"><div class="xs muted">Target · {planned?.title ?? data.wt.days[weekday(date)].title}</div>
                <div class="num" style={{ fontWeight: 700 }}>{fmtInt(tot.kcal)} / {fmtInt(tg.kcal)} kcal</div></div>
              <Macro id="protein" label="Protein" value={tot.protein} target={tg.protein} color="var(--accent)" />
              <Macro id="carbs" label="Carbs" value={tot.carbs} target={tg.carbs} color="var(--nutrition)" />
              <Macro id="fat" label="Fat" value={tot.fat} target={tg.fat} range="75–85" color="var(--sleep)" />
            </div>
          </div>
          <div class="xs faint" style={{ marginTop: 10 }}>Targets are initial estimates based on today's training — not measured requirements. Hard run days are never cut.</div>
        </Card>

        {isToday && <Suggestion />}

        {SLOTS.map((s) => {
          const items = data.dayMeals.filter((m) => m.slot === s.value);
          const kcal = items.reduce((a, m) => a + m.kcal, 0);
          return (
            <Card testId={`slot-${s.value}`} class="tight">
              <div class="row"><h3 style={{ flex: 1 }}>{s.label}</h3><span class="num small muted">{kcal ? `${fmtInt(kcal)} kcal` : ''}</span>
                <button class="icon-btn" aria-label={`Add to ${s.label}`} onClick={() => setAdding(s.value)}><IconPlus /></button></div>
              {items.length > 0 && (
                <div class="list" style={{ marginTop: 4 }}>
                  {items.map((m) => (
                    <div class="item">
                      <div style={{ flex: 1 }}><div>{m.name}{m.grams ? <span class="muted"> · {m.grams} g</span> : null}</div><div class="xs muted num">P {Math.round(m.protein)} · C {Math.round(m.carbs)} · F {Math.round(m.fat)}</div></div>
                      <span class="num">{fmtInt(m.kcal)}</span>
                      <button class="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Remove ${m.name}`} onClick={() => meals.remove(m.id)}><IconTrash /></button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}

        <Card title="Water">
          <div class="row">
            <div class="num" data-testid="water-total" style={{ fontSize: 26, fontWeight: 750, flex: 1, color: 'var(--sleep)' }}>{fmtInt(waterMl)} ml</div>
            <button class="btn sm" onClick={() => water.put({ date, ml: 250 })}>+250 ml</button>
            <button class="btn sm" onClick={() => water.put({ date, ml: 500 })}>+500 ml</button>
            {data.water.length > 0 && <button class="icon-btn" aria-label="Undo last water" onClick={() => water.remove([...data.water].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).pop()!.id)}>↶</button>}
          </div>
        </Card>

        <Section title="This week">
          <Card>
            <BarChart data={wk.days.map((d) => ({ label: weekdayName(d.date, true).slice(0, 1), value: d.kcal, color: d.kcal !== null && d.kcal > d.target * 1.1 ? 'var(--nutrition)' : 'var(--accent)' }))} format={(v) => (v / 1000).toFixed(1) + 'k'} />
            <div class="grid3" style={{ marginTop: 10, textAlign: 'center' }}>
              <div><div class="num" style={{ fontWeight: 700 }}>{wk.avgKcal !== null ? fmtInt(wk.avgKcal) : '—'}</div><div class="xs muted">avg kcal</div></div>
              <div><div class="num" style={{ fontWeight: 700 }}>{wk.avgProtein !== null ? `${wk.avgProtein} g` : '—'}</div><div class="xs muted">avg protein</div></div>
              <div><div class="num" style={{ fontWeight: 700 }}>{wk.proteinDaysHit}/{wk.loggedDays}</div><div class="xs muted">protein days</div></div>
            </div>
          </Card>
        </Section>
      </div>
      {adding && <MealSheet date={date} slot={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
