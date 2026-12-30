import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {derive} from '../lib/views.mjs';
import {today} from '../lib/catalog.mjs';
import {calendar51,localFiscal51} from '../lib/tax51.mjs';
import {reconcile36} from '../lib/sire36.mjs';
test('F4-11: agenda por fecha, versión, duplicados y referencias retiradas',()=>{
 const profiles=[{id:1,ruc:'20999999990',establishment:'0000',regime:'RMT'},{id:2,ruc:'20999999990',establishment:'0000',regime:'RMT'},{id:3,ruc:'20999999990',establishment:'0001',regime:'RMT'}],o=(id,profile,due,kind='Revisión   fiscal',state='Pendiente')=>({id,profile,period:'2026-12',kind,due,state});
 const rows=calendar51([o(1,1,'2026-12-28'),o(2,2,'2026-12-29','revision fiscal'),o(3,3,'2027-01-05'),o(4,3,'2027-01-06','Otra obligación'),o(5,3,'2026-12-25','Archivada','Revisada')],profiles,[{obligation:1,norm:1}],[{id:1,status:'Retirada'}],'2026-12-29');
 assert.deepEqual(rows.map(x=>x.status),['Vencida','Vence hoy','Próximos 7 días','Programada','Revisada']);
 assert.deepEqual(rows.map(x=>x.duplicate),[true,true,false,false,false]);assert.equal(rows[0].normState,'Retirada');assert.equal(rows[2].days,7);
});
test('F4-11: cola tributaria con cobertura, moneda, notas y diferencias',()=>{
 const profile={id:1,ruc:'20999999990'},r={id:'C1',Tipo:'RCE',Fecha:'2026-12-01',Factura:'F001-1',RucProveedor:'20999999990',Base:10000,IGV:1800,Total:11800};
 const d={sire:[r,{...r,id:'C2'},{...r,id:'NC',Factura:'FC01-2',Documento:'Nota de crédito',Base:-1000,IGV:-180,Total:-1180},{...r,id:'V',Tipo:'RVIE',Serie:'B001-1',Factura:undefined,Documento:'Boleta',Base:100,IGV:18,Total:117},{...r,id:'USD',Factura:'F001-5',Moneda36:'USD'},{...r,id:'old',Fecha:'2026-11-01'}],purchase:[],vendor:[],PerfilSire36:profile,PerfilesFiscales19:[profile],ConciliacionFiscal19:[{period:'2026-12',unexplained:50}],SnapshotsFiscales19:[{doc:'V',profile:1,identity_number:'99999999',currency:'PEN'}]};
 const r1=localFiscal51(d,'2026-12',{doc:true,purchase:true,journal:true,assets:true});
 assert.equal(r1.rows.length,5);assert.equal(r1.registers[1].notes,1);assert.equal(r1.registers[1].total,34220);assert.equal(r1.reconciliation.unexplained,50);
 assert(r1.rows.find(x=>x.id==='C1').issues.includes('Posible duplicado'));assert(r1.rows.find(x=>x.id==='V').issues.includes('Componentes del importe por revisar'));assert(r1.rows.find(x=>x.id==='USD').issues.some(x=>x.includes('Moneda extranjera')));
 assert.equal(localFiscal51(d,'2026-12',{doc:true,purchase:true,journal:false,assets:true}).reconciliation,null);
 assert.equal(localFiscal51(d,'2026-10',{doc:true,purchase:true,journal:true,assets:true}).hasActivity,false);
 const l={type:'01',doc:'F001-1',party:'20999999990',verified:true};assert.deepEqual(reconcile36([],[l,l]).map(r=>r.state),['Duplicado / ambiguo','Duplicado / ambiguo']);
});
test('F4-11: no duplicación de obligaciones tras nueva versión, permisos y diario intacto',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-f411-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>randomBytes(24).toString('hex')+'!Aa1',call=(cmd,token='')=>execute(cmd,token,dir),key=password();assert.equal(call({op:'setup',Clave:key}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:'login',Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const z=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(z.status,ok?200:400,z.body.error);if(z.body.me)s=z.body;return ok?s.db:z.body;};
  send.state=()=>s;return send;
 }
 const a=login('admin',key),d=()=>a.state().db,day=today(),month=day.slice(0,7),profile={RUC:'20999999990',RazonSocial:'Óptica ficticia F411',Direccion:'Domicilio de prueba',Establecimiento:'0000',Regimen:'RMT',Fuente:'Referencia ficticia',Revisado:day};
 const profileVersion=extra=>a({k:'doc',op:'profile19',data:{...profile,...extra}}),act=(op,data,id,ok=true)=>a({k:'sire',op,data,id},ok);
 profileVersion({});const obligation={Periodo:month,Obligacion:'Revisión mensual ficticia',Vence:day,Fuente:'Calendario ficticio'},baseline=JSON.stringify(d().journal);
 const o=act('obligation19',obligation).Obligaciones19[0];act('obligation19',{...obligation,Obligacion:'REVISION   MENSUAL FICTICIA'},undefined,false);
 profileVersion({RazonSocial:'Óptica ficticia versión nueva'});act('obligation19',obligation,undefined,false);
 act('obligation19',{...obligation,Obligacion:'Fecha incorrecta',Vence:'1900-01-01'},undefined,false);
 const n=act('normDraft39',{Regimen:'RMT',Periodo:month,Obligacion:obligation.Obligacion,UIT:5000,Vence:day,Fuente:'https://www.sunat.gob.pe/',Referencia:'Norma de simulación'}).Normas39[0];
 act('normApprove39',{Confirmar:true,Referencia:'Revisión de prueba'},n.id);act('normObligation39',{Periodo:month},n.id,false);
 act('reviewObligation19',{Evidencia:'Revisada de forma ficticia'},o.id);assert.equal(d().Obligaciones19[0].state,'Revisada');act('reviewObligation19',{Evidencia:'No repetir'},o.id,false);
 assert.equal(JSON.stringify(d().journal),baseline);
 const snapshot=derive(d(),month+'-01',day);assert(localFiscal51(snapshot,month,{doc:true,purchase:true,journal:true,assets:true}).rows.length>=0);
 const pass=password(),u='f411-'+randomBytes(6).toString('hex');a({k:'user',data:{Nombre:'Perfil ficticio',Usuario:u,Rol:'Asistente contable',Clave:pass,sites:[1]}});const assistant=login(u,pass,password());assert(assistant.state().db.Obligaciones19);assert(!assistant.state().db.Normas39);assistant({k:'sire',op:'obligation19',data:obligation},false);
 const db=openDB(dir);try{verifyAll(db);}finally{db.close();}
});
