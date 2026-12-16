// Suivi des dépenses — compléments V0.16.0 :
//  - regroupement des lignes d'un même EJ en une ligne de synthèse ;
//  - repérage des engagements des exercices antérieurs.
import {dateKey} from './engagements.mjs';

export const createdKey = r => dateKey(r.created || r.values[0]);
export const createdYear = r => Number(createdKey(r).slice(0, 4)) || 0;

// Lignes regroupées par engagement, dans l'ordre de la liste (déjà triée).
// Chaque groupe : {key, rows, summary} où summary a la même forme qu'une ligne (values, postings, amount…).
export function groupByEj(list) {
  const groups = new Map();
  for (const r of list) {
    if (!groups.has(r.key)) groups.set(r.key, []);
    groups.get(r.key).push(r);
  }
  return [...groups].map(([key, rows]) => ({key, rows, summary: rows.length === 1 ? rows[0] : summarize(key, rows)}));
}

const uniq = xs => [...new Set(xs.filter(Boolean))];
const money = n => (n / 100).toFixed(2).replace('.', ',');

function summarize(key, rows) {
  const first = rows[0], v = i => rows.map(r => r.values[i]);
  const dates = rows.map(r => createdKey(r)).filter(Boolean).sort();
  const oldest = dates.length ? rows.find(r => createdKey(r) === dates[0]) : first;
  const stages = uniq(v(5)), sf = uniq(v(2));
  const amounts = rows.map(r => r.amount);
  const known = amounts.every(a => Number.isSafeInteger(a));
  const labels = uniq(v(8));
  const values = [
    oldest.values[0],
    first.values[1],
    sf.length === 1 ? sf[0] : sf.includes('Saisir le SF') ? 'Saisir le SF' : sf.join(' / '),
    uniq(v(3)).join(' / '),
    '',
    stages.length === 1 ? stages[0] : stages.join(' / '),
    first.values[6],
    rows.length + ' lignes',
    labels[0] + (labels.length > 1 ? ' + ' + (labels.length - 1) + ' autre' + (labels.length > 2 ? 's' : '') : ''),
    uniq(v(9)).join(' / '),
    uniq(v(10)).join(' / '),
    known ? money(amounts.reduce((s, a) => s + a, 0)) : '',
  ];
  return {
    ...first, key, values, created: oldest.created, summary: true, count: rows.length,
    postings: rows.flatMap(r => r.postings || []),
    amount: known ? amounts.reduce((s, a) => s + a, 0) : null,
    amountSource: known ? 'Total des ' + rows.length + ' lignes de l’engagement' : 'Total incomplet : au moins une ligne sans montant',
  };
}

// V0.17.1 : ancienneté en étape 715. Op@le n'extrait pas l'historique des étapes : on prend la date comptable
// la plus récente des écritures DP de la ligne (approximation validée par l'utilisateur).
export function stageAge(r,today=new Date()){if(!['715','890'].includes(r.values[5]))return null;let best=null;for(const e of r.postings||[]){const m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(e.date||'');if(!m)continue;const d=new Date(+m[3],m[2]-1,+m[1]);if(!best||d>best.d)best={d,text:m[0]};}if(!best)return null;const t=new Date(today.getFullYear(),today.getMonth(),today.getDate());return {date:best.text,days:Math.max(0,Math.round((t-best.d)/864e5))};}
