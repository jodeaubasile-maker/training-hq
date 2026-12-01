import type { ComponentChildren } from 'preact';
import { db } from '../../data/db';
import { exerciseMap, profile, weeklyTemplate } from '../../data/queries';
import { useLive } from '../../data/repos';
import { addDays, dayRange, formatDay, today, weekday, weekStart } from '../../domain/dates';
import { sessionStats } from '../../domain/gym';
import { buildInsights, type Insight } from '../../domain/insights';
import { fmt, fmtInt } from '../../domain/numbers';
import { dayTargets, dayTotals } from '../../domain/nutrition';
import { formatDuration, formatPace } from '../../domain/pace';
import { RECOVERY_LABEL } from '../../domain/recovery';
import { mergeDaily, trendSummary } from '../../domain/trend';
import { CheckInCard, computeRecovery, LEVEL_COLOR } from '../health/CheckIn';
import { PredictionCard } from '../training/RunPane';
import { IconChevron, IconSettings } from '../../ui/icons';
import { Card, Delta, EmptyState, Header, ProgressBar, Ring, Section, Stat } from '../../ui/kit';

/** Optional banner slot (backup reminder) filled by the settings module. */
export const OverviewSlots: { banner?: () => ComponentChildren } = {};

const TONE_COLOR: Record<Insight['tone'], string> = { caution: 'var(--nutrition)', positive: 'var(--accent)', neutral: 'var(--muted)' };

export function Overview() {
  const t = today();
  const d = useLive(async () => {
    const wk = weekStart(t);
    const [wt, prof, ex] = await Promise.all([weeklyTemplate(), profile(), exerciseMap()]);
    const plan = await db.plan.where('date').between(addDays(t, -7), addDays(t, 7), true, true).toArray();
    const runs = await db.runs.orderBy('date').toArray();
    const gym = await db.gymSessions.where('date').between(addDays(t, -14), t, true, true).toArray();
    const rides = await db.rides.where('date').between(wk, t, true, true).toArray();
    const body = await db.bodyMetrics.orderBy('at').toArray();
    const daily = mergeDaily(await db.dailyHealth.where('date').between(addDays(t, -30), t, true, true).toArray());
    const meals = await db.meals.where('date').between(addDays(t, -7), t, true, true).toArray();
    const rec = await computeRecovery(t);
    return { wt, prof, ex, plan, runs, gym, rides, body, daily, meals, rec };
  }, [t]);
  if (!d) return <Header title="Overview" sub={formatDay(t, 'long')} />;

  const wk = weekStart(t);
  const todayPlan = d.plan.find((p) => p.date === t);
  const title = todayPlan?.title ?? d.wt.days[weekday(t)].title;
  const weighIns = d.body.filter((b) => b.weightKg !== null).map((b) => ({ date: b.date, value: b.weightKg! }));
  const wTrend = trendSummary(weighIns, t);
  const latestW = weighIns.length ? weighIns[weighIns.length - 1] : null;
  const latestOf = (k: 'bodyFatPct' | 'muscleKg') => [...d.body].reverse().find((b) => b[k] !== null)?.[k] ?? null;
  const prevWeekOf = (k: 'bodyFatPct' | 'muscleKg' | 'weightKg') => {
    const prev = [...d.body].reverse().find((b) => b[k] !== null && b.date <= addDays(t, -7));
    const cur = [...d.body].reverse().find((b) => b[k] !== null && b.date > addDays(t, -7));
    return prev && cur ? cur[k]! - prev[k]! : null;
  };
  const todayDaily = d.daily[t];
  const tg = dayTargets(t, d.wt, todayPlan);
  const tot = dayTotals(d.meals.filter((m) => m.date === t));
  const weekRuns = d.runs.filter((r) => r.date >= wk && r.date <= t);
  const runKm = weekRuns.reduce((a, r) => a + r.distanceKm, 0);
  const gymWeek = d.gym.filter((g) => g.status === 'done' && g.date >= wk);
  const gymKg = gymWeek.reduce((a, g) => a + sessionStats(g, d.ex).volumeKg, 0);
  const bikeMin = Math.round(d.rides.reduce((a, r) => a + r.durationSec, 0) / 60);
  const doneToday = d.runs.some((r) => r.date === t && !r.pendingDetails) || d.gym.some((g) => g.date === t && g.status === 'done') || d.rides.some((r) => r.date === t);
  const insights = buildInsights({ today: t, runs: d.runs, weighIns, meals: d.meals, targets: (k) => dayTargets(k, d.wt, d.plan.find((p) => p.date === k)), plan: d.plan, gym: d.gym });
  const pending = d.runs.filter((r) => r.pendingDetails);
  const startHref = todayPlan?.templateId ? '#/training' : todayPlan?.run ? (todayPlan.run.type === 'intervals' ? '#/training/intervals' : '#/training/run/new') : '#/training';

  return (
    <>
      <Header title="Overview" sub={formatDay(t, 'long')} action={<a class="icon-btn" href="#/settings" aria-label="Settings"><IconSettings /></a>} />
      <div class="stack">
        {OverviewSlots.banner?.()}

        <Card class="hero" testId="ov-today">
          <div class="row" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <div class="xs muted" style={{ fontWeight: 650 }}>TODAY'S TRAINING</div>
              <h3 style={{ fontSize: 22, marginTop: 4 }}>{title}</h3>
              {todayPlan?.run && <div class="small muted" style={{ marginTop: 2 }}>{todayPlan.run.distanceKm ? `${todayPlan.run.distanceKm} km · ` : ''}{todayPlan.run.targetPaceSec ? `${formatPace(todayPlan.run.targetPaceSec[0])}${todayPlan.run.targetPaceSec[1] !== todayPlan.run.targetPaceSec[0] ? '–' + formatPace(todayPlan.run.targetPaceSec[1]) : ''} /km` : ''}</div>}
            </div>
            {doneToday ? <span class="badge accent">✓ Done</span> : <span class="badge">Planned</span>}
          </div>
          <div class="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {d.rec.result
              ? <a class="chip status" href="#/health"><span class="dot" style={{ background: LEVEL_COLOR[d.rec.result.level] }} />{RECOVERY_LABEL[d.rec.result.level]}</a>
              : <a class="chip status" href="#/health">Recovery: check in</a>}
            {!doneToday && todayPlan?.dayType !== 'rest' && <a class="btn sm primary" style={{ marginLeft: 'auto' }} href={startHref}>Start</a>}
          </div>
        </Card>

        {!d.rec.checkin && <CheckInCard compact />}

        <div class="grid2">
          <Card testId="ov-weight" href="#/health" class="tight">
            <Stat size="sm" value={wTrend.current !== null ? fmt(wTrend.current) : latestW ? fmt(latestW.value) : null} unit="kg" label="Weight"
              caption={wTrend.current !== null ? '7-day trend' : latestW ? `${weighIns.length} weigh-in${weighIns.length === 1 ? '' : 's'} · trend after 3` : 'No weigh-ins yet'}
              delta={wTrend.deltaWeek !== null ? <Delta value={wTrend.deltaWeek} goodWhen="down" /> : undefined} />
          </Card>
          <Card testId="ov-steps" href="#/health" class="tight">
            <Stat size="sm" value={todayDaily?.steps != null ? fmtInt(todayDaily.steps) : null} label="Steps today" caption={todayDaily?.steps != null ? (todayDaily.sources.steps === 'apple-health' ? 'Apple Health' : 'Manual') : 'Sync from Apple Health'} />
          </Card>
        </div>

        <Card testId="ov-nutrition" href="#/nutrition" title="Nutrition" action={<IconChevron />}>
          <div class="row" style={{ gap: 16 }}>
            <Ring value={tot.kcal} max={tg.kcal} size={96} stroke={10}>
              <div class="num" style={{ fontWeight: 760, fontSize: 18, lineHeight: 1 }}>{fmtInt(Math.abs(tg.kcal - tot.kcal))}</div>
              <div class="xs muted">{tg.kcal - tot.kcal >= 0 ? 'left' : 'over'}</div>
            </Ring>
            <div class="stack" style={{ flex: 1, gap: 8 }}>
              <div class="small"><span class="num" style={{ fontWeight: 700 }}>{fmtInt(tot.kcal)}</span><span class="muted"> / {fmtInt(tg.kcal)} kcal</span></div>
              <div><div class="row xs muted"><span>Protein</span><span class="spacer" /><span class="num">{Math.round(tot.protein)} / 170 g</span></div><ProgressBar value={tot.protein} max={170} /></div>
              <div class="row xs muted num" style={{ gap: 10 }}><span>C {Math.round(tot.carbs)}/{tg.carbs} g</span><span>F {Math.round(tot.fat)}/75–85 g</span></div>
            </div>
          </div>
        </Card>

        <Card testId="ov-activity" title="This week">
          <div class="grid3" style={{ rowGap: 14 }}>
            <Stat size="sm" value={runKm.toFixed(1)} unit="km" label="Running" color="var(--run)" />
            <Stat size="sm" value={fmtInt(gymKg)} unit="kg" label="Gym volume" color="var(--strength)" />
            <Stat size="sm" value={bikeMin} unit="min" label="Bike" />
            <Stat size="sm" value={todayDaily?.activeKcal != null ? fmtInt(todayDaily.activeKcal) : null} unit="kcal" label="Active today" />
            <Stat size="sm" value={`${weekRuns.length + gymWeek.length + d.rides.length}`} label="Sessions" />
            <Stat size="sm" value={todayDaily?.sleepH != null ? fmt(todayDaily.sleepH) : null} unit="h" label="Sleep" color="var(--sleep)" />
          </div>
        </Card>

        <Card title="Body composition" href="#/health" action={<IconChevron />}>
          <div class="grid3">
            <Stat size="sm" value={latestW ? fmt(latestW.value) : null} unit="kg" label="Weight" delta={<Delta value={prevWeekOf('weightKg')} goodWhen="down" />} />
            <Stat size="sm" value={fmt(latestOf('bodyFatPct'))} unit="%" label="Body fat" delta={<Delta value={prevWeekOf('bodyFatPct')} goodWhen="down" />} />
            <Stat size="sm" value={fmt(latestOf('muscleKg'))} unit="kg" label="Muscle" delta={<Delta value={prevWeekOf('muscleKg')} goodWhen="up" />} />
          </div>
          <div class="xs faint" style={{ marginTop: 8 }}>Latest readings · change vs a week earlier</div>
        </Card>

        {pending.length > 0 && pending.map((r) => (
          <Card href={`#/training/run/${r.id}`} class="tight"><div class="row"><span class="badge accent">Imported</span><span style={{ flex: 1 }}>Run · {r.distanceKm.toFixed(1)} km · {formatDuration(r.durationSec)} — Add details</span><IconChevron /></div></Card>
        ))}

        <Section title="Insights">
          <Card testId="ov-insights">
            {insights.length ? (
              <div class="list">{insights.map((i) => <div class="item"><span class="dot" style={{ background: TONE_COLOR[i.tone] }} /><div style={{ flex: 1 }}><div>{i.text}</div><div class="xs faint">{i.basis}</div></div></div>)}</div>
            ) : <EmptyState>Insights appear as you log data — they're only shown when your records support them.</EmptyState>}
          </Card>
        </Section>

        <Section title="Next 7 days" action={<a class="small accent" href="#/training?tab=plan">Plan</a>}>
          <Card class="tight" testId="ov-week">
            <div class="list">
              {dayRange(t, addDays(t, 6)).map((k) => {
                const p = d.plan.find((x) => x.date === k);
                return (
                  <div class="item">
                    <div style={{ width: 52 }} class="small"><b>{k === t ? 'Today' : formatDay(k).split(' ')[0]}</b><div class="xs faint">{formatDay(k, 'dm')}</div></div>
                    <div style={{ flex: 1 }}>{p?.title ?? d.wt.days[weekday(k)].title}</div>
                  </div>
                );
              })}
            </div>
          </Card>
        </Section>

        <PredictionCard />
      </div>
    </>
  );
}
