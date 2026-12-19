import {check} from './core.mjs';
import {lookup34} from './advanced34.mjs';
import {balanceAt} from './controls.mjs';
import {today} from './catalog.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a);
export function installAdvanced35(s,q){
 for(const ddl of [
 'CREATE TABLE asset_acq35(asset TEXT PRIMARY KEY REFERENCES asset(id),account TEXT NOT NULL REFERENCES chart("Código"),vendor TEXT REFERENCES vendor(id),document TEXT NOT NULL,mode TEXT NOT NULL CHECK(mode IN (\'Crédito\',\'Banco\')),due TEXT NOT NULL,remaining INTEGER NOT NULL CHECK(remaining>=0),actor TEXT NOT NULL) STRICT',
 'CREATE TABLE asset_pay35(id TEXT PRIMARY KEY,asset TEXT NOT NULL REFERENCES asset_acq35(asset),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),reference TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE asset_disposal35(asset TEXT PRIMARY KEY REFERENCES asset_plan20(asset),operation TEXT NOT NULL,day TEXT NOT NULL,cost INTEGER NOT NULL,accumulated INTEGER NOT NULL,carrying INTEGER NOT NULL,net INTEGER NOT NULL CHECK(net>=0),tax INTEGER NOT NULL CHECK(tax>=0),reference TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE chart_review35(id INTEGER PRIMARY KEY,code TEXT NOT NULL REFERENCES chart("Código"),name TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN (\'Revisado\',\'Analítica interna\',\'Requiere ajuste\')),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE budget_commit35(id INTEGER PRIMARY KEY,center INTEGER NOT NULL REFERENCES center20(id),period TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),description TEXT NOT NULL,actor TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN (\'Solicitado\',\'Aprobado\',\'Liberado\',\'Rechazado\')),reviewer TEXT,reason TEXT,closed_by TEXT,closed_reason TEXT,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE close_control35(id INTEGER PRIMARY KEY,required INTEGER NOT NULL CHECK(required IN (0,1)),reason TEXT NOT NULL,actor TEXT NOT NULL) STRICT'
 ])s.exec(q(ddl));
}
export const activeAsset35=(s,id)=>!get(s,'SELECT 1 FROM asset_disposal35 WHERE asset=?',id);
export const control35=s=>get(s,'SELECT * FROM close_control35 ORDER BY id DESC LIMIT 1')||{required:0};
export function closeDiagnostics35(s,d,year){
 const to=year+'-12-31',balances=balanceAt(d.journal,to),payments=all(s,'SELECT * FROM asset_pay35'),assets=all(s,'SELECT * FROM asset_acq35');
 const extra=id=>get(s,'SELECT credit_tax FROM asset_invoice36 WHERE asset=?',id)?.credit_tax||0;
 const credit=assets.filter(x=>x.mode==='Crédito'&&d.asset.find(a=>a.id===x.asset)?.Fecha<=to).reduce((n,x)=>n+d.asset.find(a=>a.id===x.asset).Costo+extra(x.asset)-payments.filter(p=>p.asset===x.asset&&p.day<=to).reduce((m,p)=>m+p.amount,0),0);
 const provisions=all(s,'SELECT * FROM provision20 WHERE day<=?',to),events=all(s,'SELECT * FROM provision_event20 WHERE day<=?',to),expected=new Map();
 for(const p of provisions){const account=get(s,'SELECT liability FROM provision_meta34 WHERE provision=?',p.id)?.liability||'481';expected.set(account,(expected.get(account)||0)+p.amount-events.filter(e=>e.provision===p.id).reduce((n,e)=>n+e.amount,0));}
 const rows=[{label:'Pasivos por activo fijo 4654',aux:credit,ledger:-(balances.get('4654')||0)},...['481','486','489'].map(c=>({label:'Provisión '+c,aux:expected.get(c)||0,ledger:-(balances.get(c)||0)}))];
 const missing=[];
 for(const p of all(s,'SELECT * FROM asset_plan20')){
  const a=d.asset.find(a=>a.id===p.asset);if(!a||a.Fecha>to)continue;
  const disposal=get(s,'SELECT day FROM asset_disposal35 WHERE asset=?',a.id),limit=disposal?.day<=to?disposal.day.slice(0,7):String(Number(year)+1)+'-01';
  for(let i=0;i<a.Meses;i++){const m=new Date(Date.UTC(Number(p.start.slice(0,4)),Number(p.start.slice(5,7))-1+i,1)).toISOString().slice(0,7);if(m>=limit)break;if(!a[m])missing.push({asset:a.id,period:m});}
 }
 return {year,rows:rows.map(x=>({...x,difference:x.aux-x.ledger})),missing,ok:rows.every(x=>x.aux===x.ledger)&&!missing.length};
}
export function verifyAdvanced35(s,d){
 for(const a of all(s,'SELECT * FROM asset_acq35')){
  const obj=d.asset.find(x=>x.id===a.asset),payments=all(s,'SELECT * FROM asset_pay35 WHERE asset=?',a.asset);
  check(obj&&a.remaining===(a.mode==='Crédito'?obj.Costo+(get(s,'SELECT credit_tax FROM asset_invoice36 WHERE asset=?',a.asset)?.credit_tax||0)-payments.reduce((n,p)=>n+p.amount,0):0)&&d.journal.some(j=>j.Concepto===a.asset&&j.Debe===a.account&&j.Haber===(a.mode==='Crédito'?'4654':'104')&&j.Total===obj.Costo),'Alta de activo inconsistente');
  for(const p of payments)check(d.journal.some(j=>j.Concepto===p.id&&j.Debe==='4654'&&j.Haber==='104'&&j.Total===p.amount),'Pago de activo sin asiento');
 }
 for(const x of all(s,'SELECT * FROM asset_disposal35')){
  const a=d.asset.find(a=>a.id===x.asset),p=get(s,'SELECT * FROM asset_plan20 WHERE asset=?',x.asset),acq=get(s,'SELECT account FROM asset_acq35 WHERE asset=?',x.asset)?.account||d.journal.find(j=>j.Concepto===x.asset&&j.Haber==='104')?.Debe;
  const legs=d.journal.filter(j=>j.Concepto===x.operation),has=(debit,credit,value)=>!value||legs.some(j=>j.Debe===debit&&j.Haber===credit&&j.Total===value);
  check(a&&p&&acq&&x.cost===a.Costo&&x.accumulated===a.Depreciación&&x.carrying===x.cost-x.accumulated&&has(p.accumulated,acq,x.accumulated)&&has('6551',acq,x.carrying)&&has('104','75642',x.net)&&has('104','40111',x.tax),'Baja de activo inconsistente');
 }
 for(const r of all(s,'SELECT * FROM chart_review35'))check(r.status!=='Revisado'||lookup34(r.code).length===1,'Revisión PCGE ambigua');
 for(const r of all(s,'SELECT * FROM budget_commit35'))check((r.state==='Solicitado'||(r.reviewer&&r.reviewer!==r.actor))&&(r.state!=='Liberado'||r.closed_by),'Compromiso presupuestario inconsistente');
}
export function advancedView35(s,d,rights){
 if(!rights.journal.includes('read'))return;
 if(rights.chart.includes('read'))d.RevisionesPCGE35=all(s,'SELECT * FROM chart_review35 ORDER BY id DESC');
 if(rights.asset.includes('read')){d.ActivosAlta35=all(s,'SELECT * FROM asset_acq35').map(a=>rights.vendor.includes('read')?a:{...a,vendor:null,document:''});d.ActivosBaja35=all(s,'SELECT * FROM asset_disposal35');d.ActivosPagos35=all(s,'SELECT * FROM asset_pay35');}
 if(rights.budget.includes('read')&&rights.books.includes('read'))d.Compromisos35=all(s,'SELECT * FROM budget_commit35 ORDER BY id DESC');
 if(rights.period.includes('read')){d.ControlCierre35=control35(s);d.DiagnosticosCierre35=[1,2,3].map(n=>closeDiagnostics35(s,d,String(Number(today().slice(0,4))-n)));}
 d.PagosActivosCredito35=all(s,'SELECT day Fecha,amount FROM asset_pay35');
 d.CobrosActivos35=all(s,'SELECT day Fecha,(net+tax) amount FROM asset_disposal35 WHERE net>0');
 d.RefsInversion35=[...all(s,'SELECT asset FROM asset_acq35').map(x=>x.asset),...all(s,'SELECT id FROM asset_pay35').map(x=>x.id),...all(s,'SELECT operation FROM asset_disposal35').map(x=>x.operation)];
}
