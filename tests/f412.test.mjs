import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {contracts52,attendance52,payroll52,commission52} from '../lib/labor52.mjs';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';

const staff=['A','B','C','D','E'].map(id=>({id,Nombre:'Ficticio '+id}));
const c=(employee,start,end)=>({employee,start,end});
test('F4-12: vigencias, fecha inclusiva, periodos futuros e historial',()=>{
 const rows=contracts52(staff,[c('A','2026-01-01','2026-12-15'),c('A','2025-01-01','2025-12-31'),c('B','2026-01-01','2026-12-14'),c('C','2026-12-20','2027-01-01'),c('E','2026-01-01','2027-12-31')],'2026-12-15');
 assert.deepEqual(rows.map(x=>x.status),['Por vencer','Vencido','Sin contrato registrado','Inicio futuro','Vigente']);
 assert.equal(rows[0].remaining,0);assert.equal(rows[0].history,2);
});
test('F4-12: asistencia real registrada y vacaciones sin inferencias',()=>{
 const r=attendance52(staff,[{employee:'A',day:'2026-12-01',kind:'Trabajado',worked:480,scheduled:450,late:10,extra:30},{employee:'A',day:'2026-12-02',kind:'Ausencia',scheduled:480},{employee:'A',day:'2026-12-18',kind:'Ausencia'},{employee:'A',day:'2026-11-30',kind:'Ausencia'}],[c('A','2026-11-29','2026-12-03'),c('A','2026-12-30','2027-01-05')],'2026-12','2026-12-15');
 assert.equal(r[0].recorded,2);assert.equal(r[0].absence,1);assert.equal(r[0].lateDays,1);assert.equal(r[0].vacationApproved,5);assert.equal(r[0].worked,480);assert.equal(r[0].scheduled,930);assert.equal(r[1].absence,0);assert.equal(r[1].recorded,0);
});
test('F4-12: remuneraciones aprobadas, saldos, borradores, metas y periodos independientes',()=>{
 const month='2026-12',contract=c('A',month+'-01',month+'-31'),detail={gross:10000,health:900,cts:800,grat:1500},p=(employee,state,remaining)=>({id:employee,employee,period:month,state,detail,remaining});
 const r=payroll52(staff,[contract,c('B',month+'-03',month+'-10'),c('D',month+'-10',month+'-15')],[p('A','Aprobada',3000),p('B','Borrador',0),p('C','Pagada',0)],[{employee:'A',period:month,remaining:400},{employee:'A',period:'2026-11',remaining:50}],[{id:'B',status:'Requiere actualizar'}],month,'2027-01-01');
 assert.deepEqual([r.missing,r.draft,r.approved,r.paid,r.gross,r.cost,r.netPending,r.remitPending],[1,1,1,1,20000,26400,3000,400]);
 assert.equal(r.rows.find(x=>x.employee==='B').check,'Requiere actualizar');assert.equal(r.rows.find(x=>x.employee==='B').contractDays,8);
 assert.deepEqual(commission52([{period:month,amount:100,base:-20},{period:'2026-11',amount:100,base:50}],month).map(x=>[x.progress,x.gap]),[[-.2,120]]);
});
test('F4-12: control de borradores, permisos, devengo y pago con SQLite',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-f412-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>randomBytes(24).toString('hex')+'!Aa1',key=password(),call=(cmd,token='')=>execute(cmd,token,dir);assert.equal(call({op:'setup',Clave:key}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:'login',Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const z=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(z.status,ok?200:400,z.body.error);if(z.body.me)s=z.body;return ok?s.db:z.body;};
  send.state=()=>s;return send;
 }
 const a=login('admin',key),d=()=>a.state().db,day=today(),prior=new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7)-1,0)).toISOString().slice(0,7),e=d().staff[0].id;
 const act=(who,k,op,data={},id,ok=true)=>who({k,op,data,id},ok);
 const area=act(a,'staff','area21',{Nombre:'Área demo F412'}).Areas21[0];
 act(a,'staff','contract21',{Empleado:e,Area:area.id,Cargo:'Asesor ficticio',Inicio:prior+'-01',Fin:day,Sueldo:1800,Minutos:480,Pension:'ONP'});
 act(a,'commission','policy21',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'});
 const baseline=JSON.stringify(d().journal),p=act(a,'commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];
 assert.equal(d().ControlPlanilla52.find(x=>x.id===p.id).status,'Cálculo vigente');
 act(a,'commission','variable21',{Empleado:e,Periodo:prior,Tipo:'Bono',Importe:100,Motivo:'Bono ficticio'});
 assert.equal(d().ControlPlanilla52.find(x=>x.id===p.id).status,'Requiere actualizar');
 act(a,'commission','approve21',{},p.id,false);assert.equal(JSON.stringify(d().journal),baseline);
 const role=(Rol)=>{a(null);const Usuario='f412-'+randomBytes(6).toString('hex'),Clave=password();a({k:'user',data:{Nombre:'Perfil ficticio',Usuario,Rol,Clave,sites:[1]}});return login(Usuario,Clave,password());};
 const hr=role('Recursos humanos');assert(hr.state().db.ControlPlanilla52);act(hr,'commission','refresh21',{},p.id);act(hr,'commission','approve21',{},p.id,false);
 const treasurer=role('Tesorero');assert.equal(treasurer.state().db.ControlPlanilla52,undefined);act(treasurer,'commission','approve21',{},p.id,false);
 const sales=role('Cajero');assert.equal(sales.state().db.Planillas21,undefined);assert.equal(sales.state().db.ControlPlanilla52,undefined);assert.equal(sales.state().db.Contratos21,undefined);
 a(null);assert.equal(d().ControlPlanilla52.find(x=>x.id===p.id).status,'Cálculo vigente');act(a,'commission','approve21',{},p.id);
 const board=()=>payroll52(d().staff,d().Contratos21,d().Planillas21,d().ObligacionesLaborales40,d().ControlPlanilla52,prior,day);
 assert.equal(board().approved,1);assert.equal(board().gross,190000);assert(board().cost>board().gross);assert(board().remitPending>0);
 const pending=board().netPending;act(a,'commission','payrollPay21',{Importe:1,Referencia:'F412-PAGO-DEMO'},p.id);assert.equal(board().netPending,pending-100);
 const db=openDB(dir);try{verifyAll(db);}finally{db.close();}
});
