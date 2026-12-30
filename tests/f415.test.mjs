import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today,modules} from '../lib/catalog.mjs';
import {derive} from '../lib/views.mjs';
import {visibleWorkspaceFields} from '../lib/workspace-f402.mjs';

const password=()=>randomBytes(24).toString('hex')+'!Aa1';
const day=n=>new Date(Date.parse(today())+86400000*n).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f415-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=password(),call=(cmd,token='')=>execute(cmd,token,dir);
 assert.equal(call({op:'setup',Clave:p}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:'login',Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,status=200)=>{const r=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,status,r.body.error);if(r.body.me)s=r.body;return r.body;};
  send.state=()=>s;return send;
 }
 const admin=login('admin',p);
 const role=Rol=>{admin(null);const Usuario='f415-'+randomBytes(6).toString('hex'),Clave=password();admin({k:'user',data:{Nombre:'Perfil ficticio',Usuario,Rol,Clave,sites:[1]}});return login(Usuario,Clave,password());};
 const verify=()=>{const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);}finally{db.close();}};
 return {dir,admin,role,verify};
}
test('F4-15: propuesta no puede aprobarse si se revoca la acción, aun con lectura vigente',t=>{
 const {admin,role,verify}=fixture(t),assistant=role('Asistente contable');
 const data={Fecha:today(),Concepto:'Propuesta ficticia F415',Debe:'101',Haber:'501',Total:10};
 const result=assistant({k:'journal',data});assert(result.proposed);const request=result.db.Aprobaciones24[0];
 admin(null);const count=admin.state().db.journal.length;
 admin({op:'grant',id:assistant.state().me.id,data:{Rol:'Asistente contable',sites:[1],deny:['journal.create']}});
 const decision={id:request.id,decision:'Aprobada',reason:'Revisión profesional de prueba'};
 const denied=admin({op:'approve24',data:decision},400);assert.match(denied.error,/ya no puede ejecutar/);
 admin(null);assert.equal(admin.state().db.journal.length,count);assert.equal(admin.state().db.Aprobaciones24.find(x=>x.id===request.id).state,'Pendiente');
 admin({op:'approve24',data:{...decision,decision:'Rechazada'}});
 assert.equal(admin.state().db.Aprobaciones24.find(x=>x.id===request.id).state,'Rechazada');
 assert.equal(admin.state().db.journal.length,count);verify();
});
test('F4-15: compra, recepción, venta, cobro, pago, devolución y control por siete puestos',t=>{
 const {admin,role,verify}=fixture(t);
 const buyer=role('Encargado de compras'),supervisor=role('Administrador de sucursal'),stock=role('Auxiliar de almacén'),seller=role('Vendedor'),cashier=role('Cajero'),treasurer=role('Tesorero'),auditor=role('Auditor');
 admin(null);const d=()=>admin.state().db;
 const p=admin({k:'prod',data:{Nombre:'Montura ficticia cierre F415',SKU:'F415-INTEGRAL',Categoría:'Montura',Precio:100,Costo:20,Stock:0,Mínimo:1,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}}).db.prod[0],w=d().principal,vendor=d().vendor[0].id;
 buyer(null);const line={Producto:p.id,Cantidad:5,Precio:20,Almacén:w};
 const req=buyer({k:'purchase',op:'request15',data:{Motivo:'Reposición de prueba',Lineas:[line]}}).db.SolicitudesCompra[0];
 buyer({k:'purchase',op:'approveRequest15',id:req.id,data:{Motivo:'No autorizado'}},400);
 supervisor(null);supervisor({k:'purchase',op:'approveRequest15',id:req.id,data:{Motivo:'Necesidad validada'}});
 buyer(null);const offer=buyer({k:'purchase',op:'offer15',id:req.id,data:{Proveedor:vendor,Vence:day(5),Plazo:30,Referencia:'F415-COT',Lineas:[line]}}).db.SolicitudesCompra.find(x=>x.id===req.id).offers[0];
 supervisor(null);const order=supervisor({k:'purchase',op:'order15',id:offer.id,data:{Motivo:'Oferta revisada'}}).db.OrdenesCompra[0];
 buyer(null);const received=buyer({k:'purchase',op:'receive15',data:{Orden:order.id,TipoDocumento:'Referencia interna',Factura:'F415-RECEP',Fecha:today(),Lineas:[line]}}).db;
 const purchase=received.purchase[0];assert.equal(received.OrdenesCompra[0].status,'Recibida');assert.equal(received.prod.find(x=>x.id===p.id).Stock,5);
 buyer({k:'purchase',op:'pay',id:purchase.id,data:{Transferencia:1}},400);
 stock(null);let inventory=stock.state().db;assert(inventory.move.some(x=>x.Producto===p.id));assert(inventory.move.every(x=>!('Valor' in x)&&!('CostoLocal' in x)&&!('ValorLocal' in x)));assert(inventory.prod.every(x=>!('Costo' in x)));
 seller(null);const base=seller.state().db,requestId='f415-venta-integral-001',command={k:'pos',requestId,data:{Fecha:today(),Paciente:base.pac[0].id,Vendedor:base.staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:2}],Almacén:w}};
 const sale=seller(command).db.sale[0];assert.equal(sale.Saldo,sale.Total);assert(seller(command).duplicate);
 cashier(null);cashier({k:'sale',op:'pay',id:sale.id,data:{Transferencia:50}});
 treasurer(null);treasurer({k:'purchase',op:'pay',id:purchase.id,data:{Transferencia:20}});
 supervisor(null);supervisor({k:'sale',op:'return17',id:sale.id,data:{Linea:0,Cantidad:1,Motivo:'Devolución ficticia validada'}});
 admin(null);assert.equal(d().prod.find(x=>x.id===p.id).Stock,4);assert.equal(d().sale.find(x=>x.id===sale.id).Saldo,5000);
 assert.equal(d().purchase.find(x=>x.id===purchase.id).Saldo,purchase.Total-2000);
 assert(d().move.some(x=>x.Producto===p.id&&Number.isFinite(x.Valor)));
 for(const name of ['Clientes · 121','Proveedores · 421','Inventario · 201','Partida doble'])assert.equal(derive(d()).review.find(r=>r.id===name).Diferencia,0,name);
 auditor(null);assert(auditor.state().db.move.some(x=>x.Producto===p.id&&Number.isFinite(x.Valor)));auditor({k:'journal',data:{Fecha:today(),Concepto:'No autorizado',Debe:'101',Haber:'501',Total:1}},400);verify();
});
test('F4-15: tabla, detalle y CSV usan visibilidad contable sin ocultar importes de ventas',()=>{
 for(const k of ['move','stock','prod','warehouse','lab']){const cols=modules[k].cols;assert.deepEqual(visibleWorkspaceFields(k,cols,true),cols);assert(!visibleWorkspaceFields(k,cols,false).some(x=>['Costo','Valor','ValorActual','ValorLocal','CostoLocal'].includes(x)));}
 assert.deepEqual(visibleWorkspaceFields('sale',['Total','Saldo','Costo'],false),['Total','Saldo']);
 assert.deepEqual(visibleWorkspaceFields('purchase',['Total','Saldo'],false),['Total','Saldo']);
});
