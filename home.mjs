// Accueil : tableau de bord (V0.17.0). Chaque carte mène à la page concernée.
import {cents, clean, budgetPresentation, amortRow} from './core.mjs';
import {records, fullNames} from './engagements.mjs';
import {stageStats} from './stage-chart-1013.mjs';
import {invoiceRecords} from './invoices.mjs';

const euros = n => (n / 100).toLocaleString('fr-FR', {style: 'currency', currency: 'EUR'});

// Budget de dépenses : ouvert, engagé, réalisé, disponible (mêmes calculs que la page Budget).
function budget(b) {
  if (!b) return null;
  const h = b.headers, idx = h.indexOf('Poste de niveau 2'), s = h.indexOf('CGR de niveau 4');
  const a = Array.from({length: 5}, (_, i) => h.indexOf('Montant colonne ' + (i + 1))), tot = new Map();
  for (const r of b.rows) {
    if (amortRow(h, r)) continue;
    const k = clean(r[idx]) + ' / ' + clean(r[s]), v = tot.get(k) || [0, 0, 0, 0, 0];
    a.forEach((j, i) => { try { v[i] += cents(r[j]); } catch {} });
    tot.set(k, v);
  }
  const dep = budgetPresentation(tot).filter(([k]) => k.startsWith('DEP / '));
  const sum = i => dep.reduce((x, [, v]) => x + v[i], 0);
  return {open: sum(0), done: sum(2), available: sum(4)};
}

// « il y a 2 h », « il y a 3 jours »…
export function since(iso, now = new Date()) {
  const t = Date.parse(iso);
  if (!t) return '';
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 1) return 'à l’instant';
  if (min < 60) return 'il y a ' + min + ' min';
  const h = Math.round(min / 60);
  if (h < 24) return 'il y a ' + h + ' h';
  const d = Math.round(h / 24);
  return 'il y a ' + d + ' jour' + (d > 1 ? 's' : '');
}

export function lastSync(batches) {
  return batches.map(b => b.date).filter(Boolean).sort().at(-1) || '';
}

export function homeUI({view, el, go, latest, scope, state}) {
  const cards = el('div', '', view); cards.className = 'home-cards';
  const card = (title, value, sub, page, tone) => {
    const c = el('article', '', cards); c.className = 'home-card card-link ' + tone;
    c.tabIndex = 0; c.setAttribute('role', 'button'); c.title = 'Ouvrir ' + page;
    el('small', title, c); el('strong', value, c); if (sub) el('span', sub, c);
    const open = () => go(page);
    c.addEventListener('click', open);
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  };

  // Reste à payer (Suivi des dépenses).
  const clca = latest('CLCA');
  if (clca) {
    let stats = null;
    try {
      const rows = records(clca, latest('CMCGR'), fullNames([latest('YGTFBAC'), latest('YGFAA3')]), state.supplierNames);
      stats = stageStats(rows, scope.year, clca, latest('CMCGR'));
    } catch {}
    const rem = stats?.remaining;
    card('Reste à payer ' + scope.year, rem ? euros(rem.amount) : '—',
      rem ? rem.keys.size + ' engagement' + (rem.keys.size > 1 ? 's' : '') + ' en cours' : 'Calcul impossible', 'Suivi des dépenses', 'tone-mint');
  } else card('Reste à payer', '—', 'Commandes (CLCA) non importées', 'Synchronisation Op@le', 'tone-mint');

  // Factures en attente (Gestion du pré-SAS et CPP).
  for (const [kind, title] of [['YGTFBAC', 'Pré-SAS Chorus'], ['YGFAA3', 'Factures CPP']]) {
    const b = latest(kind);
    let list = [];
    try { list = invoiceRecords(b); } catch {}
    card(title, b ? list.length + ' facture' + (list.length > 1 ? 's' : '') : '—',
      b ? euros(list.reduce((s, r) => s + r.amount, 0)) : 'Non importé', 'Gestion du pré-SAS et CPP', kind === 'YGTFBAC' ? 'tone-lav' : 'tone-sand');
  }

  // Budget disponible (Budget).
  const bud = budget(latest('YECBU'));
  card('Budget disponible', bud ? euros(bud.available) : '—',
    bud ? 'sur ' + euros(bud.open) + ' ouverts' : 'Budget (YECBU) non importé', 'Budget', 'tone-blue');

  // Dernière synchronisation.
  const last = lastSync(state.batches.filter(b => b.est === scope.est));
  card('Dernière synchronisation', last ? since(last) : 'Jamais',
    last ? new Date(last).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'}) : 'Cliquez pour importer depuis Op@le', 'Synchronisation Op@le', 'tone-pink');
}
