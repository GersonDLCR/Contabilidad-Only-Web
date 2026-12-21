import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {cpe43} from '../lib/cpe43.mjs';
import {permissions} from '../lib/policy.mjs';
import {scope} from '../lib/sites.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f214-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F214-Pruebas';
 execute({op:'setup',Clave},'',dir);
 function login(Usuario='admin',password=Clave,nueva){
  const init=execute({op:'login',Usuario,Clave:password,nueva},'',dir);assert(init.cookie,init.body.error);
  let state=init.body;
  function send(cmd,ok=true){
   const result=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie,dir);
   assert.equal(result.status,ok?200:400,result.body.error);
   if(result.body.me)state=result.body;
   return result.body.download||result.body.validation||result.body.summary||(ok?state.db:result.body);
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
const setupFiscal=(send,extra={})=>{
 const profile={RUC:'20999999990',RazonSocial:'Óptica ficticia & compañía',Direccion:'Domicilio de ensayo',Establecimiento:'0000',Regimen:'RMT',Fuente:'Registro de prueba no verificado',Revisado:today(),...extra};
 const act=(op,data={},id,ok=true,k='doc')=>send({k,op,id,data},ok);
 act('profile19',profile);
 const series=act('series19',{Tipo:'Factura',Serie:'FT01'}).SeriesFiscales19[0];
 const nc=act('series19',{Tipo:'NC factura',Serie:'FC01'}).SeriesFiscales19[0];
 return {act,profile,series,nc};
};
const customer=(send)=>send({k:'pac',data:{Nombre:'Empresa ficticia <ensayo>',Tipo:'Empresa',Identificación:'RUC',Documento:'20987654326',Consentimiento:'Pendiente'}}).pac[0];

const decode=file=>{const b=Buffer.from(file.content,'base64');assert.equal(file.sha256,createHash('sha256').update(b).digest('hex'));assert.equal(file.bytes,b.length);return b;};
const query=(send,id,action,extra={},ok=true)=>send({op:'cpe43',data:{id,action,...extra}},ok);
function zipEntries(b){
 const files={};let offset=0;
 while(b.readUInt32LE(offset)===0x04034b50){
  const n=b.readUInt16LE(offset+26),x=b.readUInt16LE(offset+28),size=b.readUInt32LE(offset+18),name=b.subarray(offset+30,offset+30+n).toString();
  const pos=offset+30+n+x;files[name]=inflateRawSync(b.subarray(pos,pos+size),{maxOutputLength:2500000});offset=pos+size;
 }return files;
}
test('F3-19 · factura, controles, PDF A4 y 80 mm, respuesta local, paquete y manifiesto íntegros',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:118}),w=d().principal;adjust(p,w,4);
 const {act,series}=setupFiscal(send),c=customer(send);
 const s=sell(p,w,2,{Paciente:c.id,Documento:'Factura'}).sale[0],doc=d().doc.find(x=>x.Venta===s.id);
 assert(query(send,doc.id,'validate').ready);query(send,doc.id,'xml',{},false);
 act('prepare19',{Serie:series.id},doc.id);
 const before=JSON.stringify({sale:d().sale,journal:d().journal,prod:d().prod});
 const val=query(send,doc.id,'validate');assert(val.ready&&val.integrity);const xml=decode(query(send,doc.id,'xml'));assert.match(xml.toString(),/BORRADOR DIDÁCTICO SIN FIRMA/);
 const a4=decode(query(send,doc.id,'pdf')).toString('latin1');assert.match(a4,/MediaBox \[0 0 595 842\]/);assert.match(a4,/SIN VALOR TRIBUTARIO/);assert.match(a4,/Factura|FACTURA/);
 assert.match(decode(query(send,doc.id,'ticket')).toString('latin1'),/MediaBox \[0 0 227 \d{3}\]/);
 act('simulate19',{Resultado:'Rechazar'},doc.id);act('contingency19',{Motivo:'Contingencia local ficticia'},doc.id);act('simulate19',{Resultado:'Aceptar'},doc.id);
 const v=query(send,doc.id,'validate');assert.equal(v.events.length,2);assert(v.integrity);
 const reply=decode(query(send,doc.id,'receipt',{event:v.events[0].id})).toString();assert.match(reply,/MenaSimulationReceipt/);assert.match(reply,/TEST-001/);assert.match(reply,/NO ES CDR SUNAT/);
 const files=zipEntries(decode(query(send,doc.id,'package'))),manifest=JSON.parse(files['MANIFIESTO-LOCAL.json']);assert.equal(manifest.environment,'LOCAL_TEST');assert.equal(manifest.files.length,4);
 for(const r of manifest.files){assert.equal(files[r.name].length,r.bytes);assert.equal(createHash('sha256').update(files[r.name]).digest('hex'),r.sha256);}
 assert.deepEqual(files['NO-ENVIAR-XML-DEMO.xml'],xml);
 const packet1=query(send,doc.id,'package'),packet2=query(send,doc.id,'package');assert.equal(packet1.sha256,packet2.sha256);
 const debit=act('debit19',{Importe:18,Motivo:'Borrador de ensayo'},doc.id).BorradoresDebito19[0];assert.match(decode(query(send,debit.id,'draftPdf')).toString('latin1'),/BORRADOR INTERNO/);
 const summ=query(send,null,'summary',{day:today()});assert(summ.summary.some(x=>x.doc===doc.id&&x.state==='Aceptación simulada'));assert.match(decode(query(send,null,'summaryCsv',{day:today()})).toString(),/SIN VALOR TRIBUTARIO/);
 act('void19',{Motivo:'Baja de ensayo local'},doc.id);const after=query(send,doc.id,'validate');assert.equal(after.events.length,3);assert.match(decode(query(send,doc.id,'receipt',{event:after.events.at(-1).id})).toString(),/TEST-BAJA/);
 send(null);assert.equal(JSON.stringify({sale:d().sale,journal:d().journal,prod:d().prod}),before);assert(send.state().me.events.some(e=>e.action==='Descarga fiscal LOCAL_TEST'));verify();
});
test('F3-19 · boleta, NC, rechazo de manipulación del XML y aislamiento',t=>{
 const {send,d,dir,prod,adjust,sell,login,verify}=fixture(t),p=prod({Precio:118}),w=d().principal;adjust(p,w,6);
 const {act,series,nc}=setupFiscal(send),c=customer(send),boleta=act('series19',{Tipo:'Boleta',Serie:'BT01'}).SeriesFiscales19[0];
 const b=sell(p,w,1,{Paciente:c.id,Documento:'Boleta'}).sale[0],bd=d().doc.find(x=>x.Venta===b.id);act('prepare19',{Serie:boleta.id},bd.id);assert(query(send,bd.id,'validate').integrity);
 const a=sell(p,w,2,{Paciente:c.id,Documento:'Factura'}).sale[0],ad=d().doc.find(x=>x.Venta===a.id);act('prepare19',{Serie:series.id},ad.id);act('simulate19',{Resultado:'Aceptar'},ad.id);
 send({k:'sale',op:'return17',id:a.id,data:{Linea:0,Cantidad:1,Motivo:'Devolución nota de ensayo'}});const note=d().doc.find(x=>x.Venta===a.id&&x.Documento==='Nota de crédito');act('prepare19',{Serie:nc.id},note.id);
 assert.match(decode(query(send,note.id,'xml')).toString(),/CreditNote/);assert(query(send,note.id,'validate').integrity);
 send({k:'user',data:{Nombre:'Sin exportar',Usuario:'contaf319',Rol:'Contabilidad',Clave:'Temporal.319.Mena',sites:[1],deny:['doc.export']}});
 const v=login('contaf319','Temporal.319.Mena','Renovada.319.Mena');assert.equal(v.state().db.SobresFiscales19[0].xml,undefined);assert(query(v,ad.id,'validate').integrity);query(v,ad.id,'package',{},false);
 send({k:'user',data:{Nombre:'Ventas F319',Usuario:'ventasf319',Rol:'Ventas',Clave:'Temporal.319.Mena',sites:[1],deny:[]}});
 const sales=login('ventasf319','Temporal.319.Mena','Renovada.319.Mena');query(sales,ad.id,'validate',{},false);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sede fiscal F319'}});send({op:'switch',data:{site:2}});query(send,ad.id,'xml',{},false);
 verify();
 const db=openDB(dir);try{
  const l=scope(db,1),e=l.prepare('SELECT xml,digest FROM fiscal_envelope19 WHERE doc=?').get(ad.id),bad=e.xml.replace('SIMULACIÓN SIN VALOR TRIBUTARIO','Texto distinto');
  l.prepare('UPDATE fiscal_envelope19 SET xml=?,digest=? WHERE doc=?').run(bad,createHash('sha256').update(bad).digest('hex'),ad.id);
  assert.equal(cpe43(l,permissions('Administrador'),{id:ad.id,action:'validate'}).validation.integrity,false);
  assert.throws(()=>cpe43(l,permissions('Administrador'),{id:ad.id,action:'package'}),/íntegro/);
  l.prepare('UPDATE fiscal_envelope19 SET xml=?,digest=? WHERE doc=?').run(e.xml,e.digest,ad.id);
 }finally{db.close();}
 verify();
});
