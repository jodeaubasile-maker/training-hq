import { useState } from 'preact/hooks';
import { saveDailyValues, saveScaleReading } from '../../data/screenshotSave';
import type { HealthField } from '../../ocr/parse';
import type { ScreenshotResult } from '../../ocr/engine';
import { navigate } from '../../router';
import { NumberField } from '../../ui/fields';
import { IconBack } from '../../ui/icons';
import { Card } from '../../ui/kit';

type Item = { name: string; status: 'reading' | 'done'; note?: string; result?: ScreenshotResult };
const UNIT: Record<HealthField, string> = { steps: 'steps', walkRunKm: 'km', activeKcal: 'kcal', restingKcal: 'kcal', restingHr: 'bpm', hrvMs: 'ms', sleepH: 'h' };
const missing = <span class="xs" style={{ color: 'var(--nutrition)' }}>Couldn’t read — type it or leave empty</span>;

export function ScreenshotImport() {
  const [items, setItems] = useState<Item[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = items.some((i) => i.status === 'reading');
  const update = (i: number, patch: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setResult = (i: number, patch: Partial<ScreenshotResult>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, result: { ...x.result!, ...patch } as ScreenshotResult } : x)));

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    const start = items.length;
    const list = [...files];
    setItems((xs) => [...xs, ...list.map((f) => ({ name: f.name, status: 'reading' as const }))]);
    try {
      const { readScreenshot } = await import('../../ocr/engine');
      for (let k = 0; k < list.length; k++) {
        const idx = start + k;
        const result = await readScreenshot(list[k], (note) => update(idx, { note }));
        update(idx, { status: 'done', result, note: undefined });
      }
    } catch (e) {
      setError(`The text reader couldn’t start (${(e as Error).message}). Check your connection the first time you use it.`);
      setItems((xs) => xs.filter((x) => x.status === 'done'));
    }
  };

  const valid = items.filter((i) => i.result && i.result.kind !== 'error' && (i.result.kind === 'health' || (i.result.date && [i.result.weightKg, i.result.bodyFatPct, i.result.waterPct, i.result.musclePct].some((v) => v !== null))));
  const save = async () => {
    setSaving(true);
    for (const it of valid) {
      const r = it.result!;
      if (r.kind === 'scale') await saveScaleReading({ date: r.date!, time: r.time, weightKg: r.weightKg, bodyFatPct: r.bodyFatPct, waterPct: r.waterPct, musclePct: r.musclePct });
      else if (r.kind === 'health') await saveDailyValues(r.date, { [r.field]: r.value });
    }
    navigate('/health');
  };

  return (
    <div class="stack">
      <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/health" aria-label="Back"><IconBack /></a><div><div class="sub">Read on this phone — nothing is uploaded</div><h1 style={{ fontSize: 26 }}>Import screenshots</h1></div></div></header>
      <Card>
        <ul class="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Your scale app’s <b>Poids</b> screen (weight, fat, water, muscle).</li>
          <li>Apple Health: Distance, Pas, Sommeil, Fréquence cardiaque au repos, Variabilité, Énergie active / au repos — <b>tap a single day’s bar</b> first so its date shows.</li>
        </ul>
        <div class="xs faint" style={{ marginTop: 8 }}>You check every value before saving. Screenshots are not stored.</div>
      </Card>
      <label class="btn primary block" style={{ cursor: 'pointer', minHeight: 56, position: 'relative' }}>
        Choose screenshots
        <input type="file" accept="image/*" multiple aria-label="Choose screenshots" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
          onChange={(e) => { const t = e.target as HTMLInputElement; void onFiles(t.files); t.value = ''; }} />
      </label>
      {error && <div role="alert" class="card tight" style={{ color: 'var(--danger)' }}>{error}</div>}

      {items.map((it, i) => {
        const r = it.result;
        if (it.status === 'reading') return <Card class="tight"><div class="small"><b>{it.name}</b></div><div class="xs muted">{it.note ?? 'Waiting…'}</div></Card>;
        if (!r || r.kind === 'error') return <Card class="tight" testId="shot-error"><div class="small"><b>{it.name}</b></div><div class="xs" style={{ color: 'var(--nutrition)' }}>{r?.kind === 'error' ? r.error : 'Unreadable'}</div><button class="btn sm ghost" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>Remove</button></Card>;
        if (r.kind === 'scale') return (
          <Card testId="shot-scale" title={`Scale · ${it.name}`} action={<button class="btn sm ghost" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>Remove</button>}>
            <div class="grid2">
              <div class="field"><label for={`d${i}`}>Date</label><input id={`d${i}`} type="date" class="input" value={r.date ?? ''} onInput={(e) => setResult(i, { date: (e.target as HTMLInputElement).value || null })} /></div>
              <div class="field"><label for={`t${i}`}>Time</label><input id={`t${i}`} type="time" class="input" value={r.time ?? ''} onInput={(e) => setResult(i, { time: (e.target as HTMLInputElement).value || null })} /></div>
              {([['weightKg', 'Weight (kg)'], ['bodyFatPct', 'Body fat (%)'], ['waterPct', 'Water (%)'], ['musclePct', 'Muscle (%)']] as const).map(([k, label]) => (
                <div><NumberField id={`${k}${i}`} label={label} value={r[k]} onChange={(v) => setResult(i, { [k]: v })} />{r[k] === null && missing}</div>
              ))}
            </div>
            {!r.date && <div class="xs" style={{ color: 'var(--nutrition)', marginTop: 6 }}>Date needed before saving.</div>}
          </Card>
        );
        return (
          <Card testId="shot-health" title={`${r.label} · ${it.name}`} action={<button class="btn sm ghost" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>Remove</button>}>
            <div class="grid2">
              <div class="field"><label for={`hd${i}`}>Date</label><input id={`hd${i}`} type="date" class="input" value={r.date} onInput={(e) => setResult(i, { date: (e.target as HTMLInputElement).value })} /></div>
              <NumberField id={`hv${i}`} label={`Value (${UNIT[r.field]})`} value={r.value} onChange={(v) => v !== null && setResult(i, { value: v })} />
            </div>
          </Card>
        );
      })}

      {items.length > 0 && (
        <button class="btn primary block" disabled={busy || saving || valid.length === 0} onClick={save}>
          {busy ? 'Reading…' : `Save ${valid.length} reading${valid.length === 1 ? '' : 's'}`}
        </button>
      )}
    </div>
  );
}
