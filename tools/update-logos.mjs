#!/usr/bin/env node
// Lädt die Vereinswappen (128 px, PNG) für alle Vereine aus data/*.json, die noch keines haben, nach logos/.
// Gibt es für dunklen Hintergrund ein eigenes Wappen (z. B. weiss statt schwarz), kommt es als <Schlüssel>-d.png dazu.
// Quelle: Bildserver von ESPN (a.espncdn.com). Schweizer Vereine mit eigenem Schlüssel (s…) werden über
// eine feste Liste oder über den Vereinsnamen der ESPN-Nummer zugeordnet.
// Aufruf: node tools/update-logos.mjs [Datenordner] [Logoordner]   (Standard: ../data und ../logos)
// Umgebung: FULL=1 lädt alles neu. INDEX_ONLY=1 behält nur die Liste (index.json) und löscht die geprüften Bilder wieder:
// so läuft es für die Seite auf GitHub, die die Wappen direkt vom Bildserver lädt. Die Liste nennt dafür unter «espn»
// die ESPN-Nummer zu jedem Schweizer Schlüssel.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(process.argv[2] || path.join(here, '..', 'data'));
const OUT = path.resolve(process.argv[3] || path.join(here, '..', 'logos'));
const SIZE = 128, RETRY_DAYS = 30, PARALLEL = 6;
const img = (id, dark) => 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/' + (dark ? '500-dark' : '500') + '/' + id + '.png&h=' + SIZE + '&w=' + SIZE;

/* TheSportsDB-Nummer -> ESPN-Nummer für die Schweizer Vereine. */
const SWISS = { s133957: 989, s134396: 3019, s134001: 2722, s134123: 7640, s134406: 557, s133991: 20032,
  s138990: 11551, s134391: 492, s135947: 3076, s134320: 562 };
const NAME_LISTS = ['sui.1', 'uefa.europa.conf_qual', 'uefa.europa_qual', 'uefa.champions_qual'];
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(fc|bsc|sc|club)\b/g, '').replace(/[^a-z0-9]/g, '');

async function curl(args) {
  const { stdout } = await run('curl', ['-sS', '--compressed', '-m', '60', ...args], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

/* Liest Breite und Höhe aus dem PNG-Kopf; null, wenn es kein PNG ist. */
function pngSize(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  if (buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function fetchLogo(espnId, file, dark) {
  const tmp = file + '.tmp';
  let last = '';
  for (let i = 0; i < 3; i++) {
    try {
      const code = Number(await curl(['-o', tmp, '-w', '%{http_code}', img(espnId, dark)]));
      if (code === 404) { fs.rmSync(tmp, { force: true }); return 'kein Bild'; }
      if (code !== 200) throw new Error('HTTP ' + code);
      const buf = fs.readFileSync(tmp), sz = pngSize(buf);
      if (!sz || sz.w < 16 || sz.h < 16 || sz.w > 1024 || sz.h > 1024 || buf.length > 200 * 1024) { fs.rmSync(tmp, { force: true }); return 'kein brauchbares Bild'; }
      fs.renameSync(tmp, file);
      return '';
    } catch (e) { last = e.message; await new Promise(r => setTimeout(r, 1200 * (i + 1))); }
  }
  fs.rmSync(tmp, { force: true });
  throw new Error(last || 'Abruf fehlgeschlagen');
}

/* ESPN-Nummern nach Vereinsnamen, nur für Schweizer Vereine, die nicht in der festen Liste stehen. */
let nameMap = null;
async function byName(name) {
  if (!nameMap) {
    nameMap = new Map();
    for (const lg of NAME_LISTS) {
      try {
        const j = JSON.parse(await curl(['-H', 'Accept: application/json', 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + lg + '/teams?limit=500']));
        for (const e of j.sports[0].leagues[0].teams) {
          const k = norm(e.team.displayName);
          if (k && /^\d+$/.test(String(e.team.id)) && !nameMap.has(k)) nameMap.set(k, String(e.team.id));
        }
      } catch (e) { /* Liste nicht erreichbar: ohne sie weiter */ }
    }
  }
  const k = norm(name);
  if (nameMap.has(k)) return nameMap.get(k);
  /* «Lausanne-Sport» und «Lausanne Sports»: gleicher Anfang, fast gleiche Länge. */
  for (const [n, id] of nameMap) {
    const short = Math.min(n.length, k.length);
    let c = 0; while (c < short && n[c] === k[c]) c++;
    if (c >= 8 && c >= short - 1) return id;
  }
  return '';
}

const today = new Date().toISOString().slice(0, 10);
const days = d => (Date.parse(today) - Date.parse(d)) / 864e5;

fs.mkdirSync(OUT, { recursive: true });
const INDEX_ONLY = !!process.env.INDEX_ONLY;
let idx = { ids: [], dark: [], miss: {}, espn: {} };
try { const o = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')); idx = { ids: (o.ids || []).map(String), dark: (o.dark || []).map(String), miss: o.miss || {}, espn: o.espn || {} }; } catch (e) { /* erste Runde */ }
if (process.env.FULL) idx = { ids: [], dark: [], miss: {}, espn: {} };

const teams = new Map();
for (const f of fs.readdirSync(DATA)) {
  if (!f.endsWith('.json') || f === 'index.json') continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch (e) { continue; }
  for (const src of [j.teams, j.prev && j.prev.teams]) for (const [k, t] of Object.entries(src || {})) if (/^[a-z0-9]{1,24}$/i.test(k) && !teams.has(k)) teams.set(k, (t && t.n) || '');
}
if (!teams.size) { console.log('Logos: keine Vereine in ' + DATA + ' gefunden, nichts getan.'); process.exit(0); }

const have = new Set(idx.ids), dark = new Set(idx.dark.filter(k => idx.ids.includes(k)));
const todo = [...teams.keys()].filter(k => !have.has(k) && !(idx.miss[k] && days(idx.miss[k]) < RETRY_DAYS));
const written = [], missed = [], errors = [];

async function one(k) {
  let id = /^\d+$/.test(k) ? k : (SWISS[k] ? String(SWISS[k]) : await byName(teams.get(k)));
  if (!id) { idx.miss[k] = today; missed.push(teams.get(k) + ' (keine ESPN-Nummer)'); return; }
  try {
    const file = path.join(OUT, k + '.png'), fileD = path.join(OUT, k + '-d.png');
    const why = await fetchLogo(id, file);
    if (why) { idx.miss[k] = today; missed.push(teams.get(k) + ' (' + why + ')'); return; }
    /* Wappen für dunklen Hintergrund: nur behalten, wenn es sich vom normalen unterscheidet. */
    const whyD = await fetchLogo(id, fileD, true);
    if (!whyD && fs.readFileSync(fileD).equals(fs.readFileSync(file))) fs.rmSync(fileD, { force: true });
    else if (!whyD) { dark.add(k); written.push(k + '-d.png'); }
    have.add(k); delete idx.miss[k]; written.push(k + '.png');
    if (!/^\d+$/.test(k)) idx.espn[k] = String(id);
    if (INDEX_ONLY) { fs.rmSync(file, { force: true }); fs.rmSync(fileD, { force: true }); }
  } catch (e) { errors.push(teams.get(k) + ': ' + e.message); }
}
const queue = todo.slice();
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (queue.length) await one(queue.shift()); }));

/* ESPN-Nummern der Schweizer Schlüssel nachtragen, die schon früher geprüft wurden. */
let filled = 0;
for (const k of have) {
  if (/^\d+$/.test(k) || idx.espn[k]) continue;
  const id = SWISS[k] ? String(SWISS[k]) : (teams.has(k) ? await byName(teams.get(k)) : '');
  if (id) { idx.espn[k] = id; filled++; }
}
for (const k of Object.keys(idx.espn)) if (!have.has(k)) delete idx.espn[k];

const changed = written.length || missed.length || filled;
if (changed) {
  const sort = set => [...set].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ updated: new Date().toISOString(), size: SIZE, ids: sort(have), dark: sort(dark), miss: idx.miss, espn: idx.espn }));
  written.push('index.json');
}
console.log('Logos: ' + teams.size + ' Vereine, ' + have.size + ' mit Wappen (' + dark.size + ' mit eigenem Wappen für dunklen Hintergrund), neu geladen '
  + written.filter(f => f !== 'index.json').length + ' Dateien, ohne Bild ' + missed.length + ', Fehler ' + errors.length);
if (missed.length) console.log('Ohne Bild: ' + missed.join('; '));
if (errors.length) console.log('Fehler: ' + errors.slice(0, 12).join('; '));
console.log('Logos geschrieben: ' + (written.length ? written.join(' ') : '(nichts)'));
