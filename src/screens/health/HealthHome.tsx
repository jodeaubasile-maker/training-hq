import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { profile } from '../../data/queries';
import { useLive } from '../../data/repos';
import type { BodyMetric } from '../../data/types';
import { formatDay, keyToDate, monthName } from '../../domain/dates';
import { fmt, fmtInt } from '../../domain/numbers';
import { bmi, bucket, mergeDaily, trendSummary, type DailyField, type Point, type Range } from '../../domain/trend';
import { LineChart } from '../../ui/charts/LineChart';
import { Sparkline } from '../../ui/charts/Sparkline';
import { IconChevron, IconPlus, IconSync } from '../../ui/icons';
import { Card, Delta, EmptyState, Header, Section, Segmented, Stat } from '../../ui/kit';
import { CheckInCard } from './CheckIn';
import { BodyMetricSheet, DailySheet } from './forms';
import { useToday } from '../../ui/useToday';

const pointsOf = (rows: BodyMetric[], k: 'weightKg' | 'bodyFatPct' | 'muscleKg' | 'musclePct' | 'waterPct'): Point[] =>
  rows.filter((r) => r[k] !== null && r[k] !== undefined).map((r) => ({ date: r.date, value: r[k]! }));

const xLabel = (range: Range) => (key: string) => (range === 'D' || range === 'W' ? formatDay(key, 'dm') : range === 'M' ? monthName(key) : key);
const keyX = (key: string) => keyToDate(key.length === 4 ? `${key}-01-01` : key.length === 7 ? `${key}-01` : key).getTime();

function BodyCard({ id, label, unit, pts, goodWhen, color, todayKey }: { id: string; label: string; unit: string; pts: Point[]; goodWhen: 'down' | 'up'; color: string; todayKey: string }) {
  const s = trendSummary(pts, todayKey);
  const latest = pts.length ? [...pts].sort((a, b) => a.date.localeCompare(b.date)).pop()! : null;
  const value = s.current !== null ? fmt(s.current) : latest ? fmt(latest.value) : null;
  const caption = s.current !== null ? `7-day trend · latest ${fmt(latest!.value)} ${unit}` : latest ? (pts.length < 3 ? `Trend after 3 ${id === 'weight' ? 'weigh-ins' : 'readings'}` : `Latest · ${formatDay(latest.date, 'dm')}`) : 'Add a measurement or sync';
  return (
    <Card testId={`card-${id}`} class="tight">
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}><Stat size="sm" value={value} unit={unit} label={label} caption={caption} delta={s.deltaWeek !== null ? <Delta value={s.deltaWeek} goodWhen={goodWhen} /> : undefined} /></div>
        <Sparkline values={pts.slice(-20).map((p) => p.value)} color={color} width={64} />
      </div>
    </Card>
  );
}

const DAILY: { k: DailyField; label: string; unit: string; f: (v: number) => string }[] = [
  { k: 'steps', label: 'Steps', unit: '', f: fmtInt },
  { k: 'sleepH', label: 'Sleep', unit: 'h', f: (v) => fmt(v) },
  { k: 'restingHr', label: 'Resting HR', unit: 'bpm', f: fmtInt },
  { k: 'hrvMs', label: 'HRV', unit: 'ms', f: fmtInt },
  { k: 'activeKcal', label: 'Active energy', unit: 'kcal', f: fmtInt },
  { k: 'restingKcal', label: 'Resting energy', unit: 'kcal', f: fmtInt },
];

export function HealthHome() {
  const t = useToday();
  const [range, setRange] = useState<Range>('W');
  const [addBody, setAddBody] = useState(false);
  const [addDaily, setAddDaily] = useState(false);
  const [editing, setEditing] = useState<BodyMetric | null>(null);
  const data = useLive(async () => ({
    body: await db.bodyMetrics.orderBy('at').toArray(),
    daily: mergeDaily(await db.dailyHealth.toArray()),
    prof: await profile(),
  }), []);
  if (!data) return null;
  const { body, daily, prof } = data;
  const weight = pointsOf(body, 'weightKg'), fat = pointsOf(body, 'bodyFatPct'), muscle = pointsOf(body, 'muscleKg');
  const musclePct = pointsOf(body, 'musclePct'), water = pointsOf(body, 'waterPct');
  const latestWeight = weight.length ? weight[weight.length - 1].value : null;
  const dayKeys = Object.keys(daily).sort();
  const latestDaily = (k: DailyField) => { for (let i = dayKeys.length - 1; i >= 0; i--) { const v = daily[dayKeys[i]][k]; if (v !== null) return { v, date: dayKeys[i], src: daily[dayKeys[i]].sources[k] }; } return null; };
  const chart = (pts: Point[], color: string, label: string, digits = 1) => {
    const b = bucket(pts, range, t);
    return b.length ? <LineChart series={[{ points: b.map((p) => ({ x: keyX(p.key), y: p.value })), color, label }]} yFormat={(v) => v.toFixed(digits)} xFormat={(x) => xLabel(range)(new Date(x).toISOString().slice(0, range === 'Y' ? 4 : range === 'M' ? 7 : 10))} />
      : <EmptyState>No {label.toLowerCase()} data in this range.</EmptyState>;
  };
  return (
    <>
      <Header title="Health" action={<div class="row" style={{ gap: 6 }}><a class="btn sm primary" href="#/health/screenshots" aria-label="Import screenshots">Screenshots</a><a class="btn sm" href="#/health/sync"><IconSync /> Sync</a></div>} />
      <div class="stack">
        <CheckInCard />
        <Section title="Body composition" action={<button class="btn sm" onClick={() => setAddBody(true)}><IconPlus /> Add measurement</button>}>
          <div class="grid2">
            <BodyCard id="weight" label="Weight" unit="kg" pts={weight} goodWhen="down" color="var(--accent)" todayKey={t} />
            <BodyCard id="bodyFat" label="Body fat" unit="%" pts={fat} goodWhen="down" color="var(--nutrition)" todayKey={t} />
            <BodyCard id="muscle" label="Muscle mass" unit="kg" pts={muscle} goodWhen="up" color="var(--strength)" todayKey={t} />
            <BodyCard id="musclePct" label="Muscle (scale %)" unit="%" pts={musclePct} goodWhen="up" color="var(--strength)" todayKey={t} />
            <BodyCard id="water" label="Water" unit="%" pts={water} goodWhen="up" color="var(--sleep)" todayKey={t} />
            <Card testId="card-bmi" class="tight"><Stat size="sm" value={latestWeight && prof ? fmt(bmi(latestWeight, prof.heightCm)) : null} label="BMI" caption="Calculated from weight and height" /></Card>
          </div>
          <Segmented label="Range" value={range} onChange={setRange} options={[{ value: 'D', label: 'Day' }, { value: 'W', label: 'Week' }, { value: 'M', label: 'Month' }, { value: 'Y', label: 'Year' }]} />
          <Card title="Weight (kg)">{chart(weight, 'var(--accent)', 'Weight')}</Card>
          <Card title="Body fat (%)">{chart(fat, 'var(--nutrition)', 'Body fat')}</Card>
          <Card title="Muscle mass (kg)">{chart(muscle, 'var(--strength)', 'Muscle mass')}</Card>
          {musclePct.length > 0 && <Card title="Muscle (% from your scale)">{chart(musclePct, 'var(--strength)', 'Muscle %')}</Card>}
          <Card title="Weight vs body fat">
            {weight.length && fat.length ? (
              <>
                <LineChart rightFormat={(v) => `${v.toFixed(1)}%`} yFormat={(v) => v.toFixed(1)} series={[
                  { points: bucket(weight, range, t).map((p) => ({ x: keyX(p.key), y: p.value })), color: 'var(--accent)', label: 'Weight' },
                  { points: bucket(fat, range, t).map((p) => ({ x: keyX(p.key), y: p.value })), color: 'var(--nutrition)', label: 'Body fat', axis: 'right' },
                ]} />
                <div class="row xs muted" style={{ gap: 12, marginTop: 6 }}><span class="row" style={{ gap: 4 }}><span class="dot" style={{ background: 'var(--accent)' }} />Weight (left)</span><span class="row" style={{ gap: 4 }}><span class="dot" style={{ background: 'var(--nutrition)' }} />Body fat (right)</span></div>
              </>
            ) : <EmptyState>Needs both weight and body-fat readings.</EmptyState>}
          </Card>
        </Section>

        <Section title="Daily metrics" action={<button class="btn sm" onClick={() => setAddDaily(true)}><IconPlus /> Add daily metrics</button>}>
          <div class="grid2">
            {DAILY.map(({ k, label, unit, f }) => {
              const l = latestDaily(k);
              return (
                <Card testId={`card-${k}`} class="tight">
                  <Stat size="sm" value={l ? f(l.v) : null} unit={unit} label={label}
                    caption={l ? <span>{l.date === t ? 'Today' : formatDay(l.date, 'dm')} · <span class="badge">{l.src === 'apple-health' ? 'Apple Health' : 'Manual'}</span></span> : 'Sync from Apple Health or add manually'} />
                </Card>
              );
            })}
          </div>
        </Section>

        <Section title="Measurements">
          {body.length ? (
            <Card class="tight"><div class="list">
              {[...body].reverse().slice(0, 20).map((m) => (
                <button type="button" class="item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--border)', textAlign: 'left', width: '100%' }} onClick={() => setEditing(m)}>
                  <div style={{ flex: 1 }}>
                    <div class="num" style={{ fontWeight: 650 }}>{[m.weightKg !== null ? `${fmt(m.weightKg)} kg` : null, m.bodyFatPct !== null ? `${fmt(m.bodyFatPct)} %` : null, m.muscleKg !== null ? `${fmt(m.muscleKg)} kg muscle` : null, m.musclePct != null ? `${fmt(m.musclePct, 0)} % muscle` : null, m.waterPct != null ? `${fmt(m.waterPct)} % water` : null].filter(Boolean).join(' · ') || 'Other metrics'}</div>
                    <div class="xs muted">{formatDay(m.date)} · {m.source === 'apple-health' ? 'Apple Health' : m.source === 'seed' ? 'Starting baseline' : 'Manual'}</div>
                  </div>
                  <IconChevron />
                </button>
              ))}
            </div></Card>
          ) : <EmptyState>No measurements yet.</EmptyState>}
        </Section>
      </div>
      {addBody && <BodyMetricSheet open onClose={() => setAddBody(false)} />}
      {editing && <BodyMetricSheet open initial={editing} onClose={() => setEditing(null)} />}
      {addDaily && <DailySheet open onClose={() => setAddDaily(false)} />}
    </>
  );
}
