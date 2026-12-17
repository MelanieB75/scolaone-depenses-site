// V0.22.0 : exécution budgétaire détaillée (pages Budget et Suivi des titres de recettes).
// Un seul tableau : dépenses à gauche, recettes à droite, sur la même ligne de CGR ;
// regroupement section → service → domaine → activité ; alertes ; panneau de détail par activité.
// Sources : YECBU (budget), CMCGR (écritures), CLCA (étapes des EJ), YGESREC1 (titres).
import {cents, clean} from './core.mjs';
import {records} from './engagements.mjs';
import {labels as stageLabels} from './stage-chart-1013.mjs';
import {titresRecords, titreImputations, LABELS as titreLabels} from './titres.mjs';

const money = n => (n / 100).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const squash = s => String(s || '').replace(/\s+/g, '').toUpperCase();
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const lastWord = s => tidy(s).split(' ').at(-1) || '';
// « AP ENS TECH 0TA » sous « AP ENS TECH » → « 0TA ».
const strip = (s, parent) => { const a = tidy(s), p = tidy(parent); return p && a.startsWith(p + ' ') ? a.slice(p.length + 1) : lastWord(a); };
const SERVICES = {AP: 'Activités pédagogiques', VE: "Vie de l'élève", ALO: 'Administration et logistique', SRH: 'Restauration et hébergement',
  SBN: 'Bourses nationales', SSE: 'Services spéciaux', OPC: 'Opérations en capital'};
const isAmortCode = s => /(^|\s)0AMOR/i.test(tidy(s));
const isDgfCode = s => /(^|\s)0DGF$/i.test(tidy(s));
const prefsBy = {};
// V0.24.0 : origine des fonds d'après le code d'activité (0TA… taxe d'apprentissage ; autres 0… fonds propres ; 1… État ; 2… collectivités).
export const ORIGINS = [['fp', 'Fonds propres (dont DGF)'], ['ta', 'Taxe d’apprentissage'], ['etat', 'Aides État'], ['coll', 'Aides collectivités'], ['autre', 'Autres']];
export const originOf = code => { const c = String(code || '').trim().toUpperCase(); return c.startsWith('0TA') ? 'ta' : c[0] === '0' ? 'fp' : c[0] === '1' ? 'etat' : c[0] === '2' ? 'coll' : 'autre'; };
// Origine à appliquer à l'ouverture de la page Budget (clic depuis l'Accueil).
export function presetOrigin(o, mode = 'budget') { const p = prefsBy[mode]; if (p) Object.assign(p, {origin: o, service: '', domaine: '', activite: '', q: ''}); else prefsBy['pending-' + mode] = o; }

// Lignes du budget regroupées par activité, avec le détail par compte.
export function execLeaves(b) {
  if (!b) return [];
  const h = b.headers, ix = k => h.indexOf(k), ixi = re => h.findIndex(x => re.test(x));
  const sens = ix('Poste de niveau 2'), s4 = ix('CGR de niveau 4'), s5 = ix('CGR de niveau 5'), s6 = ix('CGR de niveau 6');
  const l4 = ix('Libellé CGR de niveau 4'), p4 = ix('Poste de niveau 4'), pl4 = ixi(/^libell[ée] (du )?poste de niveau 4$/i);
  const cols = Array.from({length: 5}, (_, i) => ix('Montant colonne ' + (i + 1)));
  const map = new Map(), rows = [];
  for (const r of b.rows) {
    const g = i => i < 0 ? '' : clean(r[i]);
    const sv = g(sens).toUpperCase(), side = sv.startsWith('REC') ? 'rec' : sv.startsWith('DEP') ? 'dep' : '';
    if (!side) continue;
    const service = tidy(g(s4)), domaine = tidy(g(s5)), activite = tidy(g(s6));
    const code = activite || domaine || service || 'Sans CGR';
    if (isAmortCode(code)) continue;
    const v = cols.map(j => { if (j < 0) return 0; try { return cents(r[j]); } catch { return 0; } });
    rows.push({side, v, leaf: code, service, domaine, serviceLabel: g(l4), compte: g(p4), compteLabel: g(pl4)});
  }
  // Op@le peut présenter un sens en négatif : remis en positif d'après le total ouvert.
  for (const side of ['dep', 'rec']) {
    const own = rows.filter(x => x.side === side);
    if (own.reduce((s, x) => s + x.v[0], 0) < 0) for (const x of own) x.v = x.v.map(n => -n || 0);
  }
  for (const x of rows) {
    let leaf = map.get(x.leaf);
    if (!leaf) {
      const svc = lastWord(x.service.split(' ')[0] || x.service) || x.service;
      const label = x.serviceLabel && squash(x.serviceLabel) !== squash(x.service) ? x.serviceLabel : SERVICES[svc] || '';
      map.set(x.leaf, leaf = {cgr: x.leaf, service: svc, serviceLabel: label, domaine: x.domaine ? strip(x.domaine, x.service) : '', activite: strip(x.leaf, x.domaine || x.service),
        section: svc === 'OPC' ? 'INVESTISSEMENT' : 'FONCTIONNEMENT', dep: null, rec: null, comptes: {dep: new Map(), rec: new Map()}, dgf: isDgfCode(x.leaf)});
    }
    if (!leaf[x.side]) leaf[x.side] = [0, 0, 0, 0, 0];
    x.v.forEach((n, i) => { leaf[x.side][i] += n; });
    if (/^[12]/.test(x.compte) && x.side === (x.compte.startsWith('2') ? 'dep' : 'rec')) leaf.section = 'INVESTISSEMENT';
    const cm = leaf.comptes[x.side], ck = x.compte || '';
    let c = cm.get(ck); if (!c) cm.set(ck, c = {compte: x.compte, label: x.compteLabel, v: [0, 0, 0, 0, 0]});
    x.v.forEach((n, i) => { c.v[i] += n; });
  }
  return [...map.values()];
}

// Chiffres affichés : budget, engagé, réalisé, en cours, disponible (dépenses) / reste à réaliser (recettes).
export const depNums = v => [v[0], v[1], v[2], v[3], v[4]];
export const recNums = v => [v[0], v[2] + v[3], v[2], v[3], v[0] - v[2] - v[3]];
export const depAlert = l => !!l.dep && (l.dep[1] > l.dep[0] || l.dep[4] < 0);
// Reste à recetter : les dépenses déjà réalisées dépassent ce qui est recetté ou en cours de l'être.
export const recAlert = l => !!l.dep && !!l.rec && !l.dgf && l.rec[0] > 0 && l.dep[2] > l.rec[2] + l.rec[3];
export function execRate(kind, v) {
  if (!v) return null;
  const [budget, engaged, done, pending] = kind === 'dep' ? depNums(v) : recNums(v);
  if (budget <= 0) return {pct: null, done: 0, pending: 0, tone: kind === 'dep' && engaged > 0 ? 'bad' : 'none'};
  const pct = engaged / budget * 100;
  const tone = kind === 'dep' ? (pct > 100.005 ? 'bad' : pct >= 75 ? 'warn' : 'ok') : (pct < 50 ? 'bad' : pct < 90 ? 'warn' : 'ok');
  return {pct, done: Math.max(0, Math.min(100, done / budget * 100)), pending: Math.max(0, Math.min(100, pending / budget * 100)), tone};
}

export function execUI({view, el, b, clca, accounting, titres, mode = 'budget'}) {
  const titresMode = mode === 'titres';
  const leaves = execLeaves(b).filter(l => !(titresMode && l.dgf && !l.dep));
  if (titresMode) for (const l of leaves) if (l.dgf) l.rec = null;
  if (!leaves.length) { el('p', 'Aucun budget importé pour ce périmètre.'); return; }
  const prefs = prefsBy[mode] ||= {service: '', domaine: '', activite: '', origin: '', q: '', depOnly: false, recOnly: titresMode, open: new Map(), all: false};
  if (prefsBy['pending-' + mode]) { prefs.origin = prefsBy['pending-' + mode]; delete prefsBy['pending-' + mode]; }
  const root = el('section', '', view); root.className = 'x-exec';
  const top = el('div', '', root); top.className = 'x-top';
  el('h3', titresMode ? 'Reste à recetter par activité' : 'Exécution budgétaire détaillée', top);
  const acts = el('div', '', top); acts.className = 'x-acts';
  const mkBtn = (t, fn, parent) => { const x = el('button', t, parent); x.type = 'button'; x.onclick = fn; return x; };
  mkBtn('Tout déplier', () => { prefs.all = true; prefs.open.clear(); show(); }, acts);
  mkBtn('Tout replier', () => { prefs.all = false; prefs.open.clear(); show(); }, acts);
  const bar = el('div', '', root); bar.className = 'x-filters';
  const sel = (label, key) => { const w = el('label', '', bar); el('span', label, w); const s = el('select', '', w); s.onchange = () => { prefs[key] = s.value; prefs.open.clear(); prefs.all = false; if (key === 'service') prefs.domaine = prefs.activite = ''; if (key === 'domaine') prefs.activite = ''; fill(); show(); }; return s; };
  const sOrigin = sel('Origine', 'origin'), sService = sel('Service', 'service'), sDomaine = sel('Domaine', 'domaine'), sActivite = sel('Activité', 'activite');
  const q = el('input', '', bar); q.type = 'search'; q.placeholder = 'Rechercher un code'; q.setAttribute('aria-label', 'Rechercher un code'); q.value = prefs.q;
  q.oninput = () => { prefs.q = q.value; show(); };
  const clear = mkBtn('Effacer les filtres', () => { Object.assign(prefs, {service: '', domaine: '', activite: '', origin: '', q: '', depOnly: false, recOnly: false}); q.value = ''; fill(); show(); }, bar);
  function options(s, values, all, cur, text = v => v) {
    s.replaceChildren(); const o = el('option', all, s); o.value = '';
    for (const v of [...new Set(values.filter(Boolean))].sort((a, c) => a.localeCompare(c, 'fr', {numeric: true}))) { const x = el('option', text(v), s); x.value = v; }
    s.value = [...s.options].some(x => x.value === cur) ? cur : '';
    return s.value;
  }
  function fill() {
    { sOrigin.replaceChildren(); const o = el('option', 'Toutes', sOrigin); o.value = ''; const have = new Set(leaves.map(l => originOf(l.activite))); for (const [k, lab] of ORIGINS) if (have.has(k)) { const x = el('option', lab, sOrigin); x.value = k; } if (!have.has(prefs.origin)) prefs.origin = ''; sOrigin.value = prefs.origin; }
    prefs.service = options(sService, leaves.map(l => l.service), 'Tous', prefs.service, v => (leaves.find(l => l.service === v)?.serviceLabel ? leaves.find(l => l.service === v).serviceLabel + ' (' + v + ')' : v));
    const inS = leaves.filter(l => !prefs.service || l.service === prefs.service);
    prefs.domaine = options(sDomaine, inS.map(l => l.domaine), 'Tous', prefs.domaine);
    prefs.activite = options(sActivite, inS.filter(l => !prefs.domaine || l.domaine === prefs.domaine).map(l => l.activite), 'Toutes', prefs.activite);
  }
  const wrap = el('div', '', root); wrap.className = 'x-scroll';
  const note = el('p', 'Montants en euros. Exécution = engagé / budget (recettes : réalisé + en cours / budget). Barre : réalisé en foncé, en cours en clair. '
    + 'Dépenses : vert sous 75 %, orange de 75 à 100 %, rouge au-delà. Recettes : rouge sous 50 %, orange de 50 à 90 %, vert au-delà. '
    + '« Reste à recetter » : activités dont les dépenses réalisées dépassent les recettes réalisées ou en cours. Cliquer sur une activité ouvre son détail.', root);
  note.className = 'x-note';

  function show() {
    clear.hidden = !(prefs.origin || prefs.service || prefs.domaine || prefs.activite || prefs.q || prefs.depOnly || prefs.recOnly);
    const needle = squash(prefs.q);
    const list = leaves.filter(l => (!prefs.origin || originOf(l.activite) === prefs.origin) && (!prefs.service || l.service === prefs.service) && (!prefs.domaine || l.domaine === prefs.domaine)
      && (!prefs.activite || l.activite === prefs.activite) && (!needle || squash(l.cgr).includes(needle))
      && (!(prefs.depOnly || prefs.recOnly) || (prefs.depOnly && depAlert(l)) || (prefs.recOnly && recAlert(l))));
    const filtered = !clear.hidden;
    wrap.replaceChildren();
    const t = el('table', '', wrap); t.className = 'x-table';
    const thead = el('thead', '', t), h1 = el('tr', '', thead), h2 = el('tr', '', thead);
    const first = el('th', 'Service, domaine, activité', h1); first.rowSpan = 2; first.className = 'x-name';
    for (const [kind, title, label, key] of [['dep', 'Dépenses', 'Alertes uniquement', 'depOnly'], ['rec', 'Recettes', 'Reste à recetter', 'recOnly']]) {
      const th = el('th', '', h1); th.colSpan = 6; th.className = 'x-group x-' + kind;
      el('span', title, th);
      const lab = el('label', '', th); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = prefs[key];
      cb.onchange = () => { prefs[key] = cb.checked; show(); }; lab.append(cb, ' ' + label);
      (kind === 'dep' ? ['Budget', 'Engagé', 'Réalisé', 'En cours', 'Disponible', 'Exécution'] : ['Budget', 'Engagé', 'Réalisé', 'En cours', 'Reste à réaliser', 'Exécution'])
        .forEach((x, i) => { const c = el('th', x, h2); c.className = 'n' + (i === 0 ? ' x-sep' : ''); });
    }
    const body = el('tbody', '', t);
    if (!list.length) { const tr = el('tr', '', body); const td = el('td', prefs.recOnly ? 'Aucune activité avec un reste à recetter.' : 'Aucune ligne pour ce filtre.', tr); td.colSpan = 13; td.className = 'x-empty'; return; }
    // Arborescence.
    const add = (a, v) => { if (!v) return a; const r = a || [0, 0, 0, 0, 0]; v.forEach((n, i) => { r[i] += n; }); return r; };
    const tree = new Map();
    const node = (map, key, name, extra) => { let n = map.get(key); if (!n) map.set(key, n = {key, name, kids: new Map(), dep: null, rec: null, ...extra}); return n; };
    for (const l of list) {
      const sec = node(tree, l.section, l.section, {depth: 0});
      const svc = node(sec.kids, l.section + '|' + l.service, l.service, {depth: 1, label: l.serviceLabel});
      const dom = l.domaine ? node(svc.kids, svc.key + '|' + l.domaine, l.domaine, {depth: 2}) : svc;
      const act = node(dom.kids, dom.key + '|' + l.cgr, l.activite, {depth: l.domaine ? 3 : 2, leaf: l});
      for (const n of new Set([sec, svc, dom, act])) { n.dep = add(n.dep, l.dep); n.rec = add(n.rec, l.rec); }
    }
    // V0.24.1 : par défaut, seules les sections sont dépliées (même filtré) ; tout s'ouvre seulement avec une alerte cochée ou une recherche de code.
    const isOpen = n => prefs.open.has(n.key) ? prefs.open.get(n.key) : prefs.all || prefs.depOnly || prefs.recOnly || !!needle || n.depth === 0;
    const sorted = m => [...m.values()].sort((a, c) => a.depth === 0 ? (a.name === 'FONCTIONNEMENT' ? -1 : 1) : a.name.localeCompare(c.name, 'fr', {numeric: true}));
    function cells(tr, kind, v, alertCells) {
      if (!v) { const td = el('td', '–', tr); td.className = 'n x-sep x-none'; for (let i = 0; i < 5; i++) el('td', '', tr); return; }
      (kind === 'dep' ? depNums(v) : recNums(v)).forEach((n, i) => {
        const td = el('td', money(n), tr); td.className = 'n' + (i === 0 ? ' x-sep' : '') + (alertCells.includes(i) ? ' x-alert' : '');
      });
      const r = execRate(kind, v), td = el('td', '', tr); td.className = 'x-rate';
      const meter = el('span', '', td); meter.className = 'x-meter x-' + r.tone;
      const a = el('span', '', meter); a.className = 'x-done'; a.style.width = r.done + '%';
      const p = el('span', '', meter); p.className = 'x-pending'; p.style.width = Math.min(r.pending, 100 - r.done) + '%';
      el('span', r.pct === null ? '—' : Math.round(r.pct) + ' %', td).className = 'x-pct';
    }
    function row(n) {
      const kids = sorted(n.kids), open = kids.length > 0 && isOpen(n);
      const tr = el('tr', '', body); tr.className = 'x-d' + n.depth + (n.leaf ? ' x-leaf' : '');
      const td = el('td', '', tr); td.className = 'x-name'; td.style.paddingLeft = (10 + n.depth * 18) + 'px';
      if (kids.length) {
        const btn = el('button', open ? '⌄' : '›', td); btn.type = 'button'; btn.className = 'x-toggle';
        btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', (open ? 'Replier ' : 'Déplier ') + n.name);
        btn.onclick = () => { prefs.open.set(n.key, !open); show(); };
      } else el('span', '', td).className = 'x-toggle-space';
      if (n.leaf) { const a = el('button', n.name, td); a.type = 'button'; a.className = 'x-link'; a.title = 'Détail de ' + n.leaf.cgr; a.onclick = () => detail(n.leaf); }
      else { el('span', n.name, td).className = 'x-label'; if (n.label) el('small', n.label, td); }
      const ra = prefs.recOnly && n.leaf && recAlert(n.leaf), da = prefs.depOnly && n.leaf && depAlert(n.leaf);
      cells(tr, 'dep', n.dep, [...(ra ? [2] : []), ...(da ? [4] : [])]);
      cells(tr, 'rec', n.rec, ra ? [2, 3] : []);
      if (open) for (const k of kids) row(k);
    }
    for (const n of sorted(tree)) row(n);
    const tot = el('tr', '', body); tot.className = 'x-total';
    el('td', filtered ? 'Total des lignes filtrées' : 'Total général', tot).className = 'x-name';
    let d = null, r = null; for (const l of list) { d = add(d, l.dep); r = add(r, l.rec); }
    cells(tot, 'dep', d, []); cells(tot, 'rec', r, []);
  }

  // Panneau de détail d'une activité.
  let engagementsCache = null, titresCache = null;
  function detail(l) {
    const dlg = document.createElement('dialog'); dlg.className = 'x-dialog'; document.body.append(dlg);
    const put = (tag, text, parent) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; parent.append(x); return x; };
    const head = put('header', undefined, dlg);
    put('small', [l.section, l.service, l.serviceLabel].filter(Boolean).join(' · '), head);
    put('h3', l.cgr, head);
    const close = put('button', '×', head); close.type = 'button'; close.className = 'x-close'; close.setAttribute('aria-label', 'Fermer'); close.onclick = () => dlg.close();
    dlg.onclose = () => dlg.remove();
    dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
    const main = put('div', undefined, dlg); main.className = 'x-dbody';
    const want = squash(l.cgr);
    const tableOf = (parent, heads, rows, numeric, foot) => {
      const t = put('table', undefined, parent); t.className = 'x-dtable';
      const hr = put('tr', undefined, put('thead', undefined, t)); heads.forEach((x, i) => { put('th', x, hr).className = numeric.includes(i) ? 'n' : ''; });
      const tb = put('tbody', undefined, t);
      for (const r of rows) { const tr = put('tr', undefined, tb); r.forEach((x, i) => { const td = put('td', undefined, tr); if (x instanceof Node) td.append(x); else td.textContent = x; if (numeric.includes(i)) td.className = 'n'; }); }
      if (foot) { const tr = put('tr', undefined, tb); tr.className = 'x-dfoot'; const td = put('td', foot[0], tr); td.colSpan = heads.length - 1; put('td', foot[1], tr).className = 'n'; }
      return t;
    };
    const figures = (box, names, nums) => { const f = put('div', undefined, box); f.className = 'x-figs'; names.forEach((n, i) => { const c = put('div', undefined, f); put('small', n, c); const s = put('strong', money(nums[i]) + ' €', c); if (i === 4 && nums[i] < 0) s.className = 'x-neg'; }); };
    const byCompte = (box, kind) => {
      const list = [...l.comptes[kind].values()].sort((a, c) => (a.compte || '').localeCompare(c.compte || '', 'fr', {numeric: true}));
      if (!list.length) return;
      const h = put('h5', 'Par compte ', box); put('small', "d'après le budget", h);
      tableOf(box, ['Compte', 'Libellé', 'Budget', 'Engagé', 'Réalisé', 'En cours'],
        list.map(c => { const n = kind === 'dep' ? depNums(c.v) : recNums(c.v); return [c.compte || '–', c.label || (c.compte ? '' : 'Crédits ouverts'), money(n[0]), money(n[1]), money(n[2]), money(n[3])]; }), [2, 3, 4, 5]);
    };
    if (l.dep) {
      const box = put('section', undefined, main); box.className = 'x-dbox x-dep';
      put('h4', 'Dépenses', box);
      figures(box, ['Budget', 'Engagé', 'Réalisé', 'En cours', 'Disponible'], depNums(l.dep));
      byCompte(box, 'dep');
      if (!engagementsCache) { try { engagementsCache = clca ? records(clca, accounting) : []; } catch { engagementsCache = []; } }
      const stageOf = new Map(); for (const r of engagementsCache) if (r.values[5]) stageOf.set(r.key, r.values[5]);
      const pending = engagementsCache.filter(r => squash(r.values[10]) === want && ['707', '715'].includes(r.values[5]));
      const h = put('h5', 'En cours ', box); put('small', pending.length + ' ligne(s) d’EJ avec une demande de paiement en cours (étapes 707 et 715)', h);
      if (pending.length) tableOf(box, ['Date', 'EJ', 'Fournisseur', 'Article', 'Étape', 'Compte', 'Montant'],
        pending.map(r => [r.values[0], r.values[1], r.values[6], r.values[8], r.values[5], r.values[9], Number.isSafeInteger(r.amount) ? money(r.amount) : '']), [6]);
      // Réalisé : écritures DP de CMCGR imputées sur ce CGR.
      const done = [];
      if (accounting) {
        const ix = new Map(accounting.headers.map((x, i) => [x, i])), seen = new Set();
        for (const r of accounting.rows) {
          const g = k => ix.has(k) ? clean(r[ix.get(k)]) : '';
          if (g('Type') !== 'DP' || squash(g('CGR A')) !== want) continue;
          const id = JSON.stringify([g('Ecriture'), g('N° de mvt'), g('Pièce'), g('Compte'), g('CGR A'), g('Montant débit'), g('Montant crédit')]);
          if (seen.has(id)) continue; seen.add(id);
          let amount; try { amount = cents(g('Montant débit')) - cents(g('Montant crédit')); } catch { continue; }
          if (!/^[26]/.test(g('Compte'))) continue;
          const m = /^(EJM?)\s+(\d+)\s+(\d+)\s+(.+)$/.exec(g('Libellé complémentaire écriture'));
          const key = m ? JSON.stringify([m[1], m[2].replace(/\s/g, ''), m[3].replace(/\s/g, '')]) : '';
          const stage = stageOf.get(key);
          done.push({date: g('Date comptable'), dp: g('Pièce'), ej: m ? m[1] + ' ' + m[2] + '-' + m[3] : '', supplier: m ? m[4] : '', ref: g('Pièce externe'), stage, compte: g('Compte'), amount});
        }
      }
      const dk = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? m[3] + m[2] + m[1] : ''; };
      done.sort((a, c) => dk(c.date).localeCompare(dk(a.date)) || c.dp.localeCompare(a.dp));
      const h2 = put('h5', 'Réalisé ', box); put('small', done.length + ' écriture(s) de demande de paiement', h2);
      if (!accounting) put('p', 'Importer les écritures (CMCGR) pour voir le détail.', box).className = 'x-muted';
      else if (done.length) {
        const total = done.reduce((s, e) => s + e.amount, 0);
        tableOf(box, ['Date', 'Pièce', 'EJ', 'Fournisseur', 'Facture', 'Paiement', 'Compte', 'Montant'],
          done.map(e => { const s = document.createElement('span'); s.textContent = e.stage ? (stageLabels[e.stage] || e.stage).replace(/^\d+ : /, '') : '—'; s.className = e.stage === '940' ? 'x-paid' : ''; return [e.date, e.dp, e.ej, e.supplier, e.ref, s, e.compte, money(e.amount)]; }),
          [7], ['Total des demandes de paiement', money(total)]);
        const gap = l.dep[2] - total;
        if (Math.abs(gap) >= 1) put('p', 'Écart de ' + money(gap) + ' € avec le réalisé du budget (autres écritures : réimputations, ordres de reversement…).', box).className = 'x-muted';
      } else put('p', 'Aucune demande de paiement trouvée dans les écritures.', box).className = 'x-muted';
    }
    if (l.rec) {
      const box = put('section', undefined, main); box.className = 'x-dbox x-rec';
      put('h4', 'Recettes', box);
      figures(box, ['Budget', 'Engagé', 'Réalisé', 'En cours', 'Reste à réaliser'], recNums(l.rec));
      byCompte(box, 'rec');
      if (!titresCache) { const imp = titreImputations(accounting); titresCache = titresRecords(titres).map(t => ({...t, cgr: imp.get(t.piece)?.cgr || new Set()})); }
      const mine = titresCache.filter(t => [...t.cgr].some(c => squash(c) === want));
      const h = put('h5', 'Titres de recettes ', box); put('small', mine.length + ' titre(s)', h);
      if (!titres) put('p', 'Importer les titres (YGESREC1) pour voir le détail.', box).className = 'x-muted';
      else if (mine.length) tableOf(box, ['Date', 'Titre', 'N° de TR', 'Étape', 'Débiteur', 'Objet', 'Montant'],
        mine.map(t => [t.date, t.title, t.tr, t.stage ? t.stage + ' · ' + (titreLabels[t.stage] || '') : '—', t.debtor, t.object, money(t.amount)]), [6],
        ['Total des titres', money(mine.reduce((s, t) => s + t.amount, 0))]);
      else put('p', 'Aucun titre trouvé pour cette activité.', box).className = 'x-muted';
    }
    dlg.showModal();
  }
  fill(); show();
  return {setOrigin(o) { prefs.open.clear(); Object.assign(prefs, {all: false, origin: o, service: '', domaine: '', activite: '', q: ''}); q.value = ''; fill(); show(); root.scrollIntoView({behavior: 'smooth', block: 'start'}); }};
}
