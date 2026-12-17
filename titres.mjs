// V0.20.0 : suivi des titres de recettes (YGESREC1), sur le modèle du suivi des EJ.
import {cents, clean} from './core.mjs';
const PALETTE = ['#E3D7F2', '#D5E5F4', '#CDEBE9', '#F3E3C8', '#F6D5DA', '#DDE8C9', '#E2E2E6'];
const INK = ['#6E4E99', '#3B7098', '#287D80', '#8A5A00', '#A23B4D', '#4F6B23', '#55555C'];
const DONE = new Set(['830', '903']);
// V0.20.1 : libellés des étapes, fournis par l'utilisatrice.
export const LABELS = {'310': 'À prendre en charge par l’agent comptable', '780': 'Pris en charge, en attente d’encaissement', '830': 'Soldé (extinction de la créance)', '903': 'Rejeté par l’agent comptable'};
const SHORT = {'310': 'À prendre en charge', '780': 'À encaisser', '830': 'Soldé', '903': 'Rejeté'};
const FIXED = {'310': ['#E3D7F2', '#6E4E99'], '780': ['#D5E5F4', '#3B7098'], '830': ['#CDEBE0', '#24744F'], '903': ['#F6D5DA', '#A23B4D']};
const euro = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});
const dayKey = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? m[3] + m[2] + m[1] : ''; };
export function daysSince(s, today = new Date()) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); if (!m) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1]), t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.round((t - d) / 864e5));
}
export function titresRecords(b) {
  if (!b) return [];
  const ix = new Map(b.headers.map((h, i) => [h, i]));
  return b.rows.map(r => {
    const g = k => ix.has(k) ? clean(r[ix.get(k)]) : '';
    let amount = 0; try { amount = cents(g('Montant TR') || g('Montant TTC')); } catch { amount = 0; }
    const classe = g('Classe'), num = g('Numéro');
    return {classe, title: [classe, num].filter(Boolean).join(' ') || g('N° de TR/facture'), tr: g('N° de TR/facture'), date: g('Date constat.') || g('Créé le'),
      stage: g('Etape'), stageDate: g('Date étape'), debtor: g('Nom prénom responsable / libellé client') || g('Nom prénom élève / libellé client') || g('Nom adresse confirmation'),
      object: g('Objet'), piece: g('N° pièce'), amount};
  });
}
// V0.20.2 : CGR et compte de chaque titre, lus dans les écritures CMCGR de même « Pièce » (N° pièce de YGESREC1).
export function titreImputations(accounting) {
  const map = new Map();
  if (!accounting) return map;
  const ix = new Map(accounting.headers.map((h, i) => [h, i]));
  for (const r of accounting.rows) {
    const g = k => ix.has(k) ? clean(r[ix.get(k)]) : '';
    const piece = g('Pièce'); if (!piece) continue;
    let e = map.get(piece); if (!e) map.set(piece, e = {cgr: new Set(), compte: new Set()});
    const cgr = g('CGR A').replace(/\s+/g, ' ').trim(); if (cgr) e.cgr.add(cgr);
    if (g('Compte')) e.compte.add(g('Compte'));
  }
  return map;
}
export function titresUI({view, el, b, accounting}) {
  const all = titresRecords(b), imp = titreImputations(accounting);
  for (const t of all) { const e = imp.get(t.piece); t.cgr = e ? [...e.cgr].join(' / ') : ''; t.compte = e ? [...e.compte].join(' / ') : ''; }
  if (!all.length) { el('p', 'Aucun titre de recettes importé pour ce périmètre.'); return; }
  const root = el('div', '', view); root.className = 'titres';
  const stages = [...new Set(all.map(t => t.stage))].sort((a, c) => a.localeCompare(c, 'fr', {numeric: true}));
  const color = s => FIXED[s]?.[0] || PALETTE[stages.indexOf(s) % PALETTE.length], ink = s => FIXED[s]?.[1] || INK[stages.indexOf(s) % INK.length];
  let stageFilter = '', quick = 'all', desc = true;
  const head = el('div', '', root); head.className = 'stage-bar-head';
  const count = el('strong', '', head); el('span', 'titres de recettes', head);
  const bar = el('div', '', root); bar.className = 'stage-bar';
  const segs = [];
  for (const s of stages) {
    const n = all.filter(t => t.stage === s).length, pct = 100 * n / all.length;
    const seg = el('span', pct >= 8 ? s + (SHORT[s] ? ' ' + SHORT[s] : '') + ' · ' + n : pct >= 3 ? s : '', bar); seg.className = 'stage-seg';
    seg.style.flexGrow = String(n); seg.style.background = color(s); seg.style.color = ink(s);
    seg.title = s + (LABELS[s] ? ' : ' + LABELS[s] : '') + ' · ' + n + ' titre(s). Cliquer pour filtrer.'; seg.tabIndex = 0; seg.setAttribute('role', 'button');
    const go = () => { stageFilter = stageFilter === s ? '' : s; show(); };
    seg.onclick = go; seg.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    segs.push([s, seg]);
  }
  const tools = el('div', '', root); tools.className = 'ej-quick titres-tools';
  const qb = [];
  for (const [k, l] of [['all', 'Tous'], ['RSCE', 'RSCE'], ['AUTR', 'AUTR'], ['notr', 'Sans n° de TR']]) {
    const x = el('button', l, tools); x.type = 'button'; x.onclick = () => { quick = k; show(); }; qb.push([k, x]);
  }
  const q = el('input', '', tools); q.placeholder = 'Rechercher un titre, débiteur, objet, montant…'; q.setAttribute('aria-label', 'Rechercher un titre');
  q.oninput = () => show();
  const note = el('p', '', root); note.className = 'titres-note';
  const holder = el('div', '', root); holder.className = 'titres-table';
  function list() {
    const needle = q.value.trim().toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ');
    return all.filter(t => (!stageFilter || t.stage === stageFilter)
      && (quick === 'all' || (quick === 'notr' ? !t.tr : t.classe === quick))
      && (!needle || [t.title, t.tr, t.stage, t.debtor, t.object, t.piece, t.cgr, t.compte, euro(t.amount), (t.amount / 100).toFixed(2).replace('.', ',')].join(' ').toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ').includes(needle)))
      .sort((a, c) => (desc ? -1 : 1) * (dayKey(a.date).localeCompare(dayKey(c.date)) || a.title.localeCompare(c.title, 'fr', {numeric: true})));
  }
  function show() {
    for (const [k, x] of qb) x.setAttribute('aria-pressed', String(k === quick));
    for (const [s, seg] of segs) { seg.setAttribute('aria-pressed', String(s === stageFilter)); seg.classList.toggle('stage-muted', !!stageFilter && s !== stageFilter); }
    const rows = list();
    count.textContent = String(rows.length);
    holder.replaceChildren();
    const t = el('table', '', holder), h = el('tr', '', t);
    ['Date constat.', 'Titre', 'N° de TR', 'Étape', 'Débiteur', 'Objet', 'CGR', 'Compte', 'Montant'].forEach((x, i) => {
      const th = el('th', x + (i === 0 ? (desc ? ' ↓' : ' ↑') : ''), h);
      if (i === 0) { th.style.cursor = 'pointer'; th.title = 'Trier par date'; th.onclick = () => { desc = !desc; show(); }; }
      if (i === 8) th.className = 'n';
    });
    for (const r of rows) {
      const tr = el('tr', '', t);
      el('td', r.date || '—', tr); el('td', r.title, tr); el('td', r.tr || '—', tr);
      const st = el('td', '', tr); const pill = el('span', r.stage || '—', st); pill.className = 'titres-pill'; pill.title = LABELS[r.stage] || '';if (SHORT[r.stage]) el('span', SHORT[r.stage], st).className = 'titres-short'; pill.style.background = color(r.stage); pill.style.color = ink(r.stage);
      const days = DONE.has(r.stage) ? null : daysSince(r.stageDate);
      if (days !== null) { const d = el('small', days + ' j', st); d.className = 'stage-age'; st.title = 'Étape ' + r.stage + ' depuis le ' + r.stageDate + ' (' + days + ' jours)'; }
      el('td', r.debtor || '—', tr); const o = el('td', r.object || '—', tr); o.title = r.object;
      el('td', r.cgr || '—', tr).className = 'titres-cgr'; el('td', r.compte || '—', tr);
      el('td', euro(r.amount), tr).className = 'n';
    }
    note.textContent = rows.length + ' titre' + (rows.length > 1 ? 's' : '') + ' · total ' + euro(rows.reduce((s, r) => s + r.amount, 0)) + (stageFilter ? ' · étape ' + stageFilter : '');
  }
  show();
}
