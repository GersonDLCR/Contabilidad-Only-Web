// Pure read models. Monetary values are integer PEN cents unless labeled otherwise.
export const followKinds46=["Sin respuesta","Contactado","En negociación","Interesado"];
export const lossReasons46=["Precio","Eligió otra opción","Sin respuesta","No requiere el producto","Otro","Sin especificar"];
const addDays=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
export function quoteRows46(d,day){
 const last=new Map(),revisions=new Map((d.RevisionesCotizacion32||[]).map(r=>[r.old_quote,r.new_quote])),sales=new Map((d.sale||[]).filter(s=>s.CotizaciónOrigen).map(s=>[s.CotizaciónOrigen,s.id]));
 for(const e of d.SeguimientoCotizaciones46||[])if(!last.has(e.quote)||last.get(e.quote).id<e.id)last.set(e.quote,e);
 return (d.quote||[]).map(record=>{
  const event=last.get(record.id),revision=revisions.get(record.id);
  const state=revision?"Revisada":record.Estado==="Vigente"&&record.Vigencia<day?"Vencida":record.Estado;
  return {record,event,revision,sale:sales.get(record.id),state,expiring:state==="Vigente"&&record.Vigencia<=addDays(day,7),due:record.Estado==="Vigente"&&!!event?.next&&event.next<=day};
 }).sort((a,b)=>Number(b.due)-Number(a.due)||Number(b.expiring)-Number(a.expiring)||a.record.Vigencia.localeCompare(b.record.Vigencia)||a.record.id.localeCompare(b.record.id));
}
export function collectionRows46(d){
 return (d.sale||[]).filter(s=>s.Estado!=="Devuelta"&&s.Saldo>0).map(record=>({record,state:(record.Vencido||0)>0?"Vencida":(record.Cobrado??((record.TotalVigente??record.Total??record.Saldo)-record.Saldo))>0?"Parcial":"Pendiente"})).sort((a,b)=>(b.record.Vencido||0)-(a.record.Vencido||0)||a.record.Fecha.localeCompare(b.record.Fecha)||a.record.id.localeCompare(b.record.id));
}
export function paymentSummary46(payments){
 const rows=payments.reduce((a,p)=>{const m=a.get(p.Medio)||{method:p.Medio,income:0,outflow:0,pending:0,count:0};m.count++;if(p.Importe>=0)m.income+=p.Importe;else m.outflow-=p.Importe;if(p.Estado==="Pendiente")m.pending++;a.set(p.Medio,m);return a;},new Map());
 return [...rows.values()].map(r=>({...r,net:r.income-r.outflow})).sort((a,b)=>a.method.localeCompare(b.method));
}
export function cashSummary46(d,turn,canPay){
 if(!turn)return null;
 const counted=turn.Estado==="Cerrado"?turn.Conteo:null;
 const summary={opening:turn.Fondo,expected:turn.Esperado,counted,difference:counted===null?null:counted-turn.Esperado,net:turn.Esperado-turn.Fondo,controlled:(d.Turnos16||[]).some(t=>t.turn===turn.id)};
 if(!canPay)return summary;
 const rows=(d.pay||[]).filter(p=>p.Turno===turn.id&&p.Medio==="Efectivo");
 const income=rows.reduce((n,p)=>n+Math.max(p.Importe,0),0),outflow=rows.reduce((n,p)=>n+Math.max(-p.Importe,0),0);
 return {...summary,income,outflow,other:summary.net-(income-outflow),rows};
}
export function change46(received,applied){
 if(received===""||received==null)return null;
 if(!/^\d+(?:\.\d{1,2})?$/.test(String(received))||!Number.isSafeInteger(applied)||applied<0)return {valid:false};
 const value=Math.round(Number(received)*100);
 if(!Number.isSafeInteger(value)||value>1000000000)return {valid:false};
 return {valid:value>=applied,received:value,change:Math.max(0,value-applied),missing:Math.max(0,applied-value)};
}
