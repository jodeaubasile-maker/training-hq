import { db } from '../../data/db';
import { profile } from '../../data/queries';
import { useLive } from '../../data/repos';
import { RUN_TYPES } from '../../data/types';
import { daysBetween, formatDay, keyToDate, monthName } from '../../domain/dates';
import { formatDuration, formatPace, RACE_DATE, TARGET_PACE_SEC } from '../../domain/pace';
import { avgPaceByType, bestPrediction, longestRun, monthlyKm, runPRs, weeklyKm } from '../../domain/running';
import { BarChart } from '../../ui/charts/BarChart';
import { LineChart } from '../../ui/charts/LineChart';
import { IconChevron, IconPlus } from '../../ui/icons';
import { Card, EmptyState, Section, Stat } from '../../ui/kit';
import { useToday } from '../../ui/useToday';

const typeLabel = (t: string) => RUN_TYPES.find((x) => x.value === t)?.label ?? t;

export function PredictionCard() {
  const t = useToday();
  const d = useLive(async () => ({ runs: await db.runs.toArray(), prof: await profile() }), []);
  if (!d?.prof) return null;
  const p = bestPrediction(d.runs, d.prof, t);
  return (
    <Card class="hero" testId="race-card">
      <div class="small muted">{d.prof.goals.raceName} · 14 Feb 2027</div>
      <div class="row" style={{ alignItems: 'baseline', gap: 6 }}>
        <span class="num" style={{ fontSize: 44, fontWeight: 780, lineHeight: 1.1 }} data-testid="race-days">{daysBetween(t, RACE_DATE)}</span>
        <span class="muted" style={{ fontWeight: 600 }}>days to go</span>
      </div>
      <div class="kv">
        <div><div class="xs muted">Goal</div><div class="num" style={{ fontSize: 22, fontWeight: 720 }}>{formatDuration(d.prof.goals.raceTargetSec)}</div><div class="xs faint">{formatPace(TARGET_PACE_SEC)} /km</div></div>
        <div><div class="xs muted">Predicted</div><div class="num" style={{ fontSize: 22, fontWeight: 720, color: 'var(--run)' }} data-testid="prediction">{formatDuration(p.sec)}</div>
          <div class="xs faint">estimate · {p.basis === 'baseline' ? 'from your reported 10k (approx.)' : `from run on ${formatDay(p.date!, 'dm')}`}</div></div>
      </div>
    </Card>
  );
}

export function RunPane() {
  const t = useToday();
  const runs = useLive(() => db.runs.orderBy('date').toArray(), []);
  if (!runs) return null;
  const weeks = weeklyKm(runs, 12, t);
  const months = monthlyKm(runs, 6, t);
  const paces = avgPaceByType(runs);
  const longest = longestRun(runs);
  const prs = runPRs(runs);
  const pending = runs.filter((r) => r.pendingDetails);
  const thisWeek = weeks[weeks.length - 1].km;
  const series = (['easy', 'long', 'tempo'] as const).map((k, i) => ({
    label: typeLabel(k), color: ['var(--run)', 'var(--sleep)', 'var(--nutrition)'][i],
    points: paces[k].map((p) => ({ x: keyToDate(p.date).getTime(), y: p.paceSec })),
  })).filter((s) => s.points.length);
  return (
    <div class="stack">
      <div class="grid2">
        <a class="btn primary" href="#/training/run/new"><IconPlus /> Log a run</a>
        <a class="btn" href="#/training/intervals">Interval session</a>
      </div>
      {pending.map((r) => (
        <Card href={`#/training/run/${r.id}`} class="tight"><div class="row"><span class="badge accent">Imported</span><span style={{ flex: 1 }}>Run · {r.distanceKm.toFixed(1)} km · {formatDuration(r.durationSec)} — Add details</span><IconChevron /></div></Card>
      ))}
      <PredictionCard />
      <div class="grid2">
        <Card><Stat value={thisWeek ? thisWeek.toFixed(1) : '0.0'} unit="km" label="This week" color="var(--run)" /></Card>
        <Card><Stat value={longest ? longest.distanceKm.toFixed(1) : null} unit="km" label="Longest run" caption={longest ? formatDay(longest.date, 'dm') : 'No runs yet'} /></Card>
      </div>
      <Section title="Weekly distance">
        <Card><BarChart data={weeks.map((w) => ({ label: formatDay(w.week, 'dm').split(' ')[0], value: w.km }))} color="var(--run)" format={(v) => v.toFixed(0)} /></Card>
      </Section>
      <Section title="Monthly distance">
        <Card><BarChart data={months.map((m) => ({ label: monthName(m.month), value: m.km }))} color="var(--run)" format={(v) => v.toFixed(0)} /></Card>
      </Section>
      <Section title="Average pace">
        <Card>
          {series.length ? (
            <>
              <LineChart series={series} invertY yFormat={formatPace} goal={{ y: TARGET_PACE_SEC, label: 'HM goal 4:44' }} xFormat={(x) => formatDay(new Date(x).toISOString().slice(0, 10), 'dm')} />
              <div class="row xs muted" style={{ gap: 12, marginTop: 6 }}>{series.map((s) => <span class="row" style={{ gap: 4 }}><span class="dot" style={{ background: s.color }} />{s.label}</span>)}</div>
            </>
          ) : <EmptyState>Log runs to see your pace trend.</EmptyState>}
        </Card>
      </Section>
      <Section title="Personal records">
        {prs.length ? <Card class="tight"><div class="list">{prs.map((p) => <div class="item"><span style={{ flex: 1 }}>{p.label}</span><span class="num" style={{ fontWeight: 700 }}>{formatDuration(p.durationSec)}</span><span class="xs muted">{formatDay(p.date, 'dm')}</span></div>)}</div></Card>
          : <EmptyState>Records appear after runs of 1, 5, 10 km or a half marathon.</EmptyState>}
      </Section>
      <Section title="Recent runs">
        {runs.length ? (
          <Card class="tight" testId="run-list">
            <div class="list">
              {[...runs].reverse().slice(0, 15).map((r) => (
                <a class="item" href={`#/training/run/${r.id}`}>
                  <span class="dot" style={{ background: 'var(--run)' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 650 }}>{typeLabel(r.type)} · {r.distanceKm.toFixed(1)} km{r.intervals ? ` · ${r.intervals.filter((x) => x.done).length}/${r.intervals.length} reps` : ''}</div>
                    <div class="xs muted">{formatDay(r.date)} · {formatDuration(r.durationSec)} · {formatPace(r.durationSec / r.distanceKm)} /km{r.mode === 'treadmill' ? ' · treadmill' : ''}</div>
                  </div>
                  <IconChevron />
                </a>
              ))}
            </div>
          </Card>
        ) : <EmptyState>No runs yet. Log one or sync from Apple Health.</EmptyState>}
      </Section>
    </div>
  );
}

export function BikePane() {
  const t = useToday();
  const rides = useLive(() => db.rides.orderBy('date').reverse().toArray(), []);
  if (!rides) return null;
  const wk = weeklyKm(rides.map((r) => ({ ...r, distanceKm: r.durationSec / 60 } as never)), 12, t);
  return (
    <div class="stack">
      <a class="btn primary block" href="#/training/ride/new"><IconPlus /> Log a ride</a>
      {rides.filter((r) => r.pendingDetails).map((r) => (
        <Card href={`#/training/ride/${r.id}`} class="tight"><div class="row"><span class="badge accent">Imported</span><span style={{ flex: 1 }}>Ride · {formatDuration(r.durationSec)} — Add details</span><IconChevron /></div></Card>
      ))}
      <Section title="Weekly minutes">
        <Card><BarChart data={wk.map((w) => ({ label: formatDay(w.week, 'dm').split(' ')[0], value: w.km }))} color="var(--strength)" format={(v) => v.toFixed(0)} /></Card>
      </Section>
      <Section title="Rides">
        {rides.length ? (
          <Card class="tight" testId="ride-list">
            <div class="list">
              {rides.slice(0, 20).map((r) => (
                <a class="item" href={`#/training/ride/${r.id}`}>
                  <span class="dot" style={{ background: 'var(--strength)' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 650 }}>{r.indoor ? 'Indoor' : 'Outdoor'} ride · {formatDuration(r.durationSec)}</div>
                    <div class="xs muted">{formatDay(r.date)}{r.distanceKm ? ` · ${r.distanceKm.toFixed(1)} km` : ''}{r.avgHr ? ` · ${r.avgHr} bpm` : ''}{r.powerW ? ` · ${r.powerW} W` : ''}{r.intensity ? ` · ${r.intensity}` : ''}</div>
                  </div>
                  <IconChevron />
                </a>
              ))}
            </div>
          </Card>
        ) : <EmptyState>No rides yet.</EmptyState>}
      </Section>
    </div>
  );
}

