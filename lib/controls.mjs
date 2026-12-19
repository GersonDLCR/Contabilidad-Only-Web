import { soles } from "./money.mjs";
const check=(condition,message)=>{if(!condition)throw Error(message);};

export const controlsDDL = [
  "CREATE TABLE rate_meta10(rate INTEGER PRIMARY KEY REFERENCES rates4(id), category TEXT NOT NULL CHECK(category IN ('Referencial','Compra','Venta')), evidence TEXT NOT NULL) STRICT",
  "CREATE TABLE closures10(id INTEGER PRIMARY KEY, period TEXT NOT NULL REFERENCES period(Periodo), state TEXT NOT NULL CHECK(state IN ('Cerrado','Abierto')), actor TEXT NOT NULL, reason TEXT NOT NULL, stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, snapshot TEXT NOT NULL) STRICT",
];
export function installControls(sql,qualify) {
  for (const stmt of controlsDDL) sql.exec(qualify(stmt));
}
export function balanceAt(journal,to="") {
  const balances=new Map();
  for(const j of journal) {
    if(to && j.Fecha>to) continue;
    for(const [code,sign] of [[j.Debe,1],[j.Haber,-1]]) {
      const value=(balances.get(code)||0)+sign*j.Total;
      check(Number.isSafeInteger(value),"Saldo contable fuera de rango");
      balances.set(code,value);
    }
  }
  return balances;
}
export function periodSnapshot(d,period) {
  // ISO dates are validated on posting. Month prefix includes every day.
  const rows=d.journal.filter(j=>j.Fecha.slice(0,7)<=period);
  const balances=balanceAt(rows);
  const entries=rows.filter(j=>j.Fecha.startsWith(period+"-"));
  const total=entries.reduce((n,j)=>n+j.Total,0);
  check(Number.isSafeInteger(total),"Total del periodo fuera de rango");
  return {period,entries:entries.length,debits:total,credits:total,
    balances:[...balances].sort(([a],[b])=>a.localeCompare(b))};
}
export function recordClosure(sql,d,result,actor,reason) {
  sql.prepare("INSERT INTO closures10(period,state,actor,reason,snapshot) VALUES(?,?,?,?,?)")
    .run(result.Periodo,result.Estado,actor,reason,JSON.stringify(periodSnapshot(d,result.Periodo)));
}
export function valuation(doc,rate,kind) {
  check(Number.isSafeInteger(doc.saldoUSD) && doc.saldoUSD>=0 && Number.isSafeInteger(doc.Saldo) && doc.Saldo>=0,"Saldo inválido");
  const projected=soles(doc.saldoUSD,rate);
  return { projected, gain:(projected-doc.Saldo)*(kind==="Cobrar"?1:-1) };
}
// Analíticas internas mantenidas por compatibilidad. Esta clasificación no certifica PCGE.
export const legacyNotes = {
  "104":"Agrupa transferencias. Separar cuentas bancarias en E10.",
  "105":"Billeteras digitales; revisar equivalencia con efectivo y bancos.",
  "168":"Tarjetas por liquidar; revisar clasificación de derechos de cobro.",
  "331":"Equipos heredados; revisar clasificación de activos.",
  "461":"Reembolsos pendientes; revisar clasificación de obligaciones.",
  "631":"Gastos heredados; revisar naturaleza de servicios.",
};
