import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { repo, useLive } from '../../data/repos';
import type { CheckIn } from '../../data/types';
import { addDays, type DayKey } from '../../domain/dates';
import { RECOVERY_LABEL, recoverySuggestion, type RecoveryLevel } from '../../domain/recovery';
import { Card } from '../../ui/kit';
import { useToday } from '../../ui/useToday';

const checkins = repo(db.checkins);
const FIELDS: { k: 'sleepQuality' | 'fatigue' | 'soreness' | 'motivation' | 'hunger'; label: string; low: string; high: string }[] = [
  { k: 'sleepQuality', label: 'Sleep quality', low: 'poor', high: 'great' },
  { k: 'fatigue', label: 'Fatigue', low: 'fresh', high: 'exhausted' },
  { k: 'soreness', label: 'Soreness', low: 'none', high: 'very sore' },
  { k: 'motivation', label: 'Motivation', low: 'low', high: 'high' },
  { k: 'hunger', label: 'Hunger', low: 'low', high: 'very hungry' },
];
export const LEVEL_COLOR: Record<RecoveryLevel, string> = { 'as-planned': 'var(--accent)', reduce: 'var(--nutrition)', 'active-recovery': 'var(--sleep)', rest: 'var(--strength)' };

export async function computeRecovery(t: DayKey) {
  const checkin = (await db.checkins.where('date').equals(t).first()) ?? null;
  const daily = await db.dailyHealth.where('date').between(addDays(t, -30), t, true, true).toArray();
  const hardRuns = (await db.runs.where('date').between(addDays(t, -3), t, true, false).toArray()).filter((r) => ['intervals', 'tempo', 'long', 'race'].includes(r.type)).map((r) => r.date);
  const hardGym = (await db.gymSessions.where('date').between(addDays(t, -3), t, true, false).toArray()).filter((g) => g.status === 'done' && g.templateId === 'tpl-lower').map((g) => g.date);
  const plannedToday = (await db.plan.where('date').equals(t).first()) ?? undefined;
  // Manual daily values win over imported ones for the same day.
  const merged = Object.values(daily.reduce<Record<string, typeof daily[number]>>((acc, d) => {
    const cur = acc[d.date];
    if (!cur) acc[d.date] = { ...d };
    else for (const k of ['restingHr', 'hrvMs', 'sleepH'] as const) if (d[k] !== null && (cur[k] === null || d.source === 'manual')) cur[k] = d[k];
    return acc;
  }, {}));
  return { checkin, result: recoverySuggestion({ checkin, daily: merged, recentHard: [...hardRuns, ...hardGym], today: t, plannedToday }) };
}

export function CheckInCard({ compact = false }: { compact?: boolean }) {
  const t = useToday();
  const data = useLive(() => computeRecovery(t), [t]);
  const [draft, setDraft] = useState<Partial<CheckIn> | null>(null);
  const [open, setOpen] = useState(!compact);
  if (!data) return null;
  if (!open && !data.checkin) {
    return (
      <button type="button" class="card tight row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(true)}>
        <span class="dot" style={{ background: 'var(--accent)' }} />
        <span style={{ flex: 1 }}><b>Morning check-in</b><div class="xs muted">10 seconds · sleep, fatigue, soreness, motivation, hunger</div></span>
        <span class="btn sm primary">Check in</span>
      </button>
    );
  }
  const editing = draft !== null || !data.checkin;
  const d = draft ?? data.checkin ?? {};
  return (
    <Card testId="checkin" title={editing ? 'Morning check-in' : 'Recovery'} action={!editing ? <button class="btn sm ghost" onClick={() => setDraft({ ...data.checkin })}>Edit</button> : undefined}>
      {editing ? (
        <div class="stack" style={{ gap: 10 }}>
          {FIELDS.map((f) => (
            <div>
              <div class="row xs" style={{ marginBottom: 4 }}><span style={{ fontWeight: 650, color: 'var(--text)' }}>{f.label}</span><span class="spacer" /><span class="faint">1 {f.low} · 5 {f.high}</span></div>
              <div class="grid2" style={{ gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button type="button" class={`chip ${d[f.k] === n ? 'on' : ''}`} style={{ justifyContent: 'center' }} aria-label={`${f.label} ${n}`} aria-pressed={d[f.k] === n}
                    onClick={() => setDraft({ ...d, [f.k]: d[f.k] === n ? null : n })}>{n}</button>
                ))}
              </div>
            </div>
          ))}
          <div class="row">
            {data.checkin && <button class="btn" onClick={() => setDraft(null)}>Cancel</button>}
            <button class="btn primary" style={{ flex: 1 }} onClick={async () => {
              await checkins.put({ sleepQuality: null, fatigue: null, soreness: null, motivation: null, hunger: null, notes: '', ...d, id: data.checkin?.id ?? `checkin-${t}`, date: t });
              setDraft(null);
            }}>Save check-in</button>
          </div>
          <div class="xs faint">Takes 10 seconds. Leave anything blank you don't want to rate.</div>
        </div>
      ) : data.result ? (
        <div>
          <div class="row" style={{ gap: 10 }}>
            <span class="dot" style={{ width: 12, height: 12, background: LEVEL_COLOR[data.result.level] }} />
            <span style={{ fontSize: 20, fontWeight: 720 }}>{RECOVERY_LABEL[data.result.level]}</span>
          </div>
          <div class="small muted" style={{ marginTop: 6 }}>{data.result.reasons.length ? data.result.reasons.join(' · ') : 'No warning signs in today’s check-in or recent data.'}</div>
          <div class="xs faint" style={{ marginTop: 8 }}>Simple rules, not a diagnosis. Listen to your body.</div>
        </div>
      ) : null}
    </Card>
  );
}
