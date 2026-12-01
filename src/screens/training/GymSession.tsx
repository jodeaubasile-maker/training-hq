import { useEffect, useMemo, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { doneSessions, exerciseMap, sessions } from '../../data/queries';
import { useLive } from '../../data/repos';
import type { Exercise, GymExercise, GymSession, GymSet, TemplateExercise } from '../../data/types';
import { formatDay } from '../../domain/dates';
import { lastPerformance, personalRecords, progressionSuggestion, restRemaining } from '../../domain/gym';
import { navigate } from '../../router';
import { Stepper } from '../../ui/fields';
import { IconBack, IconCheck, IconMore, IconPlus, IconTimer } from '../../ui/icons';
import { Card, Sheet } from '../../ui/kit';
import { clearRest, readRest, setRest } from './gymActions';
import { ExercisePicker } from './ExercisePicker';

const fmtW = (w: number | null) => (w === null ? 'BW' : String(w));

export function lastLine(ex: Exercise, last: { date: string; sets: GymSet[] } | null): string | null {
  if (!last) return null;
  const s = last.sets;
  if (ex.unit === 'seconds') return `Last: ${s.map((x) => `${x.reps ?? '—'} s`).join(' · ')} (${formatDay(last.date, 'dm')})`;
  const weights = new Set(s.map((x) => x.weight));
  if (weights.size === 1) return `Last: ${fmtW(s[0].weight)} × ${s.map((x) => x.reps ?? '—').join(' · ')} (${formatDay(last.date, 'dm')})`;
  return `Last: ${s.map((x) => `${fmtW(x.weight)}×${x.reps ?? '—'}`).join(' · ')} (${formatDay(last.date, 'dm')})`;
}

export function RestBar() {
  const [rest, setR] = useState(readRest());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const on = () => setR(readRest());
    addEventListener('thq-rest', on);
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => { removeEventListener('thq-rest', on); clearInterval(t); };
  }, []);
  const left = rest ? restRemaining(rest.startedAt, rest.duration, now) : 0;
  useEffect(() => {
    if (rest && left === 0) {
      try { navigator.vibrate?.([200, 100, 200]); } catch { /* ignore */ }
    }
  }, [left === 0]);
  if (!rest) return null;
  const m = Math.floor(left / 60), s = String(left % 60).padStart(2, '0');
  return (
    <div data-testid="rest-timer" style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(var(--nav-h) + var(--safe-b) + 10px)', zIndex: 30, maxWidth: 536, margin: '0 auto' }}>
      <div class="card tight row" style={{ width: '100%', background: left === 0 ? 'var(--accent)' : 'var(--card-2)', color: left === 0 ? 'var(--accent-ink)' : undefined, borderColor: 'var(--border-strong)' }}>
        <IconTimer />
        <div style={{ flex: 1 }}>
          <div class="xs" style={{ opacity: 0.75, fontWeight: 650 }}>{left === 0 ? 'Rest done — next set' : 'Rest'}</div>
          <div class="num" data-testid="rest-remaining" style={{ fontSize: 24, fontWeight: 750 }}>{m}:{s}</div>
        </div>
        <button class="btn sm" style={{ whiteSpace: 'nowrap' }} onClick={() => setRest(Math.max(0, left) + 30)}>+30 s</button>
        <button class="btn sm" onClick={clearRest}>{left === 0 ? 'Close' : 'Skip'}</button>
      </div>
    </div>
  );
}

function SetRow({ ex, idx, set, target, onChange, onToggle }: {
  ex: Exercise; idx: number; set: GymSet; target: TemplateExercise | undefined;
  onChange: (patch: Partial<GymSet>) => void; onToggle: () => void;
}) {
  const [warn, setWarn] = useState(false);
  const label = `${ex.name} set ${idx + 1}`;
  const repLabel = ex.unit === 'seconds' ? 'seconds' : 'reps';
  return (
    <div style={{ padding: '8px 0', borderTop: idx ? '1px solid var(--border)' : undefined }}>
      <div class="row" style={{ gap: 8 }}>
        <span class="num muted" style={{ width: 18, textAlign: 'center', fontWeight: 700 }}>{idx + 1}</span>
        {ex.unit !== 'seconds' && (
          <div style={{ flex: 1.15, minWidth: 0 }}>
            <Stepper value={set.weight} onChange={(v) => onChange({ weight: v })} step={ex.incrementKg || 1} ariaLabel={`${label} weight`} />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0, outline: warn ? '2px solid var(--danger)' : undefined, borderRadius: 12 }}>
          <Stepper value={set.reps} onChange={(v) => { setWarn(false); onChange({ reps: v }); }} step={ex.unit === 'seconds' ? 5 : 1} integer ariaLabel={`${label} ${repLabel}`} />
        </div>
        <button type="button" aria-label={`${label} done`} aria-pressed={set.done}
          class="icon-btn" style={{ width: 52, height: 50, background: set.done ? 'var(--accent)' : 'var(--card-2)', color: set.done ? 'var(--accent-ink)' : 'var(--muted)', borderColor: set.done ? 'transparent' : 'var(--border-strong)' }}
          onClick={() => { if (!set.done && set.reps === null) { setWarn(true); return; } onToggle(); }}>
          <IconCheck />
        </button>
      </div>
      <div class="row small muted" style={{ gap: 6, marginTop: (idx === 0 || set.done || set.note) ? 6 : 0, paddingLeft: 26, flexWrap: 'wrap' }}>
        {idx === 0 && <span class="xs faint">{ex.unit === 'seconds' ? 'sec' : ex.unit === 'bodyweight' ? '+kg · reps' : 'kg · reps'}{target ? ` · target ${target.repMin === target.repMax ? target.repMax : `${target.repMin}–${target.repMax}`}` : ''}</span>}
        {set.done && ex.unit !== 'seconds' && (
          <span class="row" style={{ gap: 4, marginLeft: 'auto' }}>
            <span class="xs faint">RIR</span>
            {[0, 1, 2, 3].map((r) => (
              <button type="button" class={`chip ${set.rir === r ? 'on' : ''}`} style={{ minHeight: 28, padding: '0 9px', fontSize: 12 }} aria-label={`${label} RIR ${r === 3 ? '3+' : r}`}
                onClick={() => onChange({ rir: set.rir === r ? null : r })}>{r === 3 ? '3+' : r}</button>
            ))}
          </span>
        )}
        {set.note && <span class="xs faint">{set.note}</span>}
      </div>
    </div>
  );
}

function ExerciseCard({ session, gx, index, ex, target, history, onUpdate, onMenu }: {
  session: GymSession; gx: GymExercise; index: number; ex: Exercise; target: TemplateExercise | undefined; history: GymSession[];
  onUpdate: (fn: (s: GymSession) => void) => void; onMenu: () => void;
}) {
  const last = lastPerformance(history, ex.id, session.date);
  const lastIdx = history.filter((h) => h.date < session.date).reverse();
  const prevLast = last ? lastPerformance(lastIdx.filter((h) => h.date < last.date), ex.id, last.date) : null;
  const sugg = target && last ? progressionSuggestion(target, ex, last.sets, prevLast?.sets ?? null) : null;
  const pr = personalRecords(history, ex.id).find((p) => p.kind === 'weight');
  const line = lastLine(ex, last);
  return (
    <Card testId={`exercise-${ex.id}`}>
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <h3>{ex.name}</h3>
          <div class="small muted" style={{ marginTop: 2 }}>{line ?? 'First time — choose a comfortable weight'}</div>
          <div class="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            {target && <span class="badge">Target {target.sets} × {target.repMin === target.repMax ? target.repMax : `${target.repMin}–${target.repMax}`}{ex.unit === 'seconds' ? ' s' : ''}</span>}
            {pr && <span class="badge" style={{ color: 'var(--strength)' }}>PR {pr.value} kg</span>}
            {target && <span class="badge">Rest {Math.round(target.restSec / 60 * 10) / 10 >= 1 ? `${Math.floor(target.restSec / 60)}:${String(target.restSec % 60).padStart(2, '0')}` : `${target.restSec} s`}</span>}
          </div>
        </div>
        <button class="icon-btn" aria-label={`${ex.name} options`} onClick={onMenu}><IconMore /></button>
      </div>
      {sugg && sugg.action === 'increase' && sugg.toKg !== null && (
        <button type="button" class="banner" style={{ width: '100%', marginTop: 10, border: 0, textAlign: 'left' }}
          onClick={() => onUpdate((s) => { s.exercises[index].sets.forEach((x) => { if (!x.done) x.weight = sugg.toKg; }); })}>
          <span style={{ flex: 1 }}>Suggestion: try {sugg.toKg} kg<br /><span class="xs" style={{ opacity: 0.8, fontWeight: 500 }}>{sugg.reason}</span></span>
          <span class="xs">Apply</span>
        </button>
      )}
      {sugg && sugg.action === 'hold' && last && <div class="xs faint" style={{ marginTop: 6 }}>{sugg.reason}</div>}
      <div style={{ marginTop: 8 }}>
        {gx.sets.map((set, i) => (
          <SetRow ex={ex} idx={i} set={set} target={target}
            onChange={(patch) => onUpdate((s) => { Object.assign(s.exercises[index].sets[i], patch); })}
            onToggle={() => {
              const willBeDone = !set.done;
              onUpdate((s) => { s.exercises[index].sets[i].done = willBeDone; });
              if (willBeDone) setRest(target?.restSec ?? 90);
            }} />
        ))}
      </div>
      <button class="btn sm ghost" style={{ marginTop: 6 }} onClick={() => onUpdate((s) => {
        const sets = s.exercises[index].sets;
        const l = sets[sets.length - 1];
        sets.push({ weight: l?.weight ?? null, reps: l?.reps ?? null, rir: null, done: false });
      })}><IconPlus /> Add set</button>
    </Card>
  );
}

export function GymSessionScreen({ id }: { id: string }) {
  const session = useLive(() => db.gymSessions.get(id), [id]);
  const exMap = useLive(exerciseMap, []);
  const history = useLive(doneSessions, []);
  const template = useLive(async () => (session?.templateId ? db.templates.get(session.templateId) : undefined), [session?.templateId]);
  const [menu, setMenu] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const hist = useMemo(() => (history ?? []).filter((h) => h.id !== id), [history, id]);

  if (session === undefined || !exMap) return <div class="muted">Loading…</div>;
  if (!session) return <div class="empty">Workout not found. <a class="accent" href="#/training">Back to Training</a></div>;

  const update = (fn: (s: GymSession) => void) => {
    const copy: GymSession = structuredClone(session);
    fn(copy);
    void sessions.put({ id: copy.id, exercises: copy.exercises, notes: copy.notes });
  };
  const doneCount = session.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const total = session.exercises.reduce((a, e) => a + e.sets.length, 0);

  const finish = async () => {
    await sessions.put({ id: session.id, status: 'done', finishedAt: new Date().toISOString() });
    clearRest();
    navigate(`/training/gym/${session.id}/summary`);
  };

  return (
    <div class="stack" style={{ paddingBottom: 90 }}>
      <header class="header" style={{ marginBottom: 4 }}>
        <div class="row" style={{ gap: 10 }}>
          <a class="icon-btn" href="#/training" aria-label="Back"><IconBack /></a>
          <div>
            <div class="sub">{formatDay(session.date, 'long')}</div>
            <h1 style={{ fontSize: 24 }}>{template?.name ?? 'Workout'}</h1>
          </div>
        </div>
        <span class="badge accent num">{doneCount}/{total} sets</span>
      </header>
      {session.exercises.map((gx, i) => {
        const ex = exMap.get(gx.exerciseId);
        if (!ex) return null;
        return <ExerciseCard key={gx.exerciseId + i} session={session} gx={gx} index={i} ex={ex} history={hist}
          target={template?.exercises.find((t) => t.exerciseId === gx.exerciseId)} onUpdate={update} onMenu={() => setMenu(i)} />;
      })}
      <button class="btn block" onClick={() => setPicker(true)}><IconPlus /> Add exercise</button>
      <div class="field">
        <label for="notes">Workout notes</label>
        <textarea id="notes" class="input" placeholder="How did it feel?" value={session.notes} onInput={(e) => update((s) => { s.notes = (e.target as HTMLTextAreaElement).value; })} />
      </div>
      <button class="btn primary block" onClick={finish} disabled={doneCount === 0}>Finish workout</button>
      <button class="btn ghost danger block" onClick={() => setConfirmDiscard(true)}>Discard workout</button>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(exId) => {
        update((s) => { s.exercises.push({ exerciseId: exId, sets: [{ weight: null, reps: null, rir: null, done: false }] }); });
        setPicker(false);
      }} />

      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu !== null ? exMap.get(session.exercises[menu]?.exerciseId)?.name : ''}>
        {menu !== null && (
          <div class="stack">
            <button class="btn block" disabled={session.exercises[menu].sets.length <= 1} onClick={() => { update((s) => { s.exercises[menu].sets.pop(); }); setMenu(null); }}>Remove last set</button>
            <button class="btn block" disabled={menu === 0} onClick={() => { update((s) => { const [x] = s.exercises.splice(menu, 1); s.exercises.splice(menu - 1, 0, x); }); setMenu(null); }}>Move up</button>
            <button class="btn block" disabled={menu === session.exercises.length - 1} onClick={() => { update((s) => { const [x] = s.exercises.splice(menu, 1); s.exercises.splice(menu + 1, 0, x); }); setMenu(null); }}>Move down</button>
            <button class="btn block danger" onClick={() => { update((s) => { s.exercises.splice(menu, 1); }); setMenu(null); }}>Remove exercise</button>
          </div>
        )}
      </Sheet>

      <Sheet open={confirmDiscard} onClose={() => setConfirmDiscard(false)} title="Discard this workout?">
        <p class="muted">Logged sets from this session will be deleted. Past workouts are not affected.</p>
        <div class="grid2">
          <button class="btn" onClick={() => setConfirmDiscard(false)}>Keep</button>
          <button class="btn danger" onClick={async () => { await sessions.remove(session.id); clearRest(); navigate('/training'); }}>Discard</button>
        </div>
      </Sheet>
      <RestBar />
    </div>
  );
}

