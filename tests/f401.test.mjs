import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {allRoles,specialistProfiles} from '../lib/roles-f401.mjs';
import {roles,permissions,labels} from '../lib/policy.mjs';
import {modules,allowed,today} from '../lib/catalog.mjs';
import {execute} from '../lib/security.mjs';

test('F4-01: perfiles explícitos, acciones conocidas y denegación de cuentas globales',()=>{
 assert.equal(roles.length,18);
 for(const [role,def] of Object.entries(specialistProfiles)){
  const rights=permissions(role);
  for(const [k,actions] of Object.entries(def.actions)){
   assert(Object.hasOwn(modules,k),k);
   assert(allowed(role,k),role+' '+k);
   assert(actions.split(' ').every(a=>Object.hasOwn(labels,a)),role+' '+k);
  }
  assert(rights.home.includes('read'));
  assert.deepEqual(rights.user,[]);
  assert.deepEqual(rights.branch,[]);
  assert(def.primary.some(k=>rights[k].includes('read')),role);
 }
 assert.deepEqual(permissions('Contador físico').stock,['read','count']);
 assert(!permissions('Contador físico').home.length);
 assert(permissions('Administrador').user.includes('create'));
 assert(!permissions('Vendedor').sale.includes('pay'));
 assert(!permissions('Cajero').pos.length);
 assert(!permissions('Encargado de compras').purchase.includes('pay'));
 assert(!permissions('Encargado de compras').purchase.includes('approvePurchase'));
 assert(!permissions('Auxiliar de almacén').stock.includes('approveCount'));
 assert(!permissions('Recursos humanos').journal.length);
 assert(!permissions('Recursos humanos').commission.includes('settlePayroll'));
 assert(!permissions('Tesorero').journal.includes('create'));
 assert(!permissions('Recepcionista').rx.length);
 assert(!permissions('Técnico de laboratorio').lab.includes('qualityWork'));
 for(const role of ['Auditor','Gerente general'])assert(Object.values(permissions(role)).flat().every(a=>['read','export','consolidate20'].includes(a)));
 assert(!permissions('Vendedor',['prod.read']).pos.length);
 assert(!permissions('Cajero',['sale.pay']).sale.includes('pay'));
 assert(allRoles.every(r=>modules.user.fields.Rol.split('/').includes(r)));
});
test('F4-01: alta y acceso real de todos los perfiles; sede, privacidad y acciones negativas por API',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-f401-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const testPassword=()=>`Test.F401-${randomBytes(16).toString('hex')}`;
 const original=testPassword(),temporary=testPassword(),password=testPassword();
 const call=(cmd,token='')=>execute(cmd,token,dir);
 assert(call({op:'setup',Clave:original}).body.login);
 const admin=call({op:'login',Usuario:'admin',Clave:original});assert(admin.cookie,admin.body.error);
 let body=admin.body;
 const send=(cmd)=>{const r=call({site:body.me.site,sid:body.me.sid,version:body.db.version,...cmd},admin.cookie);if(r.body.me)body=r.body;return r;};
 assert.equal(send({k:'branch',data:{Nombre:'Óptica Mena',Sede:'Sede de prueba F4'}}).status,200);
 const users={};
 for(const [index,role] of Object.keys(specialistProfiles).entries()){
  const Usuario='f401-prueba-'+index;
  const r=send({k:'user',data:{Nombre:'Persona ficticia '+index,Usuario,Rol:role,Clave:temporary,sites:[1],deny:[]}});
  assert.equal(r.status,200,role+': '+r.body.error);
  const auth=call({op:'login',Usuario,Clave:temporary,nueva:password});
  assert(auth.body.me,role+': '+auth.body.error);
  assert.deepEqual(auth.body.me.rights,permissions(role));assert.equal(auth.body.me.places.length,1);
  assert.equal(auth.body.me.site,1);assert.deepEqual(auth.body.db.user,[]);
  for(const k of Object.keys(modules))if(!auth.body.me.rights[k].includes('read')&&k!=='rates')assert.deepEqual(auth.body.db[k],[],role+' '+k);
  const request=(cmd)=>{const fresh=call(null,auth.cookie).body;return call({site:fresh.me.site,sid:fresh.me.sid,version:fresh.db.version,...cmd},auth.cookie);};
  assert.equal(request({op:'switch',data:{site:2}}).status,400);
  assert.equal(request({op:'grant',id:'USER-0001',data:{Rol:'Administrador',sites:[1]}}).status,400);
  assert(auth.body.me.events.every(e=>e.site===1));
  users[role]={auth,request};
 }
 const denied=(role,cmd)=>{const r=users[role].request(cmd);assert.equal(r.status,400,role+': '+JSON.stringify(r.body.error));return r.body.error;};
 assert.match(denied('Vendedor',{k:'pos',op:'save',data:{Fecha:today(),Efectivo:'1.00'}}),/responsable autorizado/);
 assert.match(denied('Encargado de compras',{k:'purchase',op:'save',data:{Efectivo:'1.00'}}),/responsable autorizado/);
 assert.match(denied('Cajero',{k:'sale',op:'refund',data:{}}),/permiso/);
 assert.match(denied('Auditor',{k:'journal',data:{Fecha:today(),Concepto:'infracción',Debe:'101',Haber:'501',Total:'1.00'}}),/permiso/);
 assert.match(denied('Recursos humanos',{k:'commission',op:'advance21',data:{}}),/permiso/);
 assert.match(denied('Recepcionista',{k:'rx',data:{}}),/permiso/);
 assert.match(denied('Tesorero',{k:'journal',data:{}}),/permiso/);
 assert.match(denied('Auxiliar de almacén',{k:'stock',op:'approveCount',id:'1',data:{}}),/permiso/);
 assert.match(denied('Encargado de almacén',{k:'transfer',op:'interbranch',data:{}}),/solicitud/);
 assert.match(denied('Auditor',{op:'notifications41',data:{action:'list'}}),/auditor/);
 assert.match(denied('Técnico de laboratorio',{k:'order',op:'state',id:'ORDER-0001',data:{Estado:'Lista'}}),/supervisión/);
 // Execute an actual sale as a seller and a separate payment as cashier.
 const saleBase=call(null,users.Vendedor.auth.cookie).body.db;
 const item=saleBase.prod.find(p=>p.Categoría==='Servicio')||saleBase.prod.find(p=>p.Stock>0);
 const sale=users.Vendedor.request({k:'pos',data:{Fecha:today(),Paciente:saleBase.pac[0].id,Vendedor:saleBase.staff[0].id,Detalle:[{product:item.id,q:1}],Documento:'Boleta'}});
 assert.equal(sale.status,200,sale.body.error);
 const created=sale.body.db.sale[0];assert.equal(created.Saldo,created.Total);assert(created.Total>0);
 const paid=users.Cajero.request({k:'sale',op:'pay',id:created.id,data:{Yape:(created.Saldo/100).toFixed(2)}});
 assert.equal(paid.status,200,paid.body.error);
 assert.equal(paid.body.db.sale.find(x=>x.id===created.id).Saldo,0);
 const proposed=users['Asistente contable'].request({k:'journal',data:{Fecha:today(),Concepto:'F4 asiento propuesto',Debe:'631',Haber:'421',Total:'12.34'}});
 assert.equal(proposed.status,200,proposed.body.error);
 assert(proposed.body.proposed);assert(!proposed.body.db.journal.some(x=>x.Concepto==='F4 asiento propuesto'));
 const pending=proposed.body.db.Aprobaciones24.find(x=>x.command.data.Concepto==='F4 asiento propuesto');
 assert(pending); body=call(null,admin.cookie).body;
 const approval=send({op:'approve24',data:{id:pending.id,decision:'Aprobada',reason:'Revisión independiente de prueba'}});
 assert.equal(approval.status,200,approval.body.error);
 assert(approval.body.db.journal.some(x=>x.Concepto==='F4 asiento propuesto'));


});
