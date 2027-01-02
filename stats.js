/* stats.js — reine Rechenfunktionen ohne DOM.
   Ein Spiel hat die Felder: i (id), t (Anpfiff in ms), h/a (Team-Ids), st (pre|in|post|ppd|can),
   hs/as (Tore), ev (Ereignisse: [Minute, Typ, Seite 0=Heim 1=Auswärts, Spielername]),
   x (Spieldaten je Seite: [Ballbesitz %, Schüsse, aufs Tor, Ecken, Fouls]). */
(function (root) {
  'use strict';

  const isPlayed = m => m.st === 'post' && typeof m.hs === 'number' && typeof m.as === 'number';

  /* Gespielte Partien eines Teams, älteste zuerst. scope: all | home | away. before: nur Spiele vor diesem Zeitpunkt. */
  function teamMatches(matches, tid, o) {
    o = o || {};
    const out = [];
    for (const m of matches) {
      if (m.h !== tid && m.a !== tid) continue;
      if (o.scope === 'home' && m.h !== tid) continue;
      if (o.scope === 'away' && m.a !== tid) continue;
      if (!isPlayed(m)) continue;
      if (o.before != null && m.t >= o.before) continue;
      out.push(m);
    }
    return out.sort((a, b) => a.t - b.t);
  }

  const goalsFor = (m, tid) => (m.h === tid ? m.hs : m.as);
  const goalsAgainst = (m, tid) => (m.h === tid ? m.as : m.hs);

  /* S = Sieg, U = Unentschieden, N = Niederlage aus Sicht des Teams. */
  function outcome(m, tid) {
    const gf = goalsFor(m, tid), ga = goalsAgainst(m, tid);
    return gf > ga ? 'S' : gf === ga ? 'U' : 'N';
  }

  function record(ms, tid) {
    const r = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, cs: 0, fts: 0, btts: 0, o25: 0 };
    for (const m of ms) {
      const gf = goalsFor(m, tid), ga = goalsAgainst(m, tid);
      r.p++; r.gf += gf; r.ga += ga;
      if (gf > ga) { r.w++; r.pts += 3; } else if (gf === ga) { r.d++; r.pts += 1; } else r.l++;
      if (ga === 0) r.cs++;
      if (gf === 0) r.fts++;
      if (gf > 0 && ga > 0) r.btts++;
      if (gf + ga > 2) r.o25++;
    }
    return r;
  }

  /* Tabelle aus den Resultaten gerechnet (ohne Punktabzüge und Sonderregeln). */
  function computeTable(matches, o) {
    o = o || {};
    const ids = new Set();
    for (const m of matches) { ids.add(m.h); ids.add(m.a); }
    const rows = [];
    for (const tid of ids) {
      const r = record(teamMatches(matches, tid, { scope: o.scope, before: o.before }), tid);
      r.t = tid;
      rows.push(r);
    }
    rows.sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || String(a.t).localeCompare(String(b.t)));
    rows.forEach((r, i) => { r.r = i + 1; });
    return rows;
  }

  /* Liga-Schnitt der Heim- und Auswärtstore pro Spiel. */
  function leagueAverages(matches, before) {
    let n = 0, h = 0, a = 0;
    for (const m of matches) {
      if (!isPlayed(m) || (before != null && m.t >= before)) continue;
      n++; h += m.hs; a += m.as;
    }
    return { n, home: n ? h / n : 1.5, away: n ? a / n : 1.2 };
  }

  /* Erwartete Tore: Heimstärke des Heimteams gegen Auswärtsschwäche des Gastes, am Liga-Schnitt gemessen.
     K Pseudo-Spiele mit Liga-Schnitt dämpfen Ausreisser bei wenigen Partien. */
  function expectedGoals(homeRec, awayRec, avg) {
    const K = 4;
    const rate = (sum, n, base) => (sum + K * base) / (n + K);
    const attH = rate(homeRec.gf, homeRec.p, avg.home);
    const defA = rate(awayRec.ga, awayRec.p, avg.home);
    const attA = rate(awayRec.gf, awayRec.p, avg.away);
    const defH = rate(homeRec.ga, homeRec.p, avg.away);
    return {
      home: avg.home > 0 ? (attH * defA) / avg.home : attH,
      away: avg.away > 0 ? (attA * defH) / avg.away : attA,
    };
  }

  function poissonPmf(lambda, max) {
    const p = [Math.exp(-lambda)];
    for (let k = 1; k <= max; k++) p.push((p[k - 1] * lambda) / k);
    return p;
  }

  /* Wahrscheinlichkeiten für 1 / X / 2, die häufigsten Resultate, über 2.5 Tore und beide treffen. */
  function poisson(lh, la) {
    const MAX = 9;
    const ph = poissonPmf(lh, MAX), pa = poissonPmf(la, MAX);
    let p1 = 0, px = 0, p2 = 0, o25 = 0, btts = 0, total = 0;
    const scores = [];
    for (let h = 0; h <= MAX; h++) {
      for (let a = 0; a <= MAX; a++) {
        const p = ph[h] * pa[a];
        total += p;
        if (h > a) p1 += p; else if (h === a) px += p; else p2 += p;
        if (h + a > 2) o25 += p;
        if (h > 0 && a > 0) btts += p;
        scores.push({ h, a, p });
      }
    }
    scores.sort((x, y) => y.p - x.p);
    return { p1: p1 / total, px: px / total, p2: p2 / total, o25: o25 / total, btts: btts / total, top: scores.slice(0, 5) };
  }

  /* Direkte Duelle, neueste zuerst. */
  function h2h(matches, a, b, before) {
    const seen = new Set(), out = [];
    for (const m of matches) {
      if (!isPlayed(m)) continue;
      if (!((m.h === a && m.a === b) || (m.h === b && m.a === a))) continue;
      if (before != null && m.t >= before) continue;
      const key = m.i || m.t + '-' + m.h;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(m);
    }
    return out.sort((x, y) => y.t - x.t);
  }

  const sideOf = (m, tid) => (m.h === tid ? 0 : 1);

  function scorers(ms, tid) {
    const map = new Map();
    for (const m of ms) {
      const side = sideOf(m, tid);
      for (const e of m.ev || []) {
        if (e[2] !== side || (e[1] !== 'g' && e[1] !== 'p') || !e[3]) continue;
        const s = map.get(e[3]) || { name: e[3], goals: 0, pens: 0 };
        s.goals++;
        if (e[1] === 'p') s.pens++;
        map.set(e[3], s);
      }
    }
    return [...map.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
  }

  function cards(ms, tid) {
    const map = new Map();
    for (const m of ms) {
      const side = sideOf(m, tid);
      for (const e of m.ev || []) {
        if (e[2] !== side || !e[3]) continue;
        if (e[1] !== 'y' && e[1] !== 'r' && e[1] !== 'yr') continue;
        const c = map.get(e[3]) || { name: e[3], y: 0, r: 0 };
        if (e[1] === 'y') c.y++; else c.r++;
        map.set(e[3], c);
      }
    }
    return [...map.values()].sort((a, b) => b.r - a.r || b.y - a.y || a.name.localeCompare(b.name));
  }

  /* Tore nach Spielphase: sechs Abschnitte zu je 15 Minuten, Nachspielzeit zählt zum Abschnitt davor. */
  const BUCKETS = ['1–15', '16–30', '31–45', '46–60', '61–75', '76–90'];
  function goalMinutes(ms, tid) {
    const f = [0, 0, 0, 0, 0, 0], a = [0, 0, 0, 0, 0, 0];
    let known = 0;
    for (const m of ms) {
      const side = sideOf(m, tid);
      for (const e of m.ev || []) {
        if (e[1] !== 'g' && e[1] !== 'p' && e[1] !== 'o') continue;
        const min = Number(e[0]);
        if (!(min > 0)) continue;
        const b = Math.min(5, Math.floor((Math.min(min, 90) - 1) / 15));
        if (e[2] === side) f[b]++; else a[b]++;
        known++;
      }
    }
    return { for: f, against: a, known };
  }

  /* Voraussichtliche Sperren aus den Kartendaten: Platzverweis im letzten Spiel,
     oder eine Gelbe im letzten Spiel, mit der die Schwelle der Liga erreicht ist.
     rule: { every: n } oder { at: [n, …] } oder nichts (dann nur Platzverweise). */
  function suspensions(ms, tid, rule) {
    if (!ms.length) return [];
    const last = ms[ms.length - 1];
    const out = [];
    const yellows = new Map();
    for (const m of ms) {
      const side = sideOf(m, tid);
      const mine = (m.ev || []).filter(e => e[2] === side && e[3]);
      const sentOff = new Set(mine.filter(e => e[1] === 'r' || e[1] === 'yr').map(e => e[3]));
      if (m === last) {
        for (const e of mine) {
          if (e[1] === 'r') out.push({ name: e[3], why: 'Rote Karte im letzten Spiel' });
          if (e[1] === 'yr') out.push({ name: e[3], why: 'Gelb-Rot im letzten Spiel' });
        }
      }
      const counted = new Set();
      for (const e of mine) {
        if (e[1] !== 'y' || sentOff.has(e[3]) || counted.has(e[3])) continue;
        counted.add(e[3]);
        const n = (yellows.get(e[3]) || 0) + 1;
        yellows.set(e[3], n);
        if (m === last && rule) {
          const hit = rule.every ? n % rule.every === 0 : (rule.at || []).includes(n);
          if (hit) out.push({ name: e[3], why: n + '. Gelbe Karte der Saison' });
        }
      }
    }
    const seen = new Set();
    return out.filter(s => !seen.has(s.name) && seen.add(s.name));
  }

  /* Schnitt der Spieldaten (Ballbesitz, Schüsse, aufs Tor, Ecken, Fouls) für und gegen das Team. */
  function avgMatchStats(ms, tid) {
    const f = [0, 0, 0, 0, 0], a = [0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0];
    for (const m of ms) {
      if (!m.x || !m.x[0] || !m.x[1]) continue;
      const side = sideOf(m, tid), mine = m.x[side], theirs = m.x[1 - side];
      for (let i = 0; i < 5; i++) {
        if (typeof mine[i] !== 'number' || typeof theirs[i] !== 'number') continue;
        f[i] += mine[i]; a[i] += theirs[i]; cnt[i]++;
      }
    }
    if (!cnt.some(Boolean)) return null;
    return { for: f.map((v, i) => (cnt[i] ? v / cnt[i] : null)), against: a.map((v, i) => (cnt[i] ? v / cnt[i] : null)), n: Math.max(...cnt) };
  }

  const api = {
    isPlayed, teamMatches, goalsFor, goalsAgainst, outcome, record, computeTable, leagueAverages,
    expectedGoals, poisson, h2h, scorers, cards, goalMinutes, suspensions, avgMatchStats, BUCKETS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof self !== 'undefined' ? self : this);
