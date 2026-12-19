import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
// Synthetic microbenchmark, not a business database or full workload.
const db=new DatabaseSync(':memory:');
try{
 db.exec('CREATE TABLE move(Concepto TEXT,Producto TEXT,Almacén TEXT,Cambio INTEGER); CREATE INDEX move_producto ON move(Producto); BEGIN');
 const insert=db.prepare('INSERT INTO move VALUES(?,?,?,?)');
 for(let i=0;i<100000;i++)insert.run('OP-'+Math.floor(i/5),'P-'+(i%100),'A-'+(i%4),i%2?1:-1);
 db.exec('COMMIT; ANALYZE');
 const q='SELECT SUM(Cambio) n FROM move WHERE Concepto=? AND Producto=? AND Almacén=?',args=['OP-100','P-0','A-0'];
 function sample(){
  const plan=db.prepare('EXPLAIN QUERY PLAN '+q).all(...args).map(x=>x.detail),stmt=db.prepare(q);
  const value=stmt.get(...args).n;
  const start=performance.now();
  for(let i=0;i<1000;i++)stmt.get(...args);
  return {plan,value,ms:Number((performance.now()-start).toFixed(2))};
 }
 const before=sample();
 db.exec('CREATE INDEX move_concept_prod_warehouse22 ON move(Concepto,Producto,Almacén); ANALYZE');
 const after=sample();
 assert.equal(before.value,after.value);assert(after.plan.some(x=>x.includes('move_concept_prod_warehouse22')));
 console.log(JSON.stringify({rows:100000,queries:1000,before,after,scope:'Microbenchmark sintético en memoria; tiempos no garantizados.'},null,2));
}finally{db.close();}
