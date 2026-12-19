import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {run} from '../lib/core.mjs';
import {derive} from '../lib/views.mjs';
import {today} from '../lib/catalog.mjs';
test('E15: asistencia válida, duración y duplicados',()=>{
 const d=seed(), data={Empleado:d.staff[0].id,Fecha:today(),Entrada:'08:00',Salida:'17:30'};
 assert.throws(()=>run(d,{k:'attendance',data:{...data,Entrada:'25:00'}}),/Hora/);
 assert.throws(()=>run(d,{k:'attendance',data:{...data,Salida:'07:00'}}),/posterior/);
 run(d,{k:'attendance',data});
 assert.equal(derive(d).attendance[0].Duración,'9 h 30 min');
 assert.throws(()=>run(d,{k:'attendance',data}),/duplicada/);
});
test('E15: liquidación inválida no crea comisión ni pago',()=>{
 const d=seed(), data={Empleado:d.staff[0].id,Periodo:'2099-01',Medio:'Efectivo'};
 const n=d.commission.length,p=d.pay.length;
 assert.throws(()=>run(d,{k:'commission',data}),/Periodo/);
 assert.throws(()=>run(d,{k:'commission',data:{...data,Periodo:'1900-01'}}),/Sin comisión/);
 assert.equal(d.commission.length,n); assert.equal(d.pay.length,p);
});
