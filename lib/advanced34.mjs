import reference from './pcge2026.json' with {type:'json'};
import {check} from './core.mjs';
import {createHash} from 'node:crypto';
import {today} from './catalog.mjs';
import {bankPolicy31} from './treasury31.mjs';
import {bankOpen30} from './treasury30.mjs';
const get=(s,q,...a)=>s.prepare(q).get(...a),all=(s,q,...a)=>s.prepare(q).all(...a);
export const provisions34={'Litigios':['6891','481'],'Garantías':['6896','486'],'Otras obligaciones':['6899','489']};
export const catalog34=reference.accounts;
export const lookup34=code=>catalog34.filter(r=>r[0]===code);
export const comparison34=chart=>chart.map(c=>{const matches=lookup34(c.Código),parent=c.Código.length>2?lookup34(c.Código.slice(0,-1)):[];return {code:c.Código,name:c.Nombre,matches,parent,status:matches.length>1?'Código ambiguo en fuente':matches.length?'Contrastar denominación y uso':parent.length?'Analítica interna por contrastar':'Sin código exacto en catálogo'};});
export function installAdvanced34(s,q){
 for(const ddl of [
 'CREATE TABLE provision_meta34(provision TEXT PRIMARY KEY REFERENCES provision20(id),category TEXT NOT NULL,expense TEXT NOT NULL REFERENCES chart("Código"),liability TEXT NOT NULL REFERENCES chart("Código"),assessment TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE close_review34(id INTEGER PRIMARY KEY,year TEXT NOT NULL,digest TEXT NOT NULL,checks TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE close_policy34(id INTEGER PRIMARY KEY,required INTEGER NOT NULL CHECK(required IN (0,1)),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT',
 'CREATE TABLE center_split34(id INTEGER PRIMARY KEY,book TEXT NOT NULL REFERENCES books4(id),allocation TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT'
 ])s.exec(q(ddl));
}
export const closePolicy34=s=>get(s,'SELECT * FROM close_policy34 ORDER BY id DESC LIMIT 1')||{required:0};
export const closeDigest34=(d,year)=>createHash('sha256').update(JSON.stringify(d.journal.filter(j=>j.Fecha<=year+'-12-31').sort((a,b)=>a.id.localeCompare(b.id)))).digest('hex');
export const closeChecks34=['Conciliaciones auxiliares revisadas','Depreciaciones y provisiones revisadas','Inventarios y obligaciones revisados','Impuestos y diferencias de cambio revisados'];
export function closeGuard34(s,d,year,actor){
 if(!closePolicy34(s).required)return;
 const review=get(s,'SELECT * FROM close_review34 WHERE year=? ORDER BY id DESC LIMIT 1',year);
 check(review&&review.actor!==actor&&review.digest===closeDigest34(d,year),'Se requiere revisión independiente vigente del ejercicio');
}
export function provisionBank34(s,a,amount,rights){
 const bank=a.CuentaBancoPEN?get(s,"SELECT * FROM bank_account16 WHERE id=? AND currency='PEN'",Number(a.CuentaBancoPEN)):null;
 check(!a.CuentaBancoPEN||bank,'Cuenta PEN inválida');
 check(!bankPolicy31(s).required||bank,'Política exige cuenta PEN individual');
 if(bank){check(rights.treasury.includes('operateTreasury'),'Sin permiso para operar tesorería');check(get(s,'SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?',bank.id).n>=amount,'Saldo bancario asignado insuficiente');bankOpen30(s,bank.id,today());}
 return bank;
}
export function verifyAdvanced34(s,d){
 for(const p of all(s,'SELECT * FROM provision_meta34'))check(provisions34[p.category]?.[0]===p.expense&&provisions34[p.category]?.[1]===p.liability&&p.assessment.length>=10,'Clasificación de provisión inconsistente');
 for(const r of all(s,'SELECT * FROM center_split34')){const a=JSON.parse(r.allocation);check(a.length>=2&&new Set(a.map(x=>x.center)).size===a.length&&a.every(x=>Number.isInteger(x.share)&&x.share>0&&get(s,'SELECT 1 FROM center20 WHERE id=?',x.center))&&a.reduce((n,x)=>n+x.share,0)===10000,'Distribución de centro inválida');}
 for(const r of all(s,'SELECT * FROM close_review34'))check(/^\d{4}$/.test(r.year)&&/^[a-f0-9]{64}$/.test(r.digest)&&JSON.parse(r.checks).length===closeChecks34.length,'Revisión de cierre inválida');
 for(const e of all(s,"SELECT * FROM provision_event20 WHERE kind='Pago'")){const j=d.journal.find(j=>j.Concepto===e.id&&j.Haber==='104');const bank=j&&get(s,'SELECT * FROM bank_link16 WHERE jid=?',j.id);if(bank)check(bank.amount===-e.amount,'Pago de provisión bancario inconsistente');}
}
export function advancedView34(s,d,rights){
 if(!rights.journal.includes('read'))return;
 if(rights.journal.includes('manageAdvanced'))d.ProvisionMeta34=all(s,'SELECT * FROM provision_meta34');
 if(rights.budget.includes('read')&&rights.books.includes('read'))d.CentroSplit34=all(s,'SELECT * FROM center_split34 ORDER BY id DESC').map(r=>({...r,allocation:JSON.parse(r.allocation)}));
 if(rights.period.includes('read')){d.CierrePolitica34=closePolicy34(s);d.CierreRevision34=all(s,'SELECT * FROM close_review34 ORDER BY id DESC').map(r=>({...r,checks:JSON.parse(r.checks),valid:r.digest===closeDigest34(d,r.year)}));}
}
