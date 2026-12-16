import {clean,cents} from './core.mjs';
import {engagementKey} from './enrich.mjs';
import {dateKey} from './engagements.mjs';
export function accountingStats(clca,accounting,year){
 const stages=new Map(), h=clca.headers;for(const r of clca.rows){const g=k=>clean(r[h.indexOf(k)]);if(!['EJ','EJM'].includes(g('Classe')))continue;const key=engagementKey(g('Classe'),g('N° commande'),g('Sous-numéro'));if(!stages.has(key))stages.set(key,new Set());stages.get(key).add(g('Etape'));}
 const byKey=new Map();const buckets=new Map(), excluded={amount:0,count:0};let invalid=0;const ah=accounting?.headers||[];for(const r of accounting?.rows||[]){const g=k=>clean(r[ah.indexOf(k)]);if(!['DP','DREV','ACSF','FNPE','AFNE','ENGD','DEND'].includes(g('Type'))||! /^[26]/.test(g('Compte')))continue;const date=dateKey(g('Date comptable'));if(!date){invalid++;continue;}if(date.slice(0,4)!==String(year))continue;let amount;try{amount=cents(g('Montant débit'))-cents(g('Montant crédit'));}catch{invalid++;continue;}const m=/^(EJM?)\s+(\d+)\s+(\d+)\b/.exec(g('Libellé complémentaire écriture'));const key=m?engagementKey(...m.slice(1)):null;const ss=stages.get(key);const stage=ss?.size===1?[...ss][0]:ss?'Mixte':'Non rapproché';if(stage==='970'){excluded.amount+=amount;excluded.count++;continue;}if(!buckets.has(stage))buckets.set(stage,{stage,amount:0,keys:new Set(),count:0});const b=buckets.get(stage);b.amount+=amount;b.count++;if(ss){b.keys.add(key);byKey.set(key,(byKey.get(key)||0)+amount); }}
 return {byKey,buckets,excluded,invalid,available:!!accounting};
}
