import assert from 'node:assert/strict';
import {existsSync,mkdirSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {snapshot} from '../lib/db-maintenance.mjs';
import {today} from '../lib/catalog.mjs';
import {enrichDemo} from './demo-extra.mjs';
const [destination='demo-generada',mode='full']=process.argv.slice(2);
const dir=resolve(destination);
if(existsSync(dir))throw Error('Destino existente; no se modifica');
if(!['full','small'].includes(mode))throw Error('Modo: full o small');
const small=mode==='small', count=small?1:4, n=small?5:48, products=small?5:28, sales=small?6:72;
const Clave=process.env.MENA_GENERATOR_ADMIN_KEY, temp=process.env.MENA_GENERATOR_TEMP_KEY;
assert(Clave?.length>=16&&temp?.length>=16&&Clave!==temp,'Define dos claves privadas distintas de al menos 16 caracteres en MENA_GENERATOR_ADMIN_KEY y MENA_GENERATOR_TEMP_KEY');
const day=n=>new Date(Date.parse(today()+'T12:00Z')+n*86400000).toISOString().slice(0,10);
const last=new Date(Date.UTC(+today().slice(0,4),+today().slice(5,7)-2,0)).toISOString().slice(0,10),prior=last.slice(0,7);
mkdirSync(dir);
try {
 const init=execute({op:'setup',Clave},'',dir);assert.equal(init.status,200,init.body.error);
 const auth=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(auth.cookie,auth.body.error);
 let state=auth.body,actions=0;
 const d=()=>state.db;
 const send=(k,data={},op,id)=>{
  const cmd=['switch','saveDelivery47'].includes(k)?{op:k,data}: {k,data,...(op?{op}:{}),...(id!==undefined?{id}:{})};
  const r=execute({site:state.me.site,sid:state.me.sid,version:d().version,...cmd},auth.cookie,dir);
  assert.equal(r.status,200,`Sede ${state.me.site} · ${k}/${op||'save'}: ${r.body.error}`);
  state=r.body;actions++;return d();
 };
 for(const label of ['Trujillo Norte','Trujillo Este','Trujillo Sur'].slice(0,count-1))send('branch',{Nombre:state.me.places[0].Nombre,Sede:label,Dirección:'Dirección ficticia de ensayo'});
 const sites=state.me.places.map(x=>x.id).sort((a,b)=>a-b);
 for(const site of sites){
  if(state.me.site!==site)send('switch',{site});
  const tag='S'+String(site).padStart(2,'0');
  const people=[],items=[],vendors=[],staff=[];
  for(let i=0;i<5;i++)vendors.push(send('vendor',{Nombre:`Proveedor Demo ${tag}-${i+1}`,Correo:`proveedor.${tag}.${i+1}@example.invalid`}).vendor[0]);
  for(let i=0;i<5;i++)staff.push(send('staff',{Nombre:`Empleado Demo ${tag}-${i+1}`,Cargo:['Ventas','Optometría','Técnico','Administración','Caja'][i],Tasa:2+i,Meta:12000}).staff[0]);
  for(let i=0;i<5;i++)send('user',{Nombre:`Usuario Demo ${tag}-${i+1}`,Usuario:`demo${site}-${i+1}`,Rol:i<3?'Ventas':i===3?'Contabilidad':'Optometría',Clave:temp,sites:[site],deny:[]});
  if(d().warehouse.length<2)send('warehouse',{Nombre:'Depósito Demo',Dirección:'Zona ficticia'});
  const w=d().principal,dep=d().warehouse.find(x=>x.id!==w).id;
  const professional=send('agenda',{Nombre:`Optometrista Demo ${tag}`,Credencial:`DEMO-${tag}`,Activo:'Sí'},'professional').Especialistas.find(x=>x.Nombre===`Optometrista Demo ${tag}`);
  for(let weekday=1;weekday<=7;weekday++)send('agenda',{ProfesionalId:professional.id,Sede:site,Día:weekday,Inicio:'08:00',Fin:'18:00'},'availability');
  for(let i=0;i<n;i++){
   const p=send('pac',{Nombre:`Paciente Demo ${tag}-${String(i+1).padStart(3,'0')}`,Tipo:i%7===0?'Cliente':'Paciente',Nacimiento:`${1970+i%32}-${String(1+i%12).padStart(2,'0')}-15`,Correo:`paciente.${tag}.${i+1}@example.invalid`,Consentimiento:'Pendiente'}).pac[0];people.push(p);
   if(i%2===0){
    send('pac',{Finalidad:'Atención clínica',Estado:'Autorizado',Versión:'DEMO-v1',Evidencia:'Consentimiento ficticio para pruebas'},'consent',p.id);
    const Fecha=day(-Math.floor(i/10)),Hora=String(8+Math.floor(i%10/2)).padStart(2,'0')+':00';
    const a=send('agenda',{Paciente:p.id,Fecha,Hora,Servicio:i%4?'Control':'Evaluación',ProfesionalId:professional.id,Profesional:professional.Nombre,Duración:30}).agenda[0];
    const rx=send('rx',{Paciente:p.id,Fecha,Profesional:professional.Nombre,ProfesionalId:professional.id,Procedencia:'Interna',Uso:'Lejos','OD Esfera':-1-i%4*0.25,'OI Esfera':-0.75-i%4*0.25,'OD Eje':90,'OI Eje':85,DP:'62 mm',Observaciones:'Medición ficticia'}).rx[0];
    if(i%4===0){
     for(const Estado of ['Confirmada','En sala','Atendida'])send('agenda',{Estado},'state',a.id);
     send('clinical',{Paciente:p.id,Cita:a.id,Receta:rx.id,Fecha,Profesional:professional.Nombre,Motivo:'Control demo',Hallazgos:'Datos clínicos ficticios',Plan:'Seguimiento simulado',Control:day(30)});
    }
   }
  }
  for(let i=0;i<Math.min(6,people.length-1);i++)send('family',{Paciente:people[i].id,Contacto:people[i+1].id,Vínculo:'Hermano/a'});
  for(let i=0;i<products;i++){
   const category=['Montura','Lunas','Contacto','Sol','Accesorio'][i%5];
   const p=send('prod',{Nombre:`${category} Demo ${tag}-${String(i+1).padStart(3,'0')}`,SKU:`DEMO-${tag}-${i+1}`,Categoría:category,Marca:['Prisma Demo','Aura Demo','Clara Demo'][i%3],Modelo:'M-'+(i+1),Color:['Negro','Miel','Azul'][i%3],Material:'Material ficticio',Precio:118+i*3,Costo:40+i*2,Stock:0,Mínimo:3,Máximo:100,Imagen:i<6?String(i+1):'Sin foto',Unidad:'Unidad',Activo:'Sí'}).prod[0];items.push(p);
   send('purchase',{Proveedor:vendors[i%5].id,Factura:`DEMO-${tag}-${i+1}`,Producto:p.id,Cantidad:35,Total:Number((35*(40+i*2)*1.18).toFixed(2)),Fecha:day(-85+i%15),Vence:day(15+i%10),Almacén:w,LotePartida:`LOT-${tag}-${i+1}`,VencePartida:day(180)});
   if(i%4===0){send('transfer',{Fecha:today(),Origen:w,Destino:dep,Producto:p.id,Cantidad:5});}
   if(i%5===0)send('warranty',{Producto:p.id,Dias:90,Condiciones:'Garantía ficticia de fabricación'},'policy18');
  }
  const area=send('staff',{Nombre:'Equipo atención '+tag},'area21').Areas21[0];
  send('commission',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'},'policy21');
  for(let i=0;i<staff.length;i++){
   const e=staff[i];send('staff',{Empleado:e.id,Area:area.id,Cargo:e.Cargo,Inicio:prior+'-01',Fin:day(90),Sueldo:1600+i*100,Minutos:480,Pension:'ONP',Modalidad:i%2?'Plazo fijo':'Indeterminado',HorasSemanales:40,Documento:'DEMO-CT-'+tag+'-'+i},'contract21');
   for(let shift=1;shift<=4;shift++)send('attendance',{Empleado:e.id,Fecha:prior+'-0'+shift,Estado:'Trabajado',Inicio:'09:00',Fin:'17:00',Entrada:'09:00',Salida:'17:00',Descanso:0,Extra:0},'shift21');
   send('commission',{Empleado:e.id,Periodo:prior,Tipo:'Bono',Importe:80+i*5,Motivo:'Bono demostrativo'},'variable21');
   const payroll=send('commission',{Empleado:e.id,Periodo:prior},'draft21').Planillas21.find(x=>x.employee===e.id&&x.period===prior);
   if(i%2===0){send('commission',{},'approve21',payroll.id);send('commission',{Cuenta:'40322',Importe:25,Referencia:'DEMO-REM-'+tag+'-'+i},'remit40',payroll.id);}
   send('commission',{Empleado:e.id,Periodo:today().slice(0,7),Importe:10000},'goal21');
  }
  send('doc',{RUC:'20999999990',RazonSocial:'Óptica Mena DEMO (no real)',Direccion:'Domicilio ficticio',Establecimiento:String(site-1).padStart(4,'0'),Regimen:'RMT',Fuente:'Perfil artificial no verificado',Revisado:today()},'profile19');
  send('doc',{Tipo:'Boleta',Serie:'BD'+String(site).padStart(2,'0')},'series19');
  send('doc',{Tipo:'Factura',Serie:'FD'+String(site).padStart(2,'0')},'series19');
  send('sire',{Periodo:today().slice(0,7),Obligacion:'Revisión registro de ventas simulado',Vence:day(15),Fuente:'Calendario ficticio no oficial'},'obligation19');
  const directory=send('lab',{Nombre:'Laboratorio Demo '+tag,Tipo:'Externo',Proveedor:vendors[0].id,Contacto:'Ensayo'},'directory18').Directorio18[0];
  const recent=[];
  for(let i=0;i<sales;i++){
   const p=items[i%items.length],client=people[i%people.length],Fecha=day(-Math.floor((sales-i-1)/2));
   const data={Fecha,MotivoRetroactivo:'Venta histórica ficticia para demostración',Paciente:client.id,Vendedor:staff[i%staff.length].id,Documento:i%3===0?'Ticket':'Boleta',Detalle:[{product:p.id,q:1}],Almacén:w,...(i%3===1?{Transferencia:60}:i%3===2?{Yape:40}:{}),...(i%6===0?{Entrega:day(5)}:{})};
   const s=send('pos',data).sale[0];recent.push(s);
   if(i%6===0){const o=d().order.find(x=>x.Venta===s.id);
    const j=send('lab',{Orden:o.id,Linea:0,Laboratorio:directory.id,Especificaciones:'Montaje ficticio',Responsable:'Técnico Demo',Entrega:day(3),Estimado:20},'job18').Trabajos18.find(x=>x.work_order===o.id);
    if(i%12===0||i%18===0)send('lab',{Estado:'En fabricación',Motivo:'Trabajo en curso'},'state18',j.id);
    if(i%18===0){
     send('lab',{Checks:{Especificación:true,Medidas:true,Acabado:true,Limpieza:true},Evidencia:'Inspección ficticia de montaje'},'quality18',j.id);
     for(const Estado of ['En laboratorio','En montaje','Control de calidad','Lista'])send('order',{Estado},'state',o.id);
     send('order',{Canal:'Llamada',Resultado:i%36===0?'Contactado':'Sin respuesta',Nota:'Aviso ficticio de retiro'},'pickupNotice48',o.id);
     if(i%36===0&&site%2===0){const saldo=d().sale.find(v=>v.id===s.id).Saldo;if(saldo)send('sale',{Transferencia:saldo/100},'pay',s.id);send('order',{Receptor:'Titular',Verificado:'Sí',Nota:'Retiro ficticio verificado'},'confirmPickup48',o.id);}
    }
   }
   if(i%7===0)send('quote',{Paciente:client.id,Fecha,Vigencia:day(14),Detalle:[{product:p.id,q:2}],Vendedor:staff[0].id});
  }
  for(let i=0;i<Math.min(8,items.length);i++)send('reserve',{Paciente:people[i%people.length].id,Producto:items[i].id,Cantidad:1,Vence:day(3+i),Almacén:w});
  for(let i=0;i<5;i++){
   send('expense',{Fecha:day(-i),Concepto:'Gasto demo '+tag+'-'+i,Categoría:['Movilidad','Servicios','Publicidad'][i%3],Importe:25+i*10,Medio:'Transferencia'});
   send('rates',{Fecha:day(-i),Cambio:(3.5+i*.01).toFixed(4),Fuente:'Tipo de cambio simulado'});
  }
  for(const category of ['Movilidad','Servicios','Publicidad']){const previous=d().budget.find(x=>x.Categoría===category&&x.Periodo===today().slice(0,7));send('budget',{Periodo:today().slice(0,7),Categoría:category,Presupuesto:600},undefined,previous?.id);}
  const lp={Producto:items[0].id,Cantidad:2,Precio:40,Almacén:w};
  const request=send('purchase',{Motivo:'Reposición de prueba',Lineas:[{...lp,Precio:0}]},'request15').SolicitudesCompra[0];
  send('purchase',{Motivo:'Demanda ficticia'},'approveRequest15',request.id);
  send('purchase',{Proveedor:vendors[0].id,Vence:day(7),Plazo:15,Referencia:'COT-'+tag,Lineas:[lp]},'offer15',request.id);
  const offer=d().SolicitudesCompra.find(x=>x.id===request.id).offers[0];
  const order=send('purchase',{Motivo:'Oferta demo'},'order15',offer.id).OrdenesCompra[0];
  send('saveDelivery47',{order:order.id,revision:null,promise:day(3),reason:'Compromiso ficticio del proveedor demo'});
  if(site%2===0)send('purchase',{Orden:order.id,TipoDocumento:'Referencia interna',Factura:'OC-DEMO-'+tag,Fecha:today(),Lineas:[{...lp,Cantidad:1}]},'receive15');
  const warrantySale=send('pos',{Fecha:today(),Paciente:people[0].id,Vendedor:staff[0].id,Documento:'Ticket',Detalle:[{product:items[0].id,q:1}],Almacén:w,Transferencia:118}).sale[0];
  send('warranty',{Venta:warrantySale.id,Linea:0,Cantidad:1,Motivo:'Defecto ficticio reportado',Responsable:'Técnico Demo'},'claim18');
  const company=send('pac',{Nombre:'Empresa ficticia fiscal '+tag,Tipo:'Empresa',Identificación:'RUC',Documento:'20987654326',Consentimiento:'Pendiente'}).pac[0];
  const invoice=send('pos',{Fecha:today(),Paciente:company.id,Vendedor:staff[1].id,Documento:'Factura',Detalle:[{product:items[1].id,q:1}],Almacén:w}).sale[0];
  const doc=d().doc.find(x=>x.Venta===invoice.id),series=d().SeriesFiscales19.find(x=>x.kind==='Factura');
  send('doc',{Serie:series.id},'prepare19',doc.id);send('doc',{Resultado:'Aceptar'},'simulate19',doc.id);
  const bank=send('treasury',{Nombre:'Banco PEN Demo '+tag,Cuenta:'DEMO-'+tag,Moneda:'PEN'},'account16').Bancos16[0];
  const journal=send('journal',{Fecha:today(),Concepto:'Aporte ficticio a banco',Debe:'10411',Haber:'501',Total:5000}).journal[0];
  send('treasury',{Cuenta:bank.id},'assign16',journal.id);
  const statement=send('treasury',{Cuenta:bank.id,Fecha:today(),Referencia:'EXT-'+tag,Tipo:'Abono',Importe:5000},'statement16').Extractos16[0];
  send('treasury',{Movimiento:journal.id},'match16',statement.id);
  const center=send('budget',{Codigo:'DEMO'+site,Nombre:'Centro Demo '+tag},'center20').Centros20[0];
  send('budget',{Centro:center.id,Periodo:today().slice(0,7),Importe:2000,Motivo:'Presupuesto ficticio'},'budget20');
  const asset=send('asset',{Nombre:'Equipo óptico Demo '+tag,Fecha:prior+'-01',Costo:2400,Residual:100,Meses:24,Inicio:prior,Ubicacion:'Taller',Serie:'DEMO-'+tag},'asset20').asset[0];
  send('asset',{Periodo:prior},'depreciate20',asset.id);
  send('journal',{Descripcion:'Provisión ficticia '+tag,Importe:200,Vence:day(20),Motivo:'Ensayo de provisión'},'provision20');
  console.log('Sede',site,'completada:',actions,'operaciones acumuladas');
 }
 actions+=enrichDemo(dir,Clave);
 const db=openDB(dir);
 try{verifyAll(db);db.exec('DELETE FROM sessions');const report=sites.map(id=>{const s=scope(db,id);const tables=['pac','prod','vendor','staff','agenda','rx','clinical6','sale','quote','purchase','reserve','move','journal','pay','expense','doc','lab','warranty','payroll21','shifts21','asset','budget','fiscal_snapshot19','obligation19','adjust','fund','period','cash','links5'];return {site:id,...Object.fromEntries(tables.map(k=>[k,s.prepare('SELECT count(*) n FROM "'+k+'"').get().n]))};});console.log(JSON.stringify({actions,report,users:db.prepare('SELECT count(*) n FROM user').get().n},null,2));}finally{db.close();}
 // snapshot export is optional; source itself is a valid clean database.
 if(process.env.MENA_DEMO_EXPORT)snapshot(join(dir,'mena.sqlite'),resolve(process.env.MENA_DEMO_EXPORT));
}catch(e){rmSync(dir,{recursive:true,force:true});throw e;}
