import test from "node:test";
import assert from "node:assert/strict";
import { valuation,balanceAt } from "../lib/controls.mjs";
test("F2-04 · diferencia cambiaria sin realizar y saldos a fecha",()=>{
 const d={saldoUSD:10001,Saldo:36004};
 assert.deepEqual(valuation(d,38000,"Cobrar"),{projected:38004,gain:2000});
 assert.deepEqual(valuation(d,38000,"Pagar"),{projected:38004,gain:-2000});
 const journal=[{Fecha:"2020-01-01",Debe:"101",Haber:"501",Total:1001},{Fecha:"2020-02-01",Debe:"104",Haber:"101",Total:1}];
 assert.equal(balanceAt(journal,"2020-01-31").get("101"),1001);
 assert.equal(balanceAt(journal,"2020-02-01").get("101"),1000);
});
