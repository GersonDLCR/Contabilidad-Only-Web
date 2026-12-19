import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
import {derive} from '../lib/views.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f212-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F212-Pruebas';
 execute({op:'setup',Clave},'',dir);
 function login(Usuario='admin',password=Clave,nueva){
  const init=execute({op:'login',Usuario,Clave:password,nueva},'',dir);assert(init.cookie,init.body.error);
  let state=init.body;
  function send(cmd,ok=true){
   const result=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie,dir);
   assert.equal(result.status,ok?200:400,result.body.error);
   if(result.body.me)state=result.body;
   return ok?state.db:result.body;
  }
  send.state=()=>state;return send;
 }
 const send=login();
 const d=()=>send.state().db;
 const pData={Nombre:'Producto ficticio F209',SKU:'F209-P',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:15,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'};
 const prod=(data={})=>send({k:'prod',data:{...pData,...data}}).prod[0];
 const adjust=(p,w,n,extra={},ok=true)=>send({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:n>0?'Entrada':'Salida',Cantidad:Math.abs(n),Motivo:'Prueba física',Almacén:w,...extra}},ok);
 const purchase=(p,w,n,extra={},ok=true)=>send({k:'purchase',data:{Fecha:today(),Proveedor:d().vendor[0].id,Factura:'F209-'+Math.random().toString(36).slice(2),Producto:p.id,Cantidad:n,Total:n*23.6,Vence:today(),Almacén:w,...extra}},ok);
 const sell=(p,w,n,extra={},ok=true)=>send({k:'pos',data:{Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:n}],Almacén:w,...extra}},ok);
 const reserve=(p,w,n,extra={},ok=true)=>send({k:'reserve',data:{Paciente:d().pac[0].id,Producto:p.id,Cantidad:n,Vence:day(1),Almacén:w,...extra}},ok);
 const verify=()=>{const sql=openDB(dir);verifyAll(sql);sql.close();};
 return {send,d,dir,prod,adjust,purchase,sell,reserve,verify,login,pData};
}
const act=(send,op,data={},id,ok=true)=>send({k:'sale',op,data,id},ok);
test('F2-12 · cronograma por céntimos, cobro FIFO y exposición por responsable',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:100.01}),w=d().principal;adjust(p,w,4);
 const s=sell(p,w,1,{Transferencia:1,Cuotas:3,PrimerVencimiento:day(2)}).sale[0];
 assert.equal(s.Cronograma.reduce((n,r)=>n+r.amount,0),9901);assert.equal(s.Cronograma[0].day,day(2));assert.equal(s.Cronograma[2].day,day(62));
 const paid=send({k:'sale',op:'pay',id:s.id,data:{Transferencia:50}}).sale.find(x=>x.id===s.id);
 assert.equal(paid.Cronograma[0].remaining,0);assert.equal(paid.Cronograma.reduce((n,r)=>n+r.remaining,0),4901);
 assert.equal(derive(d()).review.find(r=>r.id==='Clientes · 121').Diferencia,0);verify();
});
test('F2-12 · límite de crédito y aprobación de uso único, rollback stock',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,4);
 const who=d().pac[0].id;
 act(send,'policy17',{Responsable:who,Limite:0,BloquearMora:'Sí',Motivo:'Solo contado'});
 sell(p,w,1,{},false);assert.equal(send(null).prod.find(x=>x.id===p.id).Stock,4);
 const a=act(send,'approval17',{Responsable:who,Importe:100,Vence:day(1),Motivo:'Crédito puntual'}).Aprobaciones17[0];
 const s=sell(p,w,1,{Aprobación:a.id}).sale[0];assert.equal(d().Aprobaciones17[0].used,s.id);
 sell(p,w,1,{Aprobación:a.id},false);assert.equal(send(null).prod.find(x=>x.id===p.id).Stock,3);verify();
});
test('F2-12 · campaña vigente calcula servidor, no acumula y deja historial',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,4);
 const c=act(send,'campaign17',{Codigo:'CAMP-1',Nombre:'Campaña prueba',Porcentaje:12.5,Inicio:day(-1),Fin:day(1)}).Campañas17[0];
 sell(p,w,1,{Campaña:c.id,Descuento:5},false);
 const s=sell(p,w,1,{Campaña:c.id,ListaPrecio:'Público'}).sale[0];
 assert.equal(s.Total,8750);assert.equal(s.Descuento,1250);assert.equal(s.Campaña,'CAMP-1');
 act(send,'disableCampaign17',{},c.id);sell(p,w,1,{Campaña:c.id},false);
 assert.equal(send(null).sale.find(x=>x.id===s.id).Campaña,'CAMP-1');verify();
});
test('F2-12 · devoluciones parciales exactas, lotes, crédito y nota tributaria local',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:10.01}),w=d().principal;adjust(p,w,3,{LotePartida:'F212-L',VencePartida:day(30)});
 const s=sell(p,w,3,{Transferencia:20,Descuento:0.01,Documento:'Boleta'}).sale[0];assert.equal(s.Total,3002);assert.equal(s.Saldo,1002);
 const first=act(send,'return17',{Linea:0,Cantidad:1,Motivo:'Retorno de montura'},s.id);
 const n=first.NotasVenta17[0];assert.equal(n.applied,n.base+n.tax);assert.equal(first.sale.find(x=>x.id===s.id).Saldo,1002-n.applied);assert.equal(first.prod.find(x=>x.id===p.id).Partidas.find(x=>x.Lote==='F212-L').Cantidad,1);
 act(send,'return17',{Linea:0,Cantidad:3,Motivo:'Cantidad excedida'},s.id,false);
 const last=act(send,'return17',{Linea:0,Cantidad:2,Motivo:'Retorno restante'},s.id);assert.equal(last.sale.find(x=>x.id===s.id).Estado,'Devuelta');
 assert.equal(last.NotasVenta17.filter(n=>n.sale===s.id).reduce((a,n)=>a+n.base+n.tax,0),s.Total);
 assert.equal(last.CreditosCliente17.filter(c=>c.kind==='Nota de crédito').reduce((a,c)=>a+c.amount,0),2000);
 assert.equal(last.prod.find(x=>x.id===p.id).Stock,3);
 const v=derive(last);assert.equal(v.review.find(r=>r.id==='Clientes · 121').Diferencia,0);assert.equal(v.review.find(r=>r.id==='Anticipos y créditos · 122').Diferencia,0);assert.equal(v.review.find(r=>r.id==='Inventario · 201').Diferencia,0);
 const doc=v.doc.find(d=>d.id===n.doc);assert.equal(doc.Base,-n.base);assert.equal(doc.IGV,-n.tax);verify();
});
test('F2-12 · anticipo independiente y aplicación al mismo responsable sin movimiento bancario duplicado',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);
 const who=d().pac[0].id,other=d().pac[1].id;
 const credit=act(send,'advance17',{Responsable:who,Referencia:'BANCO-212',Importe:75}).CreditosCliente17[0];
 act(send,'advance17',{Responsable:who,Referencia:'banco-212',Importe:75},undefined,false);
 const wrong=sell(p,w,1,{Paciente:other}).sale[0];act(send,'apply17',{Venta:wrong.id,Importe:40},credit.id,false);
 const s=sell(p,w,1).sale[0];const x=act(send,'apply17',{Venta:s.id,Importe:40},credit.id);
 assert.equal(x.sale.find(x=>x.id===s.id).Saldo,6000);assert.equal(x.CreditosCliente17[0].available,3500);
 assert.equal(derive(x).review.find(r=>r.id==='Bancos · 104').Diferencia,0);
 send({k:'sale',op:'refund',id:s.id,data:{Medio:'Transferencia'}},false);
 act(send,'apply17',{Venta:s.id,Importe:40},credit.id,false);verify();
});
test('F2-12 · devolución completa por notas, cancelación de orden y anticipo',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);
 // choose patient not a company
 const s=sell(p,w,2,{Entrega:day(2)}).sale[0];
 const c=act(send,'advance17',{Responsable:s.Paciente,Referencia:'ORD-ANT',Importe:50}).CreditosCliente17[0];
 act(send,'apply17',{Venta:s.id,Importe:50},c.id);
 act(send,'return17',{Linea:0,Cantidad:1,Motivo:'Orden activa'},s.id,false);
 const x=act(send,'returnAll17',{Motivo:'Cancelación solicitada'},s.id);
 assert.equal(x.sale.find(v=>v.id===s.id).Estado,'Devuelta');assert.equal(x.order.find(o=>o.Venta===s.id).Estado,'Cancelada');
 assert.equal(x.CreditosCliente17.filter(c=>c.kind==='Nota de crédito').reduce((a,c)=>a+c.amount,0),5000);verify();
});
test('F2-12 · USD conserva flujo anterior, futuro y retroactividad controlados',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,4);
 sell(p,w,1,{Fecha:day(1)},false);sell(p,w,1,{Fecha:day(-1)},false);
 const back=sell(p,w,1,{Fecha:day(-1),MotivoRetroactivo:'Registro excepcional'}).sale[0];assert.equal(back.RegistroVenta17.reason,'Registro excepcional');
 const rate=send({k:'rates',data:{Fecha:today(),Cambio:'3.5000',Fuente:'Prueba'}}).rates[0];
 const fx=sell(p,w,1,{Moneda:'USD',TasaId:rate.rateId}).sale[0];assert.equal(fx.Moneda,'USD');assert.equal(fx.Cronograma.length,0);assert.equal(fx.LineasDevolucion17.length,0);
 act(send,'return17',{Linea:0,Cantidad:1,Motivo:'No soportado USD'},fx.id,false);verify();
});
test('F2-12 · permisos y aislamiento por sede',t=>{
 const {send,d,login,verify}=fixture(t),who=d().pac[0].id;
 send({k:'user',data:{Nombre:'Vendedor prueba',Usuario:'sales212',Rol:'Ventas',Clave:'Temporal.212.Mena',sites:[1],deny:['sale.customerCredit','sale.refund']}});
 const c=login('sales212','Temporal.212.Mena','Nueva.212.Mena');
 act(c,'policy17',{Responsable:who,Limite:100,BloquearMora:'No',Motivo:'No autorizado'},undefined,false);
 act(c,'advance17',{Responsable:who,Referencia:'DENIED',Importe:10},undefined,false);
 act(send,'advance17',{Responsable:who,Referencia:'SEDE-1',Importe:20});
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal F212'}});
 send({op:'switch',data:{site:2}});assert.equal(d().CreditosCliente17.length,0);assert.equal(d().Campañas17.length,0);
 act(send,'campaign17',{Codigo:'SEDE-2',Nombre:'Campaña sede 2',Porcentaje:10,Inicio:today(),Fin:today()});
 send({op:'switch',data:{site:1}});assert.equal(d().Campañas17.length,0);assert.equal(d().CreditosCliente17.length,1);verify();
});
test('F2-12 · mora real bloquea nueva venta y aprobación exceptúa un solo saldo',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);
 const due=sell(p,w,1,{Fecha:day(-3),PrimerVencimiento:day(-2),MotivoRetroactivo:'Registro atrasado comprobado'}).sale[0];
 assert.equal(due.Vencido,10000);
 const who=due.Paciente;
 act(send,'policy17',{Responsable:who,Limite:100000,BloquearMora:'Sí',Motivo:'Bloqueo de mora'});
 sell(p,w,1,{},false);
 const approval=act(send,'approval17',{Responsable:who,Importe:100,Vence:today(),Motivo:'Excepción aprobada'}).Aprobaciones17[0];
 sell(p,w,1,{Aprobación:approval.id});verify();
});
test('F2-12 · base e IGV exactos en devolución sucesiva de venta mixta con descuento',t=>{
 const {send,d,prod,adjust,verify}=fixture(t),p=prod({Precio:10.03}),svc=prod({SKU:'F212-SVC',Categoría:'Servicio',Unidad:'Servicio',Precio:7.11,Costo:0,Máximo:0}),w=d().principal;adjust(p,w,2);
 const s=send({k:'pos',data:{Paciente:d().pac[0].id,Fecha:today(),Documento:'Boleta',Detalle:[{product:p.id,q:2},{product:svc.id,q:1}],Almacén:w,Descuento:0.99}}).sale[0];
 act(send,'return17',{Linea:0,Cantidad:1,Motivo:'Devolución parcial'},s.id);
 const x=act(send,'returnAll17',{Motivo:'Anulación restante'},s.id),notes=x.NotasVenta17.filter(n=>n.sale===s.id);
 const original=x.journal.filter(j=>j.Debe==='121'&&(j.Concepto===s.id||j.Concepto===s.id+' · servicios')).reduce((a,j)=>a+j.Total,0);
 assert.equal(notes.reduce((a,n)=>a+n.base,0),original);assert.equal(notes.reduce((a,n)=>a+n.base+n.tax,0),s.Total);
 assert.equal(x.prod.find(p0=>p0.id===p.id).Stock,2);verify();
});
test('F3-09 · cronograma personalizado, reprogramación y cobro acumulado',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,2);
 sell(p,w,1,{CuotasPersonalizadas32:day(1)+'|40\n'+day(2)+'|50'},false);
 const s=sell(p,w,1,{CuotasPersonalizadas32:day(1)+'|40\n'+day(2)+'|60'}).sale[0];assert.equal(s.Cronograma[0].amount,4000);
 send({k:'sale',op:'pay',id:s.id,data:{Transferencia:30}});
 act(send,'reschedule32',{Cuotas:day(3)+'|20\n'+day(5)+'|50',Motivo:'Reprogramación acordada'},s.id);
 assert.equal(d().sale.find(x=>x.id===s.id).Cronograma[0].amount,2000);
 assert.equal(d().Reprogramaciones32[0].previous[0].remaining,1000);
 send({k:'sale',op:'pay',id:s.id,data:{Transferencia:25}});assert.equal(d().sale.find(x=>x.id===s.id).Cronograma[1].remaining,4500);
 assert(d().HistorialCobro32.some(x=>x.id===s.id&&x.events.reduce((n,e)=>n+e.amount,0)===5500));verify();
});
test('F3-09 · mensual conserva fin de mes, mora y seguimiento de contacto',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,1);
 const s=sell(p,w,1,{Cuotas:2,ModoCuotas32:'Mensual',PrimerVencimiento:day(31)}).sale[0];assert.equal(s.Cronograma.length,2);
 act(send,'collection32',{Tipo:'Compromiso',FechaCompromiso:day(3),Motivo:'Acuerdo de llamada'},s.id);
 assert.equal(d().Seguimiento32[0].detail.promise,day(3));verify();
});
test('F3-09 · política de crédito por sede, revocación y segregación de aprobación',t=>{
 const {send,d,prod,adjust,sell,verify,login}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);const who=d().pac[0].id;
 act(send,'policy32',{Obligatorio:'Sí',Limite:0,BloquearMora:'Sí',Separar:'Sí',MaxDescuento:100,MinMargen:0,Motivo:'Política comercial prueba'});
 let a=act(send,'approval17',{Responsable:who,Importe:100,Vence:day(1),Motivo:'Excepción puntual'}).Aprobaciones17[0];
 sell(p,w,1,{Aprobación:a.id},false);act(send,'revokeApproval32',{Motivo:'Excepción no autorizada'},a.id);assert(d().Aprobaciones17[0].revoked);
 a=act(send,'approval17',{Responsable:who,Importe:100,Vence:day(1),Motivo:'Excepción válida'}).Aprobaciones17[0];
 send({k:'user',data:{Nombre:'Vendedor 309',Usuario:'ventas309',Rol:'Ventas',Clave:'Temporal.309.Mena',sites:[1],deny:[]}});
 const b=login('ventas309','Temporal.309.Mena','Nueva.309.Mena');b({k:'pos',data:{Fecha:today(),Paciente:who,Vendedor:d().staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:1}],Almacén:w,Aprobación:a.id}});
 send(null);assert(d().Aprobaciones17[0].used);verify();
});
test('F3-09 · campaña segmentada, presupuesto, máximo de usos y descuento máximo',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,5);const who=d().pac[0].id;
 act(send,'policy32',{Obligatorio:'No',Limite:0,BloquearMora:'No',Separar:'No',MaxDescuento:15,MinMargen:10,Motivo:'Política de margen y descuento'});
 sell(p,w,1,{Descuento:16},false);
 const c=act(send,'campaign17',{Codigo:'SEG-309',Nombre:'Campaña cliente',Porcentaje:10,Inicio:today(),Fin:day(1),Responsable:who,MaxUsos:2,Minimo:100,Presupuesto:15}).Campañas17[0];
 sell(p,w,1,{Campaña:c.id,ListaPrecio:'Público',Paciente:d().pac[1].id},false);
 sell(p,w,1,{Campaña:c.id,ListaPrecio:'Público'});sell(p,w,1,{Campaña:c.id,ListaPrecio:'Público'},false);
 assert.equal(d().Campañas17[0].uses,1);verify();
});
test('F3-09 · reembolso de crédito cliente con egreso bancario y partida doble',t=>{
 const {send,d,verify}=fixture(t),who=d().pac[0].id;
 const a=send({k:'treasury',op:'account16',data:{Nombre:'Banco reembolso',Cuenta:'1234',Moneda:'PEN'}}).Bancos16[0];
 const c=act(send,'advance17',{Responsable:who,Referencia:'ANT-309',Importe:100,CuentaBancoPEN:a.id}).CreditosCliente17[0];
 act(send,'refundCustomer32',{Cuenta:a.id,Referencia:'REM-309',Importe:101,Motivo:'Devolución acordada'},c.id,false);
 act(send,'refundCustomer32',{Cuenta:a.id,Referencia:'REM-309',Importe:25,Motivo:'Devolución acordada'},c.id);
 assert.equal(d().CreditosCliente17[0].available,7500);assert.equal(d().Bancos16[0].balance,7500);
 assert.equal(derive(d()).review.find(r=>r.id==='Anticipos y créditos · 122').Diferencia,0);
 assert.equal(derive(d()).review.find(r=>r.id==='Bancos · 104').Diferencia,0);
 act(send,'refundCustomer32',{Cuenta:a.id,Referencia:'REM-309',Importe:25,Motivo:'Devolución acordada'},c.id,false);verify();
});
test('F3-09 · revisión de cotización conserva versión y bloquea conversión anterior',t=>{
 const {send,d,prod,adjust,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);
 const data={Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Vigencia:day(1),Detalle:[{product:p.id,q:1}],Descuento:0};
 const q=send({k:'quote',data}).quote[0];
 const r=send({k:'quote',data:{...data,Detalle:[{product:p.id,q:2}],RevisionCotizacion32:q.id,MotivoRevision32:'Cliente requiere dos unidades'}}).quote[0];
 assert.equal(d().quote.find(x=>x.id===q.id).Estado,'Rechazada');assert.equal(d().RevisionesCotizacion32[0].new_quote,r.id);
 send({k:'pos',source:q.id,data:{...data,Documento:'Ticket',Almacén:w}},false);verify();
});
