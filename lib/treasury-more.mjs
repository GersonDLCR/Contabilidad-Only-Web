import {obligations49,position49} from './treasury49.mjs';
import {bankPolicy31,fundPolicy31,activePeriods31,groups31,groupMatch31,parseOFX31} from './treasury31.mjs';
import {bankOpen30,parseExtract30,reconciliation30,signed30,cashPolicy30,pendingCash30,valid30} from "./treasury30.mjs";
import {check} from './core.mjs';
import {decimal,proportion} from './money.mjs';
import {today} from './catalog.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const one=(s,q,...a)=>s.prepare(q).get(...a);
const put=(s,q,...a)=>s.prepare(q).run(...a);
const ddl=[
 "CREATE TABLE bank_account16(id INTEGER PRIMARY KEY,name TEXT NOT NULL,number TEXT NOT NULL,currency TEXT NOT NULL CHECK(currency IN ('PEN','USD')),actor TEXT NOT NULL,UNIQUE(name,number,currency)) STRICT",
 "CREATE TABLE bank_link16(jid TEXT PRIMARY KEY REFERENCES journal(id),account INTEGER NOT NULL REFERENCES bank_account16(id),amount INTEGER NOT NULL CHECK(amount<>0),book INTEGER NOT NULL,actor TEXT NOT NULL) STRICT",
 "CREATE TABLE statement16(id INTEGER PRIMARY KEY,account INTEGER NOT NULL REFERENCES bank_account16(id),day TEXT NOT NULL,reference TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount<>0),actor TEXT NOT NULL,UNIQUE(account,reference)) STRICT",
 "CREATE TABLE match16(statement INTEGER PRIMARY KEY REFERENCES statement16(id),jid TEXT UNIQUE NOT NULL REFERENCES bank_link16(jid),actor TEXT NOT NULL,stamp TEXT DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE treasury_event16(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,day TEXT NOT NULL,actor TEXT NOT NULL,detail TEXT NOT NULL) STRICT",
 "CREATE TABLE treasury_journal16(jid TEXT PRIMARY KEY REFERENCES journal(id),event INTEGER NOT NULL REFERENCES treasury_event16(id)) STRICT",
 "CREATE TABLE card16(payment TEXT PRIMARY KEY REFERENCES pay(id),event INTEGER UNIQUE NOT NULL REFERENCES treasury_event16(id),gross INTEGER NOT NULL,fee INTEGER NOT NULL CHECK(fee>=0 AND fee<gross)) STRICT",
 "CREATE TABLE petty16(id INTEGER PRIMARY KEY,event INTEGER UNIQUE NOT NULL REFERENCES treasury_event16(id),kind TEXT NOT NULL CHECK(kind IN ('Caja chica','Por rendir')),holder TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0)) STRICT",
 "CREATE TABLE petty_move16(event INTEGER PRIMARY KEY REFERENCES treasury_event16(id),fund INTEGER NOT NULL REFERENCES petty16(id),kind TEXT NOT NULL CHECK(kind IN ('Gasto','Devolución')),amount INTEGER NOT NULL CHECK(amount>0)) STRICT",
 "CREATE TABLE cash_turn16(turn TEXT PRIMARY KEY REFERENCES cash(id),actor TEXT NOT NULL,opened TEXT NOT NULL) STRICT",
 "CREATE TABLE cash_count16(turn TEXT PRIMARY KEY REFERENCES cash(id),detail TEXT NOT NULL,total INTEGER NOT NULL CHECK(total>=0),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT DEFAULT CURRENT_TIMESTAMP) STRICT"
];
export function installTreasury(sql,qualify=x=>x){for(const q of ddl)sql.exec(qualify(q));}
export const denominations=[20000,10000,5000,2000,1000,500,200,100,50,20,10];
export const treasuryOps=['account16','assign16','statement16','match16','transfer16','card16','petty16','pettyMove16','open16','count16','importStatement30','unmatch30','closeBank30','cardBatch30','pettyTopup30','pettyClose30','approveCash30','cashPolicy30','liquidityAdd30','liquidityCancel30','bankPolicy31','importOFX31','groupMatch31','groupRemove31','reopenBank31','fundPolicy31','fundRequest31','fundReview31','repeat31','dispute31','resolveDispute31','investigate31'];
const fixed=n=>(n/100).toFixed(2);
const amount=(v,zero=false)=>{const n=decimal(v);check(n<=100000000&&(zero||n>0),'Importe fuera de rango');return n;};
const txt=(v,min=3,max=120)=>{const s=String(v??'').trim();check(s.length>=min&&s.length<=max,'Texto obligatorio o fuera de rango');return s;};
function day(d,s,open=true){check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s<=today(),'Fecha inválida o futura');if(open)check(!d.period.some(p=>p.Periodo>=s.slice(0,7)&&p.Estado==='Cerrado'),'Periodo cerrado');return s;}
const bankCodes=['104','10411','10412'];
const ledger=(d,c)=>d.journal.reduce((n,j)=>n+(j.Debe===c?j.Total:0)-(j.Haber===c?j.Total:0),0);
function bankLeg(sql,j){
 const a=bankCodes.includes(j.Debe),b=bankCodes.includes(j.Haber);
 if(a===b)return null;
 const code=a?j.Debe:j.Haber,sign=a?1:-1;
 const part=one(sql,'SELECT * FROM parts4 WHERE jid=?',j.id),book=part&&one(sql,'SELECT * FROM books4 WHERE id=?',part.book);
 if(code==='10412')return part?.foreign_amount?{jid:j.id,currency:'USD',amount:sign*part.foreign_amount,book:sign*j.Total,day:j.Fecha,concept:j.Concepto}:null;
 if(book?.rate)return null; // legacy FX in aggregate account requires review, not guessed.
 return {jid:j.id,currency:'PEN',amount:sign*j.Total,book:sign*j.Total,day:j.Fecha,concept:j.Concepto};
}
function account(sql,id){const a=one(sql,'SELECT * FROM bank_account16 WHERE id=?',Number(id));check(a,'Selecciona una cuenta bancaria');return a;}
const getCreditNote=(sql,id)=>one(sql,"SELECT 1 FROM sale_note17 WHERE sale=?",id);
const balance=(sql,id)=>one(sql,'SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?',id).n;
function assign(sql,d,id,jid,user){
 const a=account(sql,id),j=d.journal.find(x=>x.id===jid);
 check(j&&!j.Reversión&&!d.journal.some(x=>x.Reversión===jid),'Asiento inexistente o revertido');
 const leg=bankLeg(sql,j);check(leg&&leg.currency===a.currency,'Movimiento no clasificable o moneda incompatible');
 check(!one(sql,'SELECT 1 FROM bank_link16 WHERE jid=?',jid),'Movimiento ya asignado');
 bankOpen30(sql,a.id,j.Fecha);
 put(sql,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',jid,a.id,leg.amount,leg.book,user.Usuario);
}
const topups=(sql,f)=>one(sql,'PRAGMA user_version').user_version>=30?one(sql,'SELECT COALESCE(SUM(amount),0) n FROM petty_topup30 WHERE fund=?',f.id).n:0;
const remaining=(sql,f)=>f.amount+topups(sql,f)-one(sql,'SELECT COALESCE(SUM(amount),0) n FROM petty_move16 WHERE fund=?',f.id).n;
export function treasuryAction(sql,d,cmd,user,post,approved=false){
 const {op,id,data={}}=cmd;let ref;
 const event=(kind,detail)=>{check((data.Fecha||today())===today(),'Registra operaciones de tesorería en la fecha actual');return Number(put(sql,'INSERT INTO treasury_event16(kind,reference,day,actor,detail) VALUES(?,?,?,?,?)',kind,txt(data.Referencia),day(d,data.Fecha||today()),user.Usuario,JSON.stringify(detail)).lastInsertRowid);};
 function journal(e,debit,credit,n,bank,cashFund31=false){
  if(!n)return;
  const r=post({k:'journal',data:{Fecha:data.Fecha||today(),Concepto:'Tesorería '+e+' · '+data.Referencia,Debe:debit,Haber:credit,Total:fixed(n)}},{cashFund31});
  put(sql,'INSERT INTO treasury_journal16 VALUES(?,?)',r.id,e);
  if(bank)assign(sql,d,bank,r.id,user);
 }
 switch(op){
 case 'account16':{
  check(['PEN','USD'].includes(data.Moneda),'Moneda inválida');
  ref=put(sql,'INSERT INTO bank_account16(name,number,currency,actor) VALUES(?,?,?,?)',txt(data.Nombre),txt(data.Cuenta,2,40),data.Moneda,user.Usuario).lastInsertRowid;break;
 }
 case 'assign16':assign(sql,d,data.Cuenta,id,user);ref=id;break;
 case 'statement16':{
  const a=account(sql,data.Cuenta);check(['Abono','Cargo'].includes(data.Tipo),'Tipo inválido');
  bankOpen30(sql,a.id,data.Fecha);
  ref=put(sql,'INSERT INTO statement16(account,day,reference,amount,actor) VALUES(?,?,?,?,?)',a.id,day(d,data.Fecha,false),txt(data.Referencia),amount(data.Importe)*(data.Tipo==='Cargo'?-1:1),user.Usuario).lastInsertRowid;break;
 }
 case 'match16':{
  const row=one(sql,'SELECT * FROM statement16 WHERE id=?',Number(id)),link=one(sql,'SELECT * FROM bank_link16 WHERE jid=?',String(data.Movimiento));
  check(row&&link&&row.account===link.account&&row.amount===link.amount,'Debe coincidir cuenta, moneda, signo e importe');
  check(!groupMatch31(sql,row.id,link.jid)&&!one(sql,'SELECT 1 FROM match16 WHERE statement=? OR jid=?',row.id,link.jid),'Conciliación duplicada');
  bankOpen30(sql,row.account,row.day);bankOpen30(sql,row.account,d.journal.find(j=>j.id===link.jid)?.Fecha);
  put(sql,'INSERT INTO match16(statement,jid,actor) VALUES(?,?,?)',row.id,link.jid,user.Usuario);ref=id;break;
 }
 case 'importOFX31':
 case 'importStatement30':{
  const a=account(sql,data.Cuenta),items=op==='importOFX31'?parseOFX31(data.OFX,a.currency):parseExtract30(data.CSV);
  for(const item of items){bankOpen30(sql,a.id,item.day);check(!one(sql,'SELECT id FROM statement16 WHERE account=? AND reference=?',a.id,item.reference),'Referencia de extracto duplicada');put(sql,'INSERT INTO statement16(account,day,reference,amount,actor) VALUES(?,?,?,?,?)',a.id,item.day,item.reference,item.amount,user.Usuario);}
  ref=a.id;break;
 }
 case 'unmatch30':{
  const m=one(sql,'SELECT * FROM match16 WHERE statement=?',Number(id)),row=m&&one(sql,'SELECT * FROM statement16 WHERE id=?',m.statement);
  check(m&&row,'Conciliación inexistente');bankOpen30(sql,row.account,row.day);bankOpen30(sql,row.account,d.journal.find(j=>j.id===m.jid)?.Fecha);
  put(sql,'INSERT INTO bank_unmatch30(statement,jid,actor,reason,original_actor,original_stamp) VALUES(?,?,?,?,?,?)',m.statement,m.jid,user.Usuario,txt(data.Motivo,10,200),m.actor,m.stamp||'');
  put(sql,'DELETE FROM match16 WHERE statement=?',m.statement);ref=m.statement;break;
 }
 case 'closeBank30':{
  const a=account(sql,data.Cuenta),start=day(d,data.Inicio,false),finish=day(d,data.Fin,false),opening=signed30(data.Inicial),closing=signed30(data.Final);
  check(start<=finish,'Periodo inválido');
  const prev=activePeriods31(sql,a.id)[0];
  if(prev)check(Date.parse(start)-Date.parse(prev.finish)===86400000&&opening===prev.closing,'Periodo no consecutivo o saldo inicial incompatible');
  const rec=reconciliation30(sql,a.id,start,finish);
  check(rec.bookOpening===opening&&rec.bookClosing===closing&&opening+rec.statementNet===closing&&rec.unmatchedStatements===0&&rec.unmatchedBooks===0,'No concilian saldos o hay partidas pendientes dentro del periodo');
  ref=put(sql,'INSERT INTO bank_period30(account,start,finish,opening,closing,actor,reason) VALUES(?,?,?,?,?,?,?)',a.id,start,finish,opening,closing,user.Usuario,txt(data.Motivo,5,200)).lastInsertRowid;break;
 }
 case 'bankPolicy31':{
  check(['Sí','No'].includes(data.Obligatorio),'Política inválida');
  ref=put(sql,'INSERT INTO bank_policy31(required,actor,reason,day) VALUES(?,?,?,?)',+(data.Obligatorio==='Sí'),user.Usuario,txt(data.Motivo,10,200),today()).lastInsertRowid;break;
 }
 case 'reopenBank31':{
  const a=account(sql,data.Cuenta),p=activePeriods31(sql,a.id)[0];check(p&&p.id===Number(id)&&p.actor!==user.Usuario,'Solo el último cierre y otro administrador pueden reabrir');
  put(sql,'INSERT INTO bank_reopen31(period,actor,reason) VALUES(?,?,?)',p.id,user.Usuario,txt(data.Motivo,10,200));ref=p.id;break;
 }
 case 'groupMatch31':{
  const a=account(sql,data.Cuenta),st=data.Extractos,js=data.Asientos;
  check(Array.isArray(st)&&Array.isArray(js)&&st.length&&js.length&&st.length+js.length>=3&&st.length+js.length<=100,'Selecciona de 3 a 100 elementos entre ambos lados');
  const ids=st.map(Number);check(new Set(ids).size===ids.length&&new Set(js).size===js.length,'Elementos repetidos');
  const rows=ids.map(id=>one(sql,'SELECT * FROM statement16 WHERE id=?',id)),links=js.map(id=>one(sql,'SELECT * FROM bank_link16 WHERE jid=?',id));
  const sign=Math.sign(rows[0]?.amount||0);check(sign&&rows.every(r=>r?.account===a.id&&Math.sign(r.amount)===sign&&!groupMatch31(sql,r.id,null)&&!one(sql,'SELECT 1 FROM match16 WHERE statement=?',r.id))&&links.every(l=>l?.account===a.id&&Math.sign(l.amount)===sign&&!groupMatch31(sql,null,l.jid)&&!one(sql,'SELECT 1 FROM match16 WHERE jid=?',l.jid)),'Cuenta, signo o conciliación previa incompatible');
  const n=rows.reduce((n,r)=>n+r.amount,0);check(n===links.reduce((n,r)=>n+r.amount,0),'Totales de conciliación diferentes');
  for(const r of rows)bankOpen30(sql,a.id,r.day);for(const l of links)bankOpen30(sql,a.id,d.journal.find(j=>j.id===l.jid).Fecha);
  ref=put(sql,'INSERT INTO bank_group31(account,statements,journals,amount,actor,reason) VALUES(?,?,?,?,?,?)',a.id,JSON.stringify(ids),JSON.stringify(js),n,user.Usuario,txt(data.Motivo,5,200)).lastInsertRowid;break;
 }
 case 'groupRemove31':{
  const g=groups31(sql).find(g=>g.id===Number(id));check(g,'Grupo inexistente');
  for(const i of g.statements)bankOpen30(sql,g.account,one(sql,'SELECT day FROM statement16 WHERE id=?',i).day);
  for(const j of g.journals)bankOpen30(sql,g.account,d.journal.find(x=>x.id===j).Fecha);
  put(sql,'UPDATE bank_group31 SET removed=?,remove_reason=? WHERE id=?',user.Usuario,txt(data.Motivo,10,200),g.id);ref=g.id;break;
 }
 case 'transfer16':{
  const a=account(sql,data.Origen),b=account(sql,data.Destino),n=amount(data.Importe);
  check(a.id!==b.id&&a.currency==='PEN'&&b.currency==='PEN','Selecciona dos cuentas distintas en PEN');
  check(balance(sql,a.id)>=n,'Saldo asignado insuficiente');
  ref=event('Transferencia',{origin:a.id,dest:b.id,amount:n});journal(ref,'103','10411',n,a.id);journal(ref,'10411','103',n,b.id);break;
 }
 case 'card16':{
  const a=account(sql,data.Cuenta),p=d.pay.find(x=>x.id===id),fee=amount(data.Comision||0,true);
  check(a.currency==='PEN'&&p?.Medio==='Tarjeta'&&p.Importe>0&&fee<p.Importe,'Cobro o cuenta incompatible');
  check(!one(sql,'SELECT 1 FROM settlements4 WHERE payment=?',id)&&!one(sql,'SELECT 1 FROM card16 WHERE payment=?',id)&&!one(sql,'SELECT 1 FROM card_batch_line30 WHERE payment=?',id),'Cobro en USD o ya liquidado');
  check(!d.sale.some(x=>x.id===p.Referencia&&x.Estado==='Devuelta'&&!getCreditNote(sql,x.id))&&ledger(d,'168')>=p.Importe,'Cobro devuelto o saldo de tarjetas insuficiente');
  check((data.Fecha||today())>=p.Fecha,'La liquidación no puede preceder al cobro');
  ref=event('Liquidación tarjeta',{payment:id,gross:p.Importe,fee,account:a.id});
  journal(ref,'10411','168',p.Importe-fee,a.id);journal(ref,'639','168',fee);
  put(sql,'INSERT INTO card16 VALUES(?,?,?,?)',id,ref,p.Importe,fee);break;
 }
 case 'cardBatch30':{
  const a=account(sql,data.Cuenta),ids=data.Cobros;
  check(a.currency==='PEN'&&Array.isArray(ids)&&ids.length>=2&&ids.length<=100&&new Set(ids).size===ids.length,'Selecciona de 2 a 100 cobros PEN distintos');
  const ps=ids.map(id=>{
   const p=d.pay.find(x=>x.id===id);check(p?.Medio==='Tarjeta'&&p.Importe>0&&p.Fecha<=today()&&!one(sql,'SELECT 1 FROM settlements4 WHERE payment=?',id)&&!one(sql,'SELECT 1 FROM card16 WHERE payment=?',id)&&!one(sql,'SELECT 1 FROM card_batch_line30 WHERE payment=?',id)&&!d.sale.some(x=>x.id===p.Referencia&&x.Estado==='Devuelta'&&!getCreditNote(sql,x.id)),'Cobro no elegible');return p;
  });
  const gross=ps.reduce((n,p)=>n+p.Importe,0),fee=amount(data.Comision||0,true);
  check(gross<=100000000&&fee<gross&&ledger(d,'168')>=gross,'Comisión o saldo de tarjeta inválido');
  ref=event('Liquidación lote tarjeta',{gross,fee,account:a.id,acquirer:txt(data.Adquirente,3,100),payments:ids});
  journal(ref,'10411','168',gross-fee,a.id);journal(ref,'639','168',fee);
  let cum=0,allocated=0;for(const p of ps){cum+=p.Importe;const next=proportion(fee,cum,gross),f=next-allocated;check(f<p.Importe,'Comisión deja una línea sin neto');put(sql,'INSERT INTO card_batch_line30 VALUES(?,?,?,?)',p.id,ref,p.Importe,f);allocated=next;}
  break;
 }
 case 'fundPolicy31':{
  ref=put(sql,'INSERT INTO fund_policy31(limit_amount,threshold,actor,reason) VALUES(?,?,?,?)',amount(data.Limite,true),amount(data.Umbral,true),user.Usuario,txt(data.Motivo,10,200)).lastInsertRowid;break;
 }
 case 'fundRequest31':{
  const cash=data.Cuenta==='cash',a=cash?null:account(sql,data.Cuenta),n=amount(data.Importe),kind=data.Tipo,holder=txt(data.Responsable);
  check((cash||a.currency==='PEN')&&['Caja chica','Por rendir'].includes(kind),'Fondo inválido');
  const payload={Cuenta:cash?'cash':a.id,Importe:fixed(n),Tipo:kind,Responsable:holder,Referencia:txt(data.Referencia)};
  check(!one(sql,'SELECT 1 FROM treasury_event16 WHERE reference=?',payload.Referencia),'Referencia duplicada');
  ref=put(sql,'INSERT INTO fund_request31(reference,detail,actor,day) VALUES(?,?,?,?)',payload.Referencia,JSON.stringify(payload),user.Usuario,today()).lastInsertRowid;break;
 }
 case 'fundReview31':{
  const r=one(sql,'SELECT * FROM fund_request31 WHERE id=?',Number(id));check(r&&!r.decision&&r.actor!==user.Usuario&&['Aprobada','Rechazada'].includes(data.Decision),'Requiere otro administrador y solicitud pendiente');
  const reason=txt(data.Motivo,10,200);let f=null;
  if(data.Decision==='Aprobada')f=Number(treasuryAction(sql,d,{op:'petty16',data:{...JSON.parse(r.detail),Fecha:today()}},user,post,true));
  put(sql,'UPDATE fund_request31 SET decision=?,reviewer=?,reason=?,fund=? WHERE id=?',data.Decision,user.Usuario,reason,f,r.id);ref=r.id;break;
 }
 case 'petty16':{
  const cash=data.Cuenta==='cash',a=cash?null:account(sql,data.Cuenta),n=amount(data.Importe),kind=data.Tipo,holder=txt(data.Responsable);
  const policy=fundPolicy31(sql),outstanding=all(sql,'SELECT * FROM petty16').filter(f=>f.holder.toLowerCase()===holder.toLowerCase()).reduce((n,f)=>n+remaining(sql,f),0);
  check(!policy.limit_amount||outstanding+n<=policy.limit_amount,'Límite por responsable excedido');
  check(approved||!policy.threshold||n<policy.threshold,'Importe exige solicitud y aprobación independiente');
  check(approved||!one(sql,'SELECT id FROM fund_request31 WHERE reference=? AND decision IS NULL',data.Referencia),'Referencia reservada para solicitud pendiente');
  const turn=d.cash.find(t=>t.Estado==='Abierto');
  check(['Caja chica','Por rendir'].includes(kind)&&(cash?turn&&one(sql,'SELECT turn FROM cash_turn16 WHERE turn=?',turn.id)&&turn.Esperado>=n:a.currency==='PEN'&&balance(sql,a.id)>=n),'Tipo de fondo o saldo insuficiente (caja requiere turno controlado)');
  ref=event('Entrega fondo',{kind,holder,amount:n,account:a?.id,source:cash?'Efectivo':'Transferencia'});journal(ref,kind==='Caja chica'?'102':'141',cash?'101':'10411',n,a?.id,cash);
  ref=put(sql,'INSERT INTO petty16(event,kind,holder,amount) VALUES(?,?,?,?)',ref,kind,holder,n).lastInsertRowid;break;
 }
 case 'pettyMove16':{
  const f=one(sql,'SELECT * FROM petty16 WHERE id=?',Number(id)),n=amount(data.Importe),kind=data.Tipo;
  check(f&&!one(sql,'SELECT fund FROM petty_close30 WHERE fund=?',f.id)&&n<=remaining(sql,f)&&['Gasto','Devolución'].includes(kind),'Fondo o importe inválido');
  check((data.Fecha||today())>=one(sql,'SELECT day FROM treasury_event16 WHERE id=?',f.event).day,'Fecha anterior al desembolso');
  const code=f.kind==='Caja chica'?'102':'141',a=kind==='Devolución'?account(sql,data.Cuenta):null;
  check(!a||a.currency==='PEN','Cuenta en PEN requerida');
  ref=event('Rendición fondo',{fund:f.id,kind,amount:n,account:a?.id,reason:txt(data.Motivo)});
  const expense=String(data.CuentaGasto||'639');if(!a)check(/^(63|65)\d+$/.test(expense)&&d.chart.some(c=>c.Código===expense),'Selecciona cuenta de gasto 63/65');
  journal(ref,a?'10411':expense,code,n,a?.id);
  put(sql,'INSERT INTO petty_move16 VALUES(?,?,?,?)',ref,f.id,kind,n);
  put(sql,'INSERT INTO petty_evidence30 VALUES(?,?,?)',ref,String(data.Comprobante||data.Referencia).trim().slice(0,120),a?'':expense);break;
 }
 case 'pettyTopup30':{
  const f=one(sql,'SELECT * FROM petty16 WHERE id=?',Number(id)),a=account(sql,data.Cuenta),n=amount(data.Importe);
  const fp=fundPolicy31(sql);if(f&&fp.limit_amount)check(all(sql,'SELECT * FROM petty16').filter(x=>x.holder.toLowerCase()===f.holder.toLowerCase()).reduce((n,x)=>n+remaining(sql,x),0)+n<=fp.limit_amount,'Límite por responsable excedido');
  check(f?.kind==='Caja chica'&&!one(sql,'SELECT fund FROM petty_close30 WHERE fund=?',f.id)&&a.currency==='PEN'&&balance(sql,a.id)>=n&&remaining(sql,f)+n<=f.amount,'Reposición solo hasta fondo fijo original y saldo bancario suficiente');
  ref=event('Reposición fondo',{fund:f.id,amount:n,account:a.id});journal(ref,'102','10411',n,a.id);put(sql,'INSERT INTO petty_topup30 VALUES(?,?,?)',ref,f.id,n);break;
 }
 case 'pettyClose30':{
  const f=one(sql,'SELECT * FROM petty16 WHERE id=?',Number(id));check(f&&remaining(sql,f)===0&&!one(sql,'SELECT fund FROM petty_close30 WHERE fund=?',f.id),'Fondo debe estar sin saldo pendiente');
  put(sql,'INSERT INTO petty_close30 VALUES(?,?,?,?)',f.id,user.Usuario,today(),txt(data.Motivo,5,200));ref=f.id;break;
 }
 case 'cashPolicy30':{
  check(['Sí','No'].includes(data.Obligatorio),'Política inválida');
  ref=put(sql,'INSERT INTO cash_policy30(required,actor,reason,day) VALUES(?,?,?,?)',+(data.Obligatorio==='Sí'),user.Usuario,txt(data.Motivo,5,200),today()).lastInsertRowid;break;
 }
 case 'repeat31':{
  const date=data.Fecha,interval=Number(data.Intervalo),count=Number(data.Cantidad),p=Number(data.Probabilidad),n=amount(data.Importe),concept=txt(data.Concepto);
  check(valid30(date)&&date>=today()&&[7,15,30,60,90].includes(interval)&&Number.isInteger(count)&&count>=2&&count<=36&&['Ingreso','Egreso'].includes(data.Tipo)&&Number.isInteger(p)&&p>=0&&p<=100,'Serie recurrente inválida');
  const ids=[];for(let i=0;i<count;i++){const day=new Date(Date.parse(date)+i*interval*86400000).toISOString().slice(0,10);ids.push(Number(put(sql,'INSERT INTO liquidity_plan30(day,kind,amount,probable,concept,actor) VALUES(?,?,?,?,?,?)',day,data.Tipo,n,p,concept,user.Usuario).lastInsertRowid));}
  ref=put(sql,'INSERT INTO liquidity_repeat31(detail,actor) VALUES(?,?)',JSON.stringify({ids,interval,count}),user.Usuario).lastInsertRowid;break;
 }
 case 'dispute31':{
  const p=d.pay.find(p=>p.id===id),n=amount(data.Importe);check(p?.Medio==='Tarjeta'&&n<=p.Importe&&!!(one(sql,'SELECT 1 FROM card16 WHERE payment=?',id)||one(sql,'SELECT 1 FROM card_batch_line30 WHERE payment=?',id)),'Cobro liquidado PEN requerido');
  check(n+all(sql,'SELECT amount FROM card_dispute31 WHERE payment=?',id).reduce((n,x)=>n+x.amount,0)<=p.Importe,'Importe disputado excede cobro');
  ref=put(sql,'INSERT INTO card_dispute31(payment,reference,amount,reason,actor,day) VALUES(?,?,?,?,?,?)',id,txt(data.Referencia),n,txt(data.Motivo,10,200),user.Usuario,today()).lastInsertRowid;break;
 }
 case 'resolveDispute31':{
  const r=one(sql,'SELECT * FROM card_dispute31 WHERE id=?',Number(id));check(r&&!r.resolution&&r.actor!==user.Usuario,'Revisión independiente requerida');
  put(sql,'UPDATE card_dispute31 SET resolution=?,reviewer=? WHERE id=?',txt(data.Motivo,10,200),user.Usuario,r.id);ref=r.id;break;
 }
 case 'investigate31':{
  const c=one(sql,'SELECT * FROM cash_count16 WHERE turn=?',String(id));check(c,'Arqueo inexistente');
  ref=put(sql,'INSERT INTO cash_investigation31(turn,actor,day,detail) VALUES(?,?,?,?)',id,user.Usuario,today(),txt(data.Motivo,10,500)).lastInsertRowid;break;
 }
 case 'liquidityAdd30':{
  const date=data.Fecha,p=Number(data.Probabilidad),n=amount(data.Importe);
  check(valid30(date)&&date>=today()&&['Ingreso','Egreso'].includes(data.Tipo)&&Number.isInteger(p)&&p>=0&&p<=100,'Fecha, tipo o probabilidad inválida');
  ref=put(sql,'INSERT INTO liquidity_plan30(day,kind,amount,probable,concept,actor) VALUES(?,?,?,?,?,?)',date,data.Tipo,n,p,txt(data.Concepto),user.Usuario).lastInsertRowid;break;
 }
 case 'liquidityCancel30':{
  const r=one(sql,'SELECT id,cancelled FROM liquidity_plan30 WHERE id=?',Number(id));check(r&&!r.cancelled,'Previsión inexistente o cancelada');
  put(sql,'UPDATE liquidity_plan30 SET cancelled=?,cancel_reason=? WHERE id=?',today(),txt(data.Motivo,5,200),r.id);ref=r.id;break;
 }
 case 'approveCash30':{
  const r=one(sql,'SELECT * FROM cash_difference30 WHERE turn=?',String(id)),c=one(sql,'SELECT * FROM cash_count16 WHERE turn=?',String(id));
  check(r&&!r.reviewer&&c.actor!==user.Usuario&&!d.cash.some(c=>c.Estado==='Abierto'),'Requiere otro usuario autorizado, diferencia pendiente y caja cerrada');
  const turn=d.cash.find(t=>t.id===id);check(turn&&ledger(d,'101')===turn.Esperado,'Saldo contable cambió desde arqueo: requiere revisión especializada');
  const reason=txt(data.Motivo,10,200),amount=Math.abs(r.difference);
  const j=post({k:'journal',data:{Fecha:today(),Concepto:'Ajuste arqueo '+id,Debe:r.difference>0?'101':'659',Haber:r.difference>0?'759':'101',Total:fixed(amount)}},{cashAdjustment30:true});
  const e=put(sql,'INSERT INTO treasury_event16(kind,reference,day,actor,detail) VALUES(?,?,?,?,?)','Ajuste arqueo','ARQ-'+id,today(),user.Usuario,JSON.stringify({turn:id,amount:r.difference,reason})).lastInsertRowid;
  put(sql,'INSERT INTO treasury_journal16 VALUES(?,?)',j.id,e);
  put(sql,'UPDATE cash_difference30 SET reviewer=?,reason=?,jid=?,day=? WHERE turn=?',user.Usuario,reason,j.id,today(),id);ref=id;break;
 }
 case 'open16':{
  check(!pendingCash30(sql),'Resuelve el arqueo pendiente antes de abrir caja');
  const n=amount(data.Fondo||0,true);check(!d.cash.some(c=>c.Estado==='Abierto'),'Ya hay un turno abierto');
  check(d.cash.length?n===ledger(d,'101'):ledger(d,'101')===0,'El fondo debe coincidir con el saldo contable de caja');
  const turn=post({k:'cash',data:{Fecha:today(),Responsable:user.Usuario,Fondo:fixed(n)}});
  put(sql,'INSERT INTO cash_turn16 VALUES(?,?,?)',turn.id,user.Usuario,new Date().toISOString());ref=turn.id;break;
 }
 case 'count16':{
  const turn=d.cash.find(c=>c.id===id&&c.Estado==='Abierto');check(turn,'Turno no disponible');
  const controlled=one(sql,'SELECT * FROM cash_turn16 WHERE turn=?',id);check(!controlled||!["Ventas","Cajero","Vendedor"].includes(user.Rol)||controlled.actor===user.Usuario,'El turno pertenece a otro cajero');
  check(Array.isArray(data.Conteo)&&data.Conteo.length===denominations.length,'Revisa denominaciones');
  check(data.Conteo.every(q=>(typeof q==='number'||typeof q==='string'&&/^\d+$/.test(q))),'Cantidad inválida');
  const counts=data.Conteo.map(Number);check(counts.every(n=>Number.isInteger(n)&&n>=0&&n<=100000),'Cantidad inválida');
  const total=counts.reduce((n,q,i)=>n+q*denominations[i],0),reason=txt(data.Motivo,total===turn.Esperado?0:5,200);
  check(total<=100000000,'Conteo fuera de rango');
  day(d,today());post({k:'cash',op:'toggle',id,data:{Conteo:fixed(total)}});
  put(sql,'INSERT INTO cash_count16(turn,detail,total,reason,actor) VALUES(?,?,?,?,?)',id,JSON.stringify(counts),total,reason,user.Usuario);if(total!==turn.Esperado&&controlled)put(sql,'INSERT INTO cash_difference30(turn,difference) VALUES(?,?)',id,total-turn.Esperado);ref=id;break;
 }
 default:check(false,'Operación desconocida');
 }
 d.version++;put(sql,'UPDATE control SET version=? WHERE id=1',d.version);return String(ref);
}
export function treasuryGuard(sql,d,before,cmd,user,options={}){
 if(cmd.k==='journal'&&cmd.op==='toggle'){
  const part=one(sql,'SELECT book FROM parts4 WHERE jid=?',cmd.id);
  if(part)for(const p of all(sql,'SELECT jid FROM parts4 WHERE book=?',part.book))check(!one(sql,'SELECT 1 FROM bank_link16 WHERE jid=?',p.jid)&&!one(sql,'SELECT 1 FROM treasury_journal16 WHERE jid=?',p.jid),'Asiento vinculado a tesorería: requiere reversión controlada');
 }
 const turn=before.cash.find(c=>c.Estado==='Abierto');
 if(cashPolicy30(sql).required&&ledger(d,'101')!==ledger(before,'101')&&cmd.k!=='cash'&&!options.cashAdjustment30)check(turn&&one(sql,'SELECT turn FROM cash_turn16 WHERE turn=?',turn.id),'La sede exige turno controlado');
 if(!turn||!one(sql,'SELECT 1 FROM cash_turn16 WHERE turn=?',turn.id))return;
 const now=d.cash.find(c=>c.id===turn.id);
 check(now.Esperado>=0,'Efectivo insuficiente en turno controlado');
 const delta=ledger(d,'101')-ledger(before,'101');
 if(delta){check(!["Ventas","Cajero","Vendedor"].includes(user.Rol)||one(sql,'SELECT actor FROM cash_turn16 WHERE turn=?',turn.id).actor===user.Usuario,'El turno pertenece a otro cajero');check(turn.Fecha===today()&&d.journal.slice(0,d.journal.length-before.journal.length).every(j=>!([j.Debe,j.Haber].includes('101'))||j.Fecha===today()),'Regulariza el turno anterior antes de operar');check(delta===now.Esperado-turn.Esperado,'El movimiento de caja debe afectar el turno');}
}
export function treasuryView(sql,d,rights){
 if(rights.cash.length){d.Arqueos16=all(sql,'SELECT * FROM cash_count16').map(r=>({...r,detail:JSON.parse(r.detail)}));d.Turnos16=all(sql,'SELECT * FROM cash_turn16');d.DiferenciasCaja30=all(sql,'SELECT * FROM cash_difference30');d.PoliticaCaja30=cashPolicy30(sql);d.Investigaciones31=all(sql,'SELECT * FROM cash_investigation31 ORDER BY id DESC');}
 if(!rights.treasury.length)return;
 const accounts=all(sql,'SELECT * FROM bank_account16 ORDER BY id DESC'),links=all(sql,'SELECT * FROM bank_link16'),matches=all(sql,'SELECT * FROM match16'),statements=all(sql,'SELECT * FROM statement16 ORDER BY day DESC,id DESC');
 const revaluation=new Map();
 for(const batch of all(sql,"SELECT detail FROM fx_batch20 WHERE reversal IS NULL"))for(const row of JSON.parse(batch.detail))if(row.kind==="bank"&&row.account)revaluation.set(row.account,(revaluation.get(row.account)||0)+row.difference);
 d.Bancos16=accounts.map(a=>{const baseBook=links.filter(l=>l.account===a.id).reduce((n,l)=>n+l.book,0),fxAdjustment=revaluation.get(a.id)||0;return {...a,balance:balance(sql,a.id),book:baseBook+fxAdjustment,baseBook,fxAdjustment,statement:statements.filter(s=>s.account===a.id).reduce((n,s)=>n+s.amount,0),pending:links.filter(l=>l.account===a.id&&!matches.some(m=>m.jid===l.jid)&&!groupMatch31(sql,null,l.jid)).reduce((n,l)=>n+l.amount,0)};});
 const groups=groups31(sql);d.GruposBanco31=all(sql,'SELECT * FROM bank_group31 ORDER BY id DESC');d.Reaperturas31=all(sql,'SELECT * FROM bank_reopen31');d.PoliticaBanco31=bankPolicy31(sql);d.PoliticaFondo31=fundPolicy31(sql);d.SolicitudesFondo31=all(sql,'SELECT * FROM fund_request31 ORDER BY id DESC').map(r=>({...r,detail:JSON.parse(r.detail)}));d.Disputas31=all(sql,'SELECT * FROM card_dispute31 ORDER BY id DESC');
 d.MovimientosBanco16=links.map(l=>({...l,day:d.journal.find(j=>j.id===l.jid)?.Fecha,matched:matches.find(m=>m.jid===l.jid)?.statement||null,group:groups.find(g=>g.journals.includes(l.jid))?.id||null}));
 d.Extractos16=statements.map(s=>({...s,matched:matches.find(m=>m.statement===s.id)?.jid||null,group:groups.find(g=>g.statements.includes(s.id))?.id||null}));
 d.SinAsignar16=d.journal.filter(j=>!links.some(l=>l.jid===j.id)&&!j.Reversión&&!d.journal.some(r=>r.Reversión===j.id)).map(j=>bankLeg(sql,j)).filter(Boolean);
 d.BancoNoClasificado16=bankCodes.reduce((n,c)=>n+ledger(d,c),0)-links.reduce((n,l)=>n+l.book,0);
 d.PeriodosBanco30=all(sql,'SELECT * FROM bank_period30 ORDER BY id DESC');d.Desconciliaciones30=all(sql,'SELECT * FROM bank_unmatch30 ORDER BY id DESC');
 const cards=[...all(sql,'SELECT * FROM card16'),...all(sql,'SELECT * FROM card_batch_line30')];d.Tarjetas16=d.pay.filter(p=>p.Medio==='Tarjeta').map(p=>({...p,liquidation:cards.find(c=>c.payment===p.id)||null,eligible:p.Importe>0&&!cards.some(c=>c.payment===p.id)&&!one(sql,'SELECT 1 FROM settlements4 WHERE payment=?',p.id)&&!d.sale.some(x=>x.id===p.Referencia&&x.Estado==='Devuelta'&&!getCreditNote(sql,x.id))}));
 d.Fondos16=all(sql,'SELECT * FROM petty16 ORDER BY id DESC').map(f=>({...f,remaining:remaining(sql,f),topups:topups(sql,f),closed:one(sql,'SELECT * FROM petty_close30 WHERE fund=?',f.id)||null}));d.EventosTesoreria16=all(sql,'SELECT * FROM treasury_event16 ORDER BY id DESC').map(e=>({...e,detail:JSON.parse(e.detail)}));
 if(rights.sale.length&&rights.purchase.length){const start=['101','104','10411','105'].reduce((n,c)=>n+ledger(d,c),0),rows=[...d.sale.filter(s=>s.Estado!=='Devuelta'&&s.Saldo).flatMap(s=>s.Cronograma?.length?s.Cronograma.filter(r=>r.remaining).map(r=>({day:r.day,amount:r.remaining})):[{day:s.Vence||today(),amount:s.Saldo}]),...d.purchase.filter(p=>p.Saldo).flatMap(p=>p.Cuotas28?.length?p.Cuotas28.filter(c=>c.balance).map(c=>({day:c.day,amount:-c.balance})):[{day:p.Vence||today(),amount:-p.Saldo}]),...(d.FacturasLab18||[]).filter(p=>p.remaining).map(p=>({day:p.due,amount:-p.remaining})),...(rights.asset.includes('read')?all(sql,'SELECT due,remaining FROM asset_acq35 WHERE remaining>0').map(p=>({day:p.due,amount:-p.remaining})):[])];const payroll=all(sql,"SELECT period,SUM(remaining) remaining FROM payroll21 WHERE state='Aprobada' AND remaining>0 GROUP BY period").map(p=>({day:new Date(Date.parse(p.period+'-01')+32*86400000).toISOString().slice(0,7)+'-01',amount:-p.remaining}));for(const p of payroll){p.day=new Date(Date.parse(p.day)-86400000).toISOString().slice(0,10);rows.push(p);}d.NominaLiquidez31=payroll;const plans=all(sql,'SELECT * FROM liquidity_plan30 ORDER BY day,id');d.PlanLiquidez30=plans;let run=start,scenario=start;d.Liquidez16=[0,7,30,60,90].map((n,i)=>{const end=new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10),prev=i?new Date(Date.parse(today())+[0,7,30,60,90][i-1]*86400000).toISOString().slice(0,10):'';const part=rows.filter(r=>r.day<=end&&r.day>prev),income=part.reduce((a,r)=>a+Math.max(0,r.amount),0),out=part.reduce((a,r)=>a+Math.max(0,-r.amount),0);run+=income-out;const manual=plans.filter(p=>!p.cancelled&&p.day<=end&&p.day>prev).reduce((n,p)=>n+(p.kind==='Ingreso'?1:-1)*Math.round(p.amount*p.probable/100),0);scenario+=income-out+manual;return {end,start:run-income+out,income,out,balance:run,manual,scenario};});}
 const can=k=>rights[k].includes('read');
 if(can('treasury')){
  const full=can('sale')&&can('purchase')&&can('journal');
  d.Tesoreria49={rows:obligations49(d),position:can('journal')?position49(d):null,projection:full,scope:{sales:can('sale'),purchase:can('purchase'),laboratory:can('journal')&&(can('treasury')||can('due')),assets:can('asset'),payroll:Array.isArray(d.NominaLiquidez31)}};
 }

}
export function verifyTreasury(sql,d){
 for(const l of all(sql,'SELECT * FROM bank_link16')){const a=account(sql,l.account),j=d.journal.find(x=>x.id===l.jid),leg=j&&bankLeg(sql,j);check(leg&&leg.currency===a.currency&&leg.amount===l.amount&&leg.book===l.book,'Auxiliar bancario inconsistente');}
 for(const m of all(sql,'SELECT * FROM match16')){const s=one(sql,'SELECT * FROM statement16 WHERE id=?',m.statement),l=one(sql,'SELECT * FROM bank_link16 WHERE jid=?',m.jid);check(s&&l&&s.account===l.account&&s.amount===l.amount,'Conciliación inconsistente');}
 for(const f of all(sql,'SELECT * FROM petty16'))check(remaining(sql,f)>=0,'Fondo excedido');
 for(const c of all(sql,'SELECT * FROM cash_count16')){const t=d.cash.find(x=>x.id===c.turn);check(t?.Estado==='Cerrado'&&t.Conteo===c.total&&JSON.parse(c.detail).reduce((n,q,i)=>n+q*denominations[i],0)===c.total,'Arqueo inconsistente');}
}
