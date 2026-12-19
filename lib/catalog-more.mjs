import {chooseContract25} from "./catalog25.mjs";
// F2-08: metadata is separate from immutable operational lines and stock units.
import {check} from './core.mjs';
import {tiers} from './catalog-pricing.mjs';
const ddl=[
"CREATE TABLE optical13(product TEXT PRIMARY KEY REFERENCES prod(id), material TEXT NOT NULL,color TEXT NOT NULL,calibre TEXT NOT NULL,puente TEXT NOT NULL,varilla TEXT NOT NULL,indice TEXT NOT NULL,tratamiento TEXT NOT NULL,box INTEGER NOT NULL CHECK(box BETWEEN 0 AND 10000),pair INTEGER NOT NULL CHECK(pair BETWEEN 0 AND 10000),promo INTEGER NOT NULL CHECK(promo>=0),start TEXT NOT NULL,finish TEXT NOT NULL) STRICT",
"CREATE TABLE customer13(person TEXT PRIMARY KEY REFERENCES pac(id),tier TEXT NOT NULL CHECK(tier IN ('Público','Mayorista','Convenio'))) STRICT",
"CREATE TABLE quote13(doc TEXT PRIMARY KEY REFERENCES quote(id),tier TEXT NOT NULL) STRICT",
"CREATE TABLE sale13(doc TEXT PRIMARY KEY REFERENCES sale(id),tier TEXT NOT NULL,source TEXT REFERENCES quote(id)) STRICT",
"CREATE TABLE purchase13(doc TEXT PRIMARY KEY REFERENCES purchase(id),unit TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),factor INTEGER NOT NULL CHECK(factor>0)) STRICT"
];
export function installCatalogMore(sql,q){for(const s of ddl)sql.exec(q(s));}
const get=(sql,s,...args)=>sql.prepare(s).get(...args);
const run=(sql,s,...args)=>sql.prepare(s).run(...args);
const norm=v=>String(v??'').trim().toLowerCase();
export function pricingTier(sql,data,skipContract=false){
 const requested=data.ListaPrecio||'Automática';
 if(requested!=='Automática'){check(tiers.includes(requested),'Lista de precios inválida');return requested;}
 const contract=skipContract?null:chooseContract25(sql,data.Paciente,data.Fecha);if(contract)return contract.tier;
 const person=get(sql,'SELECT tier FROM customer13 WHERE person=?',data.Paciente||'');
 // Explicit patient list takes priority; otherwise the habitual company payer.
 if(person)return person.tier;
 const payer=get(sql,"SELECT contact FROM links5 WHERE patient=? AND active=1 AND payer=1 AND relation='Empresa'",data.Paciente||'');
 return payer&&get(sql,'SELECT tier FROM customer13 WHERE person=?',payer.contact)?.tier||'Público';
}
export function pricingRows(sql){
 const list=new Map(sql.prepare('SELECT * FROM catalog7').all().map(r=>[r.product,r]));
 const extra=new Map(sql.prepare('SELECT * FROM optical13').all().map(r=>[r.product,r]));
 const rules=sql.prepare('SELECT * FROM price25').all();
 return p=>{const l=list.get(p.id),e=extra.get(p.id);return {...p,Reglas25:rules.filter(r=>r.product===p.id),Mayorista:l?.wholesale||0,Convenio:l?.agreement||0,Promoción:e?.promo||0,InicioPromo:e?.start||'',FinPromo:e?.finish||''};};
}
export function duplicateCandidates(products){
 const codes=new Map();
 for(const p of products)for(const code of new Set([norm(p.SKU),norm(p.Código)].filter(Boolean))){
  if(!codes.has(code))codes.set(code,[]);codes.get(code).push(p.id);
 }
 return [...codes].filter(([,ids])=>ids.length>1).map(([Código,Productos])=>({Código,Productos}));
}
export function prepareCatalogCommand(sql,d,cmd,rights){
 const {k,op='save',data={},source}=cmd;
 if(op!=='save')return;
 if(['pos','quote'].includes(k)){
  if(k==='pos'&&source){
   const q=d.quote.find(r=>r.id===source);
   check(q&&q.Estado==='Vigente','Cotización no disponible');
   check(!data.Moneda||data.Moneda==='PEN','La conversión de cotización conserva la moneda PEN');
   check(q.Paciente===data.Paciente&&(q.Responsable||'')===(data.Responsable||''),'Conserva paciente y responsable de la cotización');
   check(Array.isArray(data.Detalle)&&data.Detalle.length===q.Detalle.length&&q.Detalle.every((l,i)=>data.Detalle[i]?.product===l.product&&Number(data.Detalle[i]?.q)===l.q),'Conserva los artículos y cantidades de la cotización');
   check(Math.round(Number(data.Descuento||0)*100)===q.Descuento,'Conserva el descuento de la cotización');
   const tier=get(sql,'SELECT tier FROM quote13 WHERE doc=?',source)?.tier||'Histórica sin lista';
   data.ListaPrecio=tier;
   // Authorization for original discount and special tier is checked below.
   return {tier,source};
  }
  const contract=(!data.ListaPrecio||data.ListaPrecio==='Automática')?chooseContract25(sql,data.Paciente,data.Fecha):null;
  const tier=pricingTier(sql,data);data.ListaPrecio=tier;
  return {tier,contract:contract?{id:contract.id,person:contract.person,tier:contract.tier,priority:contract.priority,start:contract.start,finish:contract.finish}:null};
 }
 if(k==='purchase'&&data.UnidadCompra&&data.UnidadCompra!=='Base'){
  const p=d.prod.find(r=>r.id===data.Producto), e=get(sql,'SELECT * FROM optical13 WHERE product=?',data.Producto||'');
  const m=get(sql,'SELECT unit FROM catalog7 WHERE product=?',data.Producto||'');
  check(p&&p.Categoría!=='Servicio','Producto físico requerido');
  check(['Caja','Par'].includes(data.UnidadCompra)&&data.UnidadCompra!==m?.unit,'Unidad alternativa incompatible');
  const factor=data.UnidadCompra==='Caja'?e?.box:e?.pair;
  const quantity=Number(data.Cantidad);
  check(Number.isInteger(quantity)&&quantity>0&&factor>0&&quantity*factor<=1000000,'Configura equivalencia válida y cantidad entera');
  data.Cantidad=quantity*factor;
  return {unit:data.UnidadCompra,quantity,factor};
 }
 if(k==='pac'&&data.ListaPreferida!==undefined){
  check(rights.pac.includes(cmd.id?'edit':'create'),'Sin permiso de asignación');
  check(data.ListaPreferida===''||tiers.includes(data.ListaPreferida),'Lista preferida inválida');
  return {preferred:data.ListaPreferida};
 }
 if(k==='prod'){
  const old=get(sql,'SELECT * FROM optical13 WHERE product=?',cmd.id||'');
  const val=(name,col)=>data[name]===undefined?old?.[col]??'':String(data[name]).trim();
  const text=(name,col)=>{const s=val(name,col);check(s.length<=120,'Atributo óptico demasiado largo');return s;};
  const factor=(name,col)=>{const n=Number(val(name,col)||0);check(Number.isInteger(n)&&n>=0&&n<=10000,'Equivalencia inválida');return n;};
  const box=factor('UnidadesCaja','box'),pair=factor('UnidadesPar','pair');
  const unit=data.Unidad||get(sql,'SELECT unit FROM catalog7 WHERE product=?',cmd.id||'')?.unit||'Unidad';
  check(!(unit==='Servicio'&&(box||pair))&&!(unit==='Caja'&&box)&&!(unit==='Par'&&pair),'Equivalencia incompatible con unidad base');
  const promo=data.Promoción===undefined?old?.promo||0:Math.round(Number(data.Promoción||0)*100);
  const start=val('InicioPromo','start'),finish=val('FinPromo','finish');
  const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  check(Number.isSafeInteger(promo)&&promo>=0&&promo<=100000000,'Promoción inválida');
  check(promo?date(start)&&date(finish)&&start<=finish:!start&&!finish,'Indica vigencia válida o elimina fechas y promoción');
  return {optical:[text('Material','material'),text('Color','color'),text('Calibre','calibre'),text('Puente','puente'),text('Varilla','varilla'),text('Índice','indice'),text('Tratamiento','tratamiento'),box,pair,promo,start,finish]};
 }
}
export function saveCatalogCommand(sql,k,result,meta){
 if(!meta)return;
 if(k==='prod')run(sql,'INSERT INTO optical13 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(product) DO UPDATE SET material=excluded.material,color=excluded.color,calibre=excluded.calibre,puente=excluded.puente,varilla=excluded.varilla,indice=excluded.indice,tratamiento=excluded.tratamiento,box=excluded.box,pair=excluded.pair,promo=excluded.promo,start=excluded.start,finish=excluded.finish',result.id,...meta.optical);
 if(k==='pac'){
  if(meta.preferred)run(sql,'INSERT INTO customer13 VALUES(?,?) ON CONFLICT(person) DO UPDATE SET tier=excluded.tier',result.id,meta.preferred);
  else run(sql,'DELETE FROM customer13 WHERE person=?',result.id);
 }
 if(k==='quote')run(sql,'INSERT INTO quote13 VALUES(?,?)',result.id,meta.tier);
 if(k==='pos')run(sql,'INSERT INTO sale13 VALUES(?,?,?)',result.id,meta.tier,meta.source||null);
 if(k==='purchase')run(sql,'INSERT INTO purchase13 VALUES(?,?,?,?)',result.id,meta.unit,meta.quantity,meta.factor);
}
export function catalogMoreView(sql,d,rights){
 if(rights.prod.includes('read')){
  const m=new Map(sql.prepare('SELECT * FROM optical13').all().map(r=>[r.product,r]));
  for(const p of d.prod){const e=m.get(p.id);Object.assign(p,{Calibre:e?.calibre||'',Puente:e?.puente||'',Varilla:e?.varilla||'',Índice:e?.indice||'',UnidadesCaja:e?.box||0,UnidadesPar:e?.pair||0,Promoción:e?.promo||0,InicioPromo:e?.start||'',FinPromo:e?.finish||''});}
  const dup=duplicateCandidates(d.prod.filter(p=>p.Activo!=="No"));for(const p of d.prod)p.DuplicadosCatálogo=dup.filter(r=>r.Productos.includes(p.id)).map(r=>r.Código+': '+r.Productos.join(', '));
 }
 if(rights.pac.includes('read'))for(const p of d.pac){p.ListaPreferida=get(sql,'SELECT tier FROM customer13 WHERE person=?',p.id)?.tier||'';p.ListaAutomática=pricingTier(sql,{Paciente:p.id});p.ListaBase25=pricingTier(sql,{Paciente:p.id},true);}
 for(const k of ['sale','quote'])if(rights[k].includes('read'))for(const doc of d[k]){
  const m=get(sql,'SELECT * FROM '+k+'13 WHERE doc=?',doc.id);
  doc.ListaPrecio=m?.tier||'Histórica sin lista';if(k==='sale')doc.CotizaciónOrigen=m?.source||'';
 }
 if(rights.purchase.includes('read'))for(const p of d.purchase){const m=get(sql,'SELECT * FROM purchase13 WHERE doc=?',p.id);if(m)Object.assign(p,{UnidadCompra:m.unit,CantidadCompra:m.quantity,FactorCompra:m.factor});}
}
