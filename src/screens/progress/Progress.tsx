import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { exerciseMap, profile, weeklyTemplate } from '../../data/queries';
import { useLive } from '../../data/repos';
import { formatDay, keyToDate, today } from '../../domain/dates';
import { e1rm, personalRecords, sessionStats } from '../../domain/gym';
import { compare, milestones, type ProgressData } from '../../domain/milestones';
import { fmtInt } from '../../domain/numbers';
import { dayTargets } from '../../domain/nutrition';
import { formatDuration, formatPace, TARGET_PACE_SEC } from '../../domain/pace';
import { avgPaceByType, runPRs, weeklyKm } from '../../domain/running';
import { bucket, mergeDaily, type Point, type Range } from '../../domain/trend';
import { BarChart } from '../../ui/charts/BarChart';
import { LineChart } from '../../ui/charts/LineChart';
import { Card, Delta, EmptyState, Header, Section, Segmented } from '../../ui/kit';
import { useToday } from '../../ui/useToday';

const X = (k: string) => keyToDate(k.length === 7 ? k + '-01' : k).getTime();
const xFmt = (x: number) => formatDay(new Date(x).toISOString().slice(0, 10), 'dm');

function Trend({ title, pts, color, range, digits = 1, goal, unit = '' }: { title: string; pts: Point[]; color: string; range: Range; digits?: number; goal?: { y: number; label: string }; unit?: string }) {
  const b = bucket(pts, range, today());
  return (
    <Card title={<h3 style={{ fontSize: 15 }}>{title}</h3>}>
      {b.length ? <LineChart series={[{ points: b.map((p) => ({ x: X(p.key), y: p.value })), color, label: title }]} goal={goal} yFormat={(v) => v.toFixed(digits) + unit} xFormat={xFmt} />
        : <EmptyState>No data in this range yet.</EmptyState>}
    </Card>
  );
}

export function Progress() {
  const t = useToday();
  const [period, setPeriod] = useState<'week' | 'month' | 'baseline'>('week');
  const [range, setRange] = useState<Range>('W');
  const [exId, setExId] = useState('bench-press');
  const d = useLive(async () => {
    const [prof, ex, wt] = await Promise.all([profile(), exerciseMap(), weeklyTemplate()]);
    const body = await db.bodyMetrics.toArray();
    const runs = await db.runs.orderBy('date').toArray();
    const gym = (await db.gymSessions.where('status').equals('done').toArray()).sort((a, b) => a.date.localeCompare(b.date));
    const daily = Object.values(mergeDaily(await db.dailyHealth.toArray()));
    const meals = await db.meals.toArray();
    const plan = await db.plan.toArray();
    const byDay = new Map<string, { kcal: number; protein: number }>();
    for (const m of meals) { const x = byDay.get(m.date) ?? { kcal: 0, protein: 0 }; x.kcal += m.kcal; x.protein += m.protein; byDay.set(m.date, x); }
    const pts = (k: 'weightKg' | 'bodyFatPct' | 'muscleKg') => body.filter((b) => b[k] !== null).map((b) => ({ date: b.date, value: b[k]! }));
    const dpts = (k: 'steps' | 'sleepH') => daily.filter((x) => x[k] !== null).map((x) => ({ date: x.date, value: x[k]! }));
    const exercisesUsed = [...new Set(gym.flatMap((g) => g.exercises.map((e) => e.exerciseId)))].filter((id) => ex.get(id)?.unit === 'kg');
    const gymPRs = exercisesUsed.flatMap((id) => {
      const first = gym.find((g) => g.exercises.some((e) => e.exerciseId === id))!.date;
      return personalRecords(gym, id).filter((p) => p.date > first).map((p) => ({ ...p, name: ex.get(id)!.name }));
    });
    const data: ProgressData = {
      profile: prof!, weight: pts('weightKg'), bodyFat: pts('bodyFatPct'), muscle: pts('muscleKg'), runs,
      gymVolume: gym.map((g) => ({ date: g.date, value: sessionStats(g, ex).volumeKg })),
      steps: dpts('steps'), sleep: dpts('sleepH'),
      kcal: [...byDay].map(([date, v]) => ({ date, value: v.kcal })), protein: [...byDay].map(([date, v]) => ({ date, value: v.protein })),
      gymPRs,
    };
    const kcalTargets = [...byDay.keys()].sort().slice(-14).map((date) => ({ date, target: dayTargets(date, wt, plan.find((p) => p.date === date)).kcal, kcal: byDay.get(date)!.kcal }));
    return { data, gym, ex, exercisesUsed, kcalTargets };
  }, []);
  if (!d) return <Header title="Progress" />;
  const { data, gym, ex, exercisesUsed, kcalTargets } = d;
  const rows = compare(period, t, data);
  const ms = milestones(data);
  const paces = avgPaceByType(data.runs);
  const strength = gym.flatMap((g) => g.exercises.filter((e) => e.exerciseId === exId).map((e) => {
    const best = Math.max(0, ...e.sets.filter((s) => s.done && s.weight && s.reps).map((s) => e1rm(s.weight!, s.reps!)));
    return best ? { date: g.date, value: best } : null;
  })).filter((x): x is Point => !!x);
  const weeks = weeklyKm(data.runs, 12, t);
  const runPr = runPRs(data.runs);
  const fmtVal = (v: number | null, unit: string, digits: number) => v === null ? '—' : unit === 's/km' ? `${formatPace(v)} /km` : `${digits ? v.toFixed(digits) : fmtInt(v)}${unit && unit !== 's/km' ? ' ' + unit : ''}`;

  return (
    <>
      <Header title="Progress" />
      <div class="stack">
        <Segmented label="Compare" value={period} onChange={setPeriod} options={[{ value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'baseline', label: 'vs Start' }]} />
        <Card class="tight">
          <div class="row xs muted" style={{ padding: '0 0 6px', borderBottom: '1px solid var(--border)' }}>
            <span style={{ flex: 1.4 }}></span><span style={{ flex: 1, textAlign: 'right' }}>{period === 'baseline' ? 'Start' : period === 'week' ? 'Last week' : 'Last month'}</span><span style={{ flex: 1, textAlign: 'right' }}>Now</span><span style={{ width: 70, textAlign: 'right' }}>Change</span>
          </div>
          <div class="list">
            {rows.map((r) => (
              <div class="item" data-testid={`cmp-${r.metric}`}>
                <span style={{ flex: 1.4 }} class="small">{r.metric}</span>
                <span style={{ flex: 1, textAlign: 'right' }} class="num small muted">{fmtVal(r.previous, r.unit, r.digits)}</span>
                <span style={{ flex: 1, textAlign: 'right' }} class="num small" >{fmtVal(r.current, r.unit, r.digits)}</span>
                <span style={{ width: 70, textAlign: 'right' }}>{r.unit === 's/km' && r.delta !== null ? <Delta value={r.delta} unit=" s" goodWhen="down" digits={0} /> : <Delta value={r.delta} goodWhen={r.goodWhen} digits={r.digits} />}</span>
              </div>
            ))}
          </div>
          {period === 'baseline' && <div class="xs faint" style={{ marginTop: 6 }}>Starting values are approximate, user-reported (30 Nov 2026).</div>}
        </Card>

        <Section title="Charts" action={<div style={{ width: 180 }}><Segmented label="Range" value={range} onChange={setRange} options={[{ value: 'D', label: 'D' }, { value: 'W', label: 'W' }, { value: 'M', label: 'M' }, { value: 'Y', label: 'Y' }]} /></div>}>
          <Trend title="Weight (kg)" pts={data.weight} color="var(--accent)" range={range} goal={{ y: 82.5, label: 'Goal 82–83' }} />
          <Trend title="Body fat (%)" pts={data.bodyFat} color="var(--nutrition)" range={range} goal={{ y: 18, label: 'Goal 18%' }} />
          <Trend title="Muscle mass (kg)" pts={data.muscle} color="var(--strength)" range={range} />
          <Card title={<h3 style={{ fontSize: 15 }}>Weekly running volume</h3>}><BarChart data={weeks.map((w) => ({ label: formatDay(w.week, 'dm').split(' ')[0], value: w.km }))} color="var(--run)" format={(v) => v.toFixed(0)} /></Card>
          <Card title={<h3 style={{ fontSize: 15 }}>Running pace</h3>}>
            {paces.easy.length + paces.long.length + paces.tempo.length + paces.race.length ? (
              <LineChart invertY yFormat={formatPace} xFormat={xFmt} goal={{ y: TARGET_PACE_SEC, label: 'HM goal 4:44' }} series={[
                { points: [...paces.easy, ...paces.long].map((p) => ({ x: X(p.date), y: p.paceSec })), color: 'var(--run)', label: 'Easy & long' },
                { points: [...paces.tempo, ...paces.race].map((p) => ({ x: X(p.date), y: p.paceSec })), color: 'var(--nutrition)', label: 'Tempo & race' },
              ].filter((s) => s.points.length)} />
            ) : <EmptyState>Log runs to see pace over time.</EmptyState>}
          </Card>
          <Card title={<h3 style={{ fontSize: 15 }}>Strength</h3>}>
            <select class="input" aria-label="Exercise" value={exId} onChange={(e) => setExId((e.target as HTMLSelectElement).value)} style={{ marginBottom: 10 }}>
              {exercisesUsed.map((id) => <option value={id}>{ex.get(id)!.name}</option>)}
            </select>
            {strength.length > 1 ? <LineChart series={[{ points: strength.map((p) => ({ x: X(p.date), y: p.value })), color: 'var(--strength)', label: 'Estimated 1RM' }]} yFormat={(v) => `${Math.round(v)}`} xFormat={xFmt} />
              : <EmptyState>{strength.length === 1 ? `Estimated 1RM ${strength[0].value} kg — trend appears after your next session.` : 'No sessions for this exercise yet.'}</EmptyState>}
          </Card>
          <Trend title="Daily steps" pts={data.steps} color="var(--accent)" range={range} digits={0} />
          <Card title={<h3 style={{ fontSize: 15 }}>Calories vs target</h3>}>
            {kcalTargets.length ? <BarChart data={kcalTargets.map((k) => ({ label: formatDay(k.date, 'dm').split(' ')[0], value: k.kcal, color: k.kcal > k.target * 1.1 ? 'var(--nutrition)' : 'var(--accent)' }))} format={(v) => (v / 1000).toFixed(1) + 'k'} />
              : <EmptyState>Log meals to see calories.</EmptyState>}
          </Card>
          <Trend title="Protein (g)" pts={data.protein} color="var(--accent)" range={range} digits={0} goal={{ y: 170, label: '170 g' }} />
          <Trend title="Sleep (h)" pts={data.sleep} color="var(--sleep)" range={range} />
        </Section>

        <Section title="Personal records">
          <Card class="tight">
            {runPr.length || exercisesUsed.length ? (
              <div class="list">
                {runPr.map((p) => <div class="item"><span class="dot" style={{ background: 'var(--run)' }} /><span style={{ flex: 1 }}>{p.label}</span><span class="num" style={{ fontWeight: 700 }}>{formatDuration(p.durationSec)}</span><span class="xs muted">{formatDay(p.date, 'dm')}</span></div>)}
                {exercisesUsed.map((id) => {
                  const w = personalRecords(gym, id).find((p) => p.kind === 'weight');
                  return w ? <div class="item"><span class="dot" style={{ background: 'var(--strength)' }} /><span style={{ flex: 1 }}>{ex.get(id)!.name}</span><span class="num" style={{ fontWeight: 700 }}>{w.value} kg</span><span class="xs muted">{formatDay(w.date, 'dm')}</span></div> : null;
                })}
              </div>
            ) : <div class="small muted" style={{ padding: 6 }}>Records appear as you train.</div>}
          </Card>
        </Section>

        <Section title="Milestones">
          <Card class="tight" testId="milestones">
            {ms.length ? <div class="list">{ms.map((m) => <div class="item"><span class="badge accent">★</span><span style={{ flex: 1 }}>{m.title}</span><span class="xs muted">{formatDay(m.date, 'dm')}</span></div>)}</div>
              : <div class="small muted" style={{ padding: 6 }}>No milestones yet — first 15 km run, 83 kg, a new bench PR… they'll appear here.</div>}
          </Card>
        </Section>
      </div>
    </>
  );
}
