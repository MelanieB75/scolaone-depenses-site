import {accountingStats} from './accounting.mjs';
import {dateKey} from './engagements.mjs';
const palette=['#EBD8A5','#CDBBE9','#B8CDEF','#A8D9C3','#E8BBD3','#D5D5D5'];
export const labels={'194':'194 : En attente de signature de l’EJ par l’ordonnateur','300':'300 : BDC édité, en attente de service fait','670':'670 : En attente de paiement','703':'703 : Rejet','707':'707 : En attente de signature de la demande de paiement par l’ordonnateur','715':'715 : DP prise en charge par l’agent comptable','890':'890 : DP prise en charge par l’agent comptable','940':'940 : Demande de paiement payée'};
export const colors={'194':'#E9DDF5','300':'#DFDFF5','670':'#D8E3F5','703':'#D5E5F4','707':'#D2E8F2','715':'#CDEBE9','890':'#C5E8DB','940':'#B0DCC6'};const countColors={'194':'#8053A5','300':'#6560A5','670':'#466CA5','703':'#3B7098','707':'#32758D','715':'#287D80','890':'#287A64','940':'#206A49'};const color=(b,i)=>colors[b.stage]||palette[i%palette.length];
export function stageStats(rows,year,clca,accounting){
 const groups=new Map();for(const r of rows){if(r.values[5]==='970')continue;if(!groups.has(r.key))groups.set(r.key,[]);groups.get(r.key).push(r);}
 const buckets=new Map(Object.entries(labels).map(([stage,label])=>[stage,{stage,label,keys:new Set(),amount:0,missing:0}]));let excluded=0;const remaining={amount:0,keys:new Set(),missing:new Set()};
 for(const [key,rs] of groups){const dates=rs.map(r=>dateKey(r.created||r.values[0]));if(!dates.every(d=>d&&d.slice(0,4)===String(year))){excluded++;continue;}
  const stages=[...new Set(rs.map(r=>r.values[5]||'Inconnue'))];const stage=stages.length===1?stages[0]:'Mixte';
  if(!buckets.has(stage))buckets.set(stage,{stage,label:labels[stage]||(stage==='Mixte'?'Étapes multiples':stage==='Inconnue'?'Étape inconnue':`${stage} : Étape ${stage}`),keys:new Set(),amount:0,missing:0});
  const b=buckets.get(stage);b.keys.add(key);
  // V0.16.0 : reste à payer = montant des lignes 2026 pas encore payées (commande, ou DP si elle existe).
  for(const r of rs){if(r.values[5]==='940')continue;if(Number.isSafeInteger(r.amount)){remaining.amount+=r.amount;remaining.keys.add(key);}else remaining.missing.add(key);}
  const unique=[...new Map(rs.map(r=>[r.line||r.source||JSON.stringify(r.values),r])).values()];
  const known=unique.filter(r=>Number.isSafeInteger(r.amount)&&(r.postings?.length||r.amountKind==='NT'||(!r.amountKind&&r.values[11])));
  b.amount+=known.reduce((s,r)=>s+r.amount,0);if(known.length!==unique.length)b.missing++;
 }
 if(clca){const finance=accountingStats(clca,accounting,year);for(const b of buckets.values()){b.amount=0;b.missing=0;}for(const [stage,f] of finance.buckets){if(!buckets.has(stage))buckets.set(stage,{stage,label:stage==='Non rapproché'?'Écritures non rapprochées':stage,keys:new Set(),amount:0,missing:0});const b=buckets.get(stage);b.amount=f.amount;b.keys=new Set([...b.keys,...f.keys]);}const items=[...buckets.values()];return {year,items,total:items.reduce((s,b)=>s+b.keys.size,0),amount:items.reduce((s,b)=>s+b.amount,0),missing:0,excluded,finance,remaining};}
 const items=[...buckets.values()].sort((a,b)=>a.stage.localeCompare(b.stage,'fr',{numeric:true}));
 return {year,items,total:items.reduce((s,b)=>s+b.keys.size,0),amount:items.reduce((s,b)=>s+b.amount,0),missing:items.reduce((s,b)=>s+b.missing,0),excluded,remaining};
}
export function dashboard(root,stats,onFilter){
 const add=(tag,text,parent)=>{const x=document.createElement(tag);x.textContent=text;parent.append(x);return x;};
 const fmt=n=>(n/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
 const items=stats.items.filter(b=>Object.hasOwn(labels,b.stage)||(b.keys.size&&b.stage!=='Non rapproché')), total=items.reduce((s,b)=>s+b.keys.size,0);
 const card=add('section','',root);card.className='stage-card';add('h3','Suivi des EJ/EJM — '+stats.year,card);
 const body=add('div','',card);body.className='stage-body';const left=add('div','',body);left.className='stage-chart-wrap';
 const ring=add('div','',left);ring.className='stage-ring';ring.style.background='#eee';
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 200 200');svg.classList.add('stage-svg');ring.append(svg);
 const center=add('div','',ring);center.className='stage-center';const centerCount=add('strong',String(total),center);add('small','EJ / EJM',center);
 const tip=add('div','',left);tip.className='stage-tooltip';tip.hidden=true;tip.setAttribute('role','tooltip');
 const legend=add('div','',body);legend.className='stage-legend';let active=null,offset=0;const controls=[];
 function paint(){centerCount.textContent=String(active?active.keys.size:total);ring.classList.toggle('has-selection',!!active);for(const [x,k] of controls){x.setAttribute('aria-pressed',String(active===k));x.classList.toggle('stage-muted',!!active&&active!==k);}}
 function choose(b){active=active===b?null:b;paint();onFilter(active?.keys||null);}
 for(const [i,b] of items.entries()){
  const pct=total?100*b.keys.size/total:0, description=b.label+' · '+b.keys.size+' EJ/EJM · '+pct.toFixed(1).replace('.',',')+' % · '+(stats.finance&&!stats.finance.available?'Montant indisponible':fmt(b.amount));
  if(pct){const c=document.createElementNS(ns,'path');const point=(r,t)=>[100+r*Math.cos(t*Math.PI/50-Math.PI/2),100+r*Math.sin(t*Math.PI/50-Math.PI/2)].join(' ');const end=offset+Math.min(pct,99.9999);const large=pct>50?1:0;const path=`M ${point(98,offset)} A 98 98 0 ${large} 1 ${point(98,end)} L ${point(58,end)} A 58 58 0 ${large} 0 ${point(58,offset)} Z`;for(const [k,v] of Object.entries({d:path,fill:color(b,i),tabindex:0,role:'button','aria-label':description,'aria-pressed':'false'}))c.setAttribute(k,v);const angle=(offset+pct/2)*Math.PI/50-Math.PI/2; c.style.setProperty('--shift-x',`${4*Math.cos(angle)}px`);c.style.setProperty('--shift-y',`${4*Math.sin(angle)}px`);svg.append(c);controls.push([c,b]);c.addEventListener('pointerenter',()=>{tip.textContent=description;tip.hidden=false;});c.addEventListener('pointerleave',()=>tip.hidden=true);c.addEventListener('focus',()=>{tip.textContent=description;tip.hidden=false;});c.addEventListener('blur',()=>tip.hidden=true);c.addEventListener('click',()=>choose(b));c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(b);}});
  if(pct>=3){const rad=(offset+pct/2)*Math.PI/50-Math.PI/2;const label=add('span',pct.toFixed(1).replace('.',',')+' %',ring);label.className='stage-percent';label.style.left=(50+39.5*Math.cos(rad))+'%';label.style.top=(50+39.5*Math.sin(rad))+'%';label.style.transform='translate(-50%,-50%)';}offset+=pct;}
  const btn=add('button','',legend);btn.type='button';btn.style.background=color(b,i);btn.setAttribute('aria-pressed','false');controls.push([btn,b]);const dot=add('span','',btn);dot.style.background=color(b,i);const txt=add('div','',btn);txt.className='stage-item-text';add('strong',b.label,txt).className='stage-item-label';const count=add('span',String(b.keys.size),txt);count.className='stage-item-count';count.style.setProperty('color',countColors[b.stage]||'#252525','important');add('small',stats.finance&&!stats.finance.available?'Montant indisponible':fmt(b.amount),txt).className='stage-item-amount';btn.onclick=()=>choose(b);btn.setAttribute('aria-label',description);const check=add('span','✓',btn);check.className='stage-selection-check';
 }
 const summary=add('div','',card);card.insertBefore(summary,body);summary.className='financial-summary';const paid=items.find(b=>b.stage==='940');for(const [label,amount] of [['Total comptable CMCGR',stats.amount],['Total payé',paid?.amount||0],['Reste à payer',stats.remaining?.amount||0]]){const tile=add('div','',summary);tile.className='financial-tile';if(label==='Reste à payer'){const rem=stats.remaining;tile.title='Montant des engagements '+stats.year+' pas encore payés (étapes 194 à 890) : montant commandé, ou montant de la DP quand elle existe.'+(rem?.missing.size?' '+rem.missing.size+' engagement(s) sans montant dans Op@le, non comptés.':'');}tile.style.setProperty('border','1px solid #92929a','important');tile.style.setProperty('box-shadow','none','important');add('small',label,tile);add('strong',label!=='Reste à payer'&&stats.finance&&!stats.finance.available?'Indisponible':fmt(amount),tile);if(label==='Reste à payer'&&stats.remaining)add('small',stats.remaining.keys.size+' engagement'+(stats.remaining.keys.size>1?'s':'')+' en cours'+(stats.remaining.missing.size?' · '+stats.remaining.missing.size+' sans montant':''),tile).className='financial-sub';}
 if(stats.finance&&!stats.finance.available)add('p','Montants indisponibles : CMCGR absent.',card);
 return ()=>{active=null;paint();tip.hidden=true;};
}
