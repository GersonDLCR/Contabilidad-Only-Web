import {bankPolicy31} from './treasury31.mjs';
import {bankOpen30} from "./treasury30.mjs";
import {bankFxBalance} from "./fx-audit.mjs";
import {ledgerType} from "./financial-statements.mjs";
import {workHistory} from "./work-more.mjs";
import {treasuryGuard} from "./treasury-more.mjs";
import {inventoryContext,recordInventory} from "./inventory-more.mjs";
import {pricingRows} from "./catalog-more.mjs";
import {effectivePrice} from "./catalog-pricing.mjs";
import {recordClosure,legacyNotes} from "./controls.mjs";
import { check, run } from "./core.mjs";
import { today, methods, accounts } from "./catalog.mjs";
import { save } from "./store.mjs";
import {
  decimal,
  soles,
  dollars,
  proportion,
  splitLines,
  usd,
} from "./money.mjs";
import { defaults } from "./finance-schema.mjs";
const all = (sql, query, ...args) =>
  sql
    .prepare(query)
    .all(...args)
    .map((r) => ({ ...r }));
const one = (sql, query, ...args) => sql.prepare(query).get(...args);
const insert = (sql, query, ...args) => sql.prepare(query).run(...args);
const activeRules = (sql) =>
  Object.fromEntries(
    all(sql, "SELECT rule,code FROM rules4 ORDER BY id").map((r) => [
      r.rule,
      r.code,
    ]),
  );
const fixed = (n) => (n / 100).toFixed(2);
const numericRate = (n) => (n / 10000).toFixed(4);
function validDay(d, day) {
  check(
    typeof day === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      !isNaN(Date.parse(day)) &&
      new Date(day).toISOString().slice(0, 10) === day,
    "Fecha inválida",
  );
  check(
    !d.period.some(
      (x) => x.Periodo >= day.slice(0, 7) && x.Estado === "Cerrado",
    ),
    "Periodo cerrado",
  );
}
function configure(sql, d, k, data, actor) {
  let id;
  if (k === "rates") {
    validDay(d, data.Fecha);
    const rate = decimal(data.Cambio, 4),
      source = String(data.Fuente || "").trim();
    check(
      rate >= 10000 &&
        rate <= 999999 &&
        source.length > 0 &&
        source.length <= 120,
      "Indica un cambio entre 1 y 99,9999 y su fuente",
    );
    const category=data.Tipo || "Referencial", evidence=String(data.Evidencia||"").trim();
    check(["Referencial","Compra","Venta"].includes(category),"Tipo de cotización inválido");
    check(evidence.length<=500 && (!evidence || /^https:\/\/[^\s]+$/.test(evidence)),"Usa una URL HTTPS como evidencia");
    id = insert(
      sql,
      "INSERT INTO rates4(day,rate,source,actor) VALUES(?,?,?,?)",
      data.Fecha,
      rate,
      source,
      actor,
    ).lastInsertRowid;
    insert(sql,"INSERT INTO rate_meta10 VALUES(?,?,?)",id,category,evidence);
  } else {
    const key = data.Regla,
      code = data.Cuenta;
    check(
      Object.hasOwn(defaults, key) &&
        typeof code === "string" &&
        code.startsWith(defaults[key][2]) &&
        d.chart.some((c) => c.Código === code),
      "Cuenta no compatible con la regla",
    );
    check(activeRules(sql)[key] !== code, "La cuenta ya está activa");
    id = insert(
      sql,
      "INSERT INTO rules4(rule,code,actor) VALUES(?,?,?)",
      key,
      code,
      actor,
    ).lastInsertRowid;
  }
  d.version++;
  insert(sql, "UPDATE control SET version=? WHERE id=1", d.version);
  return { id: k + "-" + id };
}
function context(sql, d, cmd) {
  const { k, op = "save", data = {}, id } = cmd;
  const fx = ["pay", "refund"].includes(op)
    ? one(sql, "SELECT * FROM foreign4 WHERE operation=?", id)
    : null;
  const ctx = { rule: activeRules(sql), allocate: proportion, paid: [],returnTotal:id=>one(sql,"SELECT COALESCE(SUM(base+tax),0) n FROM sale_note17 WHERE sale=?",id).n };
  if (op === "save" && ["pos", "quote"].includes(k)) {
    const tier = data.ListaPrecio || "Público";
    const source=cmd.source&&k==="pos"?d.quote.find(q=>q.id===cmd.source):null;
    const products=pricingRows(sql);
    ctx.price=(p,i)=>source?source.Detalle[i].Precio:effectivePrice(products(p),tier,data.Fecha);
  }
  if (op === "refund") {
    const origin = one(
      sql,
      "SELECT id FROM books4 WHERE source=? AND kind='Venta'",
      id,
    );
    if (origin)
      ctx.original = all(sql, "SELECT jid FROM parts4 WHERE book=?", origin.id)
        .map((x) => d.journal.find((j) => j.id === x.jid))
        .filter((j) => j.Debe === "121" || j.Haber === "201");
  }
  if(data.CuentaBancoPEN){
    check(!fx&&data.Moneda!=="USD"&&!data.CuentaBancoUSD&&["pos","sale","purchase","expense"].includes(k)&&["save","pay","advance15","advance17"].includes(op),"Cuenta PEN solo para movimiento compatible");
    ctx.penBank=one(sql,"SELECT id FROM bank_account16 WHERE id=? AND currency='PEN'",Number(data.CuentaBancoPEN));
    check(ctx.penBank,"Selecciona cuenta PEN de la sede");
  }
  if(data.CuentaBancoUSD)check((fx||data.Moneda==="USD")&&op!=="refund"&&["pos","sale","purchase","expense"].includes(k),"Cuenta USD solo para cobros o pagos por transferencia");
  if (!fx && data.Moneda !== "USD") {
    check(!data.Moneda || data.Moneda === "PEN", "Moneda no válida");
    return ctx;
  }
  check(
    fx ||
      (op === "save" && ["purchase", "pos", "journal", "expense"].includes(k)),
    "Moneda incompatible con el documento",
  );
  const day = fx ? today() : data.Fecha;
  validDay(d, day);
  const rate = one(
    sql,
    "SELECT * FROM rates4 WHERE id=? AND day=?",
    Number(data.TasaId || 0),
    day,
  );
  check(
    rate,
    "Registra o selecciona el tipo de cambio de la fecha de operación",
  );
  ctx.rate = rate;
  const tc = rate.rate;
  if (k === "journal") return ctx;
  if (fx) {
    const doc = d[k].find((a) => a.id === id);
    check(
      doc && doc.Fecha <= day,
      "No se puede liquidar antes de la fecha de origen",
    );
    ctx.left = op === "refund" ? fx.amount - fx.pending : fx.pending;
  } else if (k === "pos") {
    check(Array.isArray(data.Detalle), "Carrito inválido");
    const gross = data.Detalle.reduce(
      (s, l) => s + (d.prod.some(p => p.id === l.product) ? ctx.price(d.prod.find(p => p.id === l.product)) : 0) * l.q,
      0,
    );
    const amount = dollars(gross, tc),
      discount = decimal(data.Descuento || 0);
    check(amount > discount, "El descuento supera el total");
    ctx.originalAmount = ctx.left = amount - discount;
    ctx.rounding = soles(amount, tc) - gross;
    data.Descuento = fixed(soles(amount, tc) - soles(ctx.left, tc));
  } else {
    const field = k === "purchase" ? "Total" : "Importe";
    ctx.originalAmount = ctx.left = decimal(data[field]);
    data[field] = fixed(soles(ctx.left, tc));
  }
  const values = {};
  for (const m of methods) {
    values[m] = decimal(data[m] || 0);
    if (values[m]) data[m] = fixed(soles(values[m], tc));
  }
  if (k === "expense") values[data.Medio] = ctx.left;
  if (op === "refund") values[data.Medio] = ctx.left;
  if(data.CuentaBancoUSD){
    ctx.bank=one(sql,"SELECT id FROM bank_account16 WHERE id=? AND currency='USD'",Number(data.CuentaBancoUSD));
    check(ctx.bank&&values.Transferencia>0,"Selecciona una cuenta USD de esta sede y un importe de transferencia");
  }
  if (fx) ctx.originalAmount = Object.values(values).reduce((s, n) => s + n, 0);
  ctx.settle = (m, paid, doc, sign) => {
    const n = values[m];
    check(n > 0 && n <= ctx.left, "El pago supera el saldo en dólares");
    const carrying = proportion(doc.Saldo, n, ctx.left);
    check(carrying > 0, "El pago no alcanza un céntimo en libros");
    const sameRate =
      !fx ||
      (op !== "refund" && one(sql, "SELECT rate FROM rates4 WHERE id=?", fx.rate).rate === tc);
    const actual = sameRate ? carrying : soles(n, tc);
    const part = { actual, carrying, n, gain: (actual - carrying) * sign };
    if(ctx.bank&&m==="Transferencia"){
      part.bank=ctx.bank.id;part.sign=sign;
      if(sign<0)check(one(sql,"SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?",part.bank).n>=n,"Saldo USD bancario insuficiente");
    }
    ctx.left -= n;
    ctx.paid.push(part);
    return part;
  };
  return ctx;
}
export function post(sql, d, before, cmd, user, inventoryOptions={}) {
  const { k, op = "save", id, data = {} } = cmd;
  if (!inventoryOptions.advanced&&(k === "rates" || k === "rules")) {
    check(op === "save" && !id, "El historial es inmutable");
    return configure(sql, d, k, data, user.Usuario);
  }
  if (k === "chart")
    check(
      /^\d{2,10}$/.test(data.Código),
      "Usa entre 2 y 10 dígitos para la cuenta",
    );
  if (k === "period" && op === "save")
    check(/^\d{4}-(0[1-9]|1[0-2])$/.test(data.Periodo), "Mes inválido");
  let reason="";
  if(k==="period"&&!inventoryOptions.advanced) {
    reason=String(data.Motivo||"").trim();
    if(op==="toggle") check(reason.length>=10 && reason.length<=200,"Indica el motivo del cambio de cierre (10 a 200 caracteres)");
    else reason="Cierre inicial";
    check(user.Rol==="Administrador" || op==="save","Solo administración puede cambiar un cierre");
    const month=op==="save"?data.Periodo:d.period.find(p=>p.id===id)?.Periodo;
    if(op==="save") check(month<=today().slice(0,7),"No cierres un periodo futuro");
    check(!d.period.some(p=>p.Periodo>month && p.Estado==="Cerrado"),"Reabre primero el cierre posterior");
  }
  const ctx = Object.assign(context(sql, d, cmd),inventoryContext(sql,d,cmd,inventoryOptions)),
    portions = new Map();
  let result,
    reverse = null;
  if (k === "journal" && op === "save") {
    const lines = data.Lineas || [
      { account: data.Debe, side: "Debe", amount: data.Total },
      { account: data.Haber, side: "Haber", amount: data.Total },
    ];
    check(new Set(lines.map(l=>ledgerType(String(l.account||"")))).size===1,"No mezcles cuentas financieras, de orden y analíticas en el mismo asiento");
    for (const line of lines) {
      check(line.account!=="10411" || !ctx.rate,"La cuenta bancaria 10411 se registra en PEN");
      check(line.account!=="10412" || !!ctx.rate,"La cuenta bancaria 10412 se registra en USD");
    }
    const pairs = splitLines(lines, ctx.rate?.rate || 10000);
    ctx.originalAmount = ctx.rate ? 0 : null;
    for (const piece of pairs) {
      const r = run(
        d,
        {
          k,
          data: {
            Fecha: data.Fecha,
            Concepto: data.Concepto,
            Debe: piece.Debe,
            Haber: piece.Haber,
            Total: fixed(piece.pen),
          },
        },
        user,
      );
      result ??= r;
      if (ctx.rate) {
        ctx.originalAmount += piece.amount;
        portions.set(r.id, piece.amount);
      }
    }
  } else if (k === "journal" && op === "toggle") {
    const ref = one(sql, "SELECT book FROM parts4 WHERE jid=?", id);
    check(ref, "Asiento no encontrado");
    reverse = ref.book;
    const parent = one(sql, "SELECT * FROM books4 WHERE id=?", reverse);
    if (parent.rate) {
      ctx.rate = { id: parent.rate };
      ctx.originalAmount = parent.original;
    }
    for (const l of all(sql, "SELECT * FROM parts4 WHERE book=?", reverse)) {
      const prev = run(d, { k, op, id: l.jid }, user);
      result ??= prev;
      if (l.foreign_amount) portions.set(prev.Reversión, l.foreign_amount);
    }
  } else result = run(d, cmd, user, ctx);
  if(inventoryOptions.cashFund31){
    const t=d.cash.find(c=>c.Estado==="Abierto"),old=before.cash.find(c=>c.id===t?.id);
    check(t&&old&&one(sql,"SELECT turn FROM cash_turn16 WHERE turn=?",t.id),"Requiere turno controlado");
    const delta=d.journal.slice(0,d.journal.length-before.journal.length).reduce((n,j)=>n+(j.Debe==="101"?j.Total:0)-(j.Haber==="101"?j.Total:0),0);
    check(delta<0,"Desembolso de caja inválido");t.Esperado+=delta;
  }
  treasuryGuard(sql,d,before,cmd,user,inventoryOptions);
  save(sql, d, before);
  recordInventory(sql,d,before,cmd,result,ctx);
  workHistory(sql,d,before,cmd,user);
  if(k==="period"&&!inventoryOptions.advanced) recordClosure(sql,d,result,user.Usuario,reason);
  const posted = d.journal
    .slice(0, d.journal.length - before.journal.length)
    .reverse();
  if (ctx.rate) {
    if (["pos", "purchase", "expense"].includes(k) && op === "save")
      insert(
        sql,
        "INSERT INTO foreign4 VALUES(?,?,?,?)",
        result.id,
        ctx.rate.id,
        ctx.originalAmount,
        ctx.left,
      );
    else if (op === "pay" || op === "refund")
      insert(
        sql,
        "UPDATE foreign4 SET pending=? WHERE operation=?",
        op === "refund" ? 0 : ctx.left,
        id,
      );
    for (const p of ctx.paid) {
      insert(
        sql,
        "INSERT INTO settlements4 VALUES(?,?,?,?,?)",
        p.payment,
        ctx.rate.id,
        p.n,
        p.carrying,
        p.gain,
      );
    }
  }
  if(bankPolicy31(sql).required&&!ctx.rate&&["pos","sale","purchase","expense"].includes(k)&&["save","pay","advance15","advance17"].includes(op)&&posted.some(j=>(j.Debe==="104")!==(j.Haber==="104")))check(ctx.penBank,"Política de sede exige cuenta PEN individual");
  if(ctx.penBank)check(posted.length>0,"Sin movimiento de banco para asignar");
  if (posted.length) {
    const kind = ctx.advanced?.kind || (op==="return17"?"Nota de crédito cliente":op==="advance17"?"Anticipo cliente":op==="apply17"?"Aplicación crédito cliente":op==="return15"?"Nota de crédito proveedor":op==="advance15"?"Anticipo proveedor":op==="refundCredit29"?"Reembolso proveedor":op==="applyCredit15"?"Aplicación crédito proveedor":reverse
      ? "Reversión"
      : op === "refund"
        ? "Devolución"
        : op === "pay"
          ? k === "sale"
            ? "Cobro"
            : "Pago"
          : {
              pos: "Venta",
              purchase: "Compra",
              journal: "Manual",
              expense: "Gasto",
              prod: "Inventario inicial",
              adjust: "Ajuste",
              commission: "Comisión",
              asset: op === "toggle" ? "Depreciación" : "Activo",
              fund: "Transferencia",
              cash: "Fondo inicial",
            }[k] || k);
    const book = "AS-" + posted[0].id.split("-").at(-1);
    insert(
      sql,
      "INSERT INTO books4 VALUES(?,?,?,?,?,?,?)",
      book,
      result.id,
      kind,
      user.Usuario,
      ctx.rate?.id || null,
      ctx.originalAmount ?? null,
      reverse,
    );
    for(const p of ctx.paid)if(p.bankJid)portions.set(p.bankJid,p.n);
    for (const part of posted)
      insert(
        sql,
        "INSERT INTO parts4 VALUES(?,?,?)",
        part.id,
        book,
        portions.get(part.id) || null,
      );
    for(const p of ctx.paid)if(p.bankJid){bankOpen30(sql,p.bank,posted.find(j=>j.id===p.bankJid).Fecha);insert(sql,"INSERT INTO bank_link16 VALUES(?,?,?,?,?)",p.bankJid,p.bank,p.sign*p.n,p.sign*p.actual,user.Usuario);}
    if(ctx.penBank){
      const legs=posted.filter(j=>(j.Debe==="104")!==(j.Haber==="104"));
      check(legs.length===1,"La selección PEN requiere exactamente una transferencia en la operación");
      const j=legs[0],n=(j.Debe==="104"?1:-1)*j.Total;
      bankOpen30(sql,ctx.penBank.id,j.Fecha);
      if(n<0)check(one(sql,"SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?",ctx.penBank.id).n>=-n,"Saldo asignado PEN insuficiente");
      insert(sql,"INSERT INTO bank_link16 VALUES(?,?,?,?,?)",j.id,ctx.penBank.id,n,n,user.Usuario);
    }
  }
  return result;
}
export function decorate(sql, d, rights) {
  const rates = all(sql, "SELECT * FROM rates4 ORDER BY id DESC");
  const meta = new Map(all(sql,"SELECT * FROM rate_meta10").map(r=>[r.rate,r]));
  const rateMap = new Map(rates.map((r) => [r.id, numericRate(r.rate)]));
  if (
    rights.rates.length ||
    rights.pos.length ||
    rights.sale.length ||
    rights.purchase.length ||
    rights.expense.length ||
    rights.journal.length
  )
    d.rates = rates.map((r) => ({
      id: "TC-" + r.id,
      Fecha: r.day,
      Cambio: rateMap.get(r.id),
      Fuente: r.source,
      Tipo: meta.get(r.id)?.category || "Referencial",
      ...(rights.rates.length ? {Evidencia:meta.get(r.id)?.evidence || ""} : {}),
      ...(rights.rates.length ? { Usuario: r.actor } : {}),
      rateId: r.id,
    }));
  const original = new Map(
    all(sql, "SELECT * FROM foreign4").map((x) => [x.operation, x]),
  );
  for (const r of [...d.sale, ...d.purchase, ...d.expense, ...d.doc]) {
    const f = original.get(r.Venta || r.id);
    r.Moneda = f ? "USD" : "PEN";
    if (f)
      Object.assign(r, {
        Cambio: rateMap.get(f.rate),
        "Importe original": usd(f.amount),
        "Pendiente USD": usd(f.pending),
        saldoUSD: f.pending,
      });
  }
  const pay = new Map(
    all(sql, "SELECT * FROM settlements4").map((x) => [x.payment, x]),
  );
  for (const r of d.pay) {
    const p = pay.get(r.id);
    if (p)
      Object.assign(r, {
        Moneda: "USD",
        Cambio: rateMap.get(p.rate),
        "Importe original": usd(p.amount),
        Ganancia: p.gain,
      });
  }
  if (rights.rules.length) {
    const active = new Set();
    d.rules = all(sql, "SELECT * FROM rules4 ORDER BY id DESC").map((x) => {
      const old = active.has(x.rule);
      active.add(x.rule);
      return {
        id: "RG-" + x.id,
        Regla: defaults[x.rule][0],
        Cuenta: x.code,
        Usuario: x.actor,
        Vigencia: old ? "Anterior" : "Activa",
        Registro: x.stamp + " UTC",
        key: x.rule,
      };
    });
  }
  if (rights.journal.length) {
    const parts = all(sql, "SELECT * FROM parts4"),
      books = all(sql, "SELECT * FROM books4 ORDER BY rowid DESC");
    const byId = new Map(parts.map((x) => [x.jid, x]));
    const group = new Map();
    for (const r of d.journal) {
      const detail = byId.get(r.id);
      if (!detail) continue;
      r.Comprobante = detail.book;
      if (detail.foreign_amount) r.USD = usd(detail.foreign_amount);
      if (!group.has(detail.book)) group.set(detail.book, []);
      group.get(detail.book).push(r);
    }
    if (rights.books.length)
      d.books = books.map((b) => {
        const rows = group.get(b.id) || [];
        return {
          id: b.id,
          Fecha: rows[0]?.Fecha,
          Comprobante: b.id,
          Origen: b.source,
          Tipo: b.kind,
          Usuario: b.actor,
          Moneda: b.rate ? "USD" : "PEN",
          Cambio: rateMap.get(b.rate),
          "Importe original": b.original ? usd(b.original) : undefined,
          Total: rows.reduce((s, x) => s + x.Total, 0),
          Revierte: b.reverse_of || undefined,
          Estado: rows[0]?.Reversión ? "Revertido" : "Contabilizado",
        };
      });
  }
  if(rights.period.length) {
    const events=all(sql,"SELECT * FROM closures10 ORDER BY id DESC");
    for(const p of d.period) p.Historial=events.filter(e=>e.period===p.Periodo).map(e=>({...e,snapshot:JSON.parse(e.snapshot)}));
  }
  if(rights.journal.length) {
    d.bankUSD=bankFxBalance(sql,d);
  }
  for (const c of d.chart)
    if (accounts[c.Código]) { c.Clase = "Cuenta interna E03"; c.Revisión=legacyNotes[c.Código] || "Revisar equivalencia y nivel de detalle PCGE"; }
}
