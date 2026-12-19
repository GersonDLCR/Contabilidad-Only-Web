import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {tiers,priceDecision,contractualTier} from './catalog-pricing.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a),put=(s,q,...a)=>s.prepare(q).run(...a);
const ddl=[
 "CREATE TABLE price25(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),kind TEXT NOT NULL CHECK(kind IN ('Lista','Promoción')),tier TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>0),start TEXT NOT NULL,finish TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,revoked TEXT,revoker TEXT,revoke_reason TEXT) STRICT",
 "CREATE TABLE contract25(id INTEGER PRIMARY KEY,person TEXT NOT NULL REFERENCES pac(id),tier TEXT NOT NULL,priority INTEGER NOT NULL CHECK(priority BETWEEN 1 AND 100),start TEXT NOT NULL,finish TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,revoked TEXT,revoker TEXT,revoke_reason TEXT) STRICT",
 "CREATE TABLE catalog_event25(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),detail TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE catalog_doc25(kind TEXT NOT NULL,doc TEXT NOT NULL,detail TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(kind,doc)) WITHOUT ROWID, STRICT",
 "CREATE TABLE product_alias25(source TEXT PRIMARY KEY REFERENCES prod(id),target TEXT NOT NULL REFERENCES prod(id),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,CHECK(source<>target)) WITHOUT ROWID, STRICT"
];
export const catalogTables25=['price25','contract25','catalog_event25','catalog_doc25','product_alias25'];
export function installCatalog25(sql,q){for(const statement of ddl)sql.exec(q(statement));}
const txt=(v,min=3,max=200)=>{const t=String(v??'').trim();check(t.length>=min&&t.length<=max,'Texto requerido o fuera de rango');return t;};
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const norm=x=>String(x||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/[^a-z0-9]+/g,' ');
const similar=(a,b)=>a.id!==b.id&&a.Categoría===b.Categoría&&((norm(a.Nombre)===norm(b.Nombre)&&!!norm(a.Nombre))||([a.SKU,a.Código].filter(Boolean).some(c=>[b.SKU,b.Código].some(e=>norm(c)===norm(e)&&!!norm(e)))));
export function catalogAction25(s,d,cmd,u,rights){
 const {k,op,id,data:a={}}=cmd;
 check(k==='prod'&&rights.prod.includes('manageCatalog')&&rights.prod.includes('edit'),'Sin permiso para administrar catálogo avanzado');
 const touch=ref=>{put(s,'UPDATE control SET version=version+1 WHERE id=1');return String(ref);};
 const interval=()=>{check(validDay(a.Desde)&&validDay(a.Hasta)&&a.Desde<=a.Hasta&&a.Hasta>=today(),'Vigencia inválida o terminada');return [a.Desde,a.Hasta];};
 if(op==='price25'){
  const p=d.prod.find(x=>x.id===a.Producto);check(p&&!get(s,'SELECT 1 FROM product_alias25 WHERE source=?',p.id),'Producto no disponible');
  const [start,finish]=interval(),kind=a.Tipo,tier=a.Lista,price=Math.round(Number(a.Precio)*100);
  check(['Lista','Promoción'].includes(kind)&&(tiers.includes(tier)||kind==='Promoción'&&tier==='Todas')&&Number.isSafeInteger(price)&&price>0&&price<=100000000,'Regla o precio inválido');
  check(!all(s,'SELECT * FROM price25 WHERE product=?',p.id).some(r=>!r.revoked&&r.kind===kind&&r.tier===tier&&r.start<=finish&&r.finish>=start),'Existe una regla del mismo tipo y lista que se superpone');
  return touch(put(s,'INSERT INTO price25(product,kind,tier,price,start,finish,reason,actor) VALUES(?,?,?,?,?,?,?,?)',p.id,kind,tier,price,start,finish,txt(a.Motivo),u.Usuario).lastInsertRowid);
 }
 if(op==='contract25'){
  check(rights.pac.includes('read')&&rights.pac.includes('edit'),'Sin permiso para asignar convenio');
  const p=d.pac.find(x=>x.id===a.Cliente);check(p&&get(s,'SELECT active FROM profiles5 WHERE person=?',p.id)?.active===1&&!get(s,'SELECT 1 FROM aliases11 WHERE source=?',p.id),'Cliente activo requerido');
  const [start,finish]=interval(),priority=Number(a.Prioridad);
  check(tiers.includes(a.Lista)&&Number.isInteger(priority)&&priority>=1&&priority<=100,'Lista o prioridad inválida');
  check(!all(s,'SELECT * FROM contract25 WHERE person=?',p.id).some(r=>!r.revoked&&r.priority===priority&&r.start<=finish&&r.finish>=start),'Convenios de igual prioridad superpuestos');
  return touch(put(s,'INSERT INTO contract25(person,tier,priority,start,finish,reason,actor) VALUES(?,?,?,?,?,?,?)',p.id,a.Lista,priority,start,finish,txt(a.Motivo),u.Usuario).lastInsertRowid);
 }
 if(['revokePrice25','revokeContract25'].includes(op)){
  const table=op==='revokePrice25'?'price25':'contract25';
  if(table==='contract25')check(rights.pac.includes('edit'),'Sin permiso para revocar convenio');
  check(get(s,'SELECT id FROM '+table+' WHERE id=? AND revoked IS NULL',Number(id)),'Regla no disponible');
  put(s,'UPDATE '+table+' SET revoked=CURRENT_TIMESTAMP,revoker=?,revoke_reason=? WHERE id=?',u.Usuario,txt(a.Motivo,10),Number(id));return touch(id);
 }
 if(op==='alias25'){
  const source=d.prod.find(p=>p.id===id),target=d.prod.find(p=>p.id===a.Destino);check(source&&target&&similar(source,target),'No hay coincidencia suficiente');
  const m=get(s,'SELECT * FROM catalog7 WHERE product=?',id),t=get(s,'SELECT * FROM catalog7 WHERE product=?',target.id);
  check(source.Stock===0&&source.Reserva===0&&(!m||m.active)&&(!t||t.active)&&!get(s,'SELECT 1 FROM product_alias25 WHERE source=? OR target=?',target.id,id),'Requiere origen sin stock/reservas y ambos productos disponibles');
  check((m?.unit||'Unidad')===(t?.unit||'Unidad')&&source.Costo===target.Costo,'Unidad y costo deben conciliarse antes de consolidar');
  const requests=all(s,"SELECT request FROM request_line15 WHERE product=?",id);check(!requests.some(r=>get(s,"SELECT status FROM request15 WHERE id=?",r.request)?.status!=="Rechazada"),"Hay solicitud de compra histórica o pendiente; conciliación manual requerida");
  check(!d.quote.some(q=>q.Estado==='Vigente'&&q.Vigencia>=today()&&q.Detalle.some(l=>l.product===id)),'Hay cotizaciones vigentes');
  check(a.Confirmar===true,'Confirma consolidación sin mover historial');
  put(s,"INSERT INTO catalog7(product,family,variant,unit,active,wholesale,agreement) VALUES(?,'','',?,0,0,0) ON CONFLICT(product) DO UPDATE SET active=0",id,m?.unit||(source.Categoría==='Servicio'?'Servicio':'Unidad'));
  put(s,'INSERT INTO product_alias25(source,target,reason,actor) VALUES(?,?,?,?)',id,target.id,txt(a.Motivo,10),u.Usuario);return touch(id);
 }
 check(false,'Operación de catálogo desconocida');
}
export const catalogOps25=['price25','contract25','revokePrice25','revokeContract25','alias25'];
export function mergeContracts25(s,source,target){
 const contracts=all(s,'SELECT * FROM contract25 WHERE person=?',source).filter(x=>!x.revoked);
 check(!contracts.length,'Finaliza los convenios del origen antes de consolidar la ficha');
 const prefer=get(s,'SELECT tier FROM customer13 WHERE person=?',source);
 if(prefer&&!get(s,'SELECT tier FROM customer13 WHERE person=?',target))put(s,'INSERT INTO customer13(person,tier) VALUES(?,?)',target,prefer.tier);
}
export function chooseContract25(s,patient,day){
 const payer=get(s,"SELECT contact FROM links5 WHERE patient=? AND active=1 AND payer=1 AND relation='Empresa'",patient||'')?.contact;
 return contractualTier(all(s,'SELECT * FROM contract25'),patient,payer,day||today());
}
export function opticalGuard25(s,d,cmd){
 const {k,id,data:a={},op='save'}=cmd;if(op!=='save'||k!=='prod')return;
 const old=d.prod.find(p=>p.id===id),meta=old&&get(s,'SELECT * FROM catalog7 WHERE product=?',id);
 check(!id||!get(s,'SELECT 1 FROM product_alias25 WHERE source=?',id),'Producto consolidado; no puede reactivarse');
 if(old&&a.Unidad&&a.Unidad!==(meta?.unit||(old.Categoría==='Servicio'?'Servicio':'Unidad')))check(old.Stock===0&&old.Reserva===0&&!d.move.some(m=>m.Producto===id)&&!d.sale.some(r=>r.Detalle.some(l=>l.product===id))&&!d.quote.some(r=>r.Detalle.some(l=>l.product===id))&&!d.purchase.some(r=>r.Producto===id),'No cambia unidad base con historial o stock; crea otra variante');
 // Physical measurements in mm, numeric only for newly supplied numeric fields; leave legacy text unchanged.
 for(const [field,min,max] of [['Calibre',20,90],['Puente',5,40],['Varilla',60,200],['Índice',1.4,2]])if(a[field]!==undefined&&String(a[field]).trim()!==''&&String(a[field])!==String(get(s,'SELECT calibre,puente,varilla,indice FROM optical13 WHERE product=?',id||'')?.[{Calibre:'calibre',Puente:'puente',Varilla:'varilla','Índice':'indice'}[field]]??'')){
  const value=String(a[field]).trim().replace(',','.');check(/^\d+(\.\d{1,3})?$/.test(value)&&Number(value)>=min&&Number(value)<=max,field+' fuera del rango físico configurado');a[field]=value;
 }
}
export function unit25(s,d,cmd){
 const {k,op='save',data:a={},source}=cmd;if(op!=='save')return null;
 const convert=(product,quantity,unit)=>{
  const p=d.prod.find(r=>r.id===product),m=get(s,'SELECT unit FROM catalog7 WHERE product=?',product||''),e=get(s,'SELECT box,pair FROM optical13 WHERE product=?',product||'');
  const n=Number(quantity);check(p&&Number.isInteger(n)&&n>0&&n<=10000,'Cantidad entera requerida');
  const base=m?.unit||(p.Categoría==='Servicio'?'Servicio':'Unidad');
  if(!unit||unit==='Base')return {product,quantity:n,unit:'Base',factor:1,base};
  check(p.Categoría!=='Servicio'&&['Caja','Par'].includes(unit)&&unit!==base,'Unidad alternativa incompatible');
  const factor=unit==='Caja'?e?.box:e?.pair;check(factor>0&&n*factor<=10000,'Equivalencia inválida o cantidad excedida');
  return {product,quantity:n,unit,factor,base};
 };
 if(['pos','quote'].includes(k)&&!source&&Array.isArray(a.Detalle)&&a.Detalle.some(l=>l.unit&&l.unit!=='Base')){
  const rows=a.Detalle.map(l=>convert(l.product,l.q,l.unit));a.Detalle=rows.map((l,i)=>({product:l.product,q:l.quantity*l.factor,Series27:a.Detalle[i]?.Series27}));return rows;
 }
 if(['reserve','transfer'].includes(k)&&a.UnidadOperacion&&a.UnidadOperacion!=='Base'){
  const l=convert(a.Producto,a.Cantidad,a.UnidadOperacion);a.Cantidad=l.quantity*l.factor;return [l];
 }
 return null;
}
export function snapshot25(s,d,cmd,meta,unit,actor,pricing){
 const {k,op='save',data:a={},source,id}=cmd;if(op!=='save')return null;
 if(k==='prod')return {kind:k,detail:{previous:id?{base:get(s,'SELECT * FROM catalog7 WHERE product=?',id),optical:get(s,'SELECT * FROM optical13 WHERE product=?',id)}:null}};
 if(!['pos','quote','purchase','reserve','transfer'].includes(k))return null;
 if(['pos','quote'].includes(k)){
  const contract=meta?.contract||null,prior=source&&get(s,"SELECT detail FROM catalog_doc25 WHERE kind='quote' AND doc=?",source);
  const lines=source?d.quote.find(q=>q.id===source)?.Detalle.map(l=>({product:l.product,q:l.q,price:l.Precio,origin:source})):a.Detalle?.map(l=>({product:l.product,q:l.q,...priceDecision(pricing(d.prod.find(p=>p.id===l.product)),a.ListaPrecio,a.Fecha)}));
  return {kind:k,detail:{lines,contract,units:unit||null,source:source||null,original:prior?JSON.parse(prior.detail):null,campaign:a.Campaña||null,discount:a.Descuento||0,currency:a.Moneda||'PEN',actor}};
 }
 return unit?{kind:k,detail:{units:unit}}:null;
}
export function save25(s,result,snap,u){
 if(!snap)return;
 if(snap.kind==='prod'){const detail={...snap.detail,current:{base:get(s,'SELECT * FROM catalog7 WHERE product=?',result.id),optical:get(s,'SELECT * FROM optical13 WHERE product=?',result.id),retail:result.Precio}};put(s,'INSERT INTO catalog_event25(product,detail,actor) VALUES(?,?,?)',result.id,JSON.stringify(detail),u.Usuario);}
 else put(s,'INSERT INTO catalog_doc25(kind,doc,detail,actor) VALUES(?,?,?,?)',snap.kind,result.id,JSON.stringify({...snap.detail,result:result.Detalle?.map(({product,q,Precio})=>({product,q,Precio}))||null,total:result.Total??null}),u.Usuario);
}
export function view25(s,d,rights){
 if(rights.prod.includes('read')){
  const rules=all(s,'SELECT * FROM price25'),aliases=all(s,'SELECT * FROM product_alias25');
  for(const p of d.prod){
   p.Reglas25=rules.filter(r=>r.product===p.id).map(r=>rights.prod.includes("manageCatalog")?r:{id:r.id,product:r.product,kind:r.kind,tier:r.tier,price:r.price,start:r.start,finish:r.finish,revoked:r.revoked});p.Consolidado25=aliases.find(r=>r.source===p.id)?.target||'';
   if(rights.prod.includes('manageCatalog')){p.Similares25=d.prod.filter(q=>similar(p,q)).map(q=>q.id);p.HistorialCatalogo25=all(s,'SELECT detail,actor,stamp FROM catalog_event25 WHERE product=? ORDER BY id DESC LIMIT 20',p.id).map(r=>({...r,detail:JSON.parse(r.detail)}));}
  }
 }
 if(rights.pac.includes('read'))d.Contratos25=all(s,'SELECT * FROM contract25').map(r=>rights.prod.includes('manageCatalog')?r:{id:r.id,person:r.person,tier:r.tier,priority:r.priority,start:r.start,finish:r.finish,revoked:r.revoked});
 if(rights.pac.includes('read'))for(const p of d.pac){
  const payer=get(s,"SELECT contact FROM links5 WHERE patient=? AND active=1 AND payer=1 AND relation='Empresa'",p.id)?.contact;
  p.ContratosAplicables25=(d.Contratos25||[]).filter(c=>[p.id,payer].includes(c.person)).map(c=>({id:c.id,tier:c.tier,priority:c.priority,start:c.start,finish:c.finish,revoked:c.revoked,direct:c.person===p.id}));
 }
 for(const [kind,k] of [['pos','sale'],['quote','quote'],['reserve','reserve'],['transfer','transfer'],['purchase','purchase']])if(rights[k].includes('read')){
  const docs=new Map(all(s,'SELECT doc,detail FROM catalog_doc25 WHERE kind=?',kind).map(r=>[r.doc,JSON.parse(r.detail)]));
  for(const r of d[k])if(docs.has(r.id))r.Catalogo25=docs.get(r.id);
 }
}
export function verifyCatalog25(s,d){
 for(const alias of all(s,'SELECT * FROM product_alias25')){
  check(get(s,'SELECT active FROM catalog7 WHERE product=?',alias.source)?.active===0,'Producto consolidado activo');
  check(!get(s,'SELECT 1 FROM product_alias25 WHERE source=?',alias.target),'Cadena de consolidación no permitida');
 }
 for(const r of all(s,'SELECT * FROM price25')){
  check(validDay(r.start)&&validDay(r.finish)&&r.start<=r.finish&&(tiers.includes(r.tier)||r.kind==='Promoción'&&r.tier==='Todas'),'Regla de precio inconsistente');
 }
 for(const r of all(s,'SELECT * FROM contract25'))check(tiers.includes(r.tier)&&validDay(r.start)&&validDay(r.finish)&&r.start<=r.finish,'Convenio inconsistente');
 for(const r of all(s,'SELECT * FROM catalog_doc25')){
  const k=r.kind==='pos'?'sale':r.kind;check(['sale','quote','purchase','reserve','transfer'].includes(k)&&d[k].some(x=>x.id===r.doc),'Auditoría comercial sin documento');
  const detail=JSON.parse(r.detail);check(!detail.units||detail.units.every(u=>Number.isInteger(u.quantity)&&u.quantity>0&&Number.isInteger(u.factor)&&u.factor>0),'Equivalencia histórica inconsistente');
 }
}
