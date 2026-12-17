// V0.24.0 : tableau de bord Dépenses / Recettes et répartition par origine des fonds (pages Budget et Accueil).
// Origine d'après le code d'activité (règle donnée par l'utilisatrice) :
// 0TA… taxe d'apprentissage ; autres codes 0… (dont 0DGF) fonds propres ; 1… aides de l'État ; 2… aides des collectivités.
import {execLeaves, execRate, depNums, recNums, ORIGINS, originOf} from './exec.mjs';
export {ORIGINS, originOf};
const euro = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});
const pct = (a, b) => b > 0 ? (a / b * 100).toLocaleString('fr-FR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' %' : '—';

export function fundsTotals(leaves) {
  const t = {dep: [0, 0, 0, 0, 0], rec: [0, 0, 0, 0, 0], by: new Map()};
  for (const l of leaves) {
    const o = originOf(l.activite);
    let g = t.by.get(o); if (!g) t.by.set(o, g = {dep: [0, 0, 0, 0, 0], rec: [0, 0, 0, 0, 0]});
    for (const k of ['dep', 'rec']) if (l[k]) l[k].forEach((n, i) => { t[k][i] += n; g[k][i] += n; });
  }
  return t;
}

export function fundsUI({view, el, b, onPick, compact = false}) {
  const leaves = execLeaves(b);
  if (!leaves.length) return;
  const t = fundsTotals(leaves);
  const grid = el('div', '', view); grid.className = 'fd-grid' + (compact ? ' fd-compact' : '');
  const put = (tag, text, parent, cls) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; if (cls) x.className = cls; parent.append(x); return x; };
  for (const kind of ['dep', 'rec']) {
    const v = t[kind], [budget, engaged, done, pending, left] = kind === 'dep' ? depNums(v) : recNums(v);
    const card = put('section', undefined, grid, 'fd-card fd-' + kind);
    const head = put('div', undefined, card, 'fd-head');
    put('h3', kind === 'dep' ? 'Dépenses' : 'Recettes', head);
    put('span', pct(engaged, budget) + (kind === 'dep' ? ' des crédits engagés' : ' des recettes engagées'), head, 'fd-badge');
    const bar = put('div', undefined, card, 'fd-bar');
    const w = n => budget > 0 ? Math.max(0, Math.min(100, n / budget * 100)) : 0;
    put('span', undefined, bar, 'fd-done').style.width = w(done) + '%';
    put('span', undefined, bar, 'fd-pending').style.width = Math.min(w(pending), 100 - w(done)) + '%';
    const legend = put('div', undefined, card, 'fd-legend');
    for (const [cls, label, n] of [['fd-done', 'Réalisé', done], ['fd-pending', 'En cours', pending], ['fd-left', kind === 'dep' ? 'Disponible' : 'Reste à réaliser', left]]) {
      const s = put('span', undefined, legend); put('i', undefined, s, cls); s.append(label + ' ' + pct(n, budget));
    }
    const figs = put('div', undefined, card, 'fd-figs');
    for (const [label, n] of [['Budget', budget], ['Engagé', engaged], ['Réalisé', done], ['En cours', pending], [kind === 'dep' ? 'Disponible' : 'Reste à réaliser', left]]) {
      const c = put('div', undefined, figs); put('small', label, c); put('strong', euro(n), c, n < 0 ? 'fd-neg' : '');
    }
    put('h4', 'Par origine des fonds', card);
    const tab = put('table', undefined, card, 'fd-table');
    const hr = put('tr', undefined, put('thead', undefined, tab));
    ['', 'Budget', 'Engagé', 'Exécution'].forEach((x, i) => put('th', x, hr, i ? 'n' : ''));
    const body = put('tbody', undefined, tab);
    for (const [o, label] of ORIGINS) {
      const g = t.by.get(o)?.[kind]; if (!g || (o === 'autre' && !g.some(Boolean)) || !g.some(Boolean)) continue;
      const [gb, ge] = kind === 'dep' ? depNums(g) : recNums(g), r = execRate(kind, g);
      const tr = put('tr', undefined, body);
      const td = put('td', undefined, tr);
      if (onPick) { const a = put('button', label, td, 'fd-pick'); a.type = 'button'; a.title = 'Voir les activités : ' + label; a.onclick = () => onPick(o); }
      else td.textContent = label;
      put('td', euro(gb), tr, 'n'); put('td', euro(ge), tr, 'n');
      const rt = put('td', undefined, tr, 'n fd-rate');
      const m = put('span', undefined, rt, 'x-meter x-' + r.tone);
      put('span', undefined, m, 'x-done').style.width = r.done + '%';
      put('span', undefined, m, 'x-pending').style.width = Math.min(r.pending, 100 - r.done) + '%';
      put('span', r.pct === null ? '—' : pct(ge, gb), rt, 'x-pct');
    }
  }
}
