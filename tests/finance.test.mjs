import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execute } from "../lib/security.mjs";
import { today } from "../lib/catalog.mjs";
import { derive } from "../lib/views.mjs";
import { splitLines } from "../lib/money.mjs";
const Fecha = today();
function start(t) {
  const dir = mkdtempSync(join(tmpdir(), "mena04-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const Clave = "PruebasMena2026!";
  execute({ op: "setup", Clave }, "", dir);
  const login = execute({ op: "login", Usuario: "admin", Clave }, "", dir);
  let s = login.body;
  function act(k, data, op = "save", id, fail = false) {
    const { body } = execute(
      {
        k,
        data,
        op,
        id,
        site: s.me.site,
        sid: s.me.sid,
        version: s.db.version,
      },
      login.cookie,
      dir,
    );
    if (fail) {
      assert.ok(body.error);
      return body.error;
    }
    assert.ok(body.db, body.error);
    s = body;
    return s.db;
  }
  const rate = (Cambio) =>
    act("rates", { Fecha, Cambio, Fuente: "Prueba" }).rates[0].rateId;
  return { act, rate, db: () => s.db };
}
test("Asiento compuesto, rechazo atómico y reversión conjunta", (t) => {
  const { act, db } = start(t),
    base = db().journal.length;
  const Lineas = [
    { account: "101", side: "Debe", amount: "10" },
    { account: "104", side: "Debe", amount: "20" },
    { account: "501", side: "Haber", amount: "30" },
  ];
  const data = { Fecha, Concepto: "Capital", Lineas };
  act(
    "journal",
    { ...data, Lineas: Lineas.slice(0, 2) },
    "save",
    undefined,
    true,
  );
  let d = act("journal", data);
  assert.equal(d.journal.length, base + 2);
  const id = d.journal[0].id,
    parent = d.books[0].id;
  assert.equal(d.books[0].Total, 3000);
  d = act("journal", {}, "toggle", id);
  assert.equal(d.books[0].Revierte, parent);
  assert.equal(d.journal.length, base + 4);
  act("journal", {}, "toggle", id, true);
  act("period", { Responsable: "Admin", Periodo: Fecha.slice(0, 7) });
  act("journal", data, "save", undefined, true);
});
test("Venta USD, cambio de regla, cobro, ganancia y devolución", (t) => {
  const { act, db, rate } = start(t);
  const data = {
    Fecha,
    Paciente: db().pac[0].id,
    Documento: "Boleta",
    Detalle: [
      { product: db().prod.find((p) => p.Nombre === "Nilo negro").id, q: 1 },
    ],
    Moneda: "USD",
  };
  act("pos", data, "save", undefined, true);
  act("rules", { Regla: "goods", Cuenta: "7011" });
  const sale = act("pos", { ...data, TasaId: rate("3.60") }).sale[0];
  assert.equal(sale.saldoUSD, 5000);
  assert.equal(sale.Total, 18000);
  act("rules", { Regla: "goods", Cuenta: "701" });
  const TasaId = rate("3.80");
  act("sale", { TasaId, Yape: "51" }, "pay", sale.id, true);
  let d = act("sale", { TasaId, Yape: "50" }, "pay", sale.id);
  assert.equal(d.sale[0].Saldo, 0);
  assert.equal(d.pay[0].Ganancia, 1000);
  d = act("sale", { TasaId, Medio: "Yape" }, "refund", sale.id);
  assert.equal(d.pay[0].Ganancia, -1000);
  assert.ok(d.journal.some((j) => j.Debe === "7011" && j.Haber === "121"));
});
test("Compra USD y pago con pérdida realizada", (t) => {
  const { act, db, rate } = start(t);
  const doc = act("purchase", {
    Fecha,
    Proveedor: db().vendor[0].id,
    Factura: "F001-7654",
    Producto: db().prod.find((p) => p.Nombre === "Nilo negro").id,
    Cantidad: "2",
    Total: "100",
    Vence: Fecha,
    Moneda: "USD",
    TasaId: rate("3.6"),
  }).purchase[0];
  assert.equal(doc.Total, 36000);
  const d = act(
    "purchase",
    { TasaId: rate("3.8"), Transferencia: "100" },
    "pay",
    doc.id,
  );
  assert.equal(d.pay[0].Ganancia, -2000);
  assert.equal(d.purchase[0].saldoUSD, 0);
  assert.equal(derive(d).review.at(-1).Diferencia, 0);
});
test("Redondeo acumulado y líneas repetidas", () => {
  const lines = [
    { account: "101", amount: "0.01", side: "Debe" },
    { account: "104", amount: "0.01", side: "Debe" },
    { account: "501", amount: "0.02", side: "Haber" },
  ];

  assert.equal(
    splitLines(lines, 36000).reduce((s, l) => s + l.pen, 0),
    7,
  );
  lines[0].account = "104";
  assert.throws(() => splitLines(lines, 36000));
});
test("E04-R · devolución USD con cobro parcial cancela saldo pendiente", (t) => {
  const {act,db,rate}=start(t);
  const TasaId=rate('3.60');
  const sale=act('pos',{Fecha,Paciente:db().pac[0].id,Documento:'Boleta',Detalle:[{product:db().prod.find(p=>p.Nombre==='Nilo negro').id,q:1}],Moneda:'USD',TasaId}).sale[0];
  act('sale',{TasaId,Yape:'20'},'pay',sale.id);
  const d=act('sale',{TasaId,Medio:'Yape'},'refund',sale.id);
  assert.equal(d.sale[0].saldoUSD,0);
  assert.equal(d.sale[0].Saldo,0);
  assert.equal(d.sale[0].Estado,'Devuelta');
});
test("E04-R · devolución USD sin cobros elimina saldo en ambas monedas", (t) => {
  const {act,db,rate}=start(t);
  const TasaId=rate('3.60');
  const sale=act('pos',{Fecha,Paciente:db().pac[0].id,Documento:'Boleta',Detalle:[{product:db().prod.find(p=>p.Nombre==='Nilo negro').id,q:1}],Moneda:'USD',TasaId}).sale[0];
  const d=act('sale',{TasaId,Medio:'Yape'},'refund',sale.id);
  assert.equal(d.sale[0].saldoUSD,0);
  assert.equal(d.sale[0].Saldo,0);
});

test('E07-R · venta especial USD conserva precio público y saldo contable', t => {
 const {act,db,rate}=start(t);
 const p=act('prod',{Nombre:'Servicio USD',SKU:'E07-R-USD',Código:'E07-R-USD',Categoría:'Servicio',Precio:100,Costo:0,Stock:0,Imagen:'Sin foto',Unidad:'Servicio',Mayorista:72}).prod.find(p=>p.SKU==='E07-R-USD');
 const TasaId=rate('3.60');
 const d=act('pos',{Fecha,Paciente:db().pac[0].id,Documento:'Boleta',Detalle:[{product:p.id,q:1}],Moneda:'USD',TasaId,ListaPrecio:'Mayorista'});
 assert.equal(d.sale[0].Total,7200);assert.equal(d.sale[0].saldoUSD,2000);assert.equal(d.sale[0].Detalle[0].Precio,7200);assert.equal(d.prod.find(x=>x.id===p.id).Precio,10000);
 assert.equal(derive(d).review.at(-1).Diferencia,0);
});

test('E14 · mayor arrastra apertura y balance patrimonial incluye movimientos anteriores', t => {
 const {act,db}=start(t);
 const prior='2020-01-01', current='2020-02-01';
 act('journal',{Fecha:prior,Concepto:'Capital E14',Lineas:[{account:'101',side:'Debe',amount:'100'},{account:'501',side:'Haber',amount:'100'}]});
 act('journal',{Fecha:current,Concepto:'Depósito E14',Lineas:[{account:'104',side:'Debe',amount:'30'},{account:'101',side:'Haber',amount:'30'}]});
 const d=derive(db(),current,current);
 assert.equal(d.ledger.find(x=>x.Cuenta.startsWith('101 ·')).Saldo,7000);
 assert.equal(d.trial.find(x=>x.Código==='101').Apertura,10000);
 assert.equal(d.report.find(x=>x.Concepto==='Activos netos al cierre').Importe,10000);
 assert.equal(d.report.find(x=>x.Concepto==='Diferencia de ecuación patrimonial').Importe,0);
});

test("F2-04 · cierre con instantánea, motivo y bloqueo histórico",t=>{
 const {act,db}=start(t);
 const month="2020-02";
 const data={Fecha:"2020-01-01",Concepto:"Capital histórico",Lineas:[{account:"101",side:"Debe",amount:"10.01"},{account:"501",side:"Haber",amount:"10.01"}]};
 act("journal",data);
 const p=act("period",{Periodo:month,Responsable:"Admin"}).period.find(x=>x.Periodo===month);
 assert.equal(p.Historial[0].snapshot.balances.find(([c])=>c==="101")[1],1001);
 act("journal",data,"save",undefined,true);
 act("period",{},"toggle",p.id,true);
 act("period",{Motivo:"Corrección documentada"},"toggle",p.id);
 act("journal",data);
 act("period",{Motivo:"Conciliación revisada"},"toggle",p.id);
 const h=db().period.find(x=>x.id===p.id).Historial;
 assert.equal(h.length,3);
 assert.equal(h[0].snapshot.balances.find(([c])=>c==="101")[1],2002);
 assert.equal(h[2].snapshot.balances.find(([c])=>c==="101")[1],1001);
});
test("F2-04 · evidencia de cotización y cuenta bancaria por moneda",t=>{
 const {act,db}=start(t);
 const r=act("rates",{Fecha,Cambio:"3.6500",Fuente:"Simulación compra",Tipo:"Compra",Evidencia:"https://example.invalid/quote"}).rates[0];
 assert.equal(r.Tipo,"Compra");
 assert.equal(r.Evidencia,"https://example.invalid/quote");
 const data={Fecha,Concepto:"Aporte en dólares",Lineas:[{account:"10412",side:"Debe",amount:"15.01"},{account:"501",side:"Haber",amount:"15.01"}]};
 act("journal",data,"save",undefined,true);
 act("journal",{...data,Moneda:"USD",TasaId:r.rateId});
 assert.equal(db().bankUSD.amount,1501);
 assert.equal(db().bankUSD.book,5479);
 const j=db().journal[0];
 act("journal",{},"toggle",j.id);
 assert.equal(db().bankUSD.amount,0);
 assert.equal(db().bankUSD.book,0);
});
test("F2-04 · conciliación bancaria revela diferencia manual",t=>{
 const {act,db}=start(t);
 const prior=derive(db()).review.find(r=>r.Concepto==="Bancos · 104").Diferencia;
 act("journal",{Fecha,Concepto:"Aporte manual",Lineas:[{account:"104",side:"Debe",amount:"11.01"},{account:"501",side:"Haber",amount:"11.01"}]});
 assert.equal(derive(db()).review.find(r=>r.Concepto==="Bancos · 104").Diferencia,prior-1101);
});
test("F2-04 · pagos parciales USD conservan céntimos de la deuda",t=>{
 const {act,db,rate}=start(t);
 const TasaId=rate("3.3333");
 const sale=act("pos",{Fecha,Paciente:db().pac[0].id,Documento:"Boleta",Detalle:[{product:db().prod.find(p=>p.Nombre==="Nilo negro").id,q:1}],Moneda:"USD",TasaId}).sale[0];
 let accumulated=0;
 for(const amount of ["0.01","0.02"]){
   const d=act("sale",{TasaId,Yape:amount},"pay",sale.id);
   accumulated+=d.pay[0].Importe;
 }
 const pending=db().sale[0].saldoUSD;
 const d=act("sale",{TasaId,Yape:(pending/100).toFixed(2)},"pay",sale.id);
 assert.equal(d.sale[0].Saldo,0);
 assert.equal(d.sale[0].saldoUSD,0);
 assert.equal(accumulated+d.pay[0].Importe,sale.Total);
 assert.equal(derive(d).review.find(r=>r.Concepto==="Clientes · 121").Diferencia,0);
});
