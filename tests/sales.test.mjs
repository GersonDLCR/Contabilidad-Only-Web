import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {run} from '../lib/core.mjs';
import {derive} from '../lib/views.mjs';
import {today} from '../lib/catalog.mjs';
test('E11: cotización vencida o de otro paciente no se convierte',()=>{
 const d=seed(), q=d.quote[0], cmd={k:'pos',source:q.id,data:{...q,Documento:'Ticket'}};
 const before=d.prod.map(p=>p.Stock); q.Vigencia='2000-01-01';
 assert.throws(()=>run(d,cmd),/vigencia/); assert.equal(derive(d).quote[0].Situación,'Vencida');
 q.Vigencia=today(); cmd.data.Paciente=d.pac.find(p=>p.id!==q.Paciente).id;
 assert.throws(()=>run(d,cmd),/Paciente distinto/); assert.deepEqual(d.prod.map(p=>p.Stock),before); assert.equal(q.Estado,'Vigente');
});
test('E11: clasificación de cobranza y exclusión de devoluciones',()=>{
 const d=seed(), s=d.sale[0]; s.Estado='Pendiente'; s.Total=10000; s.Saldo=4000;
 let v=derive(d).sale.find(x=>x.id===s.id); assert.equal(v.Cobrado,6000); assert.equal(v.Cobranza,'Parcial');
 s.Saldo=0; assert.equal(derive(d).sale.find(x=>x.id===s.id).Cobranza,'Pagada');
 s.Estado='Devuelta'; s.Saldo=100; assert.equal(derive(d).sale.find(x=>x.id===s.id).Cobranza,'Devuelta'); assert.ok(!derive(d).due.some(x=>x.id===s.id));
});
