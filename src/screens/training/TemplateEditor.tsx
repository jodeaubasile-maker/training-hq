import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { exerciseMap, templatesRepo } from '../../data/queries';
import { useLive } from '../../data/repos';
import type { TemplateExercise, WorkoutTemplate } from '../../data/types';
import { NumberField } from '../../ui/fields';
import { IconBack, IconPlus, IconTrash } from '../../ui/icons';
import { Card } from '../../ui/kit';
import { ExercisePicker } from './ExercisePicker';

export function TemplateEditor({ id }: { id: string }) {
  const tpl = useLive(() => db.templates.get(id), [id]);
  const ex = useLive(exerciseMap, []);
  const [picker, setPicker] = useState(false);
  if (tpl === undefined || !ex) return <div class="muted">Loading…</div>;
  if (!tpl) return <div class="empty">Template not found.</div>;
  const save = (patch: Partial<WorkoutTemplate>) => templatesRepo.put({ id: tpl.id, ...patch });
  const setEx = (i: number, patch: Partial<TemplateExercise>) => {
    const list = structuredClone(tpl.exercises);
    Object.assign(list[i], patch);
    if (list[i].repMax < list[i].repMin) list[i].repMax = list[i].repMin;
    void save({ exercises: list });
  };
  return (
    <div class="stack">
      <header class="header">
        <div class="row" style={{ gap: 10 }}>
          <a class="icon-btn" href="#/training" aria-label="Back"><IconBack /></a>
          <div><div class="sub">Workout template</div><h1 style={{ fontSize: 24 }}>{tpl.name}</h1></div>
        </div>
      </header>
      <div class="field">
        <label for="tname">Name</label>
        <input id="tname" class="input" value={tpl.name} onChange={(e) => save({ name: (e.target as HTMLInputElement).value || tpl.name })} />
      </div>
      <div class="stack" data-testid="template-exercises">
        {tpl.exercises.map((t, i) => {
          const e = ex.get(t.exerciseId);
          return (
            <Card>
              <div class="row">
                <h3 style={{ flex: 1 }}>{e?.name ?? t.exerciseId}</h3>
                <button class="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => { const l = [...tpl.exercises]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; save({ exercises: l }); }}>↑</button>
                <button class="icon-btn" aria-label={`Remove ${e?.name}`} onClick={() => save({ exercises: tpl.exercises.filter((_, j) => j !== i) })}><IconTrash /></button>
              </div>
              <div class="grid2" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 10 }}>
                <NumberField label="Sets" integer value={t.sets} onChange={(v) => v && setEx(i, { sets: v })} />
                <NumberField label={e?.unit === 'seconds' ? 'Min s' : 'Min reps'} integer value={t.repMin} onChange={(v) => v && setEx(i, { repMin: v })} />
                <NumberField label={e?.unit === 'seconds' ? 'Max s' : 'Max reps'} integer value={t.repMax} onChange={(v) => v && setEx(i, { repMax: v })} />
                <NumberField label="Rest s" integer value={t.restSec} onChange={(v) => v && setEx(i, { restSec: v })} />
              </div>
            </Card>
          );
        })}
      </div>
      <button class="btn block" onClick={() => setPicker(true)}><IconPlus /> Add exercise</button>
      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(exerciseId) => {
        const unit = ex.get(exerciseId)?.unit;
        save({ exercises: [...tpl.exercises, { exerciseId, sets: 3, repMin: unit === 'seconds' ? 30 : 8, repMax: unit === 'seconds' ? 45 : 12, restSec: 75 }] });
        setPicker(false);
      }} />
    </div>
  );
}
