import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
import {derive} from '../lib/views.mjs';
import {randomBytes} from 'node:crypto';
import {runDailyMaintenance} from '../lib/automation.mjs';
import {recover} from '../lib/vault.mjs';
import {inspectDatabase} from '../lib/db-maintenance.mjs';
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
test('F2-19 · compra a crédito, venta, cobro, devolución y conciliación de auxiliares',t=>{
 const {send,d,prod,purchase,sell,verify}=fixture(t),p=prod(),w=d().principal;
 const b=purchase(p,w,5).purchase[0];
 send({k:'purchase',op:'pay',id:b.id,data:{Transferencia:50}});
 const s=sell(p,w,2,{Transferencia:50}).sale[0];
 send({k:'sale',op:'pay',id:s.id,data:{Transferencia:25}});
 const x=act(send,'return17',{Linea:0,Cantidad:1,Motivo:'Retorno de prueba integral'},s.id);
 assert.equal(x.prod.find(z=>z.id===p.id).Stock,4);
 assert.equal(x.sale.find(z=>z.id===s.id).Saldo,2500);
 assert.equal(x.purchase.find(z=>z.id===b.id).Saldo,6800);
 for(const key of ['Clientes · 121','Proveedores · 421','Inventario · 201','Partida doble'])assert.equal(derive(x).review.find(r=>r.id===key).Diferencia,0,key);
 verify();
});

test('F3-18 · circuito comercial con cierre histórico y recuperación cifrada',async t=>{
 const {send,d,dir,prod,purchase,sell,verify}=fixture(t),p=prod(),w=d().principal,year=String(Number(today().slice(0,4))-2),Fecha=year+'-11-10';
 const b=purchase(p,w,5,{Fecha}).purchase[0];
 send({k:'purchase',op:'pay',id:b.id,data:{Transferencia:50}});
 const s=sell(p,w,2,{Fecha,Transferencia:50,MotivoRetroactivo:"Ensayo histórico ficticio"}).sale[0];
 send({k:'sale',op:'pay',id:s.id,data:{Transferencia:25}});
 act(send,'return17',{Linea:0,Cantidad:1,Motivo:'Retorno de prueba integral'},s.id);
 const review=()=>derive(d()).review;
 for(const key of ['Clientes · 121','Proveedores · 421','Inventario · 201','Partida doble'])assert.equal(review().find(r=>r.id===key).Diferencia,0,key);
 send({k:'period',op:'closeYear20',data:{Ejercicio:year}});
 assert(d().Cierres20.some(x=>x.year===year));
 send({k:'journal',data:{Fecha,Concepto:'Rechazo periodo cerrado',Debe:'104',Haber:'701',Total:1}},false);
 verify();
 const key=process.env.MENA_KEY_FILE;process.env.MENA_KEY_FILE=join(dir,'test.key');writeFileSync(process.env.MENA_KEY_FILE,randomBytes(32));
 t.after(()=>{if(key===undefined)delete process.env.MENA_KEY_FILE;else process.env.MENA_KEY_FILE=key;});
 const before=inspectDatabase(join(dir,'mena.sqlite')),r=await runDailyMaintenance(join(dir,'mena.sqlite'),join(dir,'backups'));
 const restored=await recover(r.result.output,join(dir,'restored'));assert.deepEqual(inspectDatabase(restored),before);
 const sql=openDB(join(dir,'restored'));try{assert.equal(sql.prepare('SELECT count(*) n FROM sessions').get().n,0);assert.equal(sql.prepare('SELECT count(*) n FROM year_close20 WHERE year=?').get(year).n,1);verifyAll(sql);}finally{sql.close();}
});
