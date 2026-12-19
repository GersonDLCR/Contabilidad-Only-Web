import {check} from './core.mjs';
import {rucChecksum} from './people-helpers.mjs';
import {document36} from './sire36.mjs';
const get=(s,q,...a)=>s.prepare(q).get(...a),all=(s,q,...a)=>s.prepare(q).all(...a);
export function installAssetFiscal36(s,q){
 s.exec(q('CREATE TABLE asset_invoice36(asset TEXT PRIMARY KEY REFERENCES asset_acq35(asset),profile INTEGER NOT NULL REFERENCES fiscal_profile19(id),supplier_ruc TEXT NOT NULL,document TEXT NOT NULL,base INTEGER NOT NULL CHECK(base>0),tax INTEGER NOT NULL CHECK(tax>=0),credit_tax INTEGER NOT NULL CHECK(credit_tax>=0 AND credit_tax<=tax),actor TEXT NOT NULL,UNIQUE(supplier_ruc,document)) STRICT'));
 s.exec(q('CREATE TABLE asset_sale36(asset TEXT PRIMARY KEY REFERENCES asset_disposal35(asset),profile INTEGER NOT NULL REFERENCES fiscal_profile19(id),kind TEXT NOT NULL CHECK(kind IN (\'Factura\',\'Boleta\')),party TEXT NOT NULL,document TEXT NOT NULL,base INTEGER NOT NULL CHECK(base>0),tax INTEGER NOT NULL CHECK(tax>=0),actor TEXT NOT NULL,UNIQUE(profile,document)) STRICT'));
}
export function saleInvoice36(s,a,net,tax,permit){
 permit('sire','manageTax');const p=get(s,'SELECT * FROM fiscal_profile19 ORDER BY id DESC LIMIT 1'),doc=document36(a.Referencia),kind=a.TipoFiscal,party=String(a.Contraparte||'').trim();
 check(p&&net>0&&['Factura','Boleta'].includes(kind)&&doc&&(kind==='Factura'?/^F[A-Z0-9]{3}-\d+$/.test(doc)&&rucChecksum(party):/^B[A-Z0-9]{3}-\d+$/.test(doc)&&(/^\d{8}$/.test(party)||rucChecksum(party))),'Requiere perfil, documento y contraparte fiscal válidos');
 const profiles=new Map(all(s,'SELECT id,ruc FROM fiscal_profile19').map(x=>[x.id,x.ruc]));
 check(!all(s,'SELECT profile,document FROM asset_sale36').some(x=>profiles.get(x.profile)===p.ruc&&x.document===doc),'Comprobante de baja duplicado');
 const series=all(s,'SELECT * FROM fiscal_series19'),existing=all(s,'SELECT * FROM fiscal_envelope19');
 check(!existing.some(x=>{const ser=series.find(y=>y.id===x.series);return ser?.ruc===p.ruc&&document36(ser.prefix+'-'+x.number)===doc;}),'Comprobante ya utilizado por venta local de prueba');
 return {profile:p.id,kind,party,doc,net,tax};
}
export function invoice36(s,d,a,cost,tax,credit,permit){
 permit('sire','manageTax');permit('vendor','read');
 const p=get(s,'SELECT * FROM fiscal_profile19 ORDER BY id DESC LIMIT 1'),v=d.vendor.find(x=>x.id===a.Proveedor),ruc=v?.Documento;
 const doc=document36(a.Documento);check(p&&ruc&&rucChecksum(ruc)&&/^F[A-Z0-9]{3}-\d+$/.test(doc),'Perfil fiscal, proveedor RUC y factura válidos requeridos');
 check(a.ConfirmarFiscal==='Sí'&&tax>=0&&credit<=tax&&cost>tax-credit,'Confirma el criterio fiscal documentado; costo debe incluir IGV no recuperable');
 const base=cost-tax+credit;check(base+tax===cost+credit,'Total de factura inconsistente');
 check(!all(s,'SELECT supplier_ruc,document FROM asset_invoice36').some(x=>x.supplier_ruc===ruc&&x.document===doc)&&!d.purchase.some(x=>d.vendor.find(v=>v.id===x.Proveedor)?.Documento===ruc&&document36(x.Factura)===doc),'Factura ya registrada en activos o compras');
 return {profile:p.id,ruc,doc,base,tax,credit};
}
export function fiscalPurchaseGuard36(s,d,cmd){
 if(cmd.k!=='purchase'||!cmd.data?.Proveedor||!cmd.data?.Factura)return;
 const ruc=d.vendor.find(v=>v.id===cmd.data.Proveedor)?.Documento,doc=document36(cmd.data.Factura);
 check(!ruc||!doc||!get(s,'SELECT 1 FROM asset_invoice36 WHERE supplier_ruc=? AND document=?',ruc,doc),'Factura ya registrada en activos fijos');
}
export function verifyAssetFiscal36(s,d){
 for(const x of all(s,'SELECT * FROM asset_invoice36')){
  const a=d.asset.find(a=>a.id===x.asset),acq=get(s,'SELECT * FROM asset_acq35 WHERE asset=?',x.asset);
  check(a&&acq&&a.Costo===x.base+x.tax-x.credit_tax&&x.document===document36(acq.document)&&rucChecksum(x.supplier_ruc),'Factura de activo inconsistente');
  check(!x.credit_tax||d.journal.some(j=>j.Concepto===a.id&&j.Debe==='40111'&&j.Haber===(acq.mode==='Crédito'?'4654':'104')&&j.Total===x.credit_tax),'IGV recuperable sin asiento');
 }
 for(const x of all(s,'SELECT * FROM asset_sale36')){
  const b=get(s,'SELECT * FROM asset_disposal35 WHERE asset=?',x.asset);
  check(b&&x.base===b.net&&x.tax===b.tax&&document36(b.reference)===x.document,'Comprobante de baja inconsistente');
 }
}
export function assetFiscalView36(s,d,rights){
 if(!rights.sire.includes('read')||!rights.sire.includes('manageTax'))return;
 const p=get(s,'SELECT ruc FROM fiscal_profile19 ORDER BY id DESC LIMIT 1');d.PerfilSire36=p||null;
 const profiles=new Map(all(s,'SELECT id,ruc FROM fiscal_profile19').map(x=>[x.id,x.ruc]));
 d.FacturasActivos36=all(s,'SELECT * FROM asset_invoice36').map(i=>({...i,titular:profiles.get(i.profile),day:get(s,'SELECT Fecha FROM asset WHERE id=?',i.asset)?.Fecha}));
 d.VentasActivos36=all(s,'SELECT * FROM asset_sale36').map(i=>({...i,titular:profiles.get(i.profile),...get(s,'SELECT operation,day FROM asset_disposal35 WHERE asset=?',i.asset)}));
}
