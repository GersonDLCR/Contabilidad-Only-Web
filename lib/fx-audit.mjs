import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {isDay} from "./people-helpers.mjs";
import {soles} from "./money.mjs";
const all=(s,q,...a)=>s.prepare(q).all(...a);
export function bankFxBalance(s,d,day=today()){
 const kinds=new Map(all(s,"SELECT id,kind FROM books4").map(x=>[x.id,x.kind]));
 const parts=new Map(all(s,"SELECT * FROM parts4").map(x=>[x.jid,{...x,kind:kinds.get(x.book)}]));
 // scope qualifier does not qualify JOIN tables; use separate selects to preserve site isolation.
 const result={amount:0,book:0,unclassified:0};
 for(const j of d.journal){
  if(j.Fecha>day)continue;
  const sign=(j.Debe==="10412"?1:0)-(j.Haber==="10412"?1:0);if(!sign)continue;
  const p=parts.get(j.id);result.book+=sign*j.Total;
  if(["Revaluación20","Reversión revaluación20"].includes(p?.kind))continue;
  if(p?.foreign_amount)result.amount+=sign*p.foreign_amount;else result.unclassified++;
 }
 check(Number.isSafeInteger(result.amount)&&Number.isSafeInteger(result.book),"Saldo bancario fuera de rango");
 return result;
}
export function reconstructFx(s,d,day){
 check(isDay(day)&&day<=today(),"Fecha de corte inválida o futura");
 const rates=new Map(all(s,"SELECT * FROM rates4").map(x=>[x.id,x.rate]));
 const settlements=new Map(all(s,"SELECT * FROM settlements4").map(x=>[x.payment,x]));
 const books=all(s,"SELECT * FROM books4"),parts=all(s,"SELECT * FROM parts4");
 const journals=new Map(d.journal.map(x=>[x.id,x]));
 const rows=[];
 for(const f of all(s,"SELECT * FROM foreign4")){
  const kind=["sale","purchase","expense"].find(k=>d[k].some(x=>x.id===f.operation));
  const doc=d[kind]?.find(x=>x.id===f.operation);
  if(!doc||doc.Fecha>day)continue;
  const row={id:f.operation,kind,usd:f.amount,pen:doc.Total??doc.Importe,alert:""};
  if(!Number.isSafeInteger(row.pen)){row.pen=soles(f.amount,rates.get(f.rate));row.alert="Importe histórico inferido a la tasa de origen";}
  const pays=d.pay.filter(p=>p.Referencia===f.operation&&p.Fecha<=day);
  const refund=books.find(b=>b.source===f.operation&&b.kind==="Devolución");
  const refundDay=refund&&parts.filter(p=>p.book===refund.id).map(p=>journals.get(p.jid)?.Fecha).filter(Boolean).sort()[0];
  if(kind==="sale"&&doc.Estado==="Devuelta"&&!refundDay){row.usd=row.pen=null;row.alert="Devolución sin fecha de asiento identificada";rows.push(row);continue;}
  if(refundDay&&refundDay<=day){row.usd=row.pen=0;}
  else for(const p of pays){
   const a=settlements.get(p.id);
   if(!a){row.alert="Pago sin detalle cambiario";row.usd=row.pen=null;break;}
   row.usd-=a.amount;row.pen-=a.book_value;
  }
  if(row.usd!==null&&(row.usd<0||row.pen<0)){row.alert="Saldo histórico negativo: revisar";row.usd=row.pen=null;}
  if(day===today()&&row.usd!==null&&(row.usd!==f.pending||row.pen!==doc.Saldo))row.alert="Diferencia con saldo actual registrado";
  rows.push(row);
 }
 return {day,rows,bank:bankFxBalance(s,d,day)};
}
