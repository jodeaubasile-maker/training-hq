import { useState } from 'preact/hooks';
import { allTemplates, dayPlan, doneSessions, exerciseMap, inProgressSession, plannedTemplateId, plannedTitle } from '../../data/queries';
import { useLive } from '../../data/repos';
import { formatDay } from '../../domain/dates';
import { sessionStats } from '../../domain/gym';
import { fmtInt } from '../../domain/numbers';
import { navigate } from '../../router';
import { IconChevron } from '../../ui/icons';
import { Card, EmptyState, Section, Sheet } from '../../ui/kit';
import { startSession } from './gymActions';
import { useToday } from '../../ui/useToday';

export function GymPane() {
  const t = useToday();
  const data = useLive(async () => ({
    current: await inProgressSession(),
    plan: await dayPlan(t),
    templates: await allTemplates(),
    history: (await doneSessions()).reverse(),
    ex: await exerciseMap(),
  }), [t]);
  const [pick, setPick] = useState(false);
  if (!data) return null;
  const { current, plan, templates, history, ex } = data;
  const tplId = plannedTemplateId(plan);
  const planned = templates.find((x) => x.id === tplId) ?? null;
  const name = (id: string | null) => templates.find((x) => x.id === id)?.name ?? 'Workout';
  const go = async (tpl: (typeof templates)[number] | null) => {
    const s = await startSession(tpl, t);
    navigate(`/training/gym/${s.id}`);
  };
  return (
    <div class="stack">
      {current ? (
        <Card class="hero" href={`#/training/gym/${current.id}`} testId="resume-card">
          <div class="row">
            <div style={{ flex: 1 }}>
              <div class="badge accent">In progress</div>
              <h3 style={{ marginTop: 8 }}>Resume workout · {name(current.templateId)}</h3>
              <div class="small muted">{current.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)} sets logged · {formatDay(current.date, 'dm')}</div>
            </div>
            <IconChevron />
          </div>
        </Card>
      ) : (
        <Card class="hero">
          <div class="small muted">Today · {plannedTitle(plan)}</div>
          <h3 style={{ margin: '4px 0 12px' }}>{planned ? planned.name : 'No strength session planned'}</h3>
          {planned ? (
            <button class="btn primary block" onClick={() => go(planned)}>Start today's workout</button>
          ) : (
            <button class="btn block" onClick={() => setPick(true)}>Start a workout</button>
          )}
          {planned && <button class="btn ghost block" style={{ marginTop: 6 }} onClick={() => setPick(true)}>Choose another workout</button>}
        </Card>
      )}

      <Section title="Workouts">
        <Card class="tight">
          <div class="list">
            {templates.map((tp) => (
              <div class="item">
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 650 }}>{tp.name}</div>
                  <div class="xs muted">{tp.exercises.length} exercises</div>
                </div>
                <a class="btn sm" href={`#/training/templates/${tp.id}`} aria-label={`Edit ${tp.name}`}>Edit</a>
              </div>
            ))}
          </div>
        </Card>
      </Section>

      <Section title="History">
        {history.length ? (
          <Card class="tight">
            <div class="list">
              {history.slice(0, 12).map((s) => {
                const st = sessionStats(s, ex);
                return (
                  <a class="item" href={`#/training/gym/${s.id}/summary`}>
                    <span class="dot" style={{ background: 'var(--strength)' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 650 }}>{name(s.templateId)}</div>
                      <div class="xs muted">{formatDay(s.date)} · {st.sets} sets · {fmtInt(st.volumeKg)} kg</div>
                    </div>
                    <IconChevron />
                  </a>
                );
              })}
            </div>
          </Card>
        ) : <EmptyState>No workouts logged yet.</EmptyState>}
      </Section>

      <Sheet open={pick} onClose={() => setPick(false)} title="Start a workout">
        <div class="stack">
          {templates.map((tp) => <button class="btn block" onClick={() => go(tp)}>{tp.name}</button>)}
          <button class="btn ghost block" onClick={() => go(null)}>Empty workout</button>
        </div>
      </Sheet>
    </div>
  );
}
