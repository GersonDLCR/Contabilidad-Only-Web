import test from 'node:test';
import assert from 'node:assert/strict';
import {taxBreakdown,nextLocalSeries,localDocument} from '../lib/tax.mjs';
test('E13: desglose simétrico de IGV y nota de crédito local',()=>{
 for(const total of [1,59,118,50000,999999]) {
 const a=taxBreakdown(total), b=taxBreakdown(-total);
 assert.equal(a.Base+a.IGV,total); assert.equal(b.Base,-a.Base || 0); assert.equal(b.IGV,-a.IGV || 0);
 }
 const original={Venta:'V1',Serie:'B001-000001',Documento:'Boleta',Total:118};
 const note=localDocument({Venta:'V1',Documento:'Nota de crédito',Total:-118},[original]);
 assert.equal(note.Referencia,original.Serie); assert.equal(note.IGV,-18); assert.equal(note.Validez,'Sin valor tributario');
});
test('E13: correlativos locales no reutilizan huecos',()=>{
 assert.equal(nextLocalSeries([{Serie:'F001-000003'},{Serie:'F001-000001'},{Serie:'B001-000009'}],'F001'),'F001-000004');
 assert.throws(()=>nextLocalSeries([{Serie:'F001-999999'}],'F001'),/agotado/);
});
