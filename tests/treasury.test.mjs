import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {derive} from '../lib/views.mjs';
import {run} from '../lib/core.mjs';
import {permissions} from '../lib/policy.mjs';
import {today} from '../lib/catalog.mjs';
test('Tesorería: transferencia interna conserva saldo agregado y cambia cuentas',()=>{
 const d=seed(), before=derive(d).treasury;
 run(d,{k:'fund',data:{Fecha:today(),Concepto:'Depósito',Origen:'Efectivo',Destino:'Transferencia',Importe:20}});
 const after=derive(d).treasury;
 assert.equal(after[0].Saldo,before[0].Saldo-2000);
 assert.equal(after[1].Saldo,before[1].Saldo+2000);
 assert.equal(after.reduce((a,b)=>a+b.Saldo,0),before.reduce((a,b)=>a+b.Saldo,0));
});
test('Tesorería: conciliación cambia clasificación sin alterar saldo contable',()=>{
 const d=seed(), p=d.pay.find(p=>p.Medio!=='Efectivo'&&p.Estado==='Pendiente');
 assert.ok(p); const before=derive(d).treasury;
 run(d,{k:'pay',op:'toggle',id:p.id}); const after=derive(d).treasury;
 assert.deepEqual(after.map(x=>x.Saldo),before.map(x=>x.Saldo));
 assert.equal(after.reduce((a,b)=>a+b.Conciliado,0)-before.reduce((a,b)=>a+b.Conciliado,0),p.Importe);
 assert.equal(permissions('Ventas').treasury.length,0);
 assert.equal(permissions('Contabilidad',['journal.read']).treasury.length,0);
});
