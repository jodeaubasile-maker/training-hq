import { useState } from 'preact/hooks';
import { backupDue, backupFileName, buildBackup, CATEGORIES, deleteCategory, deleteEverything, hasUserData, markBackedUp, restore, validateBackup, type Backup, type Category } from '../../data/backup';
import { db } from '../../data/db';
import { useLive } from '../../data/repos';
import { IconBack, IconChevron } from '../../ui/icons';
import { Card, Section, Sheet } from '../../ui/kit';

/**
 * Saves a backup file. Called synchronously from the tap (no await before share) so iOS keeps
 * the user activation and shows the share sheet (Save to Files / iCloud). Returns true when saved.
 */
function saveBackup(b: Backup): Promise<boolean> {
  const name = backupFileName();
  const blob = new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] }) && /iPhone|iPad/.test(navigator.userAgent)) {
    return nav.share({ files: [file], title: 'TRAINING HQ backup' }).then(() => true, () => false);
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return Promise.resolve(true);
}

export function BackupBanner() {
  const due = useLive(async () => { const s = await db.settings.get('app'); return s ? backupDue(s, await hasUserData(), new Date()) : false; }, []);
  if (!due) return null;
  return (
    <a class="banner" href="#/settings">
      <span style={{ flex: 1 }}>Back up your data<div class="xs" style={{ opacity: 0.8, fontWeight: 500 }}>Your data lives only on this phone. Export a copy to Files or iCloud.</div></span>
      <IconChevron />
    </a>
  );
}

function Confirm({ open, title, body, action, onClose, onConfirm }: { open: boolean; title: string; body: string; action: string; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [text, setText] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div class="stack">
        <p class="muted" style={{ margin: 0 }}>{body}</p>
        <div class="field"><label for="confirm">Type DELETE to confirm</label><input id="confirm" class="input" autoComplete="off" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} /></div>
        <div class="grid2"><button class="btn" onClick={onClose}>Cancel</button><button class="btn danger" disabled={text !== 'DELETE'} onClick={async () => { await onConfirm(); setText(''); }}>{action}</button></div>
      </div>
    </Sheet>
  );
}

export function SettingsScreen() {
  const settings = useLive(() => db.settings.get('app'), []);
  const prepared = useLive(buildBackup, []);
  const snaps = useLive(() => db.migrationSnapshots.orderBy('at').reverse().toArray(), []);
  const [pending, setPending] = useState<Backup | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [replace, setReplace] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [cat, setCat] = useState<Category | null>(null);

  const onFile = async (f: File | undefined) => {
    setError(''); setDone(''); setPending(null);
    if (!f) return;
    let json: unknown;
    try { json = JSON.parse(await f.text()); } catch { setError('This file is not a TRAINING HQ backup.'); return; }
    const v = validateBackup(json);
    if (!v.ok) { setError(v.error); return; }
    setPending(v.backup);
  };
  const counts = pending ? Object.entries(pending.data).filter(([, r]) => r.length).map(([k, r]) => `${k}: ${r.length}`) : [];

  return (
    <div class="stack">
      <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/overview" aria-label="Back"><IconBack /></a><h1>Settings</h1></div></header>

      <Section title="Your data">
        <Card>
          <div class="small muted" style={{ marginBottom: 12 }}>Everything is stored only on this device. No account, no cloud. Back up regularly to Files or iCloud Drive.
            {settings?.lastBackupAt ? <> Last backup: {new Date(settings.lastBackupAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.</> : ' No backup yet.'}</div>
          <button class="btn primary block" disabled={!prepared} onClick={() => { if (prepared) void saveBackup(prepared).then((ok) => { if (ok) void markBackedUp(); else setError('Backup was not saved. Try again and choose “Save to Files”.'); }); }}>Export backup</button>
          <label class="btn block" style={{ marginTop: 8, cursor: 'pointer' }}>
            Restore from backup
            <input type="file" accept=".json,application/json" aria-label="Choose backup file" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} onChange={(e) => { onFile((e.target as HTMLInputElement).files?.[0]); (e.target as HTMLInputElement).value = ''; }} />
          </label>
          {error && <div role="alert" class="small" style={{ color: 'var(--danger)', marginTop: 10 }}>{error}</div>}
          {pending && (
            <div class="card tight" style={{ marginTop: 12 }} data-testid="restore-preview">
              <div style={{ fontWeight: 650 }}>Backup from {new Date(pending.exportedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
              <div class="xs muted" style={{ margin: '4px 0 10px' }}>{counts.join(' · ')}</div>
              <button class="btn primary block" onClick={async () => { const r = await restore(pending, 'merge'); setPending(null); setDone(`Merged: ${r.added} added, ${r.updated} updated.`); }}>Merge into current data</button>
              <button class="btn ghost danger block" style={{ marginTop: 6 }} onClick={() => setReplace(true)}>Replace all current data…</button>
              <div class="xs faint" style={{ marginTop: 6 }}>Merge keeps everything you have and adds what's missing; where both have a record, the newer one wins.</div>
            </div>
          )}
          {done && <div class="banner" style={{ marginTop: 10 }} data-testid="restore-done">{done}</div>}
        </Card>
      </Section>

      {(snaps?.length ?? 0) > 0 && (
        <Section title="Safety copies">
          <Card class="tight">
            <div class="xs muted" style={{ padding: '4px 0 6px' }}>Kept automatically before a replace or an app upgrade (last 3).</div>
            <div class="list">
              {snaps!.map((sn) => (
                <div class="item">
                  <span style={{ flex: 1 }} class="small">{new Date(sn.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  <button class="btn sm" onClick={() => { const v = validateBackup(JSON.parse(sn.json)); if (v.ok) setPending(v.backup); else setError(v.error); scrollTo(0, 0); }}>Use…</button>
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      <Section title="Connections & privacy">
        <Card class="tight">
          <div class="list">
            <a class="item" href="#/health/sync"><span style={{ flex: 1 }}>Apple Health import (via Shortcut)</span><IconChevron /></a>
            <a class="item" href="#/settings/permissions"><span style={{ flex: 1 }}>What data is read, and where it goes</span><IconChevron /></a>
            <label class="item" style={{ cursor: 'pointer' }}>
              <span style={{ flex: 1 }}>Food database (Open Food Facts)<div class="xs muted">Searches are sent to Open Food Facts. No health data is sent.</div></span>
              <input type="checkbox" aria-label="Enable food database" checked={!!settings?.foodDbEnabled} onChange={(e) => db.settings.update('app', { foodDbEnabled: (e.target as HTMLInputElement).checked })} style={{ width: 24, height: 24 }} />
            </label>
          </div>
        </Card>
      </Section>

      <Section title="Training">
        <Card class="tight"><div class="list">
          <a class="item" href="#/training?tab=plan"><span style={{ flex: 1 }}>Weekly structure & half-marathon plan</span><IconChevron /></a>
          <a class="item" href="#/training"><span style={{ flex: 1 }}>Workout templates</span><IconChevron /></a>
        </div></Card>
      </Section>

      <Section title="Delete data">
        <Card class="tight"><div class="list">
          {CATEGORIES.map((c) => <button type="button" class="item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--border)', textAlign: 'left', width: '100%' }} onClick={() => setCat(c.value)}><span style={{ flex: 1 }}>{c.label}</span><span class="xs" style={{ color: 'var(--danger)' }}>Delete</span></button>)}
        </div></Card>
        <button class="btn danger block" onClick={() => setWipe(true)}>Delete everything</button>
      </Section>

      <Section title="About">
        <Card>
          <div style={{ fontWeight: 700 }}>TRAINING HQ</div>
          <div class="small muted">One place. All your training. Your health. Your progress.</div>
          <div class="xs faint" style={{ marginTop: 8 }}>Not medical advice. Recovery suggestions are simple rules, not a diagnosis. Calorie targets are estimates, not measured requirements.</div>
        </Card>
      </Section>

      <Confirm open={replace} onClose={() => setReplace(false)} title="Replace all data?" action="Replace"
        body="A safety copy of your current data is kept inside the app first (Settings → Safety copies). Then everything is replaced by this backup."
        onConfirm={async () => { const r = await restore(pending!, 'replace'); setReplace(false); setPending(null); setDone(`Replaced: ${r.added} records restored. A safety copy of the previous data was kept.`); }} />
      <Confirm open={wipe} onClose={() => setWipe(false)} title="Delete everything?" action="Delete all data"
        body="All workouts, runs, measurements, meals and settings on this device are deleted. Export a backup first if you might want them. The app restarts with the starting baseline."
        onConfirm={async () => { await deleteEverything(); location.hash = '#/overview'; location.reload(); }} />
      <Confirm open={cat !== null} onClose={() => setCat(null)} title={`Delete ${CATEGORIES.find((c) => c.value === cat)?.label.toLowerCase() ?? ''}?`} action="Delete"
        body="This can't be undone. Export a backup first if you might want this data."
        onConfirm={async () => { await deleteCategory(cat!); setCat(null); }} />
    </div>
  );
}

export function PermissionsScreen() {
  return (
    <div class="stack">
      <header class="header"><div class="row" style={{ gap: 10 }}><a class="icon-btn" href="#/settings" aria-label="Back"><IconBack /></a><h1 style={{ fontSize: 26 }}>Data & permissions</h1></div></header>
      <Card title="Where your data lives">
        <p class="small" style={{ margin: 0 }}>All data is stored in this app's local database on your iPhone. There is no server, account or analytics. Nothing is sent to anyone unless you export a backup yourself.</p>
      </Card>
      <Card title="Apple Health (via Shortcut)">
        <p class="small" style={{ marginTop: 0 }}>This app cannot read Apple Health directly — iOS doesn't allow web apps to. Instead, your <b>TRAINING HQ Sync</b> Shortcut reads Health with the permissions you grant in iOS, and you paste the result here.</p>
        <p class="small muted">Categories the Shortcut can read (only those you allow):</p>
        <ul class="small" style={{ lineHeight: 1.7, paddingLeft: 18, margin: 0 }}>
          <li>Steps, walking + running distance</li><li>Active and resting energy</li><li>Weight, body fat %, lean body mass</li>
          <li>Resting heart rate, heart rate variability</li><li>Sleep analysis</li><li>Workouts (runs and rides)</li>
        </ul>
        <p class="xs faint">Change permissions: iPhone Settings → Privacy & Security → Health → Shortcuts. Denied categories simply stay empty here — nothing is estimated.</p>
      </Card>
      <Card title="Food database">
        <p class="small" style={{ margin: 0 }}>Off by default. When enabled, your search text or barcode is sent to Open Food Facts (a free, open database). No health data, identity or meal history is sent.</p>
      </Card>
    </div>
  );
}
