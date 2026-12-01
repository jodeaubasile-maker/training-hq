import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { applyImport, parseHealthPayload, previewImport, type ImportSummary, type NormalizedSample } from '../../data/healthImport';
import { useLive } from '../../data/repos';
import { IconBack, IconSync } from '../../ui/icons';
import { Card } from '../../ui/kit';

const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;

function SummaryLines({ s }: { s: ImportSummary }) {
  return (
    <ul class="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
      <li>{plural(s.bodyNew, 'body measurement')} new{s.bodyDuplicate ? ` · ${s.bodyDuplicate} already imported` : ''}</li>
      <li>{plural(s.daysUpdated, 'day')} of daily metrics updated</li>
      <li>{plural(s.workoutsNew, 'workout')} new{s.workoutsDuplicate ? ` · ${s.workoutsDuplicate} already imported` : ''}</li>
      {s.skipped.map((x) => <li class="muted">Skipped: {x.reason}</li>)}
    </ul>
  );
}

export function HealthSync() {
  const last = useLive(async () => (await db.importLog.orderBy('at').reverse().toArray()).find((l) => l.kind === 'health') ?? null, []);
  const [samples, setSamples] = useState<NormalizedSample[] | null>(null);
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [done, setDone] = useState<ImportSummary | null>(null);
  const [error, setError] = useState('');
  const [paste, setPaste] = useState('');
  const [needPaste, setNeedPaste] = useState(false);

  const check = async (text: string) => {
    setError(''); setDone(null); setPreview(null);
    const r = parseHealthPayload(text);
    if (!r.ok) { setError(r.error); return; }
    setSamples(r.samples);
    setPreview(await previewImport(r.samples));
  };
  const fromClipboard = async () => {
    try { await check(await navigator.clipboard.readText()); }
    catch { setNeedPaste(true); setError('Couldn’t read the clipboard. Paste the payload below instead.'); }
  };

  return (
    <div class="stack">
      <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/health" aria-label="Back"><IconBack /></a><div><div class="sub">Apple Health import (via Shortcut)</div><h1 style={{ fontSize: 26 }}>Sync</h1></div></div></header>
      <Card>
        <ol class="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Run the <b>TRAINING HQ Sync</b> Shortcut (or let your morning automation run it).</li>
          <li>Come back here and tap <b>Sync from Apple Health</b>.</li>
          <li>Check the preview and tap <b>Import</b>.</li>
        </ol>
        <div class="xs faint" style={{ marginTop: 8 }}>The Shortcut reads Apple Health with the permissions you grant in iOS. Data goes from the clipboard into this app on your phone — nothing is sent anywhere. <a class="accent" href="#/settings/permissions">What is read?</a></div>
      </Card>
      <button class="btn primary block" style={{ minHeight: 56 }} onClick={fromClipboard}><IconSync /> Sync from Apple Health</button>
      <label class="btn block" style={{ cursor: 'pointer' }}>
        Import file
        <input type="file" accept=".json,.txt,application/json,text/plain" style={{ display: 'none' }} onChange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) await check(await f.text()); }} />
      </label>
      <details open={needPaste}>
        <summary class="small muted" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>Paste manually</summary>
        <div class="stack" style={{ marginTop: 8 }}>
          <div class="field"><label for="paste">Or paste the payload here</label><textarea id="paste" class="input" value={paste} onInput={(e) => setPaste((e.target as HTMLTextAreaElement).value)} /></div>
          <button class="btn block" disabled={!paste.trim()} onClick={() => check(paste)}>Check pasted text</button>
        </div>
      </details>
      {error && <div role="alert" class="card tight" style={{ color: 'var(--danger)', borderColor: 'rgba(255,107,107,0.4)' }}>{error}</div>}
      {preview && !done && (
        <Card title="Ready to import" testId="import-preview">
          <SummaryLines s={preview} />
          <div class="xs faint" style={{ margin: '8px 0 12px' }}>Your manual entries are never overwritten. Importing the same data twice changes nothing.</div>
          <button class="btn primary block" onClick={async () => { setDone(await applyImport(samples!)); setPreview(null); }}>Import</button>
        </Card>
      )}
      {done && <Card title="Imported" testId="import-done"><SummaryLines s={done} /><a class="btn block" style={{ marginTop: 12 }} href="#/health">Done</a></Card>}
      {last && <div class="xs muted" style={{ textAlign: 'center' }}>Last sync: {new Date(last.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {last.summary}</div>}
    </div>
  );
}
