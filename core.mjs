export const kinds=['YECBU','CMCGR','CLCA','YGESREC1','YGTFBAC','YGFAA3'];
export const clean=v=>String(v??'').trim().replace(/^=\("([^"\r\n]*)"\)$/,'$1');
export function csv(s){let rows=[],r=[],v='',q=false; s=s.replace(/^\ufeff/,'');for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'&&(q||!v)){if(q&&s[i+1]==='"'){v+='"';i++;}else q=!q;}else if(!q&&c===';'){r.push(v);v='';}else if(!q&&c==='\n'){r.push(v.replace(/\r$/,''));rows.push(r);r=[];v='';}else v+=c;}if(q)throw Error('CSV incomplet');if(v||r.length){r.push(v.replace(/\r$/,''));rows.push(r);}return rows.filter(r=>r.some(x=>x.trim()));}
export function normalize(rows,kind,est){if(rows[0]?.[0]==='Job :'){rows=rows.slice(1);if(rows[1].slice(81,86).join('|')!=='Budget|Engagé|Réalisé comptable|En cours|Disponible')throw Error('Colonnes budget inconnues');rows=rows.map(r=>r.slice(0,76));}let h=[],used=new Set();for(let x of rows[0]||[]){let b=x.trim()||'Colonne '+(h.length+1),n=b,i=1;while(used.has(n))n=b+' ['+(++i)+']';used.add(n);h.push(n);}const required={YECBU:['CGR de niveau 4','Poste de niveau 2','Montant colonne 5'],CMCGR:['Pièce','Montant débit','Montant crédit'],CLCA:['Classe','N° commande','Article','Qté solde réception'],YGESREC1:['Montant TR','N° de TR/facture'],YGTFBAC:['Numéro interne','Référence','Montant TTC de la facture','Identifiant externe 1'],YGFAA3:["N° d'opération",'Référence','Montant TTC','Validation']}[kind];let idx=h.indexOf(kind==='CMCGR'?'Ets':'Etablissement');if(!required?.every(x=>used.has(x))||idx<0||(rows.length<2&&!isInvoice(kind))||rows.length>20001||h.length>250||rows.slice(1).some(r=>r.length!==h.length||clean(r[idx])!==est||r.some(v=>v.length>10000)))throw Error('Structure ou établissement non conforme : '+kind);return {headers:h,rows:rows.slice(1)};}
export function cents(v){let s=clean(v).replace(/[\s\u202f]/g,'').replace(',','.');if(!/^-?\d+(\.\d{1,2})?$/.test(s))throw Error('Montant absent ou invalide');let [a,b='']=s.replace('-','').split('.');let n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n))throw Error('Montant excessif');return s.startsWith('-')?-n:n;}

// Presentation only: YECBU real exports use negative expenditure amounts.
export function budgetPresentation(tot){
  const entries=[...tot];
  const total=entries.filter(([k])=>k.startsWith('DEP / ')).reduce((s,[,v])=>s+v[0],0);
  const factor=total<0?-1:1;
  return entries.map(([k,v])=>[k,v.map(n=>k.startsWith('DEP / ')?n*factor:n)]);
}

export const isInvoice=k=>["YGTFBAC","YGFAA3"].includes(k);

// V0.21.2 : ligne budgétaire d'amortissement (activité CGR de niveau 6 commençant par 0AMOR), exclue des pages Budget et Accueil.
export function amortRow(h,r){const i=h.indexOf('CGR de niveau 6');return i>=0&&/(^|\s)0AMOR/i.test(clean(r[i]).replace(/\s+/g,' ').trim());}
