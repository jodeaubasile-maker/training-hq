import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { repo, useLive } from '../../data/repos';
import type { Exercise } from '../../data/types';
import { Sheet } from '../../ui/kit';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function ExercisePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (exerciseId: string) => void }) {
  const list = useLive(() => db.exercises.orderBy('name').toArray(), []);
  const [q, setQ] = useState('');
  const [unit, setUnit] = useState<Exercise['unit']>('kg');
  const shown = (list ?? []).filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase()));
  const exact = (list ?? []).some((e) => e.name.toLowerCase() === q.trim().toLowerCase());
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise">
      <input class="input" placeholder="Search or create" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search exercises" />
      {q.trim() && !exact && (
        <div class="card tight" style={{ marginTop: 10 }}>
          <div class="small muted" style={{ marginBottom: 8 }}>Create “{q.trim()}”</div>
          <div class="chips" style={{ marginBottom: 8 }}>
            {(['kg', 'bodyweight', 'seconds'] as const).map((u) => <button type="button" class={`chip ${unit === u ? 'on' : ''}`} onClick={() => setUnit(u)}>{u === 'kg' ? 'Weighted' : u === 'bodyweight' ? 'Bodyweight' : 'Timed'}</button>)}
          </div>
          <button class="btn primary block" onClick={async () => {
            const ex = await repo(db.exercises).put({ id: `custom-${slug(q)}-${Date.now().toString(36)}`, name: q.trim(), category: 'core', unit, incrementKg: unit === 'kg' ? 2.5 : 0 });
            setQ(''); onPick(ex.id);
          }}>Create and add</button>
        </div>
      )}
      <div class="list" style={{ marginTop: 8 }}>
        {shown.map((e) => (
          <button type="button" class="item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--border)', textAlign: 'left', minHeight: 48 }} onClick={() => { setQ(''); onPick(e.id); }}>
            <span style={{ flex: 1 }}>{e.name}</span>
            <span class="xs faint">{e.unit === 'kg' ? 'weighted' : e.unit}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
