// Builds public/ciqual.json from the official ANSES CIQUAL XML export (unzipped directory).
// Usage: node scripts/build-ciqual.mjs <dir-with-alim_*.xml-and-compo_*.xml> <version>
// Source: Anses. Table de composition nutritionnelle des aliments Ciqual. Licence Ouverte / Etalab 2.0.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, version = 'unknown'] = process.argv.slice(2);
if (!dir) { console.error('usage: build-ciqual.mjs <dir> <version>'); process.exit(1); }
const file = (prefix) => join(dir, readdirSync(dir).find((f) => f.toLowerCase().startsWith(prefix) && f.endsWith('.xml')));
const read = (p) => readFileSync(p, 'latin1').includes('encoding="UTF-8"') ? readFileSync(p, 'utf8') : readFileSync(p, 'latin1');
const records = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]);
const field = (rec, name) => { const m = rec.match(new RegExp(`<${name}>\\s*([\\s\\S]*?)\\s*</${name}>`)); return m ? m[1].trim() : ''; };

// Constituent codes in the CIQUAL tables.
const ENERGY_KCAL = '328'; // Energie, Règlement UE N° 1169/2011 (kcal/100 g)
const PROTEIN = '25000'; // Protéines, N x facteur de Jones (g/100 g)
const CARBS = '31000'; // Glucides (g/100 g)
const FAT = '40000'; // Lipides (g/100 g)
const WANTED = new Set([ENERGY_KCAL, PROTEIN, CARBS, FAT]);

/** "47,8" → 47.8 · "traces" / "< 0,5" → 0 (below detection) · "-" or empty → null (not measured). */
function value(s) {
  const t = s.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!t || t === '-') return null;
  if (t.startsWith('traces') || t.startsWith('<')) return 0;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const foods = new Map();
for (const rec of records(read(file('alim_')), 'ALIM')) {
  const code = field(rec, 'alim_code');
  foods.set(code, { c: code, fr: field(rec, 'alim_nom_fr'), en: field(rec, 'alim_nom_eng') });
}
const compo = new Map();
for (const rec of records(read(file('compo_')), 'COMPO')) {
  const k = field(rec, 'const_code');
  if (!WANTED.has(k)) continue;
  const code = field(rec, 'alim_code');
  (compo.get(code) ?? compo.set(code, {}).get(code))[k] = value(field(rec, 'teneur'));
}
const out = [];
let skipped = 0;
for (const [code, f] of foods) {
  const v = compo.get(code) ?? {};
  if (v[ENERGY_KCAL] == null || !f.fr) { skipped++; continue; } // no energy value: not usable for logging
  const r1 = (x) => (x == null ? 0 : Math.round(x * 10) / 10);
  out.push({ c: code, fr: f.fr, en: f.en || f.fr, kcal: Math.round(v[ENERGY_KCAL]), p: r1(v[PROTEIN]), cg: r1(v[CARBS]), f: r1(v[FAT]) });
}
out.sort((a, b) => a.fr.localeCompare(b.fr, 'fr'));
writeFileSync('public/ciqual.json', JSON.stringify({ source: `Anses CIQUAL ${version} (Licence Ouverte / Etalab)`, version, foods: out }));
console.log(`ciqual.json: ${out.length} foods (${skipped} skipped without energy value)`);
