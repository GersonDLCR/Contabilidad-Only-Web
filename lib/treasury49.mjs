// F4-09: snapshot of documented obligations, original currency and liquidity scenarios.
const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0);
const dayOK=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const dateOrNull=v=>dayOK(v)?v:null;
const add=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const amt=v=>Number.isSafeInteger(v)?v:0;
export function obligations49(d){
 const rows=[];
 const row=(kind,id,currency,side,amount,day,seq,review=false,estimated=false)=>{if(positive(amount))rows.push({key:kind+":"+id+":"+seq,kind,id,currency,side,amount,day:dateOrNull(day),review,estimated});};
 for(const s of d.sale||[]){
  if(s.Estado==="Devuelta")continue;
  const currency=s.Moneda==="USD"?"USD":"PEN",balance=currency==="USD"?s.saldoUSD:s.Saldo;
  if(!positive(balance))continue;
  const list=(s.Cronograma||[]).filter(r=>positive(r.remaining));
  if(currency==="PEN"&&list.length&&sum(list,r=>r.remaining)===balance)list.forEach((r,i)=>row("sale",s.id,currency,"Cobrar",r.remaining,r.day,r.seq??i));
  else row("sale",s.id,currency,"Cobrar",balance,currency==="PEN"&&!list.length?s.Vence:null,0,currency==="PEN"&&list.length>0);
 }
 for(const p of d.purchase||[]){
  const currency=p.Moneda==="USD"?"USD":"PEN",balance=currency==="USD"?p.saldoUSD:p.Saldo;
  if(!positive(balance))continue;
  const list=(p.Cuotas28||[]).filter(c=>positive(c.balance));
  if(currency==="PEN"&&list.length&&sum(list,c=>c.balance)===balance)list.forEach((r,i)=>row("purchase",p.id,currency,"Pagar",r.balance,r.day,r.seq??i));
  else row("purchase",p.id,currency,"Pagar",balance,currency==="USD"||!list.length?p.Vence:null,0,currency==="PEN"&&list.length>0);
 }
 for(const p of d.FacturasLab18||[])row("lab",p.id,"PEN","Pagar",p.remaining,p.due,0);
 for(const a of d.ActivosAlta35||[])row("asset",a.asset,"PEN","Pagar",a.remaining,a.due,0);
 for(const p of d.NominaLiquidez31||[])row("payroll",p.day,"PEN","Pagar",-p.amount,p.day,0,false,true);
 return rows.sort((a,b)=>(a.day||"9999").localeCompare(b.day||"9999")||a.key.localeCompare(b.key));
}
export function aging49(rows,day){
 const groups={};
 for(const currency of ["PEN","USD"])for(const side of ["Cobrar","Pagar"]){
  const list=rows.filter(r=>r.currency===currency&&r.side===side);
  const g={currency,side,total:0,overdue:0,today:0,next7:0,next30:0,later:0,unknown:0};
  for(const r of list){g.total+=r.amount;if(!r.day)g.unknown+=r.amount;else if(r.day<day)g.overdue+=r.amount;else if(r.day===day)g.today+=r.amount;else if(r.day<=add(day,7))g.next7+=r.amount;else if(r.day<=add(day,30))g.next30+=r.amount;else g.later+=r.amount;}
  groups[currency+side]=g;
 }
 return groups;
}
export function position49(d){
 const ledger=c=>sum(d.journal||[],j=>(j.Debe===c?j.Total:0)-(j.Haber===c?j.Total:0));
 const cash=ledger("101"),bank=ledger("104")+ledger("10411"),wallet=ledger("105");
 return {cash,bank,wallet,start:cash+bank+wallet,cardsBook:ledger("168"),transitBook:ledger("103"),usdBook:ledger("10412"),usdAssigned:sum((d.Bancos16||[]).filter(a=>a.currency==="USD"),r=>amt(r.balance)),penAssigned:sum((d.Bancos16||[]).filter(a=>a.currency==="PEN"),r=>amt(r.balance))};
}
export function project49(rows,plans,start,day,horizon=30,receiptRate=50,manual=false){
 if(!Number.isSafeInteger(start)||![7,30,60,90].includes(horizon)||![0,25,50,75,100].includes(receiptRate)||!dayOK(day))return null;
 const due=rows.filter(r=>r.currency==="PEN"&&r.day&&r.day<=add(day,horizon)),active=(plans||[]).filter(p=>!p.cancelled&&dayOK(p.day)&&p.day>=day&&p.day<=add(day,horizon));
 let base=start,stress=start,minBase=start,minStress=start,firstBase=start<0?day:null,firstStress=start<0?day:null;const daily=[];
 for(let i=0;i<=horizon;i++){
  const point=add(day,i),part=due.filter(r=>i===0?r.day<=day:r.day===point),expected=sum(part.filter(r=>r.side==="Cobrar"),r=>r.amount),out=sum(part.filter(r=>r.side==="Pagar"),r=>r.amount);
  // Apply a user-defined receipts sensitivity to documented receivables only; pay obligations in full.
  const extra=manual?sum(active.filter(p=>p.day===point),p=>(p.kind==="Ingreso"?1:-1)*Math.round(p.amount*p.probable/100)):0;
  const inStress=Math.round(expected*receiptRate/100);
  base+=expected-out+extra;stress+=inStress-out+extra;
  minBase=Math.min(base,minBase);minStress=Math.min(stress,minStress);if(base<0&&!firstBase)firstBase=point;if(stress<0&&!firstStress)firstStress=point;
  daily.push({day:point,expected,out,extra,base,stress});
 }
 return {daily,end:daily.at(-1),minBase,minStress,firstBase,firstStress,receipts:sum(daily,r=>r.expected),payments:sum(daily,r=>r.out),manualNet:sum(daily,r=>r.extra)};
}
export function reconciliation49(d){
 const accounts=d.Bancos16||[],links=(d.MovimientosBanco16||[]).filter(x=>!x.matched&&!x.group),statements=(d.Extractos16||[]).filter(x=>!x.matched&&!x.group);
 // Same account, signed amount and near date; flag reciprocal uniqueness, not a match.
 const near=(a,b)=>a.account===b.account&&a.amount===b.amount&&dayOK(a.day)&&dayOK(b.day)&&Math.abs(Date.parse(a.day)-Date.parse(b.day))<=3*86400000;
 const candidates=statements.map(s=>{const options=links.filter(l=>near(s,l));const one=options.length===1&&statements.filter(t=>near(t,options[0])).length===1;return {statement:s.id,account:s.account,day:s.day,reference:s.reference,amount:s.amount,candidates:options.length,unique:one?options[0].jid:null};});
 const groups=accounts.map(a=>{const l=links.filter(r=>r.account===a.id),s=statements.filter(r=>r.account===a.id);return {id:a.id,bookCount:l.length,statementCount:s.length,bookAbsolute:sum(l,r=>Math.abs(r.amount)),statementAbsolute:sum(s,r=>Math.abs(r.amount)),suggested:candidates.filter(r=>r.account===a.id&&r.unique).length};});
 return {groups,candidates,unassigned:(d.SinAsignar16||[]).reduce((g,r)=>{if(g[r.currency]){g[r.currency].count++;g[r.currency].absolute+=Math.abs(r.amount);}return g;},{PEN:{count:0,absolute:0},USD:{count:0,absolute:0}})};
}
