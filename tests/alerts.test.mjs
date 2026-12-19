import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {derive} from '../lib/views.mjs';
const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date());
const date = n => {const d=new Date(day+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10)};
test('E17: alertas conservan simultáneamente reposición y vencimiento',()=>{
 const d=seed(); const p=d.prod.find(p=>p.Categoría!=='Servicio'); p.Mínimo=999999; p.Vencimiento=date(-1);
 assert.equal(derive(d).alerts.find(a=>a.id===p.id).Estado,'Reponer · Vencido');
 p.Vencimiento=day; assert.equal(derive(d).alerts.find(a=>a.id===p.id).Estado,'Reponer · Vence hoy');
});
test('E17: ventana de 30 días inclusiva y exclusión de servicios',()=>{
 const d=seed(); const p=d.prod.find(p=>p.Categoría!=='Servicio'); p.Mínimo=-999999; p.Vencimiento=date(30);
 assert.equal(derive(d).alerts.find(a=>a.id===p.id).Estado,'Próximo a vencer');
 p.Vencimiento=date(31); assert.equal(derive(d).alerts.some(a=>a.id===p.id),false);
 const service=d.prod.find(p=>p.Categoría==='Servicio'); service.Vencimiento=day; assert.equal(derive(d).alerts.some(a=>a.id===service.id),false);
});
