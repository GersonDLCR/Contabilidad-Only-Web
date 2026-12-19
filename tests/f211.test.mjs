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
 const dir=mkdtempSync(join(tmpdir(),'mena-f211-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F211-Pruebas';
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
const action=(send,op,data={},id,ok=true,k='treasury')=>send({k,op,data,id},ok);
const createAccount=(send,Nombre,Moneda='PEN')=>action(send,'account16',{Nombre,Cuenta:'1234',Moneda}).Bancos16[0];
const journal=(send,Debe,Haber,Total,extra={})=>send({k:'journal',data:{Fecha:today(),Concepto:'Fondo de prueba',Debe,Haber,Total,...extra}}).journal[0];
const fundBank=(send,a,n)=>{const j=journal(send,'10411','501',n);action(send,'assign16',{Cuenta:a.id},j.id);return j;};
test('F2-11 · cuentas, asignación, extracto independiente y conciliación exacta',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco A'),b=createAccount(send,'Banco B'),j=fundBank(send,a,100);
 assert.equal(d().Bancos16.find(x=>x.id===a.id).balance,10000);
 action(send,'assign16',{Cuenta:b.id},j.id,false);
 const row=action(send,'statement16',{Cuenta:a.id,Fecha:today(),Referencia:'EXT-1',Tipo:'Abono',Importe:100}).Extractos16[0];
 const wrong=action(send,'statement16',{Cuenta:b.id,Fecha:today(),Referencia:'EXT-1',Tipo:'Abono',Importe:100}).Extractos16[0];
 action(send,'match16',{Movimiento:j.id},wrong.id,false);
 action(send,'match16',{Movimiento:j.id},row.id);
 assert.equal(d().MovimientosBanco16.find(x=>x.jid===j.id).matched,row.id);
 action(send,'match16',{Movimiento:j.id},row.id,false);
 send({k:'journal',op:'toggle',id:j.id},false);
 assert.equal(d().Bancos16.find(x=>x.id===a.id).balance,10000);verify();
});
test('F2-11 · USD auxiliar por moneda y tipo de cambio de asiento',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco USD','USD'),b=createAccount(send,'Banco PEN');
 const rate=send({k:'rates',data:{Fecha:today(),Cambio:'3.5000',Fuente:'Prueba'}}).rates[0];
 const j=journal(send,'10412','501',100,{Moneda:'USD',TasaId:rate.rateId});
 action(send,'assign16',{Cuenta:b.id},j.id,false);action(send,'assign16',{Cuenta:a.id},j.id);
 assert.equal(d().Bancos16.find(x=>x.id===a.id).balance,10000);
 assert.equal(d().Bancos16.find(x=>x.id===a.id).book,35000);verify();
});
test('F2-11 · transferencia conserva saldo agregado y rechaza fondos insuficientes',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco A'),b=createAccount(send,'Banco B');fundBank(send,a,100);
 action(send,'transfer16',{Origen:a.id,Destino:b.id,Importe:101,Referencia:'TR-X'},undefined,false);
 action(send,'transfer16',{Origen:a.id,Destino:b.id,Importe:40,Referencia:'TR-1'});
 assert.equal(d().Bancos16.find(x=>x.id===a.id).balance,6000);assert.equal(d().Bancos16.find(x=>x.id===b.id).balance,4000);
 assert.equal(d().journal.filter(j=>j.Debe==='103'||j.Haber==='103').reduce((n,j)=>n+(j.Debe==='103'?j.Total:-j.Total),0),0);
 action(send,'transfer16',{Origen:a.id,Destino:b.id,Importe:1,Referencia:'TR-1'},undefined,false);
 verify();
});
test('F2-11 · liquidación tarjeta, comisión y neto, sin duplicación',t=>{
 const {send,d,prod,sell,verify}=fixture(t),p=prod(),a=createAccount(send,'Adquirente');
 send({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:'Entrada',Cantidad:1,Motivo:'Prueba tarjeta',Almacén:d().principal}});
 const x=sell(p,d().principal,1,{Tarjeta:100}),pay=x.pay.find(p=>p.Medio==='Tarjeta'&&p.Referencia===x.sale[0].id);
 action(send,'card16',{Cuenta:a.id,Comision:2.50,Referencia:'LQ-1'},pay.id);
 assert.equal(d().Bancos16[0].balance,9750);assert.equal(d().Tarjetas16.find(p=>p.id===pay.id).liquidation.fee,250);
 assert.equal(derive(d()).review.find(r=>r.id==='Tarjetas · 168').Diferencia,0);
 action(send,'card16',{Cuenta:a.id,Comision:0,Referencia:'LQ-2'},pay.id,false);verify();
});
test('F2-11 · entrega, rendición y devolución de un fondo sin excedentes',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco fondos');fundBank(send,a,200);
 const f=action(send,'petty16',{Tipo:'Por rendir',Responsable:'Personal prueba',Cuenta:a.id,Importe:80,Referencia:'FO-1'}).Fondos16[0];
 action(send,'pettyMove16',{Tipo:'Gasto',Importe:30,Referencia:'FO-2',Motivo:'Movilidad'},f.id);
 action(send,'pettyMove16',{Tipo:'Devolución',Importe:51,Cuenta:a.id,Referencia:'FO-3',Motivo:'Saldo sobrante'},f.id,false);
 action(send,'pettyMove16',{Tipo:'Devolución',Importe:50,Cuenta:a.id,Referencia:'FO-3',Motivo:'Saldo sobrante'},f.id);
 assert.equal(d().Fondos16[0].remaining,0);assert.equal(d().Bancos16[0].balance,17000);verify();
});
test('F2-11 · apertura controlada, impedir egreso excesivo y arqueo con motivo',t=>{
 const {send,d,verify}=fixture(t),old=d().cash.find(c=>c.Estado==='Abierto');
 if(old)send({k:'cash',op:'toggle',id:old.id,data:{Conteo:old.Esperado/100}});
 const book=d().journal.reduce((n,j)=>n+(j.Debe==='101'?j.Total:0)-(j.Haber==='101'?j.Total:0),0);
 const x=action(send,'open16',{Fondo:book/100},undefined,true,'cash'),turn=x.cash[0];
 send({k:'expense',data:{Fecha:today(),Concepto:'Gasto excesivo',Categoría:'Prueba',Importe:book/100+1,Medio:'Efectivo'}},false);
 send({k:'cash',op:'toggle',id:turn.id,data:{Conteo:0}},false);
 action(send,'count16',{Conteo:[0,0,0,0,0,0,0,0,0,0,0],Motivo:''},turn.id,false,'cash');
 action(send,'count16',{Conteo:[0,0,0,0,0,0,0,0,0,0,0],Motivo:'Diferencia en prueba'},turn.id,true,'cash');
 action(send,'investigate31',{Motivo:'Investigación física con comprobante'},turn.id,true,'cash');assert.equal(d().Investigaciones31[0].turn,turn.id);assert.equal(d().Arqueos16[0].total,0);assert.equal(d().cash[0].Estado,'Cerrado');verify();
});
test('F2-11 · proyección y validación fecha de extracto',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco proyección');fundBank(send,a,100);
 action(send,'statement16',{Cuenta:a.id,Fecha:day(1),Referencia:'FUT-1',Tipo:'Abono',Importe:1},undefined,false);
 assert.equal(d().Liquidez16.length,5);assert.equal(d().Liquidez16[0].balance,d().Liquidez16[0].start+d().Liquidez16[0].income-d().Liquidez16[0].out);verify();
});
test('F2-11 · separación de permisos y aislamiento de cuentas y extractos por sede',t=>{
 const {send,d,login,verify}=fixture(t),a=createAccount(send,'Banco principal');fundBank(send,a,50);
 send({k:'user',data:{Nombre:'Conta prueba',Usuario:'conta211',Rol:'Contabilidad',Clave:'Temporal.211.Mena',sites:[1],deny:['treasury.manageBank','treasury.reconcileBank','treasury.operateTreasury']}});
 const c=login('conta211','Temporal.211.Mena','Nueva.211.Mena');
 assert.equal(c.state().db.Bancos16.length,1);
 action(c,'account16',{Nombre:'Prohibido',Cuenta:'1234',Moneda:'PEN'},undefined,false);
 action(c,'statement16',{Cuenta:a.id,Fecha:today(),Referencia:'No-permitido',Importe:50,Tipo:'Abono'},undefined,false);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal F211'}});
 send({op:'switch',data:{site:2}});assert.equal(d().Bancos16.length,0);
 const b=createAccount(send,'Banco segunda sede');fundBank(send,b,120);
 action(send,'statement16',{Cuenta:b.id,Fecha:today(),Referencia:'EXT-2',Importe:120,Tipo:'Abono'});
 send({op:'switch',data:{site:1}});assert.equal(d().Bancos16.length,1);assert.equal(d().Bancos16[0].balance,5000);assert.equal(d().Extractos16.length,0);verify();
});
test('F3-08 · CSV atómico, desconciliar con motivo y cierre bancario protegido',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco cierre'),j=fundBank(send,a,100);
 action(send,'importStatement30',{Cuenta:a.id,CSV:'fecha;referencia;importe\n'+today()+';CSV-1;100\n'+day(1)+';CSV-X;50'},undefined,false);
 assert.equal(d().Extractos16.length,0);
 const row=action(send,'importStatement30',{Cuenta:a.id,CSV:'fecha;referencia;importe\n'+today()+';CSV-1;100'}).Extractos16[0];
 action(send,'match16',{Movimiento:j.id},row.id);
 action(send,'unmatch30',{Motivo:'Corrección comprobada'},row.id);
 assert.equal(d().Extractos16[0].matched,null);assert.equal(d().Desconciliaciones30.length,1);
 action(send,'closeBank30',{Cuenta:a.id,Inicio:today(),Fin:today(),Inicial:0,Final:100,Motivo:'Cierre comprobado'},undefined,false);
 action(send,'match16',{Movimiento:j.id},row.id);
 action(send,'closeBank30',{Cuenta:a.id,Inicio:today(),Fin:today(),Inicial:0,Final:100,Motivo:'Cierre comprobado'});
 action(send,'unmatch30',{Motivo:'Intento posterior al cierre'},row.id,false);
 action(send,'statement16',{Cuenta:a.id,Fecha:today(),Referencia:'CSV-2',Importe:10,Tipo:'Abono'},undefined,false);
 verify();
});
test('F3-08 · cuenta PEN asignada al cobrar y pagar, saldo individual controlado',t=>{
 const {send,d,prod,sell,purchase,verify}=fixture(t),a=createAccount(send,'Banco directo'),p=prod();
 fundBank(send,a,100);
 purchase(p,d().principal,2,{Transferencia:'20',CuentaBancoPEN:a.id});
 assert.equal(d().Bancos16[0].balance,8000);
 sell(p,d().principal,1,{Transferencia:100,CuentaBancoPEN:a.id});
 assert.equal(d().Bancos16[0].balance,18000);
 purchase(p,d().principal,20,{Transferencia:200,CuentaBancoPEN:a.id},false);
 assert.equal(d().Bancos16[0].balance,18000);verify();
});
test('F3-08 · lote de tarjeta con comisión agregada y abono único',t=>{
 const {send,d,prod,sell,adjust,verify}=fixture(t),a=createAccount(send,'Adquirente lote'),p=prod();
 adjust(p,d().principal,2);
 sell(p,d().principal,1,{Tarjeta:100});sell(p,d().principal,1,{Tarjeta:100});
 const ids=d().Tarjetas16.filter(p=>p.eligible).map(p=>p.id).slice(0,2);
 action(send,'cardBatch30',{Cuenta:a.id,Cobros:ids,Comision:'5.01',Adquirente:'Procesador prueba',Referencia:'LQ-LOTE'});
 assert.equal(d().Bancos16[0].balance,19499);
 assert.equal(d().Tarjetas16.filter(p=>ids.includes(p.id)).reduce((n,p)=>n+p.liquidation.fee,0),501);
 action(send,'card16',{Cuenta:a.id,Comision:0,Referencia:'LQ-REPETIDO'},ids[0],false);
 assert.equal(derive(d()).review.find(r=>r.id==='Tarjetas · 168').Diferencia,0);verify();
});
test('F3-08 · reposición de fondo fijo, rendición con comprobante y cierre',t=>{
 const {send,d,verify}=fixture(t),a=createAccount(send,'Banco fondo fijo');fundBank(send,a,200);
 const f=action(send,'petty16',{Tipo:'Caja chica',Responsable:'Personal pruebas',Cuenta:a.id,Importe:50,Referencia:'FJ-1'}).Fondos16[0];
 action(send,'pettyMove16',{Tipo:'Gasto',Importe:20,CuentaGasto:'631',Comprobante:'B001-3',Referencia:'FJ-2',Motivo:'Gasto de transporte'},f.id);
 action(send,'pettyTopup30',{Cuenta:a.id,Importe:21,Referencia:'FJ-3'},f.id,false);
 action(send,'pettyTopup30',{Cuenta:a.id,Importe:20,Referencia:'FJ-3'},f.id);
 assert.equal(d().Fondos16[0].remaining,5000);
 action(send,'pettyClose30',{Motivo:'Cierre anticipado'},f.id,false);
 action(send,'pettyMove16',{Tipo:'Devolución',Importe:50,Cuenta:a.id,Referencia:'FJ-4',Motivo:'Devolución saldo'},f.id);
 action(send,'pettyClose30',{Motivo:'Cierre definitivo'},f.id);assert(d().Fondos16[0].closed);verify();
});
test('F3-08 · diferencia de arqueo requiere otro administrador y permite apertura corregida',t=>{
 const {send,d,login,verify}=fixture(t),old=d().cash.find(c=>c.Estado==='Abierto');
 if(old)send({k:'cash',op:'toggle',id:old.id,data:{Conteo:old.Esperado/100}});
 const book=d().journal.reduce((n,j)=>n+(j.Debe==='101'?j.Total:0)-(j.Haber==='101'?j.Total:0),0);
 const turn=action(send,'open16',{Fondo:book/100},undefined,true,'cash').cash[0];
 const counts=[0,0,0,0,0,0,0,book===0?1:0,0,0,0];
 action(send,'count16',{Conteo:counts,Motivo:'Diferencia documentada'},turn.id,true,'cash');
 action(send,'open16',{Fondo:0},undefined,false,'cash');
 action(send,'approveCash30',{Motivo:'Revisión física documentada'},turn.id,false,'cash');
 send({k:'user',data:{Nombre:'Revisor caja',Usuario:'admin308',Rol:'Administrador',Clave:'Temporal.308.Mena',sites:[1],deny:[]}});
 const b=login('admin308','Temporal.308.Mena','Nueva.308.Mena');
 action(b,'approveCash30',{Motivo:'Revisión física documentada'},turn.id,true,'cash');
 send(null);assert(d().DiferenciasCaja30[0].reviewer);
 action(send,'open16',{Fondo:book===0?1:0},undefined,true,'cash');verify();
});
test('F3-08 · escenario de liquidez con previsión editable por cancelación y cuotas',t=>{
 const {send,d,prod,verify}=fixture(t),p=prod();
 const x=send({k:'purchase',op:'receive15',data:{Proveedor:d().vendor[0].id,TipoDocumento:'Referencia interna',Factura:'F308-CUOTAS',Fecha:today(),Vence:today(),Lineas:[{Producto:p.id,Cantidad:1,Precio:100,Almacén:d().principal}],Cuotas:2,IntervaloCuotas:30}});
 const base=x.Liquidez16[0].balance;assert(x.Liquidez16[0].out>=5000);
 const y=action(send,'liquidityAdd30',{Fecha:today(),Concepto:'Ingreso no registrado todavía',Tipo:'Ingreso',Importe:100,Probabilidad:30});
 assert.equal(y.Liquidez16[0].balance,base);assert.equal(y.Liquidez16[0].scenario,base+3000);
 action(send,'liquidityCancel30',{Motivo:'Previsión no vigente'},y.PlanLiquidez30[0].id);assert.equal(d().Liquidez16[0].scenario,base);verify();
});
test('F3-08-R · OFX, grupo exacto, cierre y reapertura independiente',t=>{
 const {send,d,login,verify}=fixture(t),a=createAccount(send,'Banco agrupado'),j1=fundBank(send,a,40),j2=fundBank(send,a,60);
 const date=today().replaceAll('-',''),ofx='<OFX><CURDEF>PEN<BANKTRANLIST><STMTTRN><DTPOSTED>'+date+'<TRNAMT>100.00<FITID>OFX-100</STMTTRN></BANKTRANLIST></OFX>';
 action(send,'importOFX31',{Cuenta:a.id,OFX:ofx.replace('PEN','USD')},undefined,false);
 const row=action(send,'importOFX31',{Cuenta:a.id,OFX:ofx}).Extractos16[0];action(send,'importOFX31',{Cuenta:a.id,OFX:ofx},undefined,false);
 action(send,'groupMatch31',{Cuenta:a.id,Extractos:[row.id],Asientos:[j1.id,j1.id],Motivo:'Agrupación de prueba'},undefined,false);
 action(send,'groupMatch31',{Cuenta:a.id,Extractos:[row.id],Asientos:[j1.id,j2.id],Motivo:'Agrupación de prueba'});
 assert(d().Extractos16[0].group);action(send,'match16',{Movimiento:j1.id},row.id,false);
 const p=action(send,'closeBank30',{Cuenta:a.id,Inicio:today(),Fin:today(),Inicial:0,Final:100,Motivo:'Cierre comprobado'}).PeriodosBanco30[0];
 action(send,'groupRemove31',{Motivo:'Corrección posterior'},d().GruposBanco31[0].id,false);
 action(send,'reopenBank31',{Cuenta:a.id,Motivo:'Corrección documentada'},p.id,false);
 send({k:'user',data:{Nombre:'Revisor banco',Usuario:'admin311',Rol:'Administrador',Clave:'Temporal.311.Mena',sites:[1],deny:[]}});
 const b=login('admin311','Temporal.311.Mena','Nueva.311.Mena');
 action(b,'reopenBank31',{Cuenta:a.id,Motivo:'Corrección documentada'},p.id);
 send(null);action(send,'groupRemove31',{Motivo:'Corrección justificada'},d().GruposBanco31[0].id);assert(!d().Extractos16[0].group);verify();
});
test('F3-08-R · política PEN opcional y validación del saldo',t=>{
 const {send,d,prod,sell,adjust,verify}=fixture(t),a=createAccount(send,'Banco requerido'),p=prod();adjust(p,d().principal,2);
 action(send,'bankPolicy31',{Obligatorio:'Sí',Motivo:'Control bancario de sede'});
 sell(p,d().principal,1,{Transferencia:100},false);sell(p,d().principal,1,{Transferencia:100,CuentaBancoPEN:a.id});
 assert.equal(d().Bancos16[0].balance,10000);verify();
});
test('F3-08-R · límites por responsable y desembolso con revisión independiente',t=>{
 const {send,d,login,verify}=fixture(t),a=createAccount(send,'Fondo autorizado');fundBank(send,a,200);
 action(send,'fundPolicy31',{Limite:100,Umbral:50,Motivo:'Autorización de fondos'});
 const detail={Cuenta:a.id,Importe:60,Tipo:'Por rendir',Responsable:'Persona prueba',Referencia:'SOL-FONDO'};
 action(send,'petty16',detail,undefined,false);
 let r=action(send,'fundRequest31',detail).SolicitudesFondo31[0];assert.equal(d().Fondos16.length,0);
 action(send,'fundReview31',{Decision:'Aprobada',Motivo:'Revisión de respaldo'},r.id,false);
 send({k:'user',data:{Nombre:'Revisor fondo',Usuario:'admin312',Rol:'Administrador',Clave:'Temporal.312.Mena',sites:[1],deny:[]}});
 const b=login('admin312','Temporal.312.Mena','Nueva.312.Mena');
 action(b,'fundReview31',{Decision:'Aprobada',Motivo:'Revisión de respaldo'},r.id);
 send(null);assert.equal(d().Fondos16[0].remaining,6000);assert.equal(d().Bancos16[0].balance,14000);
 action(send,'petty16',{...detail,Importe:45,Referencia:'LIMITE-X'},undefined,false);verify();
});
test('F3-08-R · previsiones recurrentes independientes y cancelación',t=>{
 const {send,d,verify}=fixture(t),base=d().Liquidez16[0].balance;
 action(send,'repeat31',{Fecha:today(),Intervalo:7,Cantidad:3,Probabilidad:50,Concepto:'Pago recurrente simulado',Tipo:'Egreso',Importe:20});
 assert.equal(d().PlanLiquidez30.length,3);assert.equal(d().Liquidez16[0].scenario,base-1000);
 action(send,'liquidityCancel30',{Motivo:'Cancelar previsión'},d().PlanLiquidez30[0].id);assert.equal(d().Liquidez16[0].scenario,base);verify();
});
test('F3-08-R · registro de disputa sin asiento y límite por cobro',t=>{
 const {send,d,prod,sell,adjust,verify}=fixture(t),a=createAccount(send,'Banco disputa'),p=prod();
 adjust(p,d().principal,1);sell(p,d().principal,1,{Tarjeta:100});const pay=d().Tarjetas16.find(p=>p.eligible);
 action(send,'card16',{Cuenta:a.id,Comision:2,Referencia:'LQ-DISPUTA'},pay.id);
 const count=d().journal.length;action(send,'dispute31',{Importe:50,Referencia:'DIS-001',Motivo:'Disputa de adquirente'},pay.id);
 action(send,'dispute31',{Importe:51,Referencia:'DIS-002',Motivo:'Disputa de adquirente'},pay.id,false);
 assert.equal(d().journal.length,count);assert.equal(d().Disputas31[0].amount,5000);verify();
});
test('F3-08-R · desembolso de fondo desde caja física controlada',t=>{
 const {send,d,verify}=fixture(t),old=d().cash.find(c=>c.Estado==='Abierto');if(old)send({k:'cash',op:'toggle',id:old.id,data:{Conteo:old.Esperado/100}});
 const balance=d().journal.reduce((n,j)=>n+(j.Debe==='101'?j.Total:0)-(j.Haber==='101'?j.Total:0),0);
 const turn=action(send,'open16',{Fondo:balance/100},undefined,true,'cash').cash[0];
 if(balance<10000){const a=createAccount(send,'Banco caja física');fundBank(send,a,200);send({k:'fund',data:{Fecha:today(),Concepto:'Fondo caja',Origen:'Transferencia',Destino:'Efectivo',Importe:100}});}
 const expected=d().cash.find(c=>c.id===turn.id).Esperado;
 action(send,'petty16',{Cuenta:'cash',Tipo:'Caja chica',Responsable:'Custodio prueba',Importe:10,Referencia:'FONDO-CAJA'});
 assert.equal(d().cash.find(c=>c.id===turn.id).Esperado,expected-1000);assert.equal(d().Fondos16[0].remaining,1000);
 action(send,'petty16',{Cuenta:'cash',Tipo:'Caja chica',Responsable:'Custodio prueba',Importe:expected/100,Referencia:'FONDO-EXCESO'},undefined,false);verify();
});
