/* app.js — Spielplan links, Spiel-Dossier rechts. Die Daten liegen als Dateien unter data/ neben der Seite;
   laufende Spiele und frische Endstände holt die Seite zusätzlich direkt bei ESPN (siehe «Live-Resultate»). */
(function () {
  'use strict';
  const S = self.Stats;
  const $ = id => document.getElementById(id);

  /* ---------- Ligen: zuerst Schweiz und die grossen fünf, dann der Rest ---------- */
  const LEAGUES = [
    { id: 'sui.1', name: 'Super League', c: 'ch', top: true },
    { id: 'eng.1', name: 'Premier League', c: 'en', top: true },
    { id: 'ger.1', name: 'Bundesliga', c: 'de', top: true },
    { id: 'esp.1', name: 'LaLiga', c: 'es', top: true },
    { id: 'ita.1', name: 'Serie A', c: 'it', top: true },
    { id: 'fra.1', name: 'Ligue 1', c: 'fr', top: true },
    { id: 'uefa.champions', name: 'Champions League', c: 'eu', top: true },
    { id: 'uefa.europa', name: 'Europa League', c: 'eu' },
    { id: 'uefa.europa.conf', name: 'Conference League', c: 'eu' },
    { id: 'ger.2', name: '2. Bundesliga', c: 'de' },
    { id: 'eng.2', name: 'Championship', c: 'en' },
    { id: 'ned.1', name: 'Eredivisie', c: 'nl' },
    { id: 'por.1', name: 'Primeira Liga', c: 'pt' },
    { id: 'aut.1', name: 'Bundesliga', c: 'at' },
    { id: 'tur.1', name: 'Süper Lig', c: 'tr' },
  ];
  const COUNTRIES = {
    ch: 'Schweiz', en: 'England', de: 'Deutschland', es: 'Spanien', it: 'Italien', fr: 'Frankreich',
    eu: 'Europa (UEFA)', nl: 'Niederlande', pt: 'Portugal', at: 'Österreich', tr: 'Türkei',
  };
  const LG = new Map(LEAGUES.map((l, i) => [l.id, Object.assign({ order: i }, l)]));

  /* Gelbsperren: nach jeder n-ten Gelben (every) oder bei festen Schwellen (at). Andere Ligen: nur Platzverweise. */
  const YELLOW_RULE = {
    'sui.1': { every: 4 }, 'ger.1': { every: 5 }, 'ger.2': { every: 5 }, 'esp.1': { every: 5 }, 'aut.1': { every: 5 },
    'tur.1': { every: 4 }, 'ita.1': { at: [5, 10, 14, 17, 19] },
    'uefa.champions': { at: [3, 5, 7, 9] }, 'uefa.europa': { at: [3, 5, 7, 9] }, 'uefa.europa.conf': { at: [3, 5, 7, 9] },
  };

  const FLAGS = {
    ch: '<rect width="18" height="13" fill="#d52b1e"/><rect x="7.5" y="2.5" width="3" height="8" fill="#fff"/><rect x="5" y="5" width="8" height="3" fill="#fff"/>',
    en: '<rect width="18" height="13" fill="#fff"/><rect x="7.5" width="3" height="13" fill="#ce1124"/><rect y="5" width="18" height="3" fill="#ce1124"/>',
    de: '<rect width="18" height="13" fill="#ffce00"/><rect width="18" height="8.67" fill="#dd0000"/><rect width="18" height="4.33" fill="#000"/>',
    es: '<rect width="18" height="13" fill="#aa151b"/><rect y="3.25" width="18" height="6.5" fill="#f1bf00"/>',
    it: '<rect width="18" height="13" fill="#fff"/><rect width="6" height="13" fill="#009246"/><rect x="12" width="6" height="13" fill="#ce2b37"/>',
    fr: '<rect width="18" height="13" fill="#fff"/><rect width="6" height="13" fill="#0055a4"/><rect x="12" width="6" height="13" fill="#ef4135"/>',
    eu: '<rect width="18" height="13" fill="#003399"/><g fill="#ffcc00"><circle cx="9" cy="2.6" r=".8"/><circle cx="11.8" cy="3.7" r=".8"/><circle cx="12.9" cy="6.5" r=".8"/><circle cx="11.8" cy="9.3" r=".8"/><circle cx="9" cy="10.4" r=".8"/><circle cx="6.2" cy="9.3" r=".8"/><circle cx="5.1" cy="6.5" r=".8"/><circle cx="6.2" cy="3.7" r=".8"/></g>',
    nl: '<rect width="18" height="13" fill="#21468b"/><rect width="18" height="8.67" fill="#fff"/><rect width="18" height="4.33" fill="#ae1c28"/>',
    pt: '<rect width="18" height="13" fill="#da291c"/><rect width="7" height="13" fill="#046a38"/><circle cx="7" cy="6.5" r="2.2" fill="#ffe900"/>',
    at: '<rect width="18" height="13" fill="#ed2939"/><rect y="4.33" width="18" height="4.33" fill="#fff"/>',
    tr: '<rect width="18" height="13" fill="#e30a17"/><circle cx="7" cy="6.5" r="3.2" fill="#fff"/><circle cx="7.9" cy="6.5" r="2.6" fill="#e30a17"/><circle cx="11.2" cy="6.5" r="1" fill="#fff"/>',
  };
  const flag = c => '<svg class="flag" viewBox="0 0 18 13" aria-hidden="true">' + (FLAGS[c] || '<rect width="18" height="13" fill="#888"/>') + '</svg>';

  /* ---------- kleine Helfer ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const hex = v => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null);
  const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const dayKey = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const keyToDate = k => new Date(Math.floor(k / 10000), (Math.floor(k / 100) % 100) - 1, k % 100);
  const F = {
    time: new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit' }),
    day: new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: 'numeric', month: 'short' }),
    dayLong: new Intl.DateTimeFormat('de-CH', { weekday: 'long', day: 'numeric', month: 'long' }),
    wd: new Intl.DateTimeFormat('de-CH', { weekday: 'short' }),
    mon: new Intl.DateTimeFormat('de-CH', { month: 'short' }),
    stamp: new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    clock: new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
  const two = n => String(n).padStart(2, '0');
  const dm = t => { const d = new Date(t); return two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.'; };
  const dmy = t => dm(t) + String(new Date(t).getFullYear()).slice(2);
  const f1 = v => (v == null || !isFinite(v) ? '–' : v.toFixed(1));
  const f2 = v => (v == null || !isFinite(v) ? '–' : v.toFixed(2));
  const per = (a, b) => (b ? a / b : null);
  const pct = v => (v == null ? '–' : Math.round(v * 100) + '%');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ohne Speicher geht es auch */ } },
  };

  /* ---------- Daten ---------- */
  const DB = { leagues: new Map(), byId: new Map(), byDay: new Map(), all: [], hist: [], teams: new Map(), logos: new Set(), logosDark: new Set(), logoIds: new Map(), updated: null, source: '' };

  async function loadData() {
    const res = await fetch('data/index.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('index');
    const idx = await res.json();
    const files = await Promise.all((idx.leagues || []).map(id =>
      fetch('data/' + id + '.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null)));
    /* Vereinswappen kommen vom Bildserver von ESPN; die Liste sagt, für welche Vereine es eines gibt,
       welche ein eigenes für dunklen Hintergrund haben und welche ESPN-Nummer zu einem Schweizer Schlüssel gehört. */
    const lj = await fetch('logos/index.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    DB.logos = new Set(lj && Array.isArray(lj.ids) ? lj.ids.map(String) : []);
    DB.logosDark = new Set(lj && Array.isArray(lj.dark) ? lj.dark.map(String).filter(k => DB.logos.has(k)) : []);
    DB.logoIds = new Map(Object.entries((lj && lj.espn) || {}).filter(e => /^\d+$/.test(String(e[1]))).map(e => [e[0], String(e[1])]));
    DB.updated = idx.updated ? Date.parse(idx.updated) : null;
    DB.source = idx.source || '';
    for (const lg of files) {
      if (!lg || !lg.id || !Array.isArray(lg.matches)) continue;
      if (!LG.has(lg.id)) LG.set(lg.id, { id: lg.id, name: lg.name || lg.id, c: 'eu', order: LG.size });
      lg.teams = lg.teams || {};
      lg.table = Array.isArray(lg.table) ? lg.table : [];
      lg.rank = new Map();
      for (const g of lg.table) for (const r of g.rows || []) lg.rank.set(r.t, r);
      lg.hasCards = false;
      for (const [tid, t] of Object.entries(lg.teams)) if (!DB.teams.has(tid)) DB.teams.set(tid, t);
      for (const m of lg.matches) {
        m.t = Date.parse(m.d);
        m.k = dayKey(new Date(m.t));
        m.lg = lg.id;
        DB.byId.set(m.i, m);
        if (!DB.byDay.has(m.k)) DB.byDay.set(m.k, []);
        DB.byDay.get(m.k).push(m);
        DB.all.push(m);
        DB.hist.push(m);
        if (!lg.hasCards && m.ev && m.ev.some(e => e[1] === 'y')) lg.hasCards = true;
      }
      for (const m of lg.prev || []) { m.t = Date.parse(m.d); m.lg = lg.id; m.st = 'post'; m.old = true; DB.hist.push(m); }
      lg.matches.sort((a, b) => a.t - b.t);
      DB.leagues.set(lg.id, lg);
    }
  }

  function team(tid, lg) {
    const t = (lg && lg.teams[tid]) || DB.teams.get(tid) || {};
    const n = t.n || 'Team ' + tid;
    let c1 = hex(t.c), c2 = hex(t.c2);
    if (!c1) { let h = 0; for (const ch of String(tid)) h = (h * 31 + ch.charCodeAt(0)) % 360; c1 = null; t._h = h; }
    if (!c2 || c2 === c1) c2 = c1 && lum(c1) > 0.6 ? '#151a24' : '#ffffff';
    const k = String(tid), eid = DB.logos.has(k) ? (/^\d+$/.test(k) ? k : DB.logoIds.get(k) || '') : '';
    return { id: tid, n, s: t.s || n, a: t.a || n.slice(0, 3).toUpperCase(), c1: c1 || 'hsl(' + t._h + ' 55% 42%)', c2,
      logo: eid, logoD: eid && DB.logosDark.has(k) ? eid : '' };
  }
  /* Vereinswappen; hat ein Verein ein eigenes Wappen für dunklen Hintergrund, zeigt das Stylesheet je nach Design das passende.
     Kleine Wappen in der Liste werden klein geladen, das grosse im Dossier grösser. */
  const logoUrl = (eid, dark, px) => 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/' + (dark ? '500-dark' : '500') + '/' + eid + '.png&amp;h=' + px + '&amp;w=' + px;
  const pic = (t, cls, px) => {
    const sz = px > 24 ? 128 : 48, a = '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="' + px + '" height="' + px + '">';
    return t.logoD ? '<img class="' + cls + ' lg-l" src="' + logoUrl(t.logo, false, sz) + a + '<img class="' + cls + ' lg-d" src="' + logoUrl(t.logoD, true, sz) + a
      : '<img class="' + cls + '" src="' + logoUrl(t.logo, false, sz) + a;
  };
  const dot = t => (t.logo ? pic(t, 'tlogo', 18) : '<i class="dot" style="--c1:' + t.c1 + ';--c2:' + t.c2 + '"></i>');
  const crest = t => (t.logo ? pic(t, 'crestimg', 64) : '<span class="crest" style="--c1:' + t.c1 + ';--c2:' + t.c2 + '"></span>');
  /* Fehlt ein Bild doch einmal, bleibt der Platz einfach leer. */
  document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && (t.classList.contains('tlogo') || t.classList.contains('crestimg'))) t.style.visibility = 'hidden'; }, true);

  /* ---------- Zustand ---------- */
  const today = startOfDay(new Date());
  const state = {
    mode: 'day', date: today, league: 'all', listTab: 'matches', matchId: null,
    form: { n: 5, h: 'all', a: 'all', comp: 'lg' }, cmp: 'venue', tbl: 'all', panel: false, country: null, liveOnly: false,
  };
  /* Stand der Live-Abfrage: ok = letzte Abfrage gelungen (null = noch keine), at = Zeitpunkt, hot = Ligen mit laufenden oder gleich beginnenden Spielen. */
  const LIVE = { ok: null, at: 0, hot: 0, busy: false, cold: new Map(), tables: new Map() };
  const isLive = m => m.st === 'in';
  const liveCount = () => { let n = 0; for (const m of DB.all) if (isLive(m)) n++; return n; };
  /* Die Schweizer Super League kommt von TheSportsDB: dort gibt es keine Live-Resultate. */
  const hasLive = m => m.lg !== 'sui.1' && /^\d+$/.test(String(m.i));
  const trail = [];           // vorher geöffnete Spiele, für «Zurück»
  let firstListed = null;     // erstes Spiel der Liste, auf breiten Bildschirmen automatisch geöffnet
  const wide = () => matchMedia('(min-width: 900px)').matches;

  const weekendStart = d => { const w = d.getDay(); return addDays(d, w === 5 ? 0 : w === 6 ? -1 : w === 0 ? -2 : w === 1 ? -3 : 5 - w); };
  const currentDays = () => (state.mode === 'weekend' ? [0, 1, 2, 3].map(i => addDays(state.date, i)) : [state.date]);
  const passLeague = m => state.league === 'all' || m.lg === state.league;
  const matchesOn = k => (DB.byDay.get(k) || []).filter(passLeague);

  function nextDayWithMatches(from, dir) {
    for (let i = 0; i < 120; i++) { const d = addDays(from, i * dir); if (matchesOn(dayKey(d)).length) return d; }
    return null;
  }

  /* ---------- Kopf, Datum, Ligen ---------- */
  function renderFresh() {
    const el = $('fresh');
    if (!DB.updated) { el.textContent = ''; return; }
    const old = Date.now() - DB.updated > 2 * 86400000;
    /* Ligen, deren Abruf beim letzten Lauf scheiterte, behalten ihren älteren Stand: das wird hier gesagt. */
    const stale = [...DB.leagues.values()].filter(l => l.updated && DB.updated - Date.parse(l.updated) > 20 * 3600000).map(l => (LG.get(l.id) || {}).name || l.id);
    let live = '';
    if (LIVE.hot && LIVE.ok) live = '<span class="livenote"><i class="pulse"></i>Live · Stand ' + esc(F.clock.format(LIVE.at)) + '</span> · ';
    else if (LIVE.hot && LIVE.ok === false) live = '<span class="hl">Live-Resultate im Moment nicht erreichbar</span> · ';
    el.innerHTML = live + 'Daten vom ' + esc(F.stamp.format(DB.updated)) + (DB.source ? '<span class="src"> · Quelle: ' + esc(DB.source) + '</span>' : '') + (old ? ' · <span class="hl">älter als zwei Tage</span>' : '')
      + (stale.length ? ' · <span class="hl">älterer Stand: ' + esc(stale.join(', ')) + '</span>' : '');
  }

  function renderDateBar() {
    for (const b of document.querySelectorAll('[data-act="mode"]')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
    const ds = currentDays();
    $('rangeLabel').textContent = state.mode === 'weekend'
      ? F.day.format(ds[0]) + ' – ' + F.day.format(ds[3])
      : (dayKey(state.date) === dayKey(today) ? 'Heute, ' : '') + F.day.format(state.date);
    const sel = new Set(ds.map(dayKey));
    const from = addDays(state.date, -10);
    let html = '';
    for (let i = 0; i < 32; i++) {
      const d = addDays(from, i), k = dayKey(d), n = matchesOn(k).length;
      const cls = ['day'];
      if (sel.has(k)) cls.push('is-sel');
      if (k === dayKey(today)) cls.push('is-today');
      if (d.getDate() === 1) cls.push('is-first-of-month');
      html += '<button type="button" class="' + cls.join(' ') + '" data-act="day" data-k="' + k + '" data-month="' + esc(F.mon.format(d)) + '"'
        + ' aria-pressed="' + sel.has(k) + '" aria-label="' + esc(F.dayLong.format(d)) + ', ' + n + ' Spiele">'
        + '<span class="wd">' + esc(F.wd.format(d).replace('.', '')) + '</span><span class="dn">' + d.getDate() + '</span><span class="cnt">' + (n || '') + '</span></button>';
    }
    const strip = $('days');
    strip.innerHTML = html;
    const s = strip.querySelector('.is-sel');
    if (s) strip.scrollLeft = s.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + s.offsetWidth * (state.mode === 'weekend' ? 2 : 0.5);
  }

  const available = () => LEAGUES.filter(l => DB.leagues.has(l.id));

  function renderLeagues() {
    const av = available(), nLive = liveCount();
    if (!nLive) state.liveOnly = false;
    let html = nLive ? '<button type="button" class="chip livechip" data-act="liveonly" aria-pressed="' + state.liveOnly + '" title="Nur laufende Spiele zeigen"><i class="pulse"></i>Live <b>' + nLive + '</b></button>' : '';
    html += '<button type="button" class="chip" data-act="league" data-id="all" aria-pressed="' + (!state.liveOnly && state.league === 'all') + '">Alle Ligen</button>';
    for (const l of av.filter(l => l.top)) {
      html += '<button type="button" class="chip" data-act="league" data-id="' + l.id + '" aria-pressed="' + (!state.liveOnly && state.league === l.id) + '">' + flag(l.c) + esc(l.name) + '</button>';
    }
    const cur = LG.get(state.league);
    if (cur && !cur.top) html += '<button type="button" class="chip" data-act="league" data-id="' + cur.id + '" aria-pressed="' + !state.liveOnly + '">' + flag(cur.c) + esc(cur.name) + '</button>';
    html += '<button type="button" class="chip more" data-act="panel" aria-expanded="' + state.panel + '">Länder A–Z ' + (state.panel ? '▴' : '▾') + '</button>';
    const bar = $('leagueBar');
    bar.innerHTML = html;
    const act = bar.querySelector('[aria-pressed="true"]');
    if (act) {
      const left = act.offsetLeft - bar.offsetLeft - 16;
      if (left < bar.scrollLeft || left + act.offsetWidth + 32 > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = left;
    }

    const panel = $('countryPanel');
    panel.hidden = !state.panel;
    if (state.panel) {
      const byC = new Map();
      for (const l of av) { if (!byC.has(l.c)) byC.set(l.c, []); byC.get(l.c).push(l); }
      const cs = [...byC.keys()].sort((a, b) => COUNTRIES[a].localeCompare(COUNTRIES[b], 'de'));
      let p = '<h3 class="caps">Land wählen</h3>';
      for (const c of cs) {
        const ls = byC.get(c), single = ls.length === 1, open = state.country === c;
        p += '<button type="button" class="country" data-act="country" data-c="' + c + '"'
          + (single ? ' aria-pressed="' + (state.league === ls[0].id) + '"' : ' aria-expanded="' + open + '"') + '>'
          + flag(c) + esc(COUNTRIES[c]) + '<span class="hint">' + (single ? esc(ls[0].name) : ls.length + ' Ligen ' + (open ? '▴' : '▾')) + '</span></button>';
        if (!single && open) for (const l of ls) p += '<button type="button" class="subleague" data-act="league" data-id="' + l.id + '" aria-pressed="' + (state.league === l.id) + '">' + esc(l.name) + '</button>';
      }
      panel.innerHTML = p;
    }
    const tabs = $('listTabs');
    tabs.hidden = state.league === 'all' || state.liveOnly;
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === state.listTab));
  }

  /* ---------- Spielliste ---------- */
  function rkHtml(lg, tid) { const r = lg.rank.get(tid); return r && r.r ? '<span class="rk">' + r.r + '.</span>' : ''; }

  function rowHtml(m, cur) {
    const lg = DB.leagues.get(m.lg), h = team(m.h, lg), a = team(m.a, lg), played = S.isPlayed(m);
    let time = m.tbd ? 'offen' : F.time.format(m.t), stat = '';
    const live = m.st === 'in', since = Date.now() - m.t;
    if (m.st === 'post') stat = 'beendet';
    else if (live && m.min) { time = m.min; stat = '<i class="pulse"></i>' + (m.goalAt && Date.now() - m.goalAt < GOAL_MS ? 'Tor!' : 'live'); }
    else if (live) stat = 'läuft';
    else if (m.st === 'ppd') { time = '–'; stat = 'verschoben'; }
    else if (m.st === 'can') { time = '–'; stat = 'abgesagt'; }
    /* Angepfiffen, aber noch kein Resultat in den Daten: bei Ligen ohne Live-Quelle (oder wenn sie nicht erreichbar ist) offen sagen, woran man ist. */
    else if (!m.tbd && since > 0 && (!hasLive(m) || LIVE.ok === false)) stat = since < NOLIVE_MS ? 'kein Live' : 'Resultat folgt';
    const showScore = (played || live) && m.hs != null;
    return '<button type="button" class="mrow' + (live ? ' is-live' : '') + (live && m.goalAt && Date.now() - m.goalAt < GOAL_MS ? ' goal' : '') + '" data-act="open" data-id="' + esc(m.i) + '"' + (cur ? ' aria-current="true"' : '')
      + ' aria-label="' + esc(h.n + ' gegen ' + a.n + ', ' + (showScore ? m.hs + ' zu ' + m.as + (live ? ', läuft' + (m.min ? ', ' + m.min : '') : '') : time)) + '">'
      + '<span class="mtime">' + esc(time) + '<span class="mstat">' + stat + '</span></span>'
      + '<span class="mteams">'
      + '<span class="mt' + (played && m.hs > m.as ? ' won' : '') + '">' + dot(h) + '<span class="tn">' + esc(h.s) + '</span>' + rkHtml(lg, m.h) + '</span>'
      + '<span class="mt' + (played && m.as > m.hs ? ' won' : '') + '">' + dot(a) + '<span class="tn">' + esc(a.s) + '</span>' + rkHtml(lg, m.a) + '</span>'
      + '</span><span class="mscore">' + (showScore ? '<b>' + m.hs + '</b><b>' + m.as + '</b>' : '') + '</span></button>';
  }

  function renderList() {
    const el = $('matchList');
    firstListed = null;
    if (state.liveOnly) {
      /* Nur laufende Spiele, über alle Ligen und unabhängig vom gewählten Tag. */
      const ms = DB.all.filter(isLive).sort((x, y) => LG.get(x.lg).order - LG.get(y.lg).order || x.t - y.t), shown = shownId();
      let html = '', lastLg = null;
      for (const m of ms) {
        if (m.lg !== lastLg) {
          const l = LG.get(m.lg);
          html += '<div class="lghead">' + flag(l.c) + '<span class="caps">' + esc(l.name) + '</span><span class="cty">' + esc(COUNTRIES[l.c] || '') + '</span></div>';
          lastLg = m.lg;
        }
        if (!firstListed) firstListed = m.i;
        html += rowHtml(m, m.i === shown);
      }
      el.innerHTML = html || '<div class="empty"><p>Im Moment läuft kein Spiel.</p></div>';
      return;
    }
    if (state.league !== 'all' && state.listTab === 'table') {
      const lg = DB.leagues.get(state.league);
      el.innerHTML = '<div style="padding:10px 16px 0">' + scopeSeg('tbl', state.tbl) + '</div><div style="padding:8px 10px">' + tableHtml(lg, { scope: state.tbl }) + '</div>';
      firstListed = (matchesOn(dayKey(state.date))[0] || {}).i || null;
      return;
    }
    const shown = shownId();
    let html = '', total = 0;
    for (const d of currentDays()) {
      const ms = matchesOn(dayKey(d)).slice().sort((x, y) => LG.get(x.lg).order - LG.get(y.lg).order || x.t - y.t);
      if (!ms.length) continue;
      if (state.mode === 'weekend') html += '<h2 class="dayhead">' + esc(F.dayLong.format(d)) + '</h2>';
      let lastLg = null;
      for (const m of ms) {
        if (m.lg !== lastLg) {
          const l = LG.get(m.lg);
          html += '<button type="button" class="lghead" data-act="league" data-id="' + l.id + '" title="Nur ' + esc(l.name) + ' zeigen">' + flag(l.c)
            + '<span class="caps">' + esc(l.name) + '</span><span class="cty">' + esc(COUNTRIES[l.c] || '') + '</span></button>';
          lastLg = m.lg;
        }
        if (!firstListed) firstListed = m.i;
        html += rowHtml(m, m.i === shown);
        total++;
      }
    }
    if (!total) {
      const base = state.mode === 'weekend' ? addDays(state.date, 4) : addDays(state.date, 1);
      const nx = nextDayWithMatches(base, 1), pv = nextDayWithMatches(addDays(state.date, -1), -1);
      html = '<div class="empty"><p>' + (state.mode === 'weekend' ? 'An diesem Wochenende' : 'An diesem Tag') + ' sind keine Spiele angesetzt.</p>'
        + (nx ? '<button type="button" class="jump" data-act="day" data-k="' + dayKey(nx) + '">Nächste Spiele: ' + esc(F.day.format(nx)) + ' ›</button> ' : '')
        + (pv ? '<button type="button" class="jump" data-act="day" data-k="' + dayKey(pv) + '">‹ Letzte Spiele: ' + esc(F.day.format(pv)) + '</button>' : '') + '</div>';
    }
    el.innerHTML = html;
  }

  /* ---------- Bausteine ---------- */
  function scopeSeg(act, cur, extra) {
    const opts = [['all', 'Gesamt'], ['home', 'Heim'], ['away', 'Auswärts']];
    return '<span class="seg small" role="group">' + opts.map(o =>
      '<button type="button" data-act="' + act + '" data-v="' + o[0] + '"' + (extra || '') + ' aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>').join('') + '</span>';
  }

  function tableHtml(lg, o) {
    o = o || {};
    const hi = o.hi || {};
    const official = (!o.scope || o.scope === 'all') && o.before == null && lg.table.length;
    const groups = official ? lg.table : [{ name: '', rows: S.computeTable(lg.matches, { scope: o.scope === 'all' ? null : o.scope, before: o.before }) }];
    let html = '', zones = new Map();
    for (const g of groups) {
      if (g.name && groups.length > 1) html += '<h3 class="caps" style="margin:10px 6px 2px">' + esc(g.name) + '</h3>';
      html += '<div class="tw"><table><thead><tr><th>#</th><th class="t">Team</th><th title="Spiele">Sp</th><th title="Siege">S</th><th title="Unentschieden">U</th><th title="Niederlagen">N</th><th>Tore</th><th title="Tordifferenz">Diff</th><th title="Punkte">Pkt</th></tr></thead><tbody>';
      for (const r of g.rows || []) {
        const t = team(r.t, lg), z = official && hex(r.nc), diff = r.gf - r.ga;
        if (z && r.note) zones.set(r.note, z);
        html += '<tr class="' + (hi[r.t] ? 'is-' + hi[r.t] : '') + '"><td' + (z && !hi[r.t] ? ' class="zone" style="--z:' + z + '"' : '') + '>' + r.r + '</td>'
          + '<td class="t"><span class="tname2">' + dot(t) + esc(t.s) + '</span></td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td>'
          + '<td>' + r.gf + ':' + r.ga + '</td><td>' + (diff > 0 ? '+' : '') + diff + '</td><td class="pts">' + r.pts + '</td></tr>';
      }
      html += '</tbody></table></div>';
    }
    if (zones.size) html += '<div class="legend" style="padding:0 6px">' + [...zones].map(z => '<span><i class="key" style="--k:' + z[1] + '"></i>' + esc(z[0]) + '</span>').join('') + '</div>';
    if (!official || lg.calc) html += '<p class="note" style="padding:0 6px">Aus den Resultaten gerechnet' + (o.before != null ? ', Stand vor diesem Spiel' : '') + '. Punktabzüge sind nicht berücksichtigt.</p>';
    return html;
  }

  const chip = (m, tid) => {
    const o = S.outcome(m, tid), opp = team(m.h === tid ? m.a : m.h);
    return '<span class="fchip ' + o + '" data-tip="' + esc(dm(m.t) + ' ' + (m.h === tid ? 'H' : 'A') + ' ' + opp.s + ' ' + S.goalsFor(m, tid) + ':' + S.goalsAgainst(m, tid)) + '">' + o + '</span>';
  };

  /* Wer hat den besseren Wert? dir: 1 = höher ist besser, -1 = tiefer ist besser, 0 = keine Wertung. */
  function better(l, r, dir) {
    if (!dir || l == null || r == null || l === r) return [false, false];
    return (l > r) === (dir > 0) ? [true, false] : [false, true];
  }
  const mark = (txt, on) => (on ? '<span class="hl">' + txt + '</span>' : txt);

  function cmpRow(label, l, r, fmt, dir, max) {
    const b = better(l, r, dir), top = max || Math.max(l || 0, r || 0) || 1;
    const w = v => (v == null ? 0 : Math.max(0, Math.min(100, (v / top) * 100))).toFixed(1);
    return '<div class="cmprow"><div class="v l">' + mark(fmt(l), b[0]) + '</div><div class="bar l"><i style="width:' + w(l) + '%"></i></div>'
      + '<div class="lab">' + label + '</div><div class="bar r"><i style="width:' + w(r) + '%"></i></div><div class="v">' + mark(fmt(r), b[1]) + '</div></div>';
  }

  /* ---------- Dossier ---------- */
  const shownId = () => state.matchId || (wide() ? firstListed : null);

  function renderDetail() {
    const el = $('detail'), id = shownId(), m = id && DB.byId.get(id);
    $('app').dataset.view = state.matchId ? 'detail' : 'list';
    if (!m) { el.innerHTML = '<p class="empty">Wähle links ein Spiel aus, um die Statistik beider Teams zu sehen.</p>'; return; }
    const lg = DB.leagues.get(m.lg), meta = LG.get(m.lg), H = team(m.h, lg), A = team(m.a, lg);
    const played = S.isPlayed(m), cut = m.t;
    const mH = S.teamMatches(lg.matches, m.h, { before: cut }), mA = S.teamMatches(lg.matches, m.a, { before: cut });
    const rec = {
      h: { all: S.record(mH, m.h), home: S.record(mH.filter(x => x.h === m.h), m.h), away: S.record(mH.filter(x => x.a === m.h), m.h) },
      a: { all: S.record(mA, m.a), home: S.record(mA.filter(x => x.h === m.a), m.a), away: S.record(mA.filter(x => x.a === m.a), m.a) },
    };
    /* Rang: vor dem Anpfiff die offizielle Tabelle, bei gespielten Partien der gerechnete Stand davor. */
    let rkH, rkA;
    if (played) {
      const tb = S.computeTable(lg.matches, { before: cut });
      rkH = (tb.find(r => r.t === m.h && r.p) || {}).r; rkA = (tb.find(r => r.t === m.a && r.p) || {}).r;
    } else { rkH = (lg.rank.get(m.h) || {}).r; rkA = (lg.rank.get(m.a) || {}).r; }

    let html = '';
    html += '<button type="button" class="back' + (trail.length ? ' show' : '') + '" data-act="back">‹ ' + (trail.length ? 'Zurück zum vorherigen Spiel' : 'Zum Spielplan') + '</button>';
    html += '<div class="dmeta"><span class="lg">' + flag(meta.c) + esc(meta.name) + '</span>' + (m.rd ? '<span>' + esc(m.rd) + '</span>' : '')
      + '<span>' + esc(F.dayLong.format(m.t)) + '</span>' + (m.v ? '<span>' + esc(m.v) + '</span>' : '') + '</div>';

    const side = (t, cls, rk, r, role) => '<div class="side ' + cls + '">' + crest(t)
      + '<span class="tname">' + esc(t.n) + '</span><span class="tsub role"><i class="key ' + cls + '"></i>' + role + '</span>'
      + '<span class="tsub">' + (rk ? rk + '. Platz · ' : '') + r.pts + ' Pkt. aus ' + r.p + ' Sp.</span></div>';
    html += '<div class="vs">' + side(H, 'home', rkH, rec.h.all, 'Heim')
      + '<div class="kick' + (isLive(m) ? ' is-live' : '') + '" id="kick">' + kickHtml(m) + '</div>'
      + side(A, 'away', rkA, rec.a.all, 'Auswärts') + '</div>';

    const hasEv = lg.matches.some(x => x.ev && x.ev.length), showEv = (played || isLive(m)) && m.ev && m.ev.length;
    const secs = [['blick', 'Überblick'], ['form', 'Letzte Spiele'], ['bilanz', 'Saisonbilanz'], ['duelle', 'Direkte Duelle'], ['ausfall', 'Verletzt & gesperrt']];
    if (showEv) secs.unshift(['verlauf', 'Spielverlauf']);
    if (hasEv) secs.push(['tore', 'Tore & Karten']);
    secs.push(['tabelle', 'Tabelle']);
    html += '<nav class="secnav" aria-label="Abschnitte">' + secs.map(s => '<button type="button" data-act="sec" data-s="' + s[0] + '">' + s[1] + '</button>').join('') + '</nav>';

    if (showEv) html += secVerlauf(m, H, A);
    html += secGlance(m, lg, H, A, rec, rkH, rkA, mH, mA, played);
    html += secForm(m, lg, H, A);
    html += secBilanz(m, H, A, rec, mH, mA);
    html += secDuelle(m, H, A);
    html += secAusfall(m, lg, H, A, mH, mA, played);
    if (hasEv) html += secTore(m, H, A, mH, mA);
    html += '<section class="sec" id="sec-tabelle"><h2>Tabelle <span class="aside">' + scopeSeg('tbl', state.tbl) + '</span></h2><div class="panel" style="padding:8px">'
      + tableHtml(lg, { scope: state.tbl, hi: { [m.h]: 'home', [m.a]: 'away' } }) + '</div></section>';
    el.innerHTML = html;
    el.dataset.sig = detailSig(m);
  }

  /* Grosse Anzeige in der Mitte: Anspielzeit, Zwischenstand mit Spielminute oder Endstand. */
  function kickHtml(m) {
    const played = S.isPlayed(m), live = isLive(m), since = Date.now() - m.t;
    let sub;
    if (m.st === 'ppd') sub = 'verschoben';
    else if (m.st === 'can') sub = 'abgesagt';
    else if (live) sub = m.min ? '<span class="livenote"><i class="pulse"></i>live · ' + esc(m.min) + '</span>' : 'läuft, Stand beim Datenabruf';
    else if (played) sub = 'Endstand';
    else if (m.tbd) sub = 'Anspielzeit offen';
    else if (since > 0 && (!hasLive(m) || LIVE.ok === false)) sub = since < NOLIVE_MS ? 'Anpfiff · kein Live-Resultat' : 'Anpfiff · Resultat folgt';
    else sub = 'Anpfiff';
    return '<div class="big">' + ((played || live) && m.hs != null ? m.hs + ':' + m.as : m.tbd ? '–:–' : esc(F.time.format(m.t))) + '</div><div class="sub">' + sub + '</div>';
  }
  /* Woran sich zeigt, ob das Dossier wegen neuer Live-Daten neu aufgebaut werden muss (die Spielminute allein zählt nicht). */
  const detailSig = m => [m.i, m.st, m.hs, m.as, m.ev ? m.ev.length : 0].join('|');

  function secGlance(m, lg, H, A, rec, rkH, rkA, mH, mA, played) {
    const rh = rec.h.all, ra = rec.a.all;
    const row = (label, l, r, fmt, dir) => { const b = better(l, r, dir); return '<div class="gv l num">' + mark(fmt(l), b[0]) + '</div><div class="gl">' + label + '</div><div class="gv num">' + mark(fmt(r), b[1]) + '</div>'; };
    const dash = v => (v == null ? '–' : String(v));
    let g = '<div class="glance">';
    g += row('Tabellenplatz', rkH, rkA, v => (v == null ? '–' : v + '.'), -1);
    g += row('Punkte pro Spiel', per(rh.pts, rh.p), per(ra.pts, ra.p), f2, 1);
    g += row('Tore pro Spiel', per(rh.gf, rh.p), per(ra.gf, ra.p), f2, 1);
    g += row('Gegentore pro Spiel', per(rh.ga, rh.p), per(ra.ga, ra.p), f2, -1);
    g += row('Tordifferenz', rh.p ? rh.gf - rh.ga : null, ra.p ? ra.gf - ra.ga : null, v => (v == null ? '–' : (v > 0 ? '+' : '') + v), 1);
    g += '<div class="formrow l">' + mH.slice(-5).map(x => chip(x, m.h)).join('') + '</div><div class="gl">Letzte 5<small>neuestes rechts</small></div><div class="formrow">' + mA.slice(-5).map(x => chip(x, m.a)).join('') + '</div>';
    g += '</div>';

    /* Rechenmodell */
    const avg = S.leagueAverages(lg.matches, m.t);
    let model;
    if (avg.n < 12 || rec.h.home.p < 2 || rec.a.away.p < 2) {
      model = '<p class="note">Für das Rechenmodell sind noch zu wenige Spiele gespielt.</p>';
    } else {
      const xg = S.expectedGoals(rec.h.home, rec.a.away, avg), p = S.poisson(xg.home, xg.away);
      const seg = (cls, v, lab, name) => '<div class="' + cls + '" style="flex:' + Math.max(v, 0.001).toFixed(4) + '" data-tip="' + esc(name + ': ' + pct(v)) + '">' + (v >= 0.13 ? lab + ' ' + pct(v) : v >= 0.07 ? pct(v) : '') + '</div>';
      model = '<div class="segbar" role="img" aria-label="' + esc('Sieg ' + H.s + ' ' + pct(p.p1) + ', Unentschieden ' + pct(p.px) + ', Sieg ' + A.s + ' ' + pct(p.p2)) + '">'
        + seg('s1', p.p1, '1', 'Sieg ' + H.s) + seg('sx', p.px, 'X', 'Unentschieden') + seg('s2', p.p2, '2', 'Sieg ' + A.s) + '</div>'
        + '<div class="legend"><span><i class="key home"></i>1 · Sieg ' + esc(H.s) + ' ' + pct(p.p1) + '</span><span><i class="key neutral"></i>X · Unentschieden ' + pct(p.px) + '</span><span><i class="key away"></i>2 · Sieg ' + esc(A.s) + ' ' + pct(p.p2) + '</span></div>'
        + '<div class="facts">'
        + '<div class="fact"><span class="caps">Erwartete Tore</span><span class="v">' + f1(xg.home) + ' : ' + f1(xg.away) + '</span></div>'
        + '<div class="fact"><span class="caps">Häufigste Resultate</span><span class="v">' + p.top.slice(0, 3).map(s => s.h + ':' + s.a + ' <small>' + pct(s.p) + '</small>').join(' · ') + '</span></div>'
        + '<div class="fact"><span class="caps">Über 2.5 Tore</span><span class="v">' + pct(p.o25) + '</span></div>'
        + '<div class="fact"><span class="caps">Beide treffen</span><span class="v">' + pct(p.btts) + '</span></div></div>'
        + '<p class="note">Rechenmodell (Poisson) aus den Heimspielen von ' + esc(H.s) + ' und den Auswärtsspielen von ' + esc(A.s) + ' in dieser Saison. Verletzte, Sperren und Aufstellung fliessen nicht ein.</p>';
    }
    return '<section class="sec" id="sec-blick"><h2>Überblick' + (played ? ' <span class="aside">Stand vor diesem Spiel</span>' : '') + '</h2><div class="panel">' + g
      + '<div class="model"><h3 class="caps" style="margin-bottom:6px">Tendenz laut Rechenmodell</h3>' + model + '</div></div></section>';
  }

  function secForm(m, lg, H, A) {
    const f = state.form;
    const multi = DB.all.some(x => x.lg !== m.lg && (x.h === m.h || x.a === m.h || x.h === m.a || x.a === m.a));
    const src = f.comp === 'all' && multi ? DB.all : lg.matches;
    const col = (t, tid, scope, key) => {
      const ms = S.teamMatches(src, tid, { scope: scope === 'all' ? null : scope, before: m.t }).slice(-f.n).reverse();
      const r = S.record(ms, tid);
      let h = '<div class="panel formcol"><h3>' + dot(t) + esc(t.s) + '</h3>' + scopeSeg('fscope', scope, ' data-side="' + key + '"');
      h += '<div class="formsum"><span class="formrow" style="display:inline-flex;gap:3px">' + ms.slice().reverse().map(x => chip(x, tid)).join('') + '</span>'
        + '<span><b>' + r.w + '</b> S · <b>' + r.d + '</b> U · <b>' + r.l + '</b> N</span><span>Tore <b>' + r.gf + ':' + r.ga + '</b></span><span><b>' + r.pts + '</b> Pkt.</span></div>';
      if (!ms.length) h += '<p class="note">Noch keine Spiele in dieser Auswahl.</p>';
      for (const x of ms) {
        const home = x.h === tid, opp = team(home ? x.a : x.h), o = S.outcome(x, tid);
        h += '<button type="button" class="lm" data-act="open" data-via="detail" data-id="' + esc(x.i) + '"><span class="dt">' + dm(x.t) + '</span><span class="ha" title="' + (home ? 'Heimspiel' : 'Auswärtsspiel') + '">' + (home ? 'H' : 'A') + '</span>'
          + '<span class="opp">' + esc(opp.s) + (x.lg !== m.lg ? ' <small>' + esc(LG.get(x.lg).name) + '</small>' : '') + '</span>'
          + '<span class="sc">' + S.goalsFor(x, tid) + ':' + S.goalsAgainst(x, tid) + '</span><span class="fchip ' + o + '">' + o + '</span></button>';
      }
      return h + '</div>';
    };
    let c = '<div class="controls"><span class="ctl"><span class="lbl">Anzahl</span><span class="seg small" role="group">'
      + [5, 10].map(n => '<button type="button" data-act="fn" data-v="' + n + '" aria-pressed="' + (f.n === n) + '">Letzte ' + n + '</button>').join('') + '</span></span>';
    if (multi) c += '<span class="ctl"><span class="lbl">Wettbewerb</span><span class="seg small" role="group">'
      + '<button type="button" data-act="fcomp" data-v="lg" aria-pressed="' + (f.comp !== 'all') + '">' + esc(LG.get(m.lg).name) + '</button>'
      + '<button type="button" data-act="fcomp" data-v="all" aria-pressed="' + (f.comp === 'all') + '">Alle geladenen</button></span></span>';
    c += '</div>';
    return '<section class="sec" id="sec-form"><h2>Letzte Spiele <span class="aside">Resultat aus Sicht des Teams · H Heim, A Auswärts</span></h2>' + c
      + '<div class="two">' + col(H, m.h, f.h, 'h') + col(A, m.a, f.a, 'a') + '</div></section>';
  }

  function secBilanz(m, H, A, rec, mH, mA) {
    const venue = state.cmp === 'venue';
    const l = venue ? rec.h.home : rec.h.all, r = venue ? rec.a.away : rec.a.all;
    let c = '<div class="controls"><span class="seg small" role="group">'
      + '<button type="button" data-act="cmp" data-v="venue" aria-pressed="' + venue + '">Heim gegen Auswärts</button>'
      + '<button type="button" data-act="cmp" data-v="all" aria-pressed="' + !venue + '">Ganze Saison</button></span></div>';
    c += '<div class="panel"><div class="cmphead"><span><i class="key home"></i>' + esc(H.s) + (venue ? ' zu Hause' : '') + ' · ' + l.p + ' Sp.</span><span>' + esc(A.s) + (venue ? ' auswärts' : '') + ' · ' + r.p + ' Sp.<i class="key away"></i></span></div><div class="cmp">';
    c += cmpRow('Punkte pro Spiel', per(l.pts, l.p), per(r.pts, r.p), f2, 1, 3);
    c += cmpRow('Tore pro Spiel', per(l.gf, l.p), per(r.gf, r.p), f2, 1);
    c += cmpRow('Gegentore pro Spiel', per(l.ga, l.p), per(r.ga, r.p), f2, -1);
    c += cmpRow('Siege', per(l.w, l.p), per(r.w, r.p), pct, 1, 1);
    c += cmpRow('Zu null gespielt', per(l.cs, l.p), per(r.cs, r.p), pct, 1, 1);
    c += cmpRow('Ohne eigenes Tor', per(l.fts, l.p), per(r.fts, r.p), pct, -1, 1);
    c += cmpRow('Beide Teams treffen', per(l.btts, l.p), per(r.btts, r.p), pct, 0, 1);
    c += cmpRow('Über 2.5 Tore', per(l.o25, l.p), per(r.o25, r.p), pct, 0, 1);
    const sh = venue ? mH.filter(x => x.h === m.h) : mH, sa = venue ? mA.filter(x => x.a === m.a) : mA;
    const xh = S.avgMatchStats(sh, m.h), xa = S.avgMatchStats(sa, m.a);
    if (xh && xa) {
      c += cmpRow('Schüsse pro Spiel', xh.for[1], xa.for[1], f1, 1);
      c += cmpRow('Schüsse aufs Tor', xh.for[2], xa.for[2], f1, 1);
      c += cmpRow('Zugelassene Schüsse', xh.against[1], xa.against[1], f1, -1);
      c += cmpRow('Ecken pro Spiel', xh.for[3], xa.for[3], f1, 0);
      c += cmpRow('Ballbesitz', xh.for[0] == null ? null : xh.for[0] / 100, xa.for[0] == null ? null : xa.for[0] / 100, pct, 0, 1);
    }
    c += '</div><p class="note">Gelb markiert ist der bessere Wert. Bei «Beide Teams treffen», «Über 2.5 Tore», Ecken und Ballbesitz gibt es keine Wertung.</p></div>';

    const tbl = (t, rr, ctx, cls) => {
      const cols = [['all', 'Gesamt'], ['home', 'Heim'], ['away', 'Auswärts']];
      const line = (k, fn) => '<tr><td class="k">' + k + '</td>' + cols.map(cc => '<td' + (cc[0] === ctx ? ' class="ctx"' : '') + '>' + fn(rr[cc[0]]) + '</td>').join('') + '</tr>';
      return '<div class="panel bil"><h3><i class="key ' + cls + '"></i>' + esc(t.s) + '</h3><div class="tw"><table><thead><tr><th class="k"></th>'
        + cols.map(cc => '<th' + (cc[0] === ctx ? ' class="ctx"' : '') + '>' + cc[1] + '</th>').join('') + '</tr></thead><tbody>'
        + line('Spiele', x => x.p) + line('Siege', x => x.w) + line('Unentschieden', x => x.d) + line('Niederlagen', x => x.l)
        + line('Punkte', x => x.pts) + line('Tore geschossen', x => x.gf) + line('Tore erhalten', x => x.ga)
        + line('Tore pro Spiel', x => f2(per(x.gf, x.p))) + line('Gegentore pro Spiel', x => f2(per(x.ga, x.p)))
        + line('Zu null', x => x.cs) + line('Ohne eigenes Tor', x => x.fts) + line('Beide treffen', x => pct(per(x.btts, x.p))) + line('Über 2.5 Tore', x => pct(per(x.o25, x.p)))
        + '</tbody></table></div></div>';
    };
    return '<section class="sec" id="sec-bilanz"><h2>Saisonbilanz</h2>' + c
      + '<div class="two" style="margin-top:14px">' + tbl(H, rec.h, 'home', 'home') + tbl(A, rec.a, 'away', 'away') + '</div>'
      + '<p class="note">Gelb hinterlegt ist die Spalte, die zu diesem Spiel passt: ' + esc(H.s) + ' zu Hause, ' + esc(A.s) + ' auswärts.</p></section>';
  }

  function secDuelle(m, H, A) {
    const ms = S.h2h(DB.hist, m.h, m.a, m.t).slice(0, 10);
    let body;
    if (!ms.length) body = '<p class="note">In den geladenen Daten gibt es kein früheres Duell dieser Teams.</p>';
    else {
      let w = 0, d = 0, l = 0;
      for (const x of ms) { const o = S.outcome(x, m.h); if (o === 'S') w++; else if (o === 'U') d++; else l++; }
      const seg = (cls, v, name) => (v ? '<div class="' + cls + '" style="flex:' + v + '" data-tip="' + esc(name + ': ' + v) + '">' + v + '</div>' : '');
      body = '<div class="segbar" role="img" aria-label="' + esc(w + ' Siege ' + H.s + ', ' + d + ' Unentschieden, ' + l + ' Siege ' + A.s) + '">' + seg('s1', w, 'Siege ' + H.s) + seg('sx', d, 'Unentschieden') + seg('s2', l, 'Siege ' + A.s) + '</div>'
        + '<div class="legend"><span><i class="key home"></i>Siege ' + esc(H.s) + '</span><span><i class="key neutral"></i>Unentschieden</span><span><i class="key away"></i>Siege ' + esc(A.s) + '</span></div><div style="margin-top:10px">';
      for (const x of ms) {
        const hh = team(x.h), aa = team(x.a), o = S.outcome(x, m.h);
        body += '<div class="lm" style="grid-template-columns:62px minmax(0,1fr) auto 21px"><span class="dt">' + dmy(x.t) + '</span><span class="opp">' + esc(hh.s) + ' – ' + esc(aa.s)
          + (x.lg !== m.lg ? ' <small>' + esc(LG.get(x.lg).name) + '</small>' : '') + '</span><span class="sc">' + x.hs + ':' + x.as + '</span><span class="fchip ' + o + '" title="aus Sicht von ' + esc(H.s) + '">' + o + '</span></div>';
      }
      body += '</div><p class="note">S, U, N aus Sicht von ' + esc(H.s) + '. Enthalten sind die Liga- und Europacup-Spiele aus den geladenen Saisons.</p>';
    }
    return '<section class="sec" id="sec-duelle"><h2>Direkte Duelle</h2><div class="panel">' + body + '</div></section>';
  }

  function secAusfall(m, lg, H, A, mH, mA, played) {
    const rule = YELLOW_RULE[m.lg];
    const col = (t, tid, ms, cls) => {
      const fromData = ((lg.abs || {})[tid] || []).map(a => ({ name: a.n, kind: a.k === 'sus' ? 'sus' : a.k === 'dbt' ? 'dbt' : 'inj', why: a.why || '', ret: a.ret || '' }));
      const calc = lg.hasCards ? S.suspensions(ms, tid, rule) : [];
      let h = '<div><h3 class="caps" style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="key ' + cls + '"></i>' + esc(t.s) + '</h3><div class="abs">';
      for (const a of fromData) h += absRow(a.kind, a.name, a.why, a.ret);
      for (const s of calc) if (!fromData.some(a => a.name === s.name)) h += absRow('sus', s.name, s.why + ' (aus den Kartendaten gerechnet)', '');
      if (!fromData.length && !calc.length) h += '<p class="note" style="margin:0">' + (lg.hasCards || lg.abs ? 'Keine Sperre oder Verletzung in den Daten.' : 'Zu dieser Liga liegen keine Kartendaten vor.') + '</p>';
      return h + '</div></div>';
    };
    let body = lg.hasCards || lg.abs ? '<div class="two">' + col(H, m.h, mH, 'home') + col(A, m.a, mA, 'away') + '</div>'
      : '<p class="note" style="margin:0">Für die ' + esc(LG.get(m.lg).name) + ' liefert die Datenquelle keine Karten und keine Verletztenliste.' + (played ? '' : ' Nutze dafür die Websuche hier unten.') + '</p>';
    if (lg.hasCards) body += '<p class="note">Sperren sind aus den Karten der Liga gerechnet: Platzverweis im letzten Spiel' + (rule ? ' oder Gelbsperre nach der Regel dieser Liga' : '') + '. Einsprachen und Sperren aus anderen Wettbewerben fehlen, darum ohne Gewähr.</p>';
    /* Aktuelle Verletzte kennt die Datenquelle nicht: ein Knopf öffnet dafür eine Websuche in einem neuen Tab. */
    if (!played) body += '<div class="websearch"><div class="row"><a class="btn ghost" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q='
      + encodeURIComponent(H.n + ' ' + A.n + ' Verletzte Gesperrte Ausfälle') + '">Ausfälle im Web suchen ↗</a><span class="note" style="margin:0">Öffnet eine Websuche nach Verletzten und Gesperrten beider Teams.</span></div></div>';
    return '<section class="sec" id="sec-ausfall"><h2>Verletzt &amp; gesperrt</h2><div class="panel">' + body + '</div></section>';
  }
  function absRow(kind, name, why, ret) {
    const lab = kind === 'sus' ? 'Gesperrt' : kind === 'dbt' ? 'Fraglich' : 'Verletzt';
    return '<div class="absrow"><span class="tag ' + kind + '">' + lab + '</span><span>' + esc(name) + (why || ret ? ' <small>' + esc([why, ret].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></div>';
  }

  function secTore(m, H, A, mH, mA) {
    const gh = S.goalMinutes(mH, m.h), ga = S.goalMinutes(mA, m.a);
    const top = Math.max(1, ...gh.for, ...gh.against, ...ga.for, ...ga.against);
    const chart = (t, g, cls) => {
      let h = '<div class="panel gmwrap ' + cls + '"><h3 class="caps" style="display:flex;align-items:center;gap:6px;margin-bottom:8px">' + esc(t.s) + ' · Tore nach Spielminute</h3><div class="gm">';
      for (let i = 0; i < 6; i++) {
        h += '<div class="col" data-tip="' + esc('Minute ' + S.BUCKETS[i] + ': ' + g.for[i] + ' geschossen, ' + g.against[i] + ' erhalten') + '"><span class="n">' + (g.for[i] || '') + '</span>'
          + '<div class="up"><i style="height:' + ((g.for[i] / top) * 100).toFixed(1) + '%"></i></div><div class="down"><i style="height:' + ((g.against[i] / top) * 100).toFixed(1) + '%"></i></div>'
          + '<span class="n">' + (g.against[i] || '') + '</span><span class="bl">' + S.BUCKETS[i] + '</span></div>';
      }
      return h + '</div><div class="legend"><span><i class="key ' + cls + '"></i>geschossen (nach oben)</span><span><i class="key neutral"></i>erhalten (nach unten)</span></div></div>';
    };
    const people = (t, ms, tid, cls) => {
      const sc = S.scorers(ms, tid).slice(0, 6), cd = S.cards(ms, tid).slice(0, 6);
      let h = '<div class="panel"><h3 class="caps" style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="key ' + cls + '"></i>' + esc(t.s) + ' · Torschützen</h3>';
      h += sc.length ? '<div class="plist">' + sc.map(s => '<span>' + esc(s.name) + (s.pens ? ' <small>davon ' + s.pens + ' Penalty</small>' : '') + '</span><span class="pv">' + s.goals + '</span>').join('') + '</div>' : '<p class="note" style="margin:0">Noch keine Tore erfasst.</p>';
      if (cd.length) h += '<h3 class="caps" style="margin:14px 0 8px">Karten</h3><div class="plist">' + cd.map(c => '<span>' + esc(c.name) + '</span><span class="pv">' + (c.y ? '<i class="ylw"></i>' + c.y : '') + (c.r ? ' <i class="red"></i>' + c.r : '') + '</span>').join('') + '</div>';
      return h + '</div>';
    };
    return '<section class="sec" id="sec-tore"><h2>Tore &amp; Karten <span class="aside">Liga, diese Saison</span></h2>'
      + (gh.known + ga.known ? '<div class="two">' + chart(H, gh, 'home') + chart(A, ga, 'away') + '</div>' : '')
      + '<div class="two" style="margin-top:14px">' + people(H, mH, m.h, 'home') + people(A, mA, m.a, 'away') + '</div></section>';
  }

  function secVerlauf(m, H, A) {
    const lab = { g: 'Tor', p: 'Tor (Penalty)', o: 'Eigentor', y: 'Gelbe Karte', r: 'Rote Karte', yr: 'Gelb-Rot' };
    let h = '';
    for (const e of m.ev) {
      const t = e[2] === 0 ? H : A;
      h += '<div class="lm" style="grid-template-columns:34px 18px minmax(0,1fr)"><span class="dt">' + esc(e[0]) + '\'</span>' + dot(t) + '<span class="opp">' + esc(lab[e[1]] || e[1]) + (e[3] ? ' · ' + esc(e[3]) : '') + ' <small>' + esc(t.s) + '</small></span></div>';
    }
    return '<section class="sec" id="sec-verlauf"><h2>Spielverlauf' + (isLive(m) ? ' <span class="aside">bis jetzt</span>' : '') + '</h2><div class="panel">' + h + '</div></section>';
  }

  /* ---------- Live-Resultate ---------- */
  /* Solange die Seite sichtbar ist, fragt sie alle 30 Sekunden bei ESPN nach: für jede Liga, in der ein Spiel läuft, gleich beginnt
     oder seit dem letzten Datenabruf fertig geworden sein müsste. Die Antwort überschreibt Stand, Spielminute und Ereignisse im Speicher.
     Wird ein Spiel fertig, zählt es sofort in Form und Bilanz, und die Tabelle der Liga wird nachgeladen.
     Abgefragt wird mit einer schlichten GET-Anfrage ohne eigene Kopfzeilen: nur so lässt ESPN Anfragen von fremden Seiten zu. */
  const ESPN = 'https://site.api.espn.com/apis/';
  const POLL_MS = 30000, SOON_MS = 5 * 60000, HOT_MS = 4 * 3600000, BACK_MS = 3 * 86400000, COLD_MS = 10 * 60000, GOAL_MS = 60000, NOLIVE_MS = 115 * 60000;
  const ymdUTC = t => { const d = new Date(t); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };

  async function getJson(url, ms) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms || 12000);
    try {
      const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  function liveStatus(t) {
    const n = String((t && t.name) || '');
    if (/POSTPON/.test(n)) return 'ppd';
    if (/CANCEL|ABANDON/.test(n)) return 'can';
    if (t && t.completed) return 'post';
    if (t && t.state === 'in') return 'in';
    return 'pre';
  }
  /* Spielminute, wie sie in der Liste steht: «57'», «45'+2'», «Pause». */
  function liveMinute(s) {
    const n = String((s.type && s.type.name) || ''), c = String(s.displayClock || (s.type && s.type.shortDetail) || '').trim();
    if (/HALF_?TIME/.test(n) || c === 'HT') return 'Pause';
    if (/SHOOTOUT/.test(n)) return 'Penaltys';
    if (/DELAY|SUSPEND/.test(n)) return 'Unterbruch';
    return /^\d{1,3}'(\+\d{1,2}'?)?$/.test(c) ? c : 'läuft';
  }
  function liveEvents(c, m) {
    const ev = [], booked = new Set();
    for (const d of c.details || []) {
      if (!d || d.shootout || !d.team) continue;
      const side = String(d.team.id) === m.h ? 0 : String(d.team.id) === m.a ? 1 : null;
      if (side == null) continue;
      const min = parseInt((d.clock && d.clock.displayValue) || '', 10) || 0;
      const name = String(((d.athletesInvolved || [])[0] || {}).displayName || '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').slice(0, 60);
      let type = null;
      if (d.scoringPlay) type = d.ownGoal ? 'o' : d.penaltyKick ? 'p' : 'g';
      else if (d.redCard) type = booked.has(side + name) ? 'yr' : 'r';
      else if (d.yellowCard) { type = 'y'; booked.add(side + name); }
      if (type && (name || type === 'g' || type === 'p' || type === 'o')) ev.push([min, type, side, name]);
    }
    return ev;
  }
  function liveStats(hc, ac) {
    const x = [hc, ac].map(k => {
      const s = Object.fromEntries((k.statistics || []).map(q => [q.name, Number(q.displayValue)]));
      return ['possessionPct', 'totalShots', 'shotsOnTarget', 'wonCorners', 'foulsCommitted'].map(n => (Number.isFinite(s[n]) ? s[n] : null));
    });
    return x[0].some(v => v != null) && (x[0][1] || x[1][1]) ? x : null;
  }

  /* Übernimmt den Stand eines Spiels aus der Antwort. Gibt zurück, was sich geändert hat, oder null. */
  function applyLive(m, e) {
    const c = (e.competitions || [])[0];
    if (!c || !c.status || !c.status.type) return null;
    const hc = (c.competitors || []).find(k => k.homeAway === 'home'), ac = (c.competitors || []).find(k => k.homeAway === 'away');
    if (!hc || !ac || !hc.team || !ac.team || String(hc.team.id) !== m.h || String(ac.team.id) !== m.a) return null;
    const st = liveStatus(c.status.type), was = { st: m.st, hs: m.hs, as: m.as, min: m.min, ev: m.ev ? m.ev.length : 0, lv: m.lv };
    if (st === 'in' || st === 'post') {
      const hs = Number(hc.score), as = Number(ac.score);
      if (!Number.isInteger(hs) || !Number.isInteger(as) || hs < 0 || as < 0 || hs > 99 || as > 99) return null;
      m.st = st; m.hs = hs; m.as = as;
      const ev = liveEvents(c, m);
      if (ev.length) m.ev = ev; else delete m.ev;
      if (st === 'in') m.min = liveMinute(c.status);
      else { delete m.min; const x = liveStats(hc, ac); if (x) m.x = x; }
    } else if (st === 'ppd' || st === 'can') { m.st = st; delete m.min; }
    else return null;
    m.lv = true;
    const lg = DB.leagues.get(m.lg);
    if (lg && !lg.hasCards && m.ev && m.ev.some(x => x[1] === 'y')) lg.hasCards = true;
    const ch = {
      m, state: was.st !== m.st, final: was.st !== 'post' && m.st === 'post',
      row: was.st !== m.st || was.hs !== m.hs || was.as !== m.as || was.min !== m.min,
      detail: was.st !== m.st || was.hs !== m.hs || was.as !== m.as || was.ev !== (m.ev ? m.ev.length : 0),
    };
    /* Ein Tor zählt als neu, wenn der Stand vorher schon live bekannt war und jetzt höher ist. */
    if (was.lv && was.st === 'in' && m.hs + m.as > was.hs + was.as) m.goalAt = Date.now();
    return ch.row || ch.detail ? ch : null;
  }

  /* Tabelle einer Liga neu holen, im selben Aufbau wie in den Datendateien. */
  const NOTES = [
    [/^champions league$/i, 'Champions League'], [/champions league qual/i, 'Champions-League-Qualifikation'], [/^europa league$/i, 'Europa League'],
    [/europa league qual/i, 'Europa-League-Qualifikation'], [/conference league/i, 'Conference League (Qualifikation)'],
    [/relegation play-?offs?$/i, 'Relegationsspiele'], [/^(relegation|relegated)$/i, 'Abstieg'], [/championship play-?offs?/i, 'Meistergruppe'], [/relegation (round|group)/i, 'Abstiegsrunde'],
    [/promotion play-?offs?/i, 'Aufstiegs-Playoffs'], [/^promotion$/i, 'Aufstieg'], [/round of 16/i, 'Direkt im Achtelfinal'],
    [/playoffs? - seeded/i, 'Playoffs, gesetzt'], [/playoffs? - unseeded/i, 'Playoffs, ungesetzt'], [/eliminated/i, 'Ausgeschieden'],
  ];
  const noteDe = (s, id) => {
    if (id === 'aut.1' && /relegation play-?offs?/i.test(s)) return 'Qualifikationsgruppe';
    for (const [re, de] of NOTES) if (re.test(s)) return de;
    return s;
  };
  async function refreshTable(id) {
    const lg = DB.leagues.get(id);
    if (!lg) return false;
    const sj = await getJson(ESPN + 'v2/sports/soccer/' + id + '/standings', 15000);
    const groups = (sj.children || []).filter(ch => ch && ch.standings && (ch.standings.entries || []).length);
    const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const table = groups.map(ch => ({
      name: groups.length > 1 ? String(ch.name || '').replace(/^\d{4}-\d{2}\s*/, '').slice(0, 60) : '',
      rows: ch.standings.entries.filter(en => en && en.team && en.team.id != null).map(en => {
        const s = Object.fromEntries((en.stats || []).map(q => [q.name, q.value]));
        const row = { t: String(en.team.id), r: num(s.rank), p: num(s.gamesPlayed), w: num(s.wins), d: num(s.ties), l: num(s.losses), gf: num(s.pointsFor), ga: num(s.pointsAgainst), pts: num(s.points) };
        if (en.note && en.note.description) {
          row.note = String(noteDe(String(en.note.description), id)).slice(0, 60);
          const col = String(en.note.color || '').replace('#', '');
          if (/^[0-9a-f]{6}$/i.test(col)) row.nc = col.toLowerCase();
        }
        return row;
      }).sort((a, b) => a.r - b.r),
    }));
    /* Nur übernehmen, wenn die Antwort zur Liga passt: gleich viele Teams wie bisher und alle bekannt. */
    const rows = table.reduce((n, g) => n + g.rows.length, 0), known = table.every(g => g.rows.every(r => r.r > 0 && lg.teams[r.t]));
    if (!rows || !known || rows !== lg.table.reduce((n, g) => n + g.rows.length, 0)) return false;
    lg.table = table;
    lg.rank = new Map();
    for (const g of table) for (const r of g.rows) lg.rank.set(r.t, r);
    return true;
  }

  /* Welche Liga-Tage abgefragt werden: «hot» = Anpfiff vor weniger als vier Stunden oder in den nächsten Minuten (alle 30 Sekunden),
     sonst ein Nachzügler aus den letzten drei Tagen ohne Endstand (seltener, mit wachsendem Abstand). */
  function liveWanted(now) {
    const want = new Map();
    for (const m of DB.all) {
      if (!hasLive(m) || m.st === 'post' || m.st === 'ppd' || m.st === 'can') continue;
      if (m.t > now + SOON_MS || m.t < now - BACK_MS) continue;
      const date = ymdUTC(m.t), key = m.lg + '|' + date;
      let w = want.get(key);
      if (!w) want.set(key, w = { key, lg: m.lg, date, hot: false });
      if (now - m.t < HOT_MS) w.hot = true;
    }
    return [...want.values()];
  }

  /* Eine Zeile der Spielliste an Ort und Stelle nachführen, ohne die Wappen neu zu laden. */
  function patchRow(m) {
    for (const row of document.querySelectorAll('.mrow[data-id="' + String(m.i).replace(/[^\w.-]/g, '') + '"]')) {
      const box = document.createElement('div');
      box.innerHTML = rowHtml(m, row.getAttribute('aria-current') === 'true');
      const nw = box.firstChild, a = row.querySelectorAll('.mt'), b = nw.querySelectorAll('.mt');
      row.className = nw.className;
      row.setAttribute('aria-label', nw.getAttribute('aria-label'));
      row.querySelector('.mtime').replaceWith(nw.querySelector('.mtime'));
      row.querySelector('.mscore').replaceWith(nw.querySelector('.mscore'));
      a.forEach((x, i) => { if (b[i]) x.className = b[i].className; });
    }
  }

  let lastTick = Date.now();
  async function liveTick() {
    if (LIVE.busy || document.hidden || !DB.all.length) return;
    const now = Date.now(), all = liveWanted(now);
    const due = all.filter(w => w.hot || now >= ((LIVE.cold.get(w.key) || {}).next || 0));
    const dueTables = [...LIVE.tables].filter(e => e[1].length && e[1][0] <= now).map(e => e[0]);
    const hotWas = LIVE.hot, okWas = LIVE.ok;
    LIVE.hot = all.filter(w => w.hot).length;
    /* Ohne Abfrage: Zeilen nachführen, bei denen ein Tor nicht mehr neu ist, ein Anpfiff vorbei ist oder die Wartezeit auf ein Resultat abläuft. */
    const stale = [];
    for (const m of DB.all) {
      if (m.goalAt && now - m.goalAt > GOAL_MS) { delete m.goalAt; stale.push(m); }
      else if ((m.t > lastTick && m.t <= now) || (m.t + NOLIVE_MS > lastTick && m.t + NOLIVE_MS <= now)) stale.push(m);
    }
    lastTick = now;
    const changes = [];
    let ok = 0, bad = 0, tableDone = false;
    if (due.length || dueTables.length) {
      LIVE.busy = true;
      try {
        const queue = due.slice();
        await Promise.all(Array.from({ length: Math.min(6, queue.length) }, async () => {
          while (queue.length) {
            const w = queue.shift();
            try {
              const j = await getJson(ESPN + 'site/v2/sports/soccer/' + w.lg + '/scoreboard?dates=' + w.date + '&limit=200');
              ok++;
              for (const e of (j && j.events) || []) {
                const m = e && DB.byId.get(String(e.id));
                if (!m || m.lg !== w.lg) continue;
                const ch = applyLive(m, e);
                if (ch) changes.push(ch);
              }
              if (!w.hot) { const c = LIVE.cold.get(w.key) || { n: 0 }; c.n++; c.next = Date.now() + COLD_MS * Math.min(6, c.n); LIVE.cold.set(w.key, c); }
            } catch (e) { bad++; }
          }
        }));
        if (ok) { LIVE.ok = true; LIVE.at = Date.now(); } else if (bad) LIVE.ok = false;
        /* Fertig gewordene Spiele: Tabelle der Liga gleich und nochmals nach zwei Minuten holen (sie hinkt manchmal nach). */
        for (const ch of changes) if (ch.final) { LIVE.tables.set(ch.m.lg, [0, Date.now() + 120000]); if (!dueTables.includes(ch.m.lg)) dueTables.push(ch.m.lg); }
        for (const id of dueTables) {
          const q = LIVE.tables.get(id) || [];
          q.shift();
          try { if (await refreshTable(id)) tableDone = true; } catch (e) { /* die bisherige Tabelle bleibt */ }
        }
      } finally { LIVE.busy = false; }
    }

    /* Anzeige nachführen: so wenig wie möglich neu aufbauen, damit nichts springt. */
    const id = shownId(), cur = id && DB.byId.get(id), finals = new Set(changes.filter(c => c.final).map(c => c.m.lg));
    const liveSet = changes.some(c => c.state) || okWas !== LIVE.ok;
    if (tableDone || (state.liveOnly && liveSet) || okWas !== LIVE.ok) refocus(renderList);
    else { for (const ch of changes) if (ch.row) patchRow(ch.m); for (const m of stale) patchRow(m); }
    if (liveSet || !$('leagueBar').querySelector('.livechip') !== !liveCount()) refocus(renderLeagues);
    else { const n = $('leagueBar').querySelector('.livechip b'); if (n) n.textContent = liveCount(); }
    if (cur) {
      if ($('detail').dataset.sig !== detailSig(cur) || finals.has(cur.lg) || (tableDone && LIVE.tables.has(cur.lg))) refocus(renderDetail);
      else { const k = $('kick'); if (k) { const h = kickHtml(cur); if (k.innerHTML !== h) k.innerHTML = h; } }
    } else if (state.liveOnly && wide()) renderDetail();
    if (changes.length || hotWas !== LIVE.hot || okWas !== LIVE.ok || ok || bad) renderFresh();
  }

  /* Neue Datendateien (und eine neue Fassung der Seite) übernehmen: beim Zurückkehren zur Seite nachsehen, ob es einen neueren Stand gibt. */
  let lastInput = Date.now(), lastCheck = Date.now();
  for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, () => { lastInput = Date.now(); }, true);
  async function checkData(force) {
    if (!DB.updated || document.hidden || Date.now() - lastCheck < (force ? 60000 : 15 * 60000)) return;
    lastCheck = Date.now();
    try {
      const r = await fetch('data/index.json', { cache: 'no-store' });
      const idx = r.ok ? await r.json() : null, up = idx && idx.updated ? Date.parse(idx.updated) : 0;
      if (!(up > DB.updated)) return;
      if (!force && Date.now() - lastInput < 120000) { lastCheck = Date.now() - 13 * 60000; return; }
      try { sessionStorage.setItem('tipp.resume', JSON.stringify({ at: Date.now(), mode: state.mode, date: dayKey(state.date), league: state.league, matchId: state.matchId, form: state.form, cmp: state.cmp, tbl: state.tbl })); } catch (e) { /* dann eben ohne */ }
      location.reload();
    } catch (e) { /* offline: beim nächsten Mal */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    /* Blieb die Seite über Mitternacht offen, stimmt «Heute» nicht mehr: neu laden. */
    if (dayKey(new Date()) !== dayKey(today)) { location.reload(); return; }
    liveTick(); checkData(true);
  });
  addEventListener('pageshow', e => { if (e.persisted) { liveTick(); checkData(true); } });
  addEventListener('online', () => { liveTick(); });
  setInterval(() => { liveTick(); checkData(false); }, POLL_MS);

  /* ---------- Zeichnen und Bedienen ---------- */
  function renderAll() { renderFresh(); renderDateBar(); renderLeagues(); renderList(); renderDetail(); }
  function refocus(fn) {
    const a = document.activeElement, sel = a && a.dataset && a.dataset.act
      ? '[data-act="' + a.dataset.act + '"]' + ['v', 'side', 'id', 'k', 'mode', 'tab', 'dir', 'c', 's'].filter(k => a.dataset[k] != null).map(k => '[data-' + k + '="' + String(a.dataset[k]).replace(/"/g, '') + '"]').join('') : null;
    fn();
    if (sel) { const n = document.querySelector(sel); if (n) n.focus({ preventScroll: true }); }
  }

  function openMatch(id, via) {
    if (!DB.byId.has(id)) return;
    if (via === 'detail') { const cur = shownId(); if (cur && cur !== id) trail.push(cur); } else trail.length = 0;
    state.matchId = id;
    try { location.hash = 'spiel-' + id; } catch (e) { /* ohne Hash geht es auch */ }
    renderList(); renderDetail();
    const sc = wide() ? $('detailCol') : document.querySelector('.cols');
    if (sc) sc.scrollTop = 0;
  }
  function goBack() {
    if (trail.length) { state.matchId = trail.pop(); try { location.hash = 'spiel-' + state.matchId; } catch (e) { /* egal */ } }
    else { state.matchId = null; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { try { location.hash = ''; } catch (e2) { /* egal */ } } }
    renderList(); renderDetail();
  }
  function setDate(d, mode) {
    if (mode) state.mode = mode;
    state.date = state.mode === 'weekend' ? weekendStart(d) : startOfDay(d);
    if (wide()) state.matchId = null, trail.length = 0;
    renderDateBar(); renderList(); renderDetail();
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const d = b.dataset;
    /* Der Live-Filter gilt, bis man einen Tag oder eine Liga wählt. */
    const leaveLive = state.liveOnly && ['mode', 'step', 'today', 'day', 'league', 'country', 'listtab'].includes(d.act);
    if (leaveLive) state.liveOnly = false;
    switch (d.act) {
      case 'liveonly':
        state.liveOnly = !state.liveOnly; state.panel = false;
        if (wide()) state.matchId = null, trail.length = 0;
        refocus(renderAll);
        { const sc = wide() ? $('listCol') : document.querySelector('.cols'); if (sc && state.liveOnly) sc.scrollTop = 0; }
        break;
      case 'mode': {
        const inBlock = state.mode === 'weekend' && today >= state.date && today <= addDays(state.date, 3);
        refocus(() => setDate(d.mode === 'day' && inBlock ? today : state.date, d.mode));
        break;
      }
      case 'step': refocus(() => setDate(addDays(state.date, Number(d.dir) * (state.mode === 'weekend' ? 7 : 1)))); break;
      case 'today': refocus(() => setDate(today, 'day')); break;
      case 'day': setDate(keyToDate(Number(d.k)), 'day'); break;
      case 'league':
        state.league = d.id; state.panel = false; state.listTab = 'matches';
        if (wide()) state.matchId = null, trail.length = 0;
        store.set('tipp.league', state.league);
        refocus(renderAll); break;
      case 'panel': state.panel = !state.panel; refocus(renderLeagues); break;
      case 'country': {
        const ls = available().filter(l => l.c === d.c);
        if (ls.length === 1) { state.league = ls[0].id; state.panel = false; state.listTab = 'matches'; if (wide()) state.matchId = null; store.set('tipp.league', state.league); refocus(renderAll); }
        else { state.country = state.country === d.c ? null : d.c; refocus(renderLeagues); }
        break;
      }
      case 'listtab': state.listTab = d.tab; refocus(() => { renderLeagues(); renderList(); renderDetail(); }); break;
      case 'open': openMatch(d.id, d.via); break;
      case 'back': goBack(); break;
      case 'sec': { const t = $('sec-' + d.s); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); break; }
      case 'fn': state.form.n = Number(d.v); store.set('tipp.form', state.form); refocus(renderDetail); break;
      case 'fscope': state.form[d.side] = d.v; refocus(renderDetail); break;
      case 'fcomp': state.form.comp = d.v; refocus(renderDetail); break;
      case 'cmp': state.cmp = d.v; refocus(renderDetail); break;
      case 'tbl': state.tbl = d.v; refocus(() => { renderList(); renderDetail(); }); break;
    }
    if (leaveLive) refocus(renderLeagues);
  });

  addEventListener('hashchange', () => {
    const mt = /^#spiel-([\w.-]+)$/.exec(location.hash), id = mt && DB.byId.has(mt[1]) ? mt[1] : null;
    if (id === state.matchId) return;
    state.matchId = id; renderList(); renderDetail();
  });
  let wasWide = wide();
  addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); renderList(); renderDetail(); } });

  /* kleiner Tooltip für Balken und Form-Kästchen */
  const tip = $('tip');
  const showTip = (t, x, y) => { tip.textContent = t.dataset.tip; tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px'; tip.style.top = Math.max(6, y - tip.offsetHeight - 12) + 'px'; };
  document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); else tip.hidden = true; });
  document.addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); else tip.hidden = true; });
  document.addEventListener('scroll', () => { tip.hidden = true; }, true);

  /* ---------- Start ---------- */
  function start(saved) {
    saved = saved || {};
    const pref = store.get('tipp.league'), pf = store.get('tipp.form');
    if (pf && (pf.n === 5 || pf.n === 10)) state.form.n = pf.n;
    loadData().then(() => {
      if (!DB.leagues.size) throw new Error('leer');
      const lgWanted = saved.league || pref;
      if (lgWanted && (lgWanted === 'all' || DB.leagues.has(lgWanted))) state.league = lgWanted;
      if (saved.mode === 'weekend' || saved.mode === 'day') state.mode = saved.mode;
      if (saved.form) Object.assign(state.form, saved.form);
      if (saved.cmp) state.cmp = saved.cmp;
      if (saved.tbl) state.tbl = saved.tbl;
      if (saved.date) state.date = keyToDate(saved.date);
      else if (!matchesOn(dayKey(today)).length) { const nx = nextDayWithMatches(today, 1); if (nx && (nx - today) / 86400000 <= 6) state.date = nx; }
      const mt = /^#spiel-([\w.-]+)$/.exec(location.hash);
      const id = (mt && mt[1]) || saved.matchId;
      if (id && DB.byId.has(id)) {
        state.matchId = id;
        if (!saved.date) { state.mode = 'day'; state.date = startOfDay(new Date(DB.byId.get(id).t)); }
      }
      renderAll();
      liveTick();
    }).catch(() => {
      $('fresh').textContent = '';
      $('matchList').innerHTML = '<p class="empty">Die Spieldaten konnten nicht geladen werden. Lade die Seite neu. Bleibt der Fehler, fehlen die Datendateien neben der Seite.</p>';
    });
  }
  /* Nach einem Neuladen wegen frischer Daten dort weitermachen, wo man war. */
  let resume = null;
  try { resume = JSON.parse(sessionStorage.getItem('tipp.resume')); sessionStorage.removeItem('tipp.resume'); } catch (e) { /* ohne geht es auch */ }
  start(resume && Date.now() - resume.at < 60000 ? resume : {});
})();
