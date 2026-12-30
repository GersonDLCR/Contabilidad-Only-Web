import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {abc53,customer53,movement53} from '../lib/bi53.mjs';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
const amount=(r,l)=>r.kpis.find(k=>k.label===l)?.value;
test('F4-13: ABC usa base positiva completa y excluye netos negativos del denominador',()=>{
 const a=abc53([{id:'a',base:80,margin:10},{id:'b',base:15,margin:-2},{id:'c',base:5,margin:3},{id:'d',base:-50,margin:-10},{id:'e',base:0,margin:0}]);
 assert.equal(a.total,100);assert.deepEqual(a.ranked.map(r=>[r.group,r.share,r.cumulative]),[['A',80,80],['B',15,95],['C',5,100],['Sin base positiva',null,null],['Sin base positiva',null,null]]);
 assert.equal(a.groups.reduce((n,x)=>n+x[2],0),50);
 assert.equal(abc53([{id:'a',base:0,margin:0}]).total,0);
});
test('F4-13: frecuencia por ficha sin identidad y señales de stock sin emisión',()=>{
 const sales=[{day:'2026-11-01',patient:'identidad-A',total:10},{day:'2026-12-01',patient:'identidad-A',total:20},{day:'2026-12-02',patient:'identidad-A',total:30},{day:'2026-12-03',patient:'identidad-B',total:40},{day:'2026-12-04',patient:null,total:50},{day:'2027-01-01',patient:'identidad-C',total:60}];
 const r=customer53(sales,'2026-12-01','2026-12-31');assert.deepEqual([r.customers,r.returning,r.first,r.repeat,r.unassigned],[2,1,1,1,1]);assert.deepEqual(r.segments.slice(0,2).map(x=>x.slice(1)),[[1,1,40],[1,2,50]]);assert(!JSON.stringify(r).includes('identidad'));
 const stock=movement53([{id:'p',Nombre:'A',SKU:'S1',Categoría:'A',Stock:1},{id:'q',Nombre:'B',SKU:'S2',Categoría:'B',Stock:1}],new Map([['p','2026-11-30']]),'2026-12-01');assert.equal(stock[0][4],'2026-11-30');assert.equal(stock[1][4],null);
});
test('F4-13: ventas, devoluciones, compras, sedes, exportación y protección de fuentes',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-f413-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>randomBytes(24).toString('hex')+'!Aa1',key=password(),call=(cmd,token='')=>execute(cmd,token,dir);assert.equal(call({op:'setup',Clave:key}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:'login',Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const z=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(z.status,ok?200:400,z.body.error);if(z.body.me)s=z.body;return z.body.report||z.body.download||(ok?s.db:z.body);};
  send.state=()=>s;return send;
 }
 const a=login('admin',key),d=()=>a.state().db,day=today(),rep=(who,kind,extra={},ok=true)=>who({op:'report22',data:{kind,from:day,to:day,...extra}},ok);
 const before=rep(a,'commerce53'),p=a({k:'prod',data:{Nombre:'Producto ficticio BI53',SKU:'BI53-1',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:15,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}}).prod[0],w=d().warehouse[0].id;
 a({k:'adjust',data:{Fecha:day,Producto:p.id,Tipo:'Entrada',Cantidad:10,Motivo:'Ajuste ficticio',Almacén:w}});
 const sell=()=>a({k:'pos',data:{Fecha:day,Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:2}],Almacén:w}}).sale[0];
 const sale=sell();sell();a({k:'sale',op:'return17',id:sale.id,data:{Linea:0,Cantidad:1,Motivo:'Devolución ficticia'}});
 a({k:'purchase',data:{Fecha:day,Proveedor:d().vendor[0].id,Factura:'BI53-DEMO',Producto:p.id,Cantidad:3,Total:70.8,Vence:day,Almacén:w}});
 const after=rep(a,'commerce53');assert.equal(amount(after,'Ventas netas operativas')-amount(before,'Ventas netas operativas'),30000);assert.equal(amount(after,'Compras netas operativas')-amount(before,'Compras netas operativas'),7080);assert(!JSON.stringify(after).includes(d().pac[0].Nombre));
 assert(rep(a,'products').sections.some(s=>s.title==='Ranking ABC de productos'&&s.rows.some(x=>x[0]===p.Nombre)));
 assert(rep(a,'inventory').sections.some(s=>s.title==='Stock sin emisión reciente observada'));
 assert(rep(a,'workforce').sections.some(s=>s.title==='Composición del costo laboral'));
 assert(rep(a,'laboratory').sections.some(s=>s.title==='Costos registrados por laboratorio'));
 const journal=JSON.stringify(d().journal);const x=rep(a,'commerce53',{format:'xlsx'}),pdf=rep(a,'commerce53',{format:'pdf'});assert.equal(Buffer.from(x.content,'base64').subarray(0,2).toString(),'PK');assert.equal(Buffer.from(pdf.content,'base64').subarray(0,4).toString(),'%PDF');assert.equal(JSON.stringify(d().journal),journal);
 a({k:'branch',data:{Nombre:a.state().me.places[0].Nombre,Sede:'Sucursal ficticia BI53'}});assert.equal(rep(a,'commerce53',{scope:'company'}).sections[1].rows.length,2);
 const role=(Rol,deny=[])=>{a(null);const Usuario='bi53-'+randomBytes(6).toString('hex'),Clave=password();a({k:'user',data:{Nombre:'Perfil ficticio',Usuario,Rol,Clave,sites:[1],deny}});return login(Usuario,Clave,password());};
 const manager=role('Gerente general',['purchase.export']);const restricted=rep(manager,'commerce53',{scope:'company'});assert.equal(restricted.sections[1].rows.length,1);assert.equal(restricted.canExport,false);rep(manager,'commerce53',{format:'xlsx'},false);
 const tech=role('Técnico de laboratorio');assert(!rep(tech,'laboratory').sections.some(s=>s.title==='Costos registrados por laboratorio'));rep(tech,'commerce53',{},false);
 const db=openDB(dir);try{verifyAll(db);}finally{db.close();}
});
