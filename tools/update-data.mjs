#!/usr/bin/env node
// Holt Spielpläne, Resultate, Tabellen, Torschützen und Karten und schreibt sie im App-Format nach data/.
// Quellen: ESPN (14 Ligen) und TheSportsDB (Schweizer Super League, die ESPN nicht mehr führt).
// Aufruf: node tools/update-data.mjs [Zielordner]   (Standard: ../data neben diesem Skript)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const Stats = createRequire(import.meta.url)('../stats.js');
const OUT = path.resolve(process.argv[2] || path.join(here, '..', 'data'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ESPN_LEAGUES = ['eng.1', 'ger.1', 'esp.1', 'ita.1', 'fra.1', 'uefa.champions', 'uefa.europa', 'uefa.europa.conf',
  'ger.2', 'eng.2', 'ned.1', 'por.1', 'aut.1', 'tur.1'];

/* curl statt fetch: curl nimmt den Proxy und die Zertifikate der Umgebung von selbst. */
async function getJson(url, o = {}) {
  let last;
  const left = () => (o.deadline ? o.deadline - Date.now() : Infinity);
  const stop = msg => Object.assign(new Error(msg), { fatal: true });
  for (let i = 0; i < (o.tries || 4); i++) {
    try {
      if (left() <= 0) throw stop('Zeitlimit erreicht');
      const { stdout } = await run('curl', ['-sS', '--compressed', '-m', '90', '-H', 'Accept: application/json', '-w', '\n%{http_code}', url], { maxBuffer: 512 * 1024 * 1024 });
      const cut = stdout.lastIndexOf('\n'), code = Number(stdout.slice(cut + 1)), body = stdout.slice(0, cut);
      if (code === 429) {
        if (o.no429wait) throw stop('die Quelle bremst (429)');
        const w = o.wait429 || 20000;
        if (left() < w) throw stop('Zeitlimit erreicht, die Quelle bremst (429)');
        await sleep(w); last = new Error('429'); continue;
      }
      if (code !== 200) throw new Error('HTTP ' + code + ' ' + body.slice(0, 120));
      return JSON.parse(body);
    } catch (e) { if (e.fatal) throw e; last = e; await sleep(1500 * (i + 1)); }
  }
  throw last;
}

/* ---------- Namen ---------- */
const NAMES = {
  'Bayern Munich': ['Bayern München', 'Bayern'], 'FC Cologne': ['1. FC Köln', 'Köln'], 'Mainz': ['Mainz 05', 'Mainz'],
  'Hamburg SV': ['Hamburger SV', 'HSV'], 'Borussia Monchengladbach': ['Borussia Mönchengladbach', 'Gladbach'],
  'Borussia Mönchengladbach': ['Borussia Mönchengladbach', 'Gladbach'], '1. FC Nurnberg': ['1. FC Nürnberg', 'Nürnberg'],
  'Nurnberg': ['1. FC Nürnberg', 'Nürnberg'], 'FC Nurnberg': ['1. FC Nürnberg', 'Nürnberg'], 'Fortuna Dusseldorf': ['Fortuna Düsseldorf', 'Düsseldorf'],
  'SpVgg Greuther Furth': ['SpVgg Greuther Fürth', 'Fürth'], 'Greuther Furth': ['SpVgg Greuther Fürth', 'Fürth'],
  'Rapid Vienna': ['Rapid Wien', 'Rapid Wien'], 'Austria Vienna': ['Austria Wien', 'Austria Wien'],
  'Internazionale': ['Inter Mailand', 'Inter'], 'Red Star Belgrade': ['Roter Stern Belgrad', 'Roter Stern'],
  'Sparta Prague': ['Sparta Prag', 'Sparta Prag'], 'Slavia Prague': ['Slavia Prag', 'Slavia Prag'], 'Viktoria Plzen': ['Viktoria Pilsen', 'Pilsen'],
  'F.C. København': ['FC Kopenhagen', 'Kopenhagen'], 'Sporting CP': ['Sporting Lissabon', 'Sporting'], 'Club Brugge': ['Club Brügge', 'Brügge'],
  'Shakhtar Donetsk': ['Schachtar Donezk', 'Schachtar'], 'Dynamo Kyiv': ['Dynamo Kiew', 'Dynamo Kiew'], 'Atletico Madrid': ['Atlético Madrid', 'Atlético'],
  'Munich 1860': ['1860 München', '1860'], 'Hannover 96': ['Hannover 96', 'Hannover'], 'Hertha Berlin': ['Hertha BSC', 'Hertha'],
  'SpVgg Greuther Fürth': ['SpVgg Greuther Fürth', 'Fürth'], 'TSV Eintracht Braunschweig': ['Eintracht Braunschweig', 'Braunschweig'],
  'Karlsruher SC': ['Karlsruher SC', 'Karlsruhe'], 'VfL Osnabruck': ['VfL Osnabrück', 'Osnabrück'], 'Dynamo Dresden': ['Dynamo Dresden', 'Dresden'],
  '1. FC Nürnberg': ['1. FC Nürnberg', 'Nürnberg'], 'Kaiserslautern': ['1. FC Kaiserslautern', 'Kaiserslautern'], 'St. Pauli': ['FC St. Pauli', 'St. Pauli'],
  'Grazer AK': ['Grazer AK', 'GAK'], 'SC Rheindorf Altach': ['SCR Altach', 'Altach'], 'Wolfsberger': ['Wolfsberger AC', 'WAC'],
  'WSG Swarovski Tirol': ['WSG Tirol', 'Tirol'], 'SV Josko Ried': ['SV Ried', 'Ried'], 'LASK Linz': ['LASK', 'LASK'], 'TSV Hartberg': ['TSV Hartberg', 'Hartberg'],
  'RB Salzburg': ['Red Bull Salzburg', 'Salzburg'], 'Austria Lustenau': ['Austria Lustenau', 'Lustenau'], 'SK Sturm Graz': ['Sturm Graz', 'Sturm Graz'],
};
const NOTES = [
  [/^champions league$/i, 'Champions League'], [/champions league qual/i, 'Champions-League-Qualifikation'], [/^europa league$/i, 'Europa League'],
  [/europa league qual/i, 'Europa-League-Qualifikation'], [/conference league/i, 'Conference League (Qualifikation)'],
  [/relegation play-?offs?$/i, 'Relegationsspiele'], [/^(relegation|relegated)$/i, 'Abstieg'], [/championship play-?offs?/i, 'Meistergruppe'], [/relegation (round|group)/i, 'Abstiegsrunde'],
  [/promotion play-?offs?/i, 'Aufstiegs-Playoffs'], [/^promotion$/i, 'Aufstieg'], [/round of 16/i, 'Direkt im Achtelfinal'],
  [/playoffs? - seeded/i, 'Playoffs, gesetzt'], [/playoffs? - unseeded/i, 'Playoffs, ungesetzt'], [/eliminated/i, 'Ausgeschieden'],
];
const ROUNDS = {
  'league-phase': 'Ligaphase', 'knockout-round-playoffs': 'Playoffs', 'round-of-16': 'Achtelfinal', 'quarterfinals': 'Viertelfinal',
  'semifinals': 'Halbfinal', 'final': 'Final',
};
const noteDe = (s, id) => {
  if (id === 'aut.1' && /relegation play-?offs?/i.test(s)) return 'Qualifikationsgruppe';
  for (const [re, de] of NOTES) if (re.test(s)) return de;
  return s;
};
const hexOk = v => (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v) ? v.replace('#', '').toLowerCase() : undefined);
const iso = d => new Date(d).toISOString().replace('.000Z', 'Z');

/* ---------- ESPN ---------- */
function espnStatus(t) {
  const n = String(t.name || '');
  if (/POSTPON/.test(n)) return 'ppd';
  if (/CANCEL|ABANDON/.test(n)) return 'can';
  if (t.completed) return 'post';
  if (t.state === 'in') return 'in';
  return 'pre';
}
function espnTeam(t) {
  const de = NAMES[t.displayName];
  return {
    n: de ? de[0] : t.displayName, s: de ? de[1] : (t.shortDisplayName || t.displayName),
    a: t.abbreviation || (t.shortDisplayName || t.displayName || '').slice(0, 3).toUpperCase(), c: hexOk(t.color), c2: hexOk(t.alternateColor),
  };
}

async function espnLeague(id) {
  const base = 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + id + '/scoreboard';
  const Y = new Date().getUTCFullYear();
  const first = await getJson(base + '?dates=' + Y + '&limit=1000');
  const season = first.leagues[0].season.year;
  const byYear = new Map([[Y, first]]);
  for (const y of [season - 2, season - 1, season, season + 1]) {
    if (byYear.has(y)) continue;
    await sleep(250);
    byYear.set(y, await getJson(base + '?dates=' + y + '&limit=1000').catch(() => ({ events: [] })));
  }
  const events = new Map();
  for (const j of byYear.values()) for (const e of j.events || []) events.set(e.id, e);

  const teams = {}, matches = [], prev = [];
  for (const e of events.values()) {
    const c = (e.competitions || [])[0];
    if (!c) continue;
    const hc = c.competitors.find(k => k.homeAway === 'home'), ac = c.competitors.find(k => k.homeAway === 'away');
    if (!hc || !ac || !hc.team || !ac.team) continue;
    const st = espnStatus(c.status.type), cur = e.season && e.season.year === season;
    const m = { i: String(e.id), d: iso(e.date), h: String(hc.team.id), a: String(ac.team.id), st };
    if (st === 'post' || st === 'in') { m.hs = Number(hc.score); m.as = Number(ac.score); }
    if (!cur) { if (st === 'post' && Number.isFinite(m.hs)) prev.push(m); continue; }
    teams[m.h] = teams[m.h] || espnTeam(hc.team);
    teams[m.a] = teams[m.a] || espnTeam(ac.team);
    if (c.timeValid === false && st === 'pre') m.tbd = 1;
    if (c.venue && c.venue.fullName) {
      const city = c.venue.address && c.venue.address.city;
      m.v = c.venue.fullName + (city && !c.venue.fullName.includes(city) ? ', ' + city : '');
    }
    const rd = e.season && ROUNDS[e.season.slug];
    if (rd) m.rd = rd;
    if (st === 'post') {
      const ev = [], booked = new Set();
      for (const d of c.details || []) {
        if (d.shootout || !d.team) continue;
        const side = String(d.team.id) === m.h ? 0 : String(d.team.id) === m.a ? 1 : null;
        if (side == null) continue;
        const min = parseInt((d.clock && d.clock.displayValue) || '', 10) || 0;
        const name = ((d.athletesInvolved || [])[0] || {}).displayName || '';
        let type = null;
        if (d.scoringPlay) type = d.ownGoal ? 'o' : d.penaltyKick ? 'p' : 'g';
        else if (d.redCard) type = booked.has(side + name) ? 'yr' : 'r';
        else if (d.yellowCard) { type = 'y'; booked.add(side + name); }
        if (type && (name || type === 'g' || type === 'p' || type === 'o')) ev.push([min, type, side, name]);
      }
      if (ev.length) m.ev = ev;
      const x = [hc, ac].map(k => {
        const s = Object.fromEntries((k.statistics || []).map(q => [q.name, Number(q.displayValue)]));
        return ['possessionPct', 'totalShots', 'shotsOnTarget', 'wonCorners', 'foulsCommitted'].map(n => (Number.isFinite(s[n]) ? s[n] : null));
      });
      if (x[0].some(v => v != null) && (x[0][1] || x[1][1])) m.x = x;
    }
    matches.push(m);
  }
  matches.sort((a, b) => a.d.localeCompare(b.d));

  await sleep(250);
  const sj = await getJson('https://site.api.espn.com/apis/v2/sports/soccer/' + id + '/standings').catch(() => ({}));
  const groups = (sj.children || []).filter(ch => ch.standings && (ch.standings.entries || []).length);
  const table = groups.map(ch => ({
    name: groups.length > 1 ? String(ch.name || '').replace(/^\d{4}-\d{2}\s*/, '') : '',
    rows: ch.standings.entries.map(en => {
      const s = Object.fromEntries((en.stats || []).map(q => [q.name, q.value]));
      const t = String(en.team.id);
      teams[t] = teams[t] || espnTeam(en.team);
      const row = { t, r: s.rank, p: s.gamesPlayed || 0, w: s.wins || 0, d: s.ties || 0, l: s.losses || 0, gf: s.pointsFor || 0, ga: s.pointsAgainst || 0, pts: s.points || 0 };
      if (en.note && en.note.description) { row.note = noteDe(en.note.description, id); row.nc = hexOk(en.note.color); }
      return row;
    }).sort((a, b) => a.r - b.r),
  }));
  const known = new Set(Object.keys(teams));
  const keptPrev = prev.filter(m => known.has(m.h) && known.has(m.a)).sort((a, b) => a.d.localeCompare(b.d));
  return { id, season: season + '/' + String(season + 1).slice(2), updated: iso(Date.now()), teams, table, matches, prev: keptPrev };
}

/* ---------- Schweiz (TheSportsDB) ---------- */
const SWISS = {
  'Basel': { n: 'FC Basel', a: 'FCB', c: 'e2001a', c2: '0a3d91' }, 'Zürich': { n: 'FC Zürich', a: 'FCZ', c: '0055a5', c2: 'ffffff' },
  'Young Boys': { n: 'BSC Young Boys', a: 'YB', c: 'ffd500', c2: '111111' }, 'Grasshoppers': { n: 'Grasshopper Club Zürich', a: 'GC', c: '0064b4', c2: 'ffffff' },
  'Luzern': { n: 'FC Luzern', a: 'FCL', c: '005ca9', c2: 'ffffff' }, 'St. Gallen': { n: 'FC St. Gallen', a: 'FCSG', c: '00a03c', c2: 'ffffff' },
  'Lugano': { n: 'FC Lugano', a: 'LUG', c: '111111', c2: 'ffffff' }, 'Servette': { n: 'Servette FC', a: 'SFC', c: '7b1e3a', c2: 'ffffff' },
  'Sion': { n: 'FC Sion', a: 'SIO', c: 'e2001a', c2: 'ffffff' }, 'Lausanne-Sport': { n: 'FC Lausanne-Sport', s: 'Lausanne', a: 'LS', c: '0060a9', c2: 'ffffff' },
  'Thun': { n: 'FC Thun', a: 'THU', c: 'e2001a', c2: 'ffffff' }, 'Vaduz': { n: 'FC Vaduz', a: 'VAD', c: 'e2001a', c2: 'ffffff' },
  'Winterthur': { n: 'FC Winterthur', a: 'FCW', c: 'e2001a', c2: 'ffffff' }, 'Yverdon-Sport': { n: 'Yverdon-Sport FC', s: 'Yverdon', a: 'YS', c: '00843d', c2: 'ffffff' },
  'Aarau': { n: 'FC Aarau', a: 'FCA', c: '111111', c2: 'ffffff' }, 'Neuchâtel Xamax': { n: 'Neuchâtel Xamax', s: 'Xamax', a: 'XAM', c: 'e2001a', c2: '111111' },
};
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(fc|bsc|sc|club)\b/g, '').replace(/[^a-z0-9]/g, '');

/* Die Quelle erlaubt nur wenige Abfragen pro Minute. Darum wird aus der letzten sui.1.json übernommen, was sich nicht mehr ändert:
   die Vorsaison ganz, und abgeschlossene Runden der laufenden Saison (alle Spiele gespielt, das letzte vor über 5 Tagen).
   Jede abgeschlossene Runde wird trotzdem einmal pro Woche nachgeprüft (Runde modulo 7 = Wochentag); bremst die Quelle dabei,
   bleibt der gespeicherte Stand. Mit FULL=1 wird die laufende Saison ganz neu geholt. Ohne alte Datei: alles neu. */
async function swissLeague(espnIds, old, deadline) {
  const B = 'https://www.thesportsdb.com/api/v1/json/123', ID = 4675, GAP = 2500, opt = { wait429: 65000, deadline };
  const lg = ((await getJson(B + '/lookupleague.php?id=' + ID, opt)).leagues || [])[0] || {};
  const cur = lg.strCurrentSeason;
  if (!/^\d{4}-\d{4}$/.test(cur || '')) throw new Error('Saison unbekannt');
  const y = Number(cur.slice(0, 4)), before = (y - 1) + '-' + y, label = y + '/' + String(y + 1).slice(2);
  if (!old || old.season !== label || !Array.isArray(old.matches) || !old.teams) old = null;
  const teams = {};
  const tid = (id, name) => {
    const k = espnIds.get(norm(name)) || 's' + id;
    if (!teams[k]) { const s = SWISS[name] || {}; teams[k] = { n: s.n || name, s: s.s || name, a: s.a || name.slice(0, 3).toUpperCase(), c: s.c, c2: s.c2 }; }
    return k;
  };
  const count = { got: 0, kept: 0 };
  async function round(s, r, o) {
    await sleep(GAP);
    const out = [], evs = (await getJson(B + '/eventsround.php?id=' + ID + '&r=' + r + '&s=' + s, o || opt)).events || [];
    count.got++;
    for (const e of evs) {
      if (!e.idHomeTeam || !e.idAwayTeam) continue;
      const ts = e.strTimestamp ? e.strTimestamp.replace(/Z?$/, 'Z') : e.dateEvent + 'T' + (e.strTime || '12:00:00') + 'Z';
      const hs = e.intHomeScore == null || e.intHomeScore === '' ? null : Number(e.intHomeScore), as = e.intAwayScore == null || e.intAwayScore === '' ? null : Number(e.intAwayScore);
      const status = String(e.strStatus || '').toUpperCase();
      let st = 'pre';
      if (e.strPostponed === 'yes' || /PST|POSTP/.test(status)) st = 'ppd';
      else if (/CANC|ABD|ABAN/.test(status)) st = 'can';
      else if (hs != null && as != null && /FT|FINISH|AET|PEN|AOT/.test(status)) st = 'post';
      else if (/1H|2H|HT|LIVE/.test(status)) st = 'in';
      out.push({ e, d: iso(ts), st, hs, as });
    }
    return out;
  }

  /* laufende Saison */
  const now = Date.now(), full = !old || process.env.FULL === '1', MAXR = Number(process.env.MAX_ROUNDS || 40);
  let recheck = true;
  const cached = new Map();
  if (old) for (const m of old.matches) { const r = Number(String(m.rd || '').replace(/\D/g, '')); if (r) { if (!cached.has(r)) cached.set(r, []); cached.get(r).push(m); } }
  const settled = r => !full && cached.has(r) && cached.get(r).every(m => m.st === 'post' && now - Date.parse(m.d) > 5 * 86400000);
  const fresh = [], kept = [];
  let empty = 0;
  for (let r = 1; r <= MAXR && empty < 2; r++) {
    let evs = null;
    if (settled(r)) {
      if (recheck && r % 7 === new Date().getUTCDay()) {
        try { evs = await round(cur, r, { tries: 1, no429wait: true, deadline }); if (!evs.length) evs = null; } catch (e) { recheck = false; evs = null; }
      }
      if (!evs) { kept.push(...cached.get(r)); count.kept++; empty = 0; continue; }
    } else evs = await round(cur, r);
    empty = evs.length ? 0 : empty + 1;
    for (const { e, d, st, hs, as } of evs) {
      const m = { i: 's' + e.idEvent, d, h: tid(e.idHomeTeam, e.strHomeTeam), a: tid(e.idAwayTeam, e.strAwayTeam), st, rd: 'Runde ' + r };
      if (st === 'post' || st === 'in') { m.hs = hs; m.as = as; }
      if (e.strVenue) m.v = e.strVenue;
      if (!e.strTime || /^00:00/.test(e.strTime)) { if (st === 'pre') m.tbd = 1; }
      fresh.push(m);
    }
  }
  /* Übernommene Spiele: Vereinsnummern an die neu geholten angleichen (gleicher Vereinsname = gleicher Verein). */
  const byName = new Map(Object.entries(teams).map(([k, t]) => [t.n, k]));
  const fix = k => { const t = old.teams[k]; if (!t) return k; const nk = byName.get(t.n); if (nk) return nk; if (!teams[k]) { teams[k] = t; byName.set(t.n, k); } return k; };
  const matches = fresh.concat(kept.map(m => Object.assign({}, m, { h: fix(m.h), a: fix(m.a) }))).sort((a, b) => a.d.localeCompare(b.d));

  /* Vorsaison für die direkten Duelle */
  let prev;
  if (old && Array.isArray(old.prev) && old.prev.length) prev = old.prev.map(m => Object.assign({}, m, { h: fix(m.h), a: fix(m.a) }));
  else {
    const known = new Map(Object.entries(teams).map(([k, t]) => [t.s, k])), short = n => (SWISS[n] || {}).s || n;
    prev = [];
    let none = 0;
    for (let r = 1; r <= MAXR && none < 2; r++) {
      const evs = await round(before, r);
      none = evs.length ? 0 : none + 1;
      for (const { e, d, st, hs, as } of evs) {
        if (st === 'post' && known.has(short(e.strHomeTeam)) && known.has(short(e.strAwayTeam))) prev.push({ i: 'sp' + e.idEvent, d, h: known.get(short(e.strHomeTeam)), a: known.get(short(e.strAwayTeam)), st: 'post', hs, as });
      }
    }
  }
  prev.sort((a, b) => a.d.localeCompare(b.d));
  const rows = Stats.computeTable(matches.map(m => Object.assign({ t: Date.parse(m.d) }, m)), {})
    .map(r => ({ t: r.t, r: r.r, p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, pts: r.pts }));
  return { id: 'sui.1', season: label, updated: iso(Date.now()), teams, table: [{ name: '', rows }], calc: true, matches, prev, _count: count };
}

/* ---------- Ablauf ---------- */
/* ONLY=espn oder ONLY=sui holt nur einen Teil neu, der Rest behält seine Datei. */
const ONLY = process.env.ONLY || '';
fs.mkdirSync(OUT, { recursive: true });
/* Vor dem Schreiben: Texte säubern (Steuerzeichen weg, höchstens 120 Zeichen) und zählen, was ungewöhnlich aussieht. */
const check = { files: 0, bytes: 0, strings: 0, longest: 0, odd: [] };
function clean(v) {
  if (typeof v === 'string') {
    const t = v.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').slice(0, 120);
    check.strings++; check.longest = Math.max(check.longest, t.length);
    if (/[<>{}\\]|https?:|javascript:/i.test(t) || t.length > 70) { if (check.odd.length < 20) check.odd.push(t); }
    return t;
  }
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[clean(k)] = clean(x); return o; }
  return v;
}
function save(name, obj) {
  const txt = JSON.stringify(clean(obj));
  JSON.parse(txt);
  fs.writeFileSync(path.join(OUT, name), txt);
  check.files++; check.bytes += Buffer.byteLength(txt);
}
const done = [], failed = [], espnIds = new Map(), T0 = Date.now();
async function runEspn(id) {
  try {
    const lg = await espnLeague(id);
    if (!lg.matches.length) throw new Error('keine Spiele');
    if (id.startsWith('uefa.')) for (const [k, t] of Object.entries(lg.teams)) espnIds.set(norm(t.n), k);
    save(id + '.json', lg);
    const played = lg.matches.filter(m => m.st === 'post').length;
    console.log(id.padEnd(18), 'Spiele', String(lg.matches.length).padStart(4), '| gespielt', String(played).padStart(4), '| mit Ereignissen', String(lg.matches.filter(m => m.ev).length).padStart(4),
      '| Tabelle', (lg.table[0] || { rows: [] }).rows.length, '| frühere', lg.prev.length);
    done.push(id);
  } catch (e) { failed.push(id); console.log(id.padEnd(18), 'FEHLER', e.message); }
}
async function runSwiss() {
  try {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(path.join(OUT, 'sui.1.json'), 'utf8')); } catch (e) { /* keine alte Datei: alles neu holen */ }
    const lg = await swissLeague(espnIds, old, Date.now() + 1000 * Number(process.env.SWISS_BUDGET_S || 330));
    const cnt = lg._count; delete lg._count;
    if (!lg.matches.length) throw new Error('keine Spiele');
    save('sui.1.json', lg);
    console.log('sui.1'.padEnd(18), 'Spiele', String(lg.matches.length).padStart(4), '| gespielt', String(lg.matches.filter(m => m.st === 'post').length).padStart(4), '| Tabelle', lg.table[0].rows.length, '| frühere', lg.prev.length,
      '| Runden neu geholt', cnt.got, '| übernommen', cnt.kept);
    done.unshift('sui.1');
  } catch (e) { failed.push('sui.1'); console.log('sui.1'.padEnd(18), 'FEHLER', e.message); }
}
/* Zuerst die Europacups: ihre Vereinsnummern braucht die Schweizer Liga, damit Basel & Co. überall dieselbe Nummer haben. */
const uefa = ESPN_LEAGUES.filter(x => x.startsWith('uefa.')), rest = ESPN_LEAGUES.filter(x => !x.startsWith('uefa.'));
if (ONLY !== 'sui') for (const id of uefa) await runEspn(id);
else for (const id of uefa) {
  try { for (const [k, t] of Object.entries(JSON.parse(fs.readFileSync(path.join(OUT, id + '.json'), 'utf8')).teams)) espnIds.set(norm(t.n), k); } catch (e) { /* Datei fehlt */ }
}
/* Die Schweizer Liga kommt von einem anderen Server und wartet absichtlich zwischen den Abfragen: sie läuft neben den übrigen ESPN-Ligen. */
await Promise.all([
  ONLY === 'espn' ? null : runSwiss(),
  ONLY === 'sui' ? null : (async () => { for (const id of rest) await runEspn(id); })(),
]);

// Immer alle Ligen auflisten: bei einem Teil-Ausfall bleibt die ältere Datei neben der Seite bestehen,
// und die Seite überspringt Ligen, deren Datei fehlt.
const have = ['sui.1', ...ESPN_LEAGUES];
if (done.length) save('index.json', { updated: iso(Date.now()), source: 'ESPN, TheSportsDB', leagues: have, failed });
console.log('\nPrüfung:', check.files, 'Dateien,', check.bytes, 'Bytes,', check.strings, 'Texte, längster', check.longest, 'Zeichen, auffällige Texte:', check.odd.length);
for (const t of check.odd) console.log('  auffällig:', JSON.stringify(t));
console.log('Geschrieben:', fs.readdirSync(OUT).filter(f => f.endsWith('.json')).sort().join(' '));
console.log('\nFertig:', done.length, 'Ligen aktualisiert,', failed.length, 'fehlgeschlagen', failed.join(' '), '| Dauer', Math.round((Date.now() - T0) / 1000), 's');
if (!done.length) process.exit(1);
