// V0.19.0 : page Budget en deux colonnes (dépenses / recettes), filtre par CGR, service, domaine ou activité,
// case « Reste à recetter ». Source : extraction budgétaire YECBU.
// Montant colonne 1 à 5 : ouvert (prévu), engagé, réalisé (recetté), en cours, disponible.
import {cents, clean} from './core.mjs';
const LEVELS = [['cgr', 'CGR complet'], ['service', 'Service'], ['domaine', 'Domaine'], ['activite', 'Activité']];
const money = n => (n / 100).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const euro = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});
const prefs = {level: 'service', value: '', rest: false, dgf: false};
// V0.20.3 : les recettes de code d'activité 0DGF ne font pas l'objet d'un titre : exclues par défaut de la colonne Recettes.
export const isDgf = l => /(^|\s)0DGF$/i.test((l.activite || '').replace(/\s+/g, ' ').trim());

export function budgetLines(b) {
  if (!b) return [];
  const h = b.headers, ix = k => h.indexOf(k);
  const sens = ix('Poste de niveau 2'), s4 = ix('CGR de niveau 4'), s5 = ix('CGR de niveau 5'), s6 = ix('CGR de niveau 6');
  const cols = Array.from({length: 5}, (_, i) => ix('Montant colonne ' + (i + 1)));
  const map = new Map();
  for (const r of b.rows) {
    const g = i => i < 0 ? '' : clean(r[i]);
    const side = g(sens).toUpperCase().startsWith('REC') ? 'REC' : g(sens).toUpperCase().startsWith('DEP') ? 'DEP' : '';
    if (!side) continue;
    const service = g(s4), domaine = g(s5), activite = g(s6);
    const key = side + '|' + [service, domaine, activite].join('|');
    let line = map.get(key);
    if (!line) map.set(key, line = {side, service, domaine, activite, cgr: (activite || domaine || service).replace(/\s+/g, ' ').trim() || 'Sans CGR', v: [0, 0, 0, 0, 0]});
    cols.forEach((j, i) => { if (j >= 0) { try { line.v[i] += cents(r[j]); } catch { /* montant vide */ } } });
  }
  const lines = [...map.values()];
  // Op@le peut présenter un sens en négatif : on le remet en positif d'après le total ouvert.
  for (const side of ['DEP', 'REC']) {
    const own = lines.filter(l => l.side === side);
    if (own.reduce((s, l) => s + l.v[0], 0) < 0) for (const l of own) l.v = l.v.map(n => -n || 0);
  }
  return lines;
}

export function budgetUI({view, el, b}) {
  const lines = budgetLines(b);
  if (!lines.length) { el('p', 'Aucun budget importé pour ce périmètre.'); return; }
  const root = el('div', '', view); root.className = 'budget2';
  const bar = el('div', '', root); bar.className = 'budget2-filters';
  el('span', 'Filtrer par', bar);
  const level = el('select', '', bar); level.setAttribute('aria-label', 'Filtrer par');
  for (const [v, l] of LEVELS) { const o = el('option', l, level); o.value = v; }
  const value = el('select', '', bar); value.setAttribute('aria-label', 'Valeur du filtre');
  const restLabel = el('label', '', bar); restLabel.className = 'budget2-rest';
  const rest = document.createElement('input'); rest.type = 'checkbox'; restLabel.append(rest, ' Reste à recetter');
  const dgfLabel = el('label', '', bar); dgfLabel.className = 'budget2-rest budget2-dgf';
  const dgf = document.createElement('input'); dgf.type = 'checkbox'; dgfLabel.append(dgf, ' Inclure 0DGF'); dgfLabel.title = 'Les recettes 0DGF ne donnent pas lieu à titre de recette : elles sont exclues par défaut.';
  const cols = el('div', '', root); cols.className = 'budget2-cols';
  const pick = l => prefs.level === 'cgr' ? l.cgr : l[prefs.level];
  function fillValues() {
    value.replaceChildren();
    const all = el('option', 'Tous', value); all.value = '';
    for (const v of [...new Set(lines.map(pick).filter(Boolean))].sort((a, c) => a.localeCompare(c, 'fr', {numeric: true}))) { const o = el('option', v, value); o.value = v; }
    if (![...value.options].some(o => o.value === prefs.value)) prefs.value = '';
    value.value = prefs.value;
  }
  function side(title, kind, list) {
    const box = el('section', '', cols); box.className = 'budget2-col budget2-' + kind.toLowerCase();
    el('h3', title, box);
    const sum = i => list.reduce((s, l) => s + l.v[i], 0);
    const cards = el('div', '', box); cards.className = 'budget2-cards';
    const items = kind === 'DEP'
      ? [['Budget ouvert', sum(0)], ['Engagé', sum(1)], ['Réalisé', sum(2)], ['Disponible', sum(4), true]]
      : [['Prévu', sum(0)], ['Recetté', sum(2)], ['Reste à recetter', sum(0) - sum(2), true]];
    cards.style.gridTemplateColumns = 'repeat(' + items.length + ',minmax(0,1fr))';
    for (const [label, n, hi] of items) { const c = el('div', '', cards); c.className = 'budget2-card' + (hi ? ' hi' : ''); el('small', label, c); el('strong', euro(n), c); }
    let rows = list.map(l => ({l, rest: l.v[0] - l.v[2]}));
    if (kind === 'REC' && prefs.rest) rows = rows.filter(x => x.rest > 0).sort((a, c) => c.rest - a.rest);
    else rows.sort((a, c) => a.l.cgr.localeCompare(c.l.cgr, 'fr', {numeric: true}));
    if (!rows.length) { el('p', kind === 'REC' && prefs.rest ? 'Rien à recetter pour ce filtre.' : 'Aucune ligne pour ce filtre.', box); return; }
    const t = el('table', '', box), head = el('tr', '', t);
    const heads = kind === 'DEP' ? ['CGR', 'Ouvert', 'Engagé', 'Réalisé', 'Disponible'] : ['CGR', 'Prévu', 'Recetté', 'Reste à recetter'];
    heads.forEach((x, i) => { const th = el('th', x, head); if (i) th.className = 'n'; });
    for (const {l, rest: r} of rows) {
      const tr = el('tr', '', t), td = el('td', l.cgr, tr);
      const gauge = el('div', '', td); gauge.className = 'budget2-bar';
      const ratio = l.v[0] > 0 ? Math.max(0, Math.min(100, l.v[2] / l.v[0] * 100)) : 0;
      const fill = el('span', '', gauge); fill.style.width = ratio + '%';
      td.title = (kind === 'DEP' ? 'Réalisé : ' : 'Recetté : ') + (l.v[0] > 0 ? ratio.toFixed(1).replace('.', ',') + ' %' : 'non calculable');
      const nums = kind === 'DEP' ? [l.v[0], l.v[1], l.v[2], l.v[4]] : [l.v[0], l.v[2], r];
      nums.forEach((n, i) => { const c = el('td', money(n), tr); c.className = 'n' + (kind === 'REC' && i === 2 && n > 0 ? ' budget2-red' : ''); });
    }
    if (kind === 'REC' && prefs.rest) el('p', 'Lignes non soldées, de la plus grosse à la plus petite.', box).className = 'budget2-note';
  }
  function show() {
    cols.replaceChildren();
    const list = lines.filter(l => !prefs.value || pick(l) === prefs.value);
    side('Dépenses', 'DEP', list.filter(l => l.side === 'DEP'));
    side('Recettes' + (prefs.dgf ? '' : ' (hors 0DGF)'), 'REC', list.filter(l => l.side === 'REC' && (prefs.dgf || !isDgf(l))));
  }
  level.value = prefs.level; rest.checked = prefs.rest; dgf.checked = prefs.dgf; fillValues();
  dgf.onchange = () => { prefs.dgf = dgf.checked; show(); };
  level.onchange = () => { prefs.level = level.value; prefs.value = ''; fillValues(); show(); };
  value.onchange = () => { prefs.value = value.value; show(); };
  rest.onchange = () => { prefs.rest = rest.checked; show(); };
  show();
}
