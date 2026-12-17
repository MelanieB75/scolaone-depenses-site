// V0.19.0 : page Budget en deux colonnes (dépenses / recettes), filtre par CGR, service, domaine ou activité,
// case « Reste à recetter ». Source : extraction budgétaire YECBU.
// Montant colonne 1 à 5 : ouvert (prévu), engagé, réalisé (recetté), en cours, disponible.
import {cents, clean} from './core.mjs';
const LEVELS = [['cgr', 'CGR complet'], ['service', 'Service'], ['domaine', 'Domaine'], ['activite', 'Activité']];
const money = n => (n / 100).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const euro = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});
const prefs = {level: 'service', value: '', rest: false, open: new Map()};
// V0.20.3 : les recettes de code d'activité 0DGF ne font pas l'objet d'un titre : exclues de la colonne Recettes.
// V0.21.1 : amortissements (activité 0AMOR…, ex. 0AMOR, 0AMORSINV) exclus des deux colonnes, comme dans la hiérarchie CGR d'Op@le.
export const isAmort = l => /(^|\s)0AMOR/i.test((l.activite || l.cgr || '').replace(/\s+/g, ' ').trim());
export const isDgf = l => /(^|\s)0DGF$/i.test((l.activite || '').replace(/\s+/g, ' ').trim());

export function budgetLines(b) {
  if (!b) return [];
  const h = b.headers, ix = k => h.indexOf(k);
  const sens = ix('Poste de niveau 2'), s4 = ix('CGR de niveau 4'), s5 = ix('CGR de niveau 5'), s6 = ix('CGR de niveau 6');
  const cols = Array.from({length: 5}, (_, i) => ix('Montant colonne ' + (i + 1)));
  // V0.21.0 : tous les niveaux de CGR présents (1 à 6…), pour l'arborescence dépliable.
  const levels = h.map((x, i) => [/^CGR de niveau (\d+)$/.exec(x), i]).filter(([m]) => m).sort((a, c) => a[0][1] - c[0][1]).map(([m, i]) => ({i, label: ix('Libellé CGR de niveau ' + m[1])}));
  const map = new Map();
  for (const r of b.rows) {
    const g = i => i < 0 ? '' : clean(r[i]);
    const side = g(sens).toUpperCase().startsWith('REC') ? 'REC' : g(sens).toUpperCase().startsWith('DEP') ? 'DEP' : '';
    if (!side) continue;
    const service = g(s4), domaine = g(s5), activite = g(s6);
    const path = levels.map(({i, label}) => { const v = g(i).replace(/\s+/g, ' ').trim(), l = g(label); return v ? (l && l !== v ? v + ' - ' + l : v) : ''; }).filter(Boolean);
    const key = side + '|' + path.join('|');
    let line = map.get(key);
    if (!line) map.set(key, line = {side, path, service, domaine, activite, cgr: (activite || domaine || service).replace(/\s+/g, ' ').trim() || 'Sans CGR', v: [0, 0, 0, 0, 0]});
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
  const lines = budgetLines(b).filter(l => !isAmort(l));
  if (!lines.length) { el('p', 'Aucun budget importé pour ce périmètre.'); return; }
  const root = el('div', '', view); root.className = 'budget2';
  const bar = el('div', '', root); bar.className = 'budget2-filters';
  el('span', 'Filtrer par', bar);
  const level = el('select', '', bar); level.setAttribute('aria-label', 'Filtrer par');
  for (const [v, l] of LEVELS) { const o = el('option', l, level); o.value = v; }
  const value = el('select', '', bar); value.setAttribute('aria-label', 'Valeur du filtre');
  const restLabel = el('label', '', bar); restLabel.className = 'budget2-rest';
  const rest = document.createElement('input'); rest.type = 'checkbox'; restLabel.append(rest, ' Reste à recetter');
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
    // Arborescence dépliable, comme la hiérarchie CGR d'Op@le.
    const onlyRest = kind === 'REC' && prefs.rest;
    const tree = {kids: new Map(), v: [0, 0, 0, 0, 0]};
    for (const l of list) {
      let node = tree; node.v = node.v.map((n, i) => n + l.v[i]);
      const path = l.path?.length ? l.path : [l.cgr];
      path.forEach((name, d) => {
        let k = node.kids.get(name);
        if (!k) node.kids.set(name, k = {name, key: kind + '|' + path.slice(0, d + 1).join('|'), kids: new Map(), v: [0, 0, 0, 0, 0]});
        k.v = k.v.map((n, i) => n + l.v[i]); node = k;
      });
    }
    const restOf = n => n.v[0] - n.v[2];
    if (!list.length || (onlyRest && restOf(tree) <= 0 && ![...tree.kids.values()].some(k => restOf(k) > 0))) { el('p', onlyRest ? 'Rien à recetter pour ce filtre.' : 'Aucune ligne pour ce filtre.', box); return; }
    const wrap = el('div', '', box); wrap.className = 'budget2-scroll';
    const t = el('table', '', wrap); t.className = 'budget2-tree';
    const head = el('tr', '', t);
    const heads = kind === 'DEP' ? ['CGR', 'Budget', 'Engagé', 'En cours', 'Réalisé', 'Disponible'] : ['CGR', 'Prévu', 'Recetté', 'Reste à recetter'];
    heads.forEach((x, i) => { const th = el('th', x, head); if (i) th.className = 'n'; });
    const isOpen = (n, d, single) => prefs.open.has(n.key) ? prefs.open.get(n.key) : (d === 0 || single || onlyRest);
    function row(n, d, single) {
      const kids = [...n.kids.values()].filter(k => !onlyRest || restOf(k) > 0)
        .sort((a, c) => onlyRest ? restOf(c) - restOf(a) : a.name.localeCompare(c.name, 'fr', {numeric: true}));
      const open = kids.length > 0 && isOpen(n, d, single);
      const tr = el('tr', '', t); tr.className = 'budget2-depth' + Math.min(d, 4);
      const td = el('td', '', tr); td.style.paddingLeft = (6 + d * 16) + 'px';
      if (kids.length) {
        const btn = el('button', open ? '▾' : '▸', td); btn.type = 'button'; btn.className = 'budget2-toggle';
        btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', (open ? 'Replier ' : 'Déplier ') + n.name);
        btn.onclick = () => { prefs.open.set(n.key, !open); show(); };
      } else el('span', '', td).className = 'budget2-toggle-space';
      el('span', n.name, td);
      const ratio = n.v[0] > 0 ? Math.max(0, Math.min(100, n.v[2] / n.v[0] * 100)) : 0;
      td.title = n.name + ' · ' + (kind === 'DEP' ? 'réalisé ' : 'recetté ') + (n.v[0] > 0 ? ratio.toFixed(1).replace('.', ',') + ' %' : 'non calculable');
      const nums = kind === 'DEP' ? [n.v[0], n.v[1], n.v[3], n.v[2], n.v[4]] : [n.v[0], n.v[2], restOf(n)];
      nums.forEach((x, i) => { const c = el('td', money(x), tr); c.className = 'n' + (kind === 'REC' && i === 2 && x > 0 ? ' budget2-red' : ''); });
      if (open) for (const k of kids) row(k, d + 1, kids.length === 1);
    }
    const top = [...tree.kids.values()].filter(k => !onlyRest || restOf(k) > 0).sort((a, c) => onlyRest ? restOf(c) - restOf(a) : a.name.localeCompare(c.name, 'fr', {numeric: true}));
    for (const k of top) row(k, 0, top.length === 1);
    if (onlyRest) el('p', 'Lignes non soldées, de la plus grosse à la plus petite.', box).className = 'budget2-note';
  }
  function show() {
    cols.replaceChildren();
    const list = lines.filter(l => !prefs.value || pick(l) === prefs.value);
    side('Dépenses', 'DEP', list.filter(l => l.side === 'DEP'));
    side('Recettes', 'REC', list.filter(l => l.side === 'REC' && !isDgf(l)));
  }
  level.value = prefs.level; rest.checked = prefs.rest; fillValues();
  level.onchange = () => { prefs.level = level.value; prefs.value = ''; fillValues(); show(); };
  value.onchange = () => { prefs.value = value.value; show(); };
  rest.onchange = () => { prefs.rest = rest.checked; show(); };
  show();
}
