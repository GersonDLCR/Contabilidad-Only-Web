import test from 'node:test';
import assert from 'node:assert/strict';
import {table36,normalize36,reconcile36,localRows36} from '../lib/sire36.mjs';
const ruc='20999999990',party='20987654326',period='2026-12';
const header='RUC|Periodo|Fecha de emisión|Tipo CP|Serie|Correlativo|Doc contraparte|Moneda|Base gravada|IGV|Total';
const row=(doc='001',total='118.00',owner=ruc,currency='PEN',type='01',base='100.00',tax='18.00')=>[owner,'202612','10/12/2026',type,'F001',doc,party,currency,base,tax,total].join('|');
const normalize=(s,kind='RCE')=>{const t=table36(s);return normalize36(t,{...t.mapping,party:6},{ruc,period,kind});};
test('F3-11-R2 · archivo SIRE con encabezado flexible y comprobación del titular',()=>{
 const result=normalize(header+'\n'+row());assert.equal(result[0].doc,'F001-1');assert.equal(result[0].total,11800);
 assert.throws(()=>normalize(header+'\n'+row('1','118','20987654326')),/RUC titular/);
 assert.throws(()=>normalize(header+'\n'+row().replace('202612','202611')),/periodo/);
 assert.throws(()=>normalize(header+'\n'+row('1','1,118')),/Importe/);
 assert.throws(()=>normalize(header+'\n'+row('1','118','20999999990','PEN','07')),/Signo/);
 assert.equal(normalize(header+'\n'+row('1','-118',ruc,'PEN','07','-100','-18'))[0].total,-11800);
});
test('F3-11-R2 · comparación documental distingue duplicados, moneda y faltantes',()=>{
 const ex=normalize(header+'\n'+[row('1'),row('2'),row('2'),row('3','119'),row('4','118',ruc,'USD'),row('5','120'),row('6')].join('\n'));
 const local=[{...ex[0],verified:true},{...ex[1],verified:true},{...ex[3],total:11800,verified:true},{...ex[4],verified:true},{...ex[5],verified:true},{...ex[6],doc:'F001-7',verified:true}];
 const rows=reconcile36(ex,local);
 assert.deepEqual(rows.map(x=>x.state),['Coincide','Duplicado / ambiguo','Duplicado / ambiguo','Otros conceptos por revisar','Moneda por conciliar','Otros conceptos por revisar','Solo archivo','Solo Mena']);
 const mismatch=reconcile36([ex[0]],[{...ex[0],total:11700,verified:true}]);assert.equal(mismatch[0].state,'Diferencia');
});
test('F3-11-R2 · registros de activos se reconocen por identidad, no solo correlativo',()=>{
 const d={sire:[{id:'A1',Tipo:'RCE',Documento:'Factura',Fecha:'2026-12-10',Factura:'F001-000001',Base:10000,IGV:1800,Total:11800,RucProveedor:party,Titular36:ruc}],purchase:[],vendor:[]};
 const actual=localRows36(d,'RCE',period,ruc);assert.equal(actual[0].verified,true);
 assert.equal(reconcile36(normalize(header+'\n'+row()),actual)[0].state,'Coincide');
 assert.equal(localRows36(d,'RCE',period,party)[0].verified,false);
});
