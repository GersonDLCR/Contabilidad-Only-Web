import {today} from './catalog.mjs';
export const tiers=['Público','Mayorista','Convenio'];
export const extraProductFields={Calibre:'text?',Puente:'text?',Varilla:'text?',Índice:'text?',UnidadesCaja:'qty?',UnidadesPar:'qty?',Promoción:'$?',InicioPromo:'date?',FinPromo:'date?'};
export function effectivePrice(p,tier,day=today()){
 return priceDecision(p,tier,day).price;
}
export function displayTier(d,patient,day=today()){
 const p=d.pac.find(p=>p.id===patient);
 const contract=p?.ContratosAplicables25?.filter(c=>!c.revoked&&c.start<=day&&day<=c.finish).sort((a,b)=>b.priority-a.priority||Number(b.direct)-Number(a.direct)||b.id-a.id)[0]||contractualTier(d.Contratos25,patient,d.family.find(l=>l.Paciente===patient&&l.Estado==="Activo"&&l.Pagador==="Habitual"&&l.Vínculo==="Empresa")?.Contacto,day);
 if(contract)return contract.tier;
 if(p?.ListaBase25)return p.ListaBase25;
 if(p?.ListaAutomática&&!d.Contratos25)return p.ListaAutomática;
 if(p?.ListaPreferida)return p.ListaPreferida;
 const link=d.family.find(l=>l.Paciente===patient&&l.Estado==='Activo'&&l.Pagador==='Habitual'&&l.Vínculo==='Empresa');
 return d.pac.find(p=>p.id===link?.Contacto)?.ListaPreferida||'Público';
}

// Versioned catalog price rules. Periods are inclusive. No automatic stacking.
export function priceDecision(p,tier,day=today()){
 const fallback=(tier==='Mayorista'?p.Mayorista:tier==='Convenio'?p.Convenio:0)||p.Precio;
 const active=(p.Reglas25||[]).filter(r=>!r.revoked&&r.start<=day&&day<=r.finish&&(r.tier===tier||r.tier==='Todas'));
 const scheduled=active.find(r=>r.kind==='Lista'&&r.tier===tier);
 const base=scheduled?.price??fallback;
 const promo=p.Promoción>0&&p.InicioPromo<=day&&day<=p.FinPromo?p.Promoción:Infinity;
 const offers=active.filter(r=>r.kind==='Promoción').sort((a,b)=>a.price-b.price||a.id-b.id);
 const offer=offers[0];
 const price=Math.min(base,promo,offer?.price??Infinity);
 return {price,base,rule:scheduled?.id??null,promotion:offer&&offer.price===price&&price<base&&offer.price<=promo?offer.id:promo===price&&price<base?'Histórica13':null};
}
export function contractualTier(contracts,person,payer,day){
 return (contracts||[]).filter(c=>!c.revoked&&[person,payer].includes(c.person)&&c.start<=day&&day<=c.finish).sort((a,b)=>b.priority-a.priority||Number(b.person===person)-Number(a.person===person)||b.id-a.id)[0];
}
