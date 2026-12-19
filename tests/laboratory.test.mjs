import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {run} from '../lib/core.mjs';
import {today} from '../lib/catalog.mjs';
test('Laboratorio: transición controlada y bloqueo de orden lista',()=>{
 const d=seed(), l=d.lab[0], o=d.order.find(x=>x.id===l.Orden);
 const state=(k,id,Estado)=>run(d,{k,id,op:'state',data:{Estado}});
 assert.throws(()=>state('lab',l.id,'Recibido'),/Transición/);
 state('order',o.id,'En montaje'); state('order',o.id,'Control de calidad');
 assert.throws(()=>state('order',o.id,'Lista'),/pendiente/);
 state('lab',l.id,'En fabricación'); state('lab',l.id,'Observado'); state('lab',l.id,'En fabricación'); state('lab',l.id,'Recibido');
 state('order',o.id,'Lista'); assert.equal(o.Estado,'Lista');
 assert.throws(()=>state('lab',l.id,'En fabricación'),/Transición/);
});
test('Garantía vinculada a la venta del mismo paciente',()=>{
 const d=seed(), sale=d.sale[0], other=d.pac.find(p=>p.id!==sale.Paciente);
 const data={Paciente:other.id,Venta:sale.id,Fecha:today(),Motivo:'Revisión',Responsable:'Técnico',Costo:0};
 assert.throws(()=>run(d,{k:'warranty',data}),/otro paciente/);
 const w=run(d,{k:'warranty',data:{...data,Paciente:sale.Paciente}});
 assert.throws(()=>run(d,{k:'warranty',id:w.id,op:'state',data:{Estado:'Resuelta'}}),/Transición/);
 run(d,{k:'warranty',id:w.id,op:'state',data:{Estado:'En revisión'}});
 run(d,{k:'warranty',id:w.id,op:'state',data:{Estado:'Resuelta'}});
 assert.equal(w.Estado,'Resuelta');
});
