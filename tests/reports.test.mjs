import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed.mjs';
import {derive,sum} from '../lib/views.mjs';
const sale = (Fecha,Estado='Pagada') => ({Fecha,Estado,Total:100,Descuento:2,Saldo:0,Detalle:[{product:'a',q:1,Precio:34,Costo:10},{product:'b',q:1,Precio:34,Costo:11},{product:'c',q:1,Precio:34,Costo:12}]});
test('E16: rentabilidad distribuye base exacta sin perder céntimos',()=>{
 const d=seed(); d.sale=[sale('2026-01-01')];
 const rows=derive(d).margin;
 assert.equal(sum(rows,'Base'),85); assert.equal(sum(rows,'Costo'),33); assert.equal(sum(rows,'Margen'),52);
});
test('E16: rentabilidad excluye devoluciones y fechas fuera del periodo',()=>{
 const d=seed(); d.sale=[sale('2026-01-01'),sale('2026-01-02','Devuelta'),sale('2026-02-01')];
 const rows=derive(d,'2026-01-01','2026-01-31').margin;
 assert.equal(sum(rows,'Base'),85); assert.equal(sum(rows,'Unidades'),3);
});
