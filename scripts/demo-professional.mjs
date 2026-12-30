// Generate ONLY a new fictional copy of the historical bundled template.
// Never point this script at an operating database. All business records use the engine.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {snapshot} from '../lib/db-maintenance.mjs';
import {today} from '../lib/catalog.mjs';
import {roles} from '../lib/policy.mjs';

export const demoUsers=Object.freeze([
 ['ventas','Ventas'],['optometria','Optometría'],['contabilidad','Contabilidad'],['conteo','Contador físico'],
 ['gerencia','Gerente general'],['supervisor','Administrador de sucursal'],['asistente','Asistente contable'],
 ['tesoreria','Tesorero'],['caja','Cajero'],['rrhh','Recursos humanos'],['compras','Encargado de compras'],
 ['almacen','Encargado de almacén'],['auxiliar','Auxiliar de almacén'],['recepcion','Recepcionista'],
 ['laboratorio','Técnico de laboratorio'],['auditoria','Auditor'],['vendedor','Vendedor']
]);
const first=['Lucía','Mateo','Valeria','Nicolás','Camila','Gabriel','Elena','Sebastián','Irene','Daniel','Marina','Alonso','Paula','Bruno','Sara','Diego','Adriana','Joaquín','Clara','Martín'];
const last=['Arce','Luna','Faro','Río','Olmo','Sol','Brisa','Valle','Nube','Monte','Arenas','Sierra','Roble','Lago','Campo','Prado','Vega','Mar','Rosa','Pino'];
const person=(i,s)=>first[(i+s*3)%first.length]+' '+last[(i*7+s)%last.length]+' '+last[(i*3+s+2+Math.floor(i/20))%last.length]+' (ficticio)';
const products=[
 ['Montura','Montura acetato Roma','Acetato','Negro',179,65],['Montura','Montura metálica Siena','Metal','Dorado',219,85],
 ['Lunas','Luna monofocal antirreflejo','Resina','Transparente',149,48],['Lunas','Luna progresiva premium','Resina','Transparente',389,140],
 ['Contacto','Lente contacto mensual','Hidrogel','Transparente',89,35],['Contacto','Lente contacto tórico','Hidrogel','Transparente',139,55],
 ['Sol','Gafa solar polarizada','Acetato','Habano',189,62],['Accesorio','Estuche rígido','Textil','Azul',29,9],
 ['Accesorio','Solución multipropósito','Solución','Transparente',39,14],['Montura','Montura infantil flexible','TR90','Violeta',129,48],
 ['Lunas','Luna fotocromática','Resina','Transparente',259,95],['Sol','Gafa deportiva UV','Policarbonato','Gris',169,55]
];
const shiftDay=(base,n)=>new Date(Date.parse(base+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const money=n=>Number(n.toFixed(2));
const [destination='demo-profesional-generada',mode='full']=process.argv.slice(2);
if(process.env.MENA_MODE==='real'||process.env.VERCEL==='1')throw Error('Generación exclusivamente local de prueba');
if(!['full','pilot'].includes(mode))throw Error('Modo full o pilot');
assert.deepEqual(new Set(demoUsers.map(x=>x[1])),new Set(roles.filter(r=>r!=='Administrador')));
const source=resolve('demo/mena.sqlite'),dir=resolve(destination),hash=()=>createHash('sha256').update(readFileSync(source)).digest('hex'),original=hash();
assert.equal(original,'dfdae02b714d42c7e6a3d6fb682cc816e8af769d5b779576f2dfdd028cf39aed','La fuente histórica no coincide con la plantilla ficticia autorizada');
if(existsSync(dir))throw Error('Destino existente; no se modifica');
mkdirSync(dir);copyFileSync(source,join(dir,'mena.sqlite'));
const temp='Mena-Temporal-2026!',adminKey='Mena-Demo-2026!';
const now=today(),day=n=>shiftDay(now,n),prior=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-1,0)).toISOString().slice(0,7);
let actions=0;
try{
 const a=execute({op:'login',Usuario:'admin',Clave:adminKey},'',dir);assert(a.cookie,a.body.error);let state=a.body;
 const d=()=>state.db;
 function send(c){const r=execute({site:state.me.site,sid:state.me.sid,version:d().version,...c},a.cookie,dir);assert.equal(r.status,200,'Sede '+state.me.site+' '+JSON.stringify(c)+': '+r.body.error);if(r.body.me)state=r.body;actions++;return d();}
 const act=(k,op,data={},id)=>send({k,op,data,id});
 const sites=state.me.places.map(x=>x.id).sort((a,b)=>a-b);assert.equal(sites.length,4);
 for(const site of mode==='pilot'?sites.slice(0,1):sites){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  const tag='PRO-'+site,w=d().principal,dep=d().warehouse.find(x=>x.id!==w).id;
  for(const [i,[alias,Rol]] of demoUsers.entries())act('user',undefined,{Nombre:person(i,site),Usuario:alias+'.s'+site,Rol,Clave:temp,sites:[site],deny:[]});
  act('user',undefined,{Nombre:person(19,site),Usuario:'conteo2.s'+site,Rol:'Contador físico',Clave:temp,sites:[site],deny:[]});
  const customers=[],staff=[],items=[],vendors=[];
  for(let i=0;i<(mode==='pilot'?8:40);i++){
   const p=act('pac',undefined,{Nombre:person(i+25,site),Tipo:i%6===0?'Cliente':'Paciente',Nacimiento:String(1956+i%47)+'-'+String(1+i%12).padStart(2,'0')+'-15',Correo:'persona.'+tag.toLowerCase()+'.'+i+'@example.invalid',Consentimiento:'Pendiente'}).pac[0];customers.push(p);
   if(i%4===0)act('pac','consent',{Finalidad:'Atención clínica',Estado:'Autorizado',Versión:'DEMO-v1',Evidencia:'Consentimiento ficticio para pruebas'},p.id);
  }
  for(let i=0;i<Math.min(4,customers.length-1);i++)act('family',undefined,{Paciente:customers[i].id,Contacto:customers[i+1].id,Vínculo:'Hermano/a'});
  for(let i=0;i<4;i++)vendors.push(act('vendor',undefined,{Nombre:['Distribuidora Prisma Norte','Suministros Visuales Faro','Monturas Horizonte','Insumos Ópticos Lumen'][i]+' '+tag+' (ficticio)',Correo:'proveedor.'+tag.toLowerCase()+'.'+i+'@example.invalid'}).vendor[0]);
  const area=act('staff','area21',{Nombre:'Operaciones y bienestar '+tag}).Areas21[0];
  const payrollPeriod=prior;
  if(!d().Politicas21?.some(x=>x.period===payrollPeriod))act('commission','policy21',{Periodo:payrollPeriod,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'});
  for(let i=0;i<(mode==='pilot'?3:8);i++){
   const Cargo=['Vendedor','Optometrista','Técnico de laboratorio','Cajero','Recepcionista','Auxiliar de almacén','Administración','Compras'][i];
   const e=act('staff',undefined,{Nombre:person(i+80,site),Cargo,Tasa:i===0?3:0,Meta:i===0?16000:4000}).staff[0];staff.push(e);
   if(i!==7){
    act('staff','contract21',{Empleado:e.id,Area:area.id,Cargo,Inicio:payrollPeriod+'-01',Fin:i===2?day(-1):i===3?day(5):day(150),Sueldo:1400+i*160,Minutos:480,Pension:'ONP',Modalidad:'Plazo fijo',HorasSemanales:40,Documento:tag+'-CT-'+i});
    for(let j=1;j<5;j++)act('attendance','shift21',{Empleado:e.id,Fecha:payrollPeriod+'-0'+j,Estado:j===2&&i%2?'Ausencia':j===4?'Descanso':'Trabajado',...(j===4?{}:{Inicio:'09:00',Fin:'17:00'}),...(j===4||j===2&&i%2?{}:{Entrada:j===3?'09:12':'09:00',Salida:'17:00',Descanso:0,Extra:0})});
    act('commission','variable21',{Empleado:e.id,Periodo:payrollPeriod,Tipo:'Bono',Importe:90+i*15,Motivo:'Bono ficticio de productividad'});
    act('commission','goal21',{Empleado:e.id,Periodo:now.slice(0,7),Importe:12000+i*1500});
   }
  }
  for(const [i,[category,name,material,color,price,cost]] of products.entries()){
   const p=act('prod',undefined,{Nombre:name+' · '+tag,SKU:'PRO-'+String(i+1).padStart(3,'0'),Categoría:category,Marca:['Prisma ficticia','Clara ficticia','Faro ficticia'][i%3],Modelo:'PRO-'+(i+1),Color:color,Material:material,Precio:price,Costo:cost,Stock:0,Mínimo:i===8?10:4,Máximo:i===7?15:75,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}).prod[0];items.push(p);
   const quantity=i===8?12:i===7?65:35;
   act('purchase',undefined,{Proveedor:vendors[i%4].id,Factura:tag+'-COMP-'+i,Producto:p.id,Cantidad:quantity,Total:money(quantity*cost*1.18),Fecha:day(-115+i%3),Vence:day(i%3===0?-35:i%3===1?-5:35),Almacén:w,LotePartida:tag+'-L-'+i,VencePartida:day(i===4?8:i===5?24:240)});
   if(i%3===0){const c=d().purchase[0];act('purchase','pay',{Transferencia:money(c.Saldo/100*(i===0?1:.35))},c.id);}
   if(i===0||i===6)act('warranty','policy18',{Producto:p.id,Dias:90,Condiciones:'Cobertura ficticia por defecto de fabricación'});
   if(i===1)act('transfer',undefined,{Fecha:now,Origen:w,Destino:dep,Producto:p.id,Cantidad:5});
  }
  console.log('Sede',site,'personas, perfiles, RRHH y catálogo',actions);
  const specialist=d().Especialistas.find(x=>d().Disponibilidad.some(w=>w.Sede===site&&w.ProfesionalId===x.id));assert(specialist,"Especialista ficticio sin disponibilidad en la sede");
  for(let i=0;i<Math.min(customers.length,16);i+=2){
   const p=customers[i],Fecha=day(i<8?i/2+1:-(i-6)/2),Hora='1'+(i%8/2+1)+':30';
   const appointment=act('agenda',undefined,{Paciente:p.id,Fecha,Hora,Servicio:'Evaluación visual',ProfesionalId:specialist.id,Profesional:specialist.Nombre,Duración:30}).agenda[0];
   if(i===2)act('agenda','state',{Estado:'Confirmada'},appointment.id);
   if(i===4)act('agenda','state',{Estado:'Cancelada',Motivo45:'Solicitud del paciente'},appointment.id);
   if(i>=8&&i%4===0){for(const Estado of ['Confirmada','En sala','Atendida'])act('agenda','state',{Estado},appointment.id);
    const r=act('rx',undefined,{Paciente:p.id,Fecha,Profesional:specialist.Nombre,ProfesionalId:specialist.id,Procedencia:'Interna',Uso:'Lejos','OD Esfera':-1.5,'OI Esfera':-1,'OD Eje':90,'OI Eje':85,DP:'62 mm',Observaciones:'Medición ficticia'}).rx[0];
    act('clinical',undefined,{Paciente:p.id,Cita:appointment.id,Receta:r.id,Fecha,Profesional:specialist.Nombre,Motivo:'Evaluación ficticia',Hallazgos:'Valores de simulación',Plan:'Seguimiento de ensayo',Control:day(i===8?-1:30)});
   }
  }
  const number=mode==='pilot'?12:72;
  for(let i=0;i<number;i++){
   const p=items[i%items.length],client=customers[i%customers.length],Fecha=day(-100+Math.floor(i*100/Math.max(1,number-1))),q=i%6===0&&p.Categoría!=='Contacto'?2:1;
   const price=p.Precio*q/100;
   const data={Fecha,MotivoRetroactivo:'Venta histórica ficticia para comparación',Paciente:client.id,Vendedor:staff[i%staff.length].id,Documento:'Ticket',Detalle:[{product:p.id,q}],Almacén:w};
   if(i%5===0)data.Transferencia=price;else if(i%5===1)data.Yape=money(price*.4);else if(i%5===2){data.Cuotas=2;data.PrimerVencimiento=shiftDay(Fecha,15);}else if(i%5===3){data.Transferencia=money(price*.5);data.Yape=money(price-data.Transferencia);}
   const sale=act('pos',undefined,data).sale[0];
   if(i%15===0)act('sale','return17',{Linea:0,Cantidad:1,Motivo:'Devolución ficticia por cambio de montura'},sale.id);
   if(i%10===4)act('sale','pay',{Transferencia:money(sale.Saldo/100*.33)},sale.id);
  }
  for(let i=0;i<8;i++){
   const item=items[i],client=customers[i%customers.length],q=act('quote',undefined,{Fecha:now,Paciente:client.id,Vendedor:staff[0].id,Vigencia:day(i===0?0:5+i),Detalle:[{product:item.id,q:1}]}).quote[0];
   send({op:'quoteFollowup46',data:{quote:q.id,kind:i%2?'Contactado':'En negociación',reason:'Seguimiento comercial ficticio',revision:null,next:day(2+i)}});
   if(i===1)act('quote','state',{Estado:'Rechazada',Motivo46:'Precio'},q.id);
   if(i===2)send({k:'pos',source:q.id,data:{Fecha:now,Paciente:client.id,Vendedor:staff[0].id,Documento:'Ticket',Detalle:[{product:item.id,q:1}],Almacén:w}});
  }
  for(const [i,e] of staff.entries())if(i!==7){
   const draft=act('commission','draft21',{Empleado:e.id,Periodo:payrollPeriod}).Planillas21.find(x=>x.employee===e.id&&x.period===payrollPeriod);
   if(i%3!==0){act('commission','approve21',{},draft.id);if(i%3===1)act('commission','payrollPay21',{Importe:100,Referencia:tag+'-NOM-'+i},draft.id);}
  }
  // Purchase cycle: five distinct stages, including partial and complete receipt.
  for(let i=0;i<5;i++){
   const item=items[i],line={Producto:item.id,Cantidad:6,Precio:products[i][5],Almacén:w};
   const req=act('purchase','request15',{Motivo:'Reposición ficticia de temporada '+i,Lineas:[line]}).SolicitudesCompra[0];if(i===0)continue;
   act('purchase','approveRequest15',{Motivo:'Demanda revisada de sucursal'},req.id);if(i===1)continue;
   act('purchase','offer15',{Proveedor:vendors[i%4].id,Vence:day(15),Plazo:30,Referencia:tag+'-OF-'+i,Lineas:[line]},req.id);
   const offer=d().SolicitudesCompra.find(x=>x.id===req.id).offers[0];
   const oc=act('purchase','order15',{Motivo:'Oferta ficticia seleccionada'},offer.id).OrdenesCompra[0];
   send({op:'saveDelivery47',data:{order:oc.id,revision:null,promise:day(4+i),reason:'Compromiso ficticio del proveedor'}});
   if(i===2)continue;
   const rec=act('purchase','receive15',{Orden:oc.id,TipoDocumento:'Referencia interna',Factura:tag+'-REC-'+i,Fecha:now,Lineas:[{...line,Cantidad:i===3?3:6}]}).purchase[0];
   if(i===4)act('purchase','return15',{Producto:item.id,Cantidad:1,Referencia:tag+'-NCP-'+i,Motivo:'Lote ficticio con defecto'},rec.id);
  }
  // Several fiscal simulations using the existing artificial enterprise and series.
  const company=d().pac.find(x=>x.Tipo==='Empresa'),series=d().SeriesFiscales19.find(x=>x.kind==='Factura');
  for(const [i,resultado] of ['Aceptar','Rechazar','Rechazar'].entries()){
   const s=act('pos',undefined,{Fecha:now,Paciente:company.id,Vendedor:staff[0].id,Documento:'Factura',Detalle:[{product:items[1+i].id,q:1}],Almacén:w}).sale[0];
   const doc=d().doc.find(x=>x.Venta===s.id);act('doc','prepare19',{Serie:series.id},doc.id);act('doc','simulate19',{Resultado:resultado},doc.id);
   if(i===2){act('doc','contingency19',{Motivo:'Contingencia ficticia de prueba'},doc.id);act('doc','simulate19',{Resultado:'Aceptar'},doc.id);}
  }
  // Reserve, work order, claim and rework with supported transitions.
  for(let i=0;i<4;i++)act('reserve',undefined,{Paciente:customers[i].id,Producto:items[6+i].id,Cantidad:1,Vence:day(i+2),Almacén:w});
  act('quote',undefined,{Fecha:day(-12),Paciente:customers[1].id,Vendedor:staff[0].id,Vigencia:day(-4),Detalle:[{product:items[0].id,q:1}]});
  const lab=d().Directorio18[0];
  for(let i=0;i<3;i++){
   const s=act('pos',undefined,{Fecha:now,Paciente:customers[i].id,Vendedor:staff[0].id,Documento:'Ticket',Detalle:[{product:items[i].id,q:1}],Almacén:w,Entrega:day(2+i)}).sale[0];
   const order=d().order.find(x=>x.Venta===s.id);
   const job=act('lab','job18',{Orden:order.id,Linea:0,Laboratorio:lab.id,Especificaciones:'Montaje con control de centrado ficticio',Responsable:'Técnico de sucursal',Entrega:day(1+i),Estimado:25}).Trabajos18.find(x=>x.work_order===order.id);
   if(i>0)act('lab','state18',{Estado:'En fabricación',Motivo:'Proceso ficticio'},job.id);
   if(i===2){act('lab','quality18',{Checks:{Especificación:true,Medidas:true,Acabado:true,Limpieza:true},Evidencia:'Control ficticio conforme'},job.id);for(const Estado of ['En laboratorio','En montaje','Control de calidad','Lista'])act('order','state',{Estado},order.id);act('order','pickupNotice48',{Canal:'Llamada',Resultado:'Contactado',Nota:'Aviso ficticio'},order.id);}
  }
  const warr=act('pos',undefined,{Fecha:now,Paciente:customers[0].id,Vendedor:staff[0].id,Documento:'Ticket',Detalle:[{product:items[0].id,q:1}],Almacén:w,Transferencia:products[0][4]}).sale[0];
  const claim=act('warranty','claim18',{Venta:warr.id,Linea:0,Cantidad:1,Motivo:'Bisagra defectuosa ficticia',Responsable:'Técnico de sucursal'}).Garantias18.find(x=>x.sale===warr.id);act('warranty','state18',{Estado:'En revisión',Motivo:'Inspección ficticia del defecto'},claim.id);act('warranty','decision18',{Decision:'Cubierta',Motivo:'Defecto validado en simulación'},claim.id);act('warranty','rework18',{Motivo:'Reproceso técnico de ensayo'},claim.id);
  for(let i=0;i<5;i++)act('expense',undefined,{Fecha:day(-i),Concepto:['Alquiler de local','Servicio de internet','Publicidad campaña visual','Movilidad logística','Limpieza de local'][i]+' '+tag,Categoría:['Servicios','Servicios','Publicidad','Movilidad','Servicios'][i],Importe:150+i*35,Medio:'Transferencia'});
  for(const [i,metric] of ['revenue','gross','expenses'].entries())send({op:'saveGoal44',data:{site,month:now.slice(0,7),metric,target:(18000+i*1000+site*2500)*100,reason:'Presupuesto gerencial ficticio',revision:null}});
  act('sire','obligation19',{Periodo:now.slice(0,7),Obligacion:'Revisión de comprobantes '+tag+' (ficticia)',Vence:day(12),Fuente:'Agenda de ensayo no oficial'});
  act('sire','obligation19',{Periodo:prior,Obligacion:'Revisión IGV '+tag+' (ficticia)',Vence:day(-2),Fuente:'Agenda de ensayo no oficial'});
  act('asset',undefined,{Nombre:'Lensómetro digital ficticio '+tag,Fecha:prior+'-01',Costo:4200+site*300,Residual:200,Meses:48,Inicio:prior,Ubicación:'Área de optometría',Serie:tag+'-AF'});
  const asset=act('asset','asset20',{Nombre:'Autorrefractómetro ficticio '+tag,Fecha:prior+'-01',Costo:5200+site*400,Residual:200,Meses:48,Inicio:prior,Ubicacion:'Optometría',Serie:tag+'-AF-02'}).asset[0];
  act('asset','depreciate20',{Periodo:prior},asset.id);
  const center=act('budget','center20',{Codigo:'OPT'+site,Nombre:'Optometría y laboratorio '+tag}).Centros20[0];
  act('budget','budget20',{Centro:center.id,Periodo:now.slice(0,7),Importe:8500+site*1000,Motivo:'Presupuesto mensual de simulación'});
  act('stock','openBlind27',{Producto:items[7].id,Almacén:w,Primero:'conteo.s'+site,Segundo:'conteo2.s'+site,Motivo:'Inventario cíclico ficticio pendiente'});
  const closeShift=turn=>{let remaining=turn.Esperado;const counts=[20000,10000,5000,2000,1000,500,200,100,50,20,10].map(n=>{const q=Math.floor(remaining/n);remaining-=q*n;return q;});assert.equal(remaining,0,'Saldo ficticio sin denominación exacta');act('cash','count16',{Conteo:counts,Motivo:'Arqueo ficticio conforme'},turn.id);};
  const open=d().cash.find(x=>x.Estado==='Abierto');if(open)closeShift(open);
  const balance=d().journal.reduce((n,j)=>n+(j.Debe==='101'?j.Total:0)-(j.Haber==='101'?j.Total:0),0);
  act('cash','open16',{Fondo:balance/100});
  const cashSale=act('pos',undefined,{Fecha:now,Paciente:customers[0].id,Vendedor:staff[0].id,Documento:'Ticket',Detalle:[{product:items[7].id,q:1}],Almacén:w,Efectivo:products[7][4]}).sale[0];
  assert.equal(cashSale.Saldo,0);
  if(site%2===0){const shift=d().cash.find(x=>x.Estado==='Abierto');closeShift(shift);}
  const bank=d().Bancos16.find(x=>x.currency==='PEN');
  act('treasury','statement16',{Cuenta:bank.id,Fecha:now,Referencia:tag+'-SIN-CONC',Tipo:'Abono',Importe:175+site*10});
  console.log('Sede',site,'ventas, compras y excepciones',actions);
 }
 if(mode==='full'){
  for(const [Usuario,Rol] of [['gerencia.general','Gerente general'],['auditoria.general','Auditor'],['almacen.general','Encargado de almacén']])act('user',undefined,{Nombre:person(17,1),Usuario,Rol,Clave:temp,sites,deny:[]});
  // Shared SKU across branches; the destination warehouse supervisor independently authorizes.
  const principal={};
  for(const site of sites){if(state.me.site!==site)send({op:'switch',data:{site}});principal[site]=d().principal;}
  for(const [i,site] of sites.entries()){
   const target=sites[(i+1)%sites.length];if(state.me.site!==site)send({op:'switch',data:{site}});
   const p=d().prod.find(x=>x.SKU==='PRO-002');
   const req=act('transfer','requestTransit27',{Producto:p.id,Origen:principal[site],SedeDestino:target,Destino:principal[target],Cantidad:4,Motivo:'Redistribución ficticia para campaña'}).Transitos27.find(x=>x.origin===site&&x.destination===target&&x.status==='Solicitado');
   if(i===0)continue;
   const Usuario='almacen.general',auth=execute({op:'login',Usuario,Clave:temp,nueva:'Generacion-'+randomBytes(16).toString('hex')},'',dir);assert(auth.cookie,auth.body.error);let other=auth.body;
   function dest(c){const res=execute({site:other.me.site,sid:other.me.sid,version:other.db.version,...c},auth.cookie,dir);assert.equal(res.status,200,res.body.error);other=res.body;actions++;}
   if(other.me.site!==target)dest({op:'switch',data:{site:target}});
   dest({k:'transfer',op:'authorizeTransit27',id:req.id,data:{Decisión:'Autorizar',Motivo:'Destino confirma demanda de prueba'}});
   // Reload admin snapshot after independent approval.
   const refresh=()=>{const res=execute(null,a.cookie,dir);assert.equal(res.status,200,res.body.error);state=res.body;};refresh();
   act('transfer','dispatchTransit27',{Documento:'GUIA-'+site+'-'+target,Motivo:'Despacho ficticio'},req.id);
   if(i>1){const r=execute(null,auth.cookie,dir);assert.equal(r.status,200,r.body.error);other=r.body;dest({k:'transfer',op:'receiveTransit27',id:req.id,data:{Cantidad:i===2?2:4,Motivo:'Recepción física de prueba'}});}
   refresh();const account=d().user.find(x=>x.Usuario===Usuario);act('user','reset',{nueva:temp},account.id);
  }
 }
 const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.exec('DELETE FROM sessions');}finally{db.close();}
 assert.equal(hash(),original);const out=join(dir,'template.sqlite');snapshot(join(dir,'mena.sqlite'),out);
 const bytes=readFileSync(out);writeFileSync(join(dir,'mena-profesional.sqlite.gz'),gzipSync(bytes,{level:9}));
 console.log(JSON.stringify({actions,sha256:createHash('sha256').update(bytes).digest('hex'),size:bytes.length,originalIntact:true}));
}catch(e){console.error(e.message);process.exitCode=1;/* Keep failed scratch copy for diagnosis, never publish it. */}
