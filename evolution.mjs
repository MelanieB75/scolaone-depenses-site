// V0.23.0 : « Évolution sur l'année » (pages Budget et Accueil).
// Réalisé cumulé jour par jour : écritures CMCGR (date comptable), hors amortissements.
// Budget : imports YECBU successifs (chacun daté) ; avant le premier import, la valeur du premier import.
// En cours / engagé / disponible : connus seulement à la date du dernier import (pas d'historique dans Op@le).
import {cents, clean} from './core.mjs';
import {execLeaves} from './exec.mjs';

const SVGNS = 'http://www.w3.org/2000/svg';
const euro = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});
const DAY = 864e5;
const dayOf = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || '') || /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); if (!m) return null; return m[1].length === 4 ? Date.UTC(+m[1], m[2] - 1, +m[3]) : Date.UTC(+m[3], m[2] - 1, +m[1]); };
const KIND = {dep: {title: 'Dépenses', color: '#4a7fd0'}, rec: {title: 'Recettes', color: '#2e9e6b'}};

// Mouvements quotidiens (centimes) par sens, à partir des écritures.
export function dailyMoves(accounting) {
  const out = {dep: new Map(), rec: new Map()};
  if (!accounting) return out;
  const ix = new Map(accounting.headers.map((h, i) => [h, i])), seen = new Set();
  for (const r of accounting.rows) {
    const g = k => ix.has(k) ? clean(r[ix.get(k)]) : '';
    const compte = g('Compte'), cgr = g('CGR A').replace(/\s+/g, ' ').trim();
    if (/(^|\s)0AMOR/i.test(cgr)) continue;
    const side = /^6/.test(compte) && !/^68/.test(compte) || /^2/.test(compte) && !/^2[89]/.test(compte) ? 'dep'
      : /^7/.test(compte) && !/^(776|777|78)/.test(compte) || /^13/.test(compte) ? 'rec' : '';
    if (!side) continue;
    const id = JSON.stringify([g('Ecriture'), g('N° de mvt'), g('Pièce'), compte, g('CGR A'), g('Montant débit'), g('Montant crédit')]);
    if (seen.has(id)) continue; seen.add(id);
    const d = dayOf(g('Date comptable')); if (d === null) continue;
    let n; try { n = cents(g('Montant débit')) - cents(g('Montant crédit')); } catch { continue; }
    if (side === 'rec') n = -n;
    out[side].set(d, (out[side].get(d) || 0) + n);
  }
  return out;
}

const totals = b => { const t = {dep: [0, 0, 0, 0, 0], rec: [0, 0, 0, 0, 0]}; for (const l of execLeaves(b)) for (const k of ['dep', 'rec']) if (l[k]) l[k].forEach((n, i) => { t[k][i] += n; }); return t; };

// Série journalière du 1er janvier au 31 décembre : budget, réalisé cumulé (jusqu'à la date de fin).
export function evolutionSeries({snapshots, accounting, year, kind, today = new Date()}) {
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year, 11, 31);
  const snaps = (snapshots || []).map(b => ({day: dayOf(b.date) ?? start, t: totals(b)})).sort((a, c) => a.day - c.day);
  const moves = dailyMoves(accounting)[kind];
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const lastMove = Math.max(start, ...[...moves.keys()].filter(d => d <= end));
  const stop = Math.min(end, Math.max(t0 >= start ? t0 : start, lastMove));
  let before = 0; for (const [d, n] of moves) if (d < start) before += n;
  const days = [];
  let done = before;
  for (let d = start; d <= end; d += DAY) {
    if (d <= stop) done += moves.get(d) || 0;
    const s = snaps.filter(x => x.day <= d).at(-1) || snaps[0];
    days.push({day: d, budget: s ? s.t[kind][0] : null, done: d <= stop ? done : null});
  }
  const last = snaps.at(-1);
  return {days, stop, now: last ? last.t[kind] : null, nowDay: last?.day ?? null, gap: last ? last.t[kind][2] - done : 0};
}

function niceStep(span) {
  const raw = span / 5, p = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || p * 10;
}

export function evolutionUI({view, el, state, scope, accounting, compact = false, go}) {
  const snapshots = state.batches.filter(b => b.kind === 'YECBU' && b.est === scope.est && b.year === scope.year);
  if (!snapshots.length && !accounting) return;
  const box = el('section', '', view); box.className = 'evo' + (compact ? ' evo-compact' : '');
  const top = document.createElement('div'); top.className = 'evo-top'; box.append(top);
  const h = document.createElement('h3'); h.textContent = compact ? 'Évolution des dépenses ' + scope.year : 'Évolution sur l’année ' + scope.year; top.append(h);
  let kind = 'dep';
  const tabs = document.createElement('div'); tabs.className = 'evo-tabs'; top.append(tabs);
  if (!compact) for (const k of ['dep', 'rec']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = KIND[k].title; b.dataset.k = k;
    b.onclick = () => { kind = k; draw(); }; tabs.append(b);
  } else if (go) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Voir le budget'; b.onclick = () => go('Budget'); tabs.append(b); }
  const holder = document.createElement('div'); holder.className = 'evo-chart'; box.append(holder);
  const foot = document.createElement('p'); foot.className = 'evo-note'; box.append(foot);

  function draw() {
    for (const b of tabs.querySelectorAll('button[data-k]')) b.classList.toggle('on', b.dataset.k === kind);
    holder.replaceChildren();
    const S = evolutionSeries({snapshots, accounting, year: scope.year, kind});
    const W = 1000, H = compact ? 220 : 300, L = 64, R = 46, T = 22, B = 28;
    const vals = S.days.flatMap(d => [d.budget, d.done]).filter(v => v !== null);
    let hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
    const step = niceStep((hi - lo) || 100000); hi = Math.ceil(hi * 1.05 / step) * step || step; lo = Math.floor(lo / step) * step;
    const n = S.days.length, x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (hi - v) / (hi - lo);
    const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img');
    const color = KIND[kind].color;
    const add = (tag, attrs, parent = svg) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent.append(e); return e; };
    const defs = add('defs', {}), grad = add('linearGradient', {id: 'evo-g-' + kind, x1: 0, x2: 0, y1: 0, y2: 1}, defs);
    add('stop', {offset: '0', 'stop-color': color, 'stop-opacity': '.28'}, grad); add('stop', {offset: '1', 'stop-color': color, 'stop-opacity': '.02'}, grad);
    for (let v = lo; v <= hi + 1; v += step) {
      add('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'evo-zero' : 'evo-grid'});
      add('text', {x: L - 8, y: y(v) + 4, class: 'evo-ylab', 'text-anchor': 'end'}).textContent = Math.round(v / 100000).toLocaleString('fr-FR') + ' k€';
    }
    const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    months.forEach((m, i) => { const d0 = (Date.UTC(scope.year, i, 15) - S.days[0].day) / DAY; add('text', {x: x(d0), y: H - 8, class: 'evo-xlab', 'text-anchor': 'middle'}).textContent = m; });
    const stepPath = key => { let p = '', prev = null; S.days.forEach((d, i) => { const v = d[key]; if (v === null) return; p += prev === null ? `M${x(i)},${y(v)}` : `H${x(i)}V${y(v)}`; prev = v; }); return p; };
    const lastIdx = S.days.findLastIndex(d => d.done !== null);
    if (S.days.some(d => d.budget !== null)) add('path', {d: stepPath('budget'), class: 'evo-budget'});
    if (lastIdx >= 0) {
      const line = stepPath('done');
      add('path', {d: line + `V${y(0)}H${x(0)}Z`, fill: `url(#evo-g-${kind})`});
      add('path', {d: line, class: 'evo-done', stroke: color});
      add('line', {x1: x(lastIdx), x2: x(lastIdx), y1: T, y2: H - B, class: 'evo-today'});
      const dd = new Date(S.days[lastIdx].day);
      add('text', {x: x(lastIdx), y: T - 8, class: 'evo-tlab', 'text-anchor': 'middle'}).textContent = String(dd.getUTCDate()).padStart(2, '0') + '/' + String(dd.getUTCMonth() + 1).padStart(2, '0');
      add('circle', {cx: x(lastIdx), cy: y(S.days[lastIdx].done), r: 4, fill: color});
    }
    const cursor = add('line', {y1: T, y2: H - B, class: 'evo-cursor', visibility: 'hidden'});
    const dot = add('circle', {r: 5, fill: color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden'});
    const hit = add('rect', {x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent'});
    holder.append(svg);
    const tip = document.createElement('div'); tip.className = 'evo-tip'; tip.hidden = true; holder.append(tip);
    const line = (a, b) => { const p = document.createElement('div'); p.textContent = a + (b === undefined ? '' : ' : ' + b); tip.append(p); };
    function at(i) {
      const d = S.days[i]; if (!d) return;
      cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i)); cursor.setAttribute('visibility', 'visible');
      if (d.done !== null) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(d.done)); dot.setAttribute('visibility', 'visible'); } else dot.setAttribute('visibility', 'hidden');
      tip.replaceChildren();
      line(KIND[kind].title + ' · ' + new Date(d.day).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}));
      if (d.budget !== null) line('Budget', euro(d.budget));
      if (d.done !== null) line(kind === 'dep' ? 'Réalisé' : 'Recetté', euro(d.done));
      if (i === lastIdx && S.now) {
        if (kind === 'dep') { line('Engagé', euro(S.now[1])); line('En cours', euro(S.now[3])); line('Disponible', euro(S.now[4])); }
        else { line('En cours', euro(S.now[3])); line('Reste à réaliser', euro(S.now[0] - S.now[2] - S.now[3])); }
      } else if (d.budget !== null && d.done !== null) line(kind === 'dep' ? 'Budget − réalisé' : 'Reste à recetter', euro(d.budget - d.done));
      const r = svg.getBoundingClientRect(), px = x(i) / W * r.width;
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(0, px + 14), r.width - tip.offsetWidth - 4) + 'px';
      tip.style.top = (d.done !== null ? Math.max(0, y(d.done) / H * r.height - tip.offsetHeight / 2) : 10) + 'px';
    }
    hit.addEventListener('mousemove', e => { const r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * W; at(Math.max(0, Math.min(n - 1, Math.round((vx - L) / (W - L - R) * (n - 1))))); });
    hit.addEventListener('mouseleave', () => { tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
    svg.setAttribute('aria-label', KIND[kind].title + ' : ' + (lastIdx >= 0 ? euro(S.days[lastIdx].done) + ' réalisés' : 'aucune écriture') + (S.now ? ' sur ' + euro(S.now[0]) + ' de budget' : ''));
    const notes = [];
    if (!accounting) notes.push('Importer les écritures (CMCGR) pour tracer le réalisé.');
    notes.push('Trait plein : ' + (kind === 'dep' ? 'réalisé' : 'recetté') + ' cumulé (écritures, hors amortissements). Pointillés : budget ouvert, d’après tes imports successifs du budget' + (snapshots.length ? ' (premier import le ' + new Date(snapshots[0].date).toLocaleDateString('fr-FR') + ')' : '') + '. Engagé, en cours et disponible : seulement à la dernière date.');
    if (accounting && S.now && Math.abs(S.gap) >= 100) notes.push('Écart de ' + euro(S.gap) + ' entre le budget et les écritures (écritures hors budget ou non extraites).');
    foot.textContent = compact ? '' : notes.join(' ');
    foot.hidden = compact;
  }
  draw();
}
