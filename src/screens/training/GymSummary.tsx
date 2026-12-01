import { db } from '../../data/db';
import { doneSessions, exerciseMap, previousSessionOfTemplate } from '../../data/queries';
import { useLive } from '../../data/repos';
import { formatDay } from '../../domain/dates';
import { compareToPrevious, newPRs, sessionStats } from '../../domain/gym';
import { fmtInt } from '../../domain/numbers';
import { IconBack } from '../../ui/icons';
import { Card, Delta, Stat } from '../../ui/kit';

const PR_LABEL = { weight: 'Heaviest weight', e1rm: 'Best estimated 1RM', 'set-volume': 'Best set volume' } as const;

export function GymSummary({ id }: { id: string }) {
  const data = useLive(async () => {
    const s = await db.gymSessions.get(id);
    if (!s) return null;
    const ex = await exerciseMap();
    const prev = await previousSessionOfTemplate(s);
    const all = await doneSessions();
    const tpl = s.templateId ? await db.templates.get(s.templateId) : undefined;
    return { s, ex, prev, all, tpl };
  }, [id]);
  if (data === undefined) return <div class="muted">Loading…</div>;
  if (data === null) return <div class="empty">Workout not found.</div>;
  const { s, ex, prev, all, tpl } = data;
  const st = sessionStats(s, ex);
  const pst = prev ? sessionStats(prev, ex) : null;
  const cmp = compareToPrevious(st, pst);
  const prs = newPRs(s, all.filter((x) => x.id !== s.id));
  return (
    <div class="stack">
      <header class="header">
        <div class="row" style={{ gap: 10 }}>
          <a class="icon-btn" href="#/training" aria-label="Back"><IconBack /></a>
          <div><div class="sub">{tpl?.name ?? 'Workout'} · {formatDay(s.date, 'long')}</div><h1 style={{ fontSize: 26 }}>Workout summary</h1></div>
        </div>
      </header>
      <Card class="hero">
        <div class="grid2" style={{ rowGap: 18 }}>
          <Stat testId="summary-sets" value={st.sets} label="Total sets" />
          <Stat value={st.reps} label="Total reps" />
          <Stat value={fmtInt(st.volumeKg)} unit="kg" label="Total volume" color="var(--strength)" />
          <Stat value={st.timedSec ? `${Math.round(st.timedSec / 60 * 10) / 10}` : null} unit="min" label="Timed holds" />
        </div>
      </Card>
      <Card title="Compared with last time" testId="summary-compare">
        {cmp && prev ? (
          <div class="stack" style={{ gap: 8 }}>
            <div class="small muted">vs {formatDay(prev.date, 'dm')}</div>
            <div class="row">Volume <span class="spacer" /> <Delta value={cmp.volumeDelta} unit=" kg" goodWhen="up" digits={0} /></div>
            <div class="row">Reps <span class="spacer" /> <Delta value={cmp.repsDelta} goodWhen="up" digits={0} /></div>
          </div>
        ) : <div class="small muted">First session of this workout — this is your baseline.</div>}
      </Card>
      <Card title="Personal records" testId="summary-prs">
        {prs.length ? (
          <div class="list">
            {prs.map((p) => (
              <div class="item"><span class="badge accent">New PR</span><span style={{ flex: 1 }}>{ex.get(p.exerciseId)?.name}<div class="xs muted">{PR_LABEL[p.kind]}</div></span><span class="num">{p.kind === 'set-volume' ? `${p.value} kg·reps` : `${p.value} kg`}</span></div>
            ))}
          </div>
        ) : <div class="small muted">No new records this time.</div>}
      </Card>
      {s.notes && <Card title="Notes"><div>{s.notes}</div></Card>}
      <a class="btn primary block" href="#/training">Done</a>
    </div>
  );
}
