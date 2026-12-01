import { render } from 'preact';
import { App } from './app';
import { openDb } from './data/db';
import { seedIfEmpty } from './data/seed';
import './data/plan';
import './ui/tokens.css';
import './ui/base.css';

async function boot() {
  await openDb();
  await seedIfEmpty();
  try { await navigator.storage?.persist?.(); } catch { /* not critical */ }
  render(<App />, document.getElementById('app')!);
}

boot().catch((e) => {
  document.getElementById('app')!.innerHTML = `<div style="padding:24px;color:#FF6B6B">Could not open local storage: ${String(e?.message ?? e)}</div>`;
});
