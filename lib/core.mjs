import { nextLocalSeries } from "./tax.mjs";
import {
  modules,
  methods,
  accounts,
  today,
  cents,
  allowed,
  stages,
} from "./catalog.mjs";
import { scryptSync, randomBytes } from "node:crypto";
export const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
export function initial() {
  const db = { version: 0, n: 0 };
  for (const k of Object.keys(modules)) db[k] = [];
  for (const [Código, Nombre] of Object.entries(accounts))
    db.chart.push({ Código, Nombre, id: Código });
  return db;
}
const media = {
  Efectivo: "101",
  Yape: "105",
  Plin: "105",
  Tarjeta: "168",
  Transferencia: "104",
};
const minutes = value => Number(value.slice(0,2))*60 + Number(value.slice(3,5));
const professionalKey = value => value.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
export const net = (n) => Math.round((n * 100) / 118);
export function run(
  db,
  { k, op = "save", id, data = {}, source },
  actor = { Rol: "Administrador", Usuario: "demo" },
  ctx = {},
) {
  check(Object.hasOwn(modules, k) && allowed(actor.Rol, k), "Sin permiso");
  const rule = ctx.rule || {};
  const mod = modules[k],
    find = (key, ref) => db[key].find((x) => x.id === ref);
  const add = (key, item) => {
    const r = {
      id: key.toUpperCase() + "-" + String(++db.n).padStart(4, "0"),
      ...item,
    };
    db[key].unshift(r);
    return r;
  };
  let old = find(k, id),
    r = {},
    date = today();
  function open(day) {
    check(
      !db.period.some(
        (x) => x.Periodo >= day.slice(0, 7) && x.Estado === "Cerrado",
      ),
      "Periodo cerrado",
    );
  }
  function entry(Concepto, Debe, Haber, Total, Fecha = date) {
    if (!Total) return;
    open(Fecha);
    check(
      Debe !== Haber &&
        Number.isSafeInteger(Total) && Total > 0 &&
        [Debe, Haber].every((c) => db.chart.some((x) => x.Código === c)),
      "Revisa las cuentas y el importe",
    );
    return add("journal", { Fecha, Concepto, Debe, Haber, Total });
  }
  const central = db.warehouse.at(-1)?.id;
  const heldAt=(p,w)=>ctx.reservedAt?ctx.reservedAt(p,w):(w===central?p.Reserva:0);
  function movement(p, n, Concepto, loc = central) {
    check(db.warehouse.some(w => w.id === loc), "Almacén inválido");
    check(p.Categoría !== "Servicio", "Los servicios no manejan stock");
    check(Number.isSafeInteger(n) && Number.isSafeInteger(p.Stock + n) && Number.isSafeInteger((p.Stock + n) * p.Costo), "Valor fuera de rango");
    check((p.ubicación?.[loc] || 0) + n >= heldAt(p,loc) && p.Stock + n >= p.Reserva, "Stock disponible insuficiente en el almacén de origen");
    p.ubicación ??= {};
    p.ubicación[loc] = (p.ubicación[loc] || 0) + n;
    check(
      p.ubicación[loc] >= heldAt(p,loc),
      "Stock disponible insuficiente en el almacén de origen",
    );
    check(p.Categoría !== "Servicio", "Los servicios no manejan stock");
    p.Stock += n;
    check(Number.isSafeInteger(p.Stock * p.Costo), "Valor fuera de rango");
    check(
      p.Stock >= p.Reserva,
      "Stock disponible insuficiente para " + p.Nombre,
    );
    add("move", {
      Fecha: date,
      Almacén: loc,
      Producto: p.id,
      Concepto,
      Cambio: n,
      Stock: p.Stock,
      Valor: p.Stock * p.Costo,
    });
  }
  const cash = db.cash.find((x) => x.Estado === "Abierto");
  function pay(a, sign, account, values) {
    for (const m of methods) {
      const paid = Number(values[m] || 0);
      const fx = ctx.settle && paid ? ctx.settle(m, paid, a, sign) : null;
      const amount = fx?.carrying ?? paid;
      const actual = fx?.actual ?? amount;
      check(
        Number.isSafeInteger(amount) && amount >= 0 && amount <= a.Saldo,
        "Pago mayor que el saldo o importe inválido",
      );
      if (!amount) continue;
      if (m === "Efectivo") {
        check(cash, "Abre un turno de caja antes de operar en efectivo");
        cash.Esperado += actual * sign;
      }
      a.Saldo -= amount;
      const payment = add("pay", {
        Fecha: date,
        Referencia: a.id,
        Medio: m,
        Importe: actual * sign,
        Estado: m === "Efectivo" ? "En caja" : "Pendiente",
        Turno: m === "Efectivo" ? cash.id : "",
      });
      if (fx?.bank) {
        fx.payment = payment.id;
        fx.bankJid=entry(a.id+" · transferencia USD",sign>0?"10412":account,sign>0?account:"10412",actual).id;
        if(fx.gain>0)entry(a.id+" · ganancia de cambio",account,rule.gain,fx.gain);
        if(fx.gain<0)entry(a.id+" · pérdida de cambio",rule.loss,account,-fx.gain);
        continue;
      }
      if (fx) {
        fx.payment = payment.id;
        if (fx.gain > 0)
          entry(a.id + " · ganancia de cambio", media[m], rule.gain, fx.gain);
        if (fx.gain < 0)
          entry(a.id + " · pérdida de cambio", rule.loss, media[m], -fx.gain);
      }
      entry(
        a.id + " · " + m,
        sign > 0 ? media[m] : account,
        sign > 0 ? account : media[m],
        amount,
      );
    }
    a.Estado = a.Saldo ? "Pendiente" : "Pagada";
  }
  function issue(a, refund = false) {
    const prefix = refund
      ? "NC01"
      : a.Documento === "Factura"
        ? "F001"
        : a.Documento === "Boleta"
          ? "B001"
          : "T001";
    add("doc", {
      Fecha: date,
      Venta: a.id,
      Serie: nextLocalSeries(db.doc, prefix),
      Documento: refund ? "Nota de crédito" : a.Documento,
      Total: a.Total * (refund ? -1 : 1),
      Estado: "Borrador",
    });
  }
  function order(a, rx, day, extra = {}) {
    check(day >= a.Fecha, "Entrega anterior a la venta");
    if (rx)
      check(
        find("rx", rx)?.Paciente === a.Paciente,
        "La receta debe pertenecer al paciente",
      );
    check(
      !db.order.some((o) => o.Venta === a.id) && a.Estado !== "Devuelta",
      "Venta ya vinculada o devuelta",
    );
    return add("order", {
      ...extra,
      Venta: a.id,
      Receta: rx,
      Entrega: day,
      Paciente: a.Paciente,
      Estado: stages[0],
    });
  }
  if(ctx.advanced){
    const a=ctx.advanced;for(const l of a.entries)entry(l.Concepto,l.Debe,l.Haber,l.Total,l.Fecha);
    if(a.asset){const plan=a.asset,item=find("asset",plan.id);check(item&&!item[plan.month]&&item.Depreciación+plan.amount<=item.Costo,"Depreciación inválida");item.Depreciación+=plan.amount;item[plan.month]=plan.amount;}
    r={id:a.operation};
  }else if(ctx.workMaterial){
    const a=ctx.workMaterial,p=find("prod",a.product);movement(p,-a.quantity,a.ref,a.warehouse);entry(a.ref,a.kind==="lab"?"691":"634","201",a.cost);r={id:a.ref};
  }else if(ctx.workBill){
    const a=ctx.workBill;entry(a.ref,a.kind==="lab"?"633":"634","421",a.amount);r={id:a.ref};
  }else if(ctx.workPayment){
    const a=ctx.workPayment;entry(a.ref,"421","104",a.amount);r={id:a.ref};
  }else if(k==="sale"&&op==="advance17"&&ctx.customerAdvance){
    const a=ctx.customerAdvance;entry(a.operation,"104","122",a.amount);r={id:a.operation};
  } else if(k==="sale"&&op==="apply17"&&ctx.customerApply){
    const a=ctx.customerApply;check(old&&old.Saldo>=a.amount,"Saldo insuficiente");
    entry(a.operation,"122","121",a.amount);old.Saldo-=a.amount;old.Estado=old.Saldo?"Pendiente":"Pagada";r={id:a.operation};
  } else if(k==="sale"&&op==="return17"&&ctx.customerReturn){
    const a=ctx.customerReturn,p=find("prod",a.product);
    check(old&&old.Saldo>=a.applied&&p,"Venta o saldo inválido");
    let debt=a.applied;
    for(const [account,total] of [[a.income_account,a.base],[a.tax_account,a.tax]]){
      const n=Math.min(debt,total);entry(a.operation,account,"121",n);debt-=n;
      entry(a.operation,account,"122",total-n);
    }
    if(a.physical){
      movement(p,a.quantity,a.operation,a.warehouse);
      entry(a.operation,"201",a.cost_account,a.cost);
      const diff=p.Costo*a.quantity-a.cost;
      if(diff)entry(a.operation+" · ajuste costo",diff>0?"201":"631",diff>0?"591":"201",Math.abs(diff));
    }
    old.Saldo-=a.applied;old.Estado=a.fully?"Devuelta":old.Saldo?"Pendiente":"Pagada";
    if(a.fully&&a.cancelOrder)for(const o of db.order)if(o.Venta===old.id)o.Estado="Cancelada";
    const doc=add("doc",{Fecha:date,Venta:old.id,Serie:nextLocalSeries(db.doc,"NC01"),Documento:"Nota de crédito",Total:-a.gross,Estado:"Borrador"});
    r={id:a.operation,note:doc.id};
  } else if(k==="purchase"&&op==="refundCredit29"&&ctx.supplierRefund){
    const a=ctx.supplierRefund;entry(a.operation,"104","422",a.amount);r={id:a.operation};
  } else if(k==="purchase"&&op==="advance15"&&ctx.supplierAdvance){
    const a=ctx.supplierAdvance;entry(a.operation,"422","104",a.amount);r={id:a.operation};
  } else if(k==="purchase"&&op==="applyCredit15"&&ctx.supplierApplication){
    const a=ctx.supplierApplication;
    check(old&&a.amount>0&&old.Saldo>=a.amount,"Saldo insuficiente");
    entry(a.operation,"421","422",a.amount);
    old.Saldo-=a.amount;old.Estado=old.Saldo?"Pendiente":"Pagada";r={id:a.operation};
  } else if(k==="purchase"&&op==="return15"&&ctx.purchaseReturn){
    const a=ctx.purchaseReturn,p=find("prod",a.product);
    check(old&&old.Saldo>=a.applied&&p,"Compra o saldo inválido");
    const current=p.Costo*a.quantity;
    movement(p,-a.quantity,a.operation,a.warehouse);
    // Split the credit note between payable cancellation and supplier credit.
    // Reverse the original IGV and net carrying amount, then reconcile current average.
    let payable=a.applied;
    for(const [account,total] of [["201",a.base],[a.tax,a.gross-a.base]]){
      const part=Math.min(payable,total);entry(a.operation,"421",account,part);payable-=part;
      entry(a.operation,"422",account,total-part);
    }
    const diff=a.base-current;
    if(diff)entry(a.operation+" · ajuste costo",diff>0?"201":"631",diff>0?"591":"201",Math.abs(diff));
    old.Saldo-=a.applied;old.Estado=old.Saldo?"Pendiente":"Pagada";r={id:a.operation};
  } else if (op === "save") {
    check(
      mod.fields && (!id || (old && mod.editable)),
      "El registro está protegido",
    );
    for (const [f, type] of Object.entries(mod.fields)) {
      const t = type.replace("?", ""),
        v = data[f] ?? "";
      if (
        id &&
        ((k === "prod" && ["Stock", "Costo", "Categoría"].includes(f)) ||
          (k === "order" && f === "Venta"))
      ) {
        r[f] = old[f];
        continue;
      }
      if (t === "items") {
        check(
          Array.isArray(v) && v.length && v.length <= 100,
          "Agrega productos",
        );
        continue;
      }
      const s = String(v).trim();
      check(s.length <= 500 && (s || type.endsWith("?")), "Revisa " + f);
      if (!s && !["qty", "$"].includes(t)) {
        r[f] = "";
        continue;
      }
      if (t === "date")
        check(
          /^\d{4}-\d{2}-\d{2}$/.test(s) &&
            !isNaN(Date.parse(s)) &&
            new Date(s).toISOString().slice(0, 10) === s,
          "Fecha inválida",
        );
      if (t.startsWith("@")) check(find(t.slice(1), s), "Selecciona " + f);
      if (t.includes("/")) check(t.split("/").includes(s), "Opción incorrecta");
      if (["$", "positive", "qty", "decimal", "axis", "percent"].includes(t)) {
        let n = Number(s);
        check(
          Number.isFinite(n) &&
            Math.abs(n) <= 1000000 &&
            (t === "decimal" || n >= 0) &&
            (!["qty", "axis"].includes(t) || Number.isInteger(n)) &&
            (t !== "axis" || n <= 180) &&
            (t !== "percent" || n <= 100),
          "Valor inválido en " + f,
        );
        if (["$", "positive"].includes(t)) n = cents(s);
        check(
          !["positive", "qty"].includes(t) || type.endsWith("?") || n > 0,
          "Debe ser positivo · " + f,
        );
        r[f] = n;
      } else r[f] = s;
    }
    date = r.Fecha || date;
    if (
      [
        "pos",
        "purchase",
        "expense",
        "journal",
        "asset",
        "adjust",
        "cash",
      ].includes(k)
    )
      open(date);
    if (["prod", "chart", "user", "budget", "purchase", "period"].includes(k)) {
      const unique = {
        prod: ["SKU"],
        chart: ["Código"],
        user: ["Usuario"],
        budget: ["Categoría", "Periodo"],
        purchase: ["Proveedor", "Factura"],
        period: ["Periodo"],
      }[k];
      check(
        !db[k].some((x) => x !== old && unique.every((f) => x[f] === r[f])),
        "Ya existe ese registro",
      );
    }
    if (k === "attendance") {
      const validTime = v => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
      check(validTime(r.Entrada) && (!r.Salida || validTime(r.Salida)), "Hora de asistencia inválida");
      check(!r.Salida || r.Salida > r.Entrada, "Salida debe ser posterior a entrada");
      check(!db.attendance.some(a => a !== old && a.Empleado === r.Empleado && a.Fecha === r.Fecha), "Asistencia duplicada");
    }
    if (k === "commission") {
      check(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(r.Periodo) && r.Periodo <= date.slice(0,7), "Periodo de comisión inválido");
      check(!db.commission.some(a => a.Empleado === r.Empleado && a.Periodo === r.Periodo), "Comisión ya liquidada");
      open(date);
      check(r.Medio !== "Efectivo" || cash, "Abre un turno de caja antes de operar en efectivo");
      const base = db.sale.filter(s => s.Vendedor === r.Empleado && s.Estado !== "Devuelta" && s.Fecha.startsWith(r.Periodo)).reduce((a,b) => a+b.Total-(ctx.returnTotal?.(b.id)||0),0);
      check(Number.isSafeInteger(base) && Math.round(base * find("staff",r.Empleado).Tasa / 100) > 0, "Sin comisión para este periodo");
    }
    if (k === "vendor") {
      const normalize = v => String(v || "").replace(/\s+/g, "").toUpperCase();
      check(!r.Documento || !db.vendor.some(v => v !== old && normalize(v.Documento) === normalize(r.Documento)), "Documento de proveedor duplicado");
      check(!r.Correo || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.Correo), "Correo de proveedor inválido");
    }
    if (k === "purchase") {
      r.Factura = r.Factura.replace(/\s+/g, "").toUpperCase();
      check(/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(r.Factura), "Referencia de compra inválida");
      check(!methods.some(m => r[m] > 0 && m === "Efectivo") || cash, "Abre un turno de caja antes de operar en efectivo");
      check(!db.purchase.some(x => x.Proveedor === r.Proveedor && x.Factura.replace(/\s+/g, "").toUpperCase().replace(/^([A-Z0-9]+)-0+(\d+)$/,"$1-$2") === r.Factura.replace(/^([A-Z0-9]+)-0+(\d+)$/,"$1-$2")), "Factura de proveedor duplicada");
      check(r.Vence >= r.Fecha, "Vencimiento anterior a la compra");
      check(find("prod", r.Producto).Categoría !== "Servicio", "La recepción requiere un producto de inventario");
      check(db.warehouse.some(w => w.id === (data.Almacén || central)), "Almacén inválido");
      check(methods.reduce((n,m) => n + Number(r[m] || 0), 0) <= r.Total, "Pago mayor que el total de compra");
    }
    if (k === "warehouse")
      check(
        !db.warehouse.some((w) => w !== old && w.Nombre === r.Nombre),
        "Almacén duplicado",
      );
    if (k === "user") {
      check(r.Clave.length >= 8, "Usa 8 caracteres o más");
      r.salt = randomBytes(16).toString("hex");
      r.hash = scryptSync(r.Clave, r.salt, 32).toString("hex");
      delete r.Clave;
      r.Estado = "Activo";
    }
    if (k === "agenda" && old) check(!["Atendida", "Cancelada"].includes(old.Estado), "Cita cerrada");
    if (k === "agenda") {
      check(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.Hora), "Hora inválida");
      if(!ctx.agendaValidated)check(r.Hora <= "23:30", "La cita de 30 minutos debe finalizar el mismo día");
    }
    if (k === "rx") {
      check(!r.Control || r.Control >= r.Fecha, "Control anterior a la receta");
      for (const side of ["OD", "OI"]) {
        const cylinder = r[side+" Cilindro"];
        check(!cylinder || /^[-+]?\d+(\.\d+)?$/.test(cylinder), "Cilindro inválido");
        check(!Number(cylinder) || r[side+" Eje"] !== "", "Indica el eje del cilindro");
      }
    }
    if (k === "clinical") check(!r.Control || r.Control >= r.Fecha, "Control anterior a la atención");
    if (k === "agenda" && !ctx.agendaValidated && r.Estado !== "Cancelada")
      check(
        !db.agenda.some(
          (x) =>
            x !== old &&
            x.Fecha === date &&
            Math.abs(minutes(x.Hora) - minutes(r.Hora)) < 30 &&
            (professionalKey(x.Profesional) === professionalKey(r.Profesional) || x.Paciente === r.Paciente) &&
            x.Estado !== "Cancelada",
        ),
        "Horario ocupado",
      );
    if (k === "order" && old) {
      check(!["Entregada", "Cancelada"].includes(old.Estado), "Orden cerrada");
      check(r.Entrega >= find("sale", old.Venta).Fecha, "Entrega anterior a la venta");
    }
    if (k === "lab") {
      const job = find("order", r.Orden);
      check(!["Entregada", "Cancelada"].includes(job.Estado), "Orden cerrada");
      check(r.Fecha >= find("sale", job.Venta).Fecha, "Laboratorio anterior a la venta");
      if (old) check(old.Orden === r.Orden && old.Estado !== "Recibido", "Trabajo de laboratorio protegido");
    }
    if (k === "warranty" && r.Venta) {
      const sale = find("sale", r.Venta);
      check(sale.Paciente === r.Paciente, "Venta de otro paciente");
      check(r.Fecha >= sale.Fecha, "Garantía anterior a la venta");
    }
    if (k === "warranty" && old) check(old.Estado !== "Resuelta", "Garantía cerrada");
    if (k === "journal") {
      r = entry(r.Concepto, r.Debe, r.Haber, r.Total);
      r.Manual = true;
    } else if (k === "order" && !old)
      r = order(find("sale", r.Venta), r.Receta, r.Entrega, r);
    else if (k === "pos" || k === "quote") {
      if (k === "quote") check(r.Vigencia >= r.Fecha, "Vigencia anterior a la cotización");
      if (k === "pos" && source) {
        const q = find("quote", source);
        check(q?.Estado === "Vigente", "Cotización ya procesada");
        check(q.Vigencia >= date && q.Fecha <= date, "Cotización fuera de vigencia");
        check(q.Paciente === r.Paciente, "Paciente distinto de la cotización");
      }
      if (k === "pos" && data.Reserva) {
        const held = find("reserve", data.Reserva);
        check(
          held?.Estado === "Reservada" && held.Vence >= date &&
            held.Paciente === r.Paciente &&
            data.Detalle.some(
              (l) => l.product === held.Producto && l.q >= held.Cantidad,
            ),
          "Revisa el paciente y los artículos de la reserva",
        );
        find("prod", held.Producto).Reserva -= held.Cantidad;
        held.Estado = "Vendida";
        r.Reserva = data.Reserva;
      }
      let sum = 0,
        cost = 0;
      r.Detalle = data.Detalle.map(({ product, q }, i) => {
        const p = find("prod", product);
        check(
          p && Number.isInteger(q) && q > 0 && q <= 10000,
          "Cantidad o producto inválido",
        );
        if (k === "pos" && p.Categoría !== "Servicio")
          movement(p, -q, "Venta · " + r.Paciente,ctx.inventoryLocation||central);
        const c = p.Categoría === "Servicio" ? 0 : p.Costo;
        const price = ctx.price ? ctx.price(p,i) : p.Precio;
        sum += q * price;
        cost += q * c;
        return { product, q, Nombre: p.Nombre, Precio: price, Costo: c };
      });
      if (ctx.rounding) {
        const line = r.Detalle.reduce((a, b) => (a.Precio > b.Precio ? a : b));
        check(
          line.Precio + ctx.rounding > 0,
          "El importe es demasiado pequeño para conversión",
        );
        if (line.q > 1) {
          line.q--;
          r.Detalle.push({ ...line, q: 1, Precio: line.Precio + ctx.rounding });
        } else line.Precio += ctx.rounding;
        sum += ctx.rounding;
      }
      r.Total = sum - r.Descuento;
      r.Costo = cost;
      check(r.Total > 0 && Number.isSafeInteger(sum), "Revisa el descuento");
      if (k === "pos" && r.Receta)
        check(
          find("rx", r.Receta)?.Paciente === r.Paciente,
          "Receta de otro paciente",
        );
      if (k === "quote") r = add(k, { ...r, Estado: "Vigente" });
      else {
        if (source) {
          const q = find("quote", source);
          check(q?.Estado === "Vigente", "Cotización ya procesada");
          q.Estado = "Convertida";
        }
        r = add("sale", { ...r, Saldo: r.Total });
        const service = r.Detalle.filter(
          (l) => find("prod", l.product).Categoría === "Servicio",
        ).reduce((s, l) => s + l.Precio * l.q, 0);
        const revenue = net(r.Total),
          services = ctx.allocate ? ctx.allocate(revenue, service, sum) : 0;
        entry(r.id, "121", rule.goods || "701", revenue - services);
        entry(r.id + " · servicios", "121", rule.service || "704", services);
        entry(r.id + " IGV", "121", rule.tax || "401", r.Total - net(r.Total));
        entry(r.id + " costo", rule.cost || "691", "201", cost);
        pay(r, 1, "121", r);
        issue(r);
        if (r.Entrega) order(r, r.Receta, r.Entrega);
      }
    } else if (old) {
      if (k === "order" && r.Receta)
        check(
          find("rx", r.Receta)?.Paciente === old.Paciente,
          "Paciente distinto",
        );
      r = Object.assign(old, r);
    } else {
      if (mod.states.length) r.Estado = mod.states[0];
      r = add(k, r);
      if (k === "commission") {
        check(
          !db.commission.some(
            (z) =>
              z !== r && z.Empleado === r.Empleado && z.Periodo === r.Periodo,
          ),
          "Comisión ya liquidada",
        );
        const emp = find("staff", r.Empleado);
        r.Base = db.sale
          .filter(
            (s) =>
              s.Vendedor === r.Empleado &&
              s.Estado !== "Devuelta" &&
              s.Fecha.startsWith(r.Periodo),
          )
          .reduce((a, b) => a + b.Total-(ctx.returnTotal?.(b.id)||0), 0);
        r.Comisión = Math.round((r.Base * emp.Tasa) / 100);
        check(r.Comisión > 0, "Sin comisión para este periodo");
        r.Fecha = date;
        r.Saldo = r.Comisión;
        pay(r, -1, rule.commission || "631", { [r.Medio]: r.Comisión });
      }
      if (k === "reserve") {
        const p = find("prod", r.Producto);
        check(p.Categoría !== "Servicio", "Los servicios no manejan reservas");
        check(r.Vence >= date, "La reserva no puede vencer antes de hoy");
        check(
          (p.ubicación?.[ctx.inventoryLocation||central] || 0) - heldAt(p,ctx.inventoryLocation||central) >= r.Cantidad,
          "No hay suficientes unidades disponibles",
        );
        p.Reserva += r.Cantidad;
        r.Estado = "Reservada";
      }
      if (k === "transfer") {
        check(r.Origen !== r.Destino, "Selecciona otro destino");
        const p = find("prod", r.Producto);
        check(db.warehouse.some(w => w.id === r.Destino), "Almacén inválido");
        movement(p, -r.Cantidad, r.id, r.Origen);
        movement(p, r.Cantidad, r.id, r.Destino);
      }
      if (k === "fund") {
        check(
          media[r.Origen] !== media[r.Destino],
          "Selecciona cuentas diferentes",
        );
        if ([r.Origen, r.Destino].includes("Efectivo")) {
          check(cash, "Abre un turno");
          cash.Esperado += r.Importe * (r.Origen === "Efectivo" ? -1 : 1);
        }
        entry(r.Concepto, media[r.Destino], media[r.Origen], r.Importe);
      }
      if (k === "prod") {
        r.Reserva = 0;
        let n = r.Stock;
        r.Stock = 0;
        if (n) {
          movement(r, n, "Inicial");
          entry("Apertura " + r.SKU, "201", "501", n * r.Costo);
        }
      }
      if (k === "purchase") {
        const ls=ctx.purchaseLines||[{product:r.Producto,quantity:r.Cantidad,base:net(r.Total),warehouse:data.Almacén||central}];
        const base=ls.reduce((n,l)=>n+l.base,0);
        for(const l of ls){
          const p=find("prod",l.product),before=p.Stock*p.Costo;
          p.Costo=Math.round((before+l.base)/(p.Stock+l.quantity));
          const delta=p.Costo*(p.Stock+l.quantity)-before-l.base;
          if(delta)entry("Redondeo "+r.id,delta>0?"201":"631",delta>0?"591":"201",Math.abs(delta));
          movement(p,l.quantity,r.id,l.warehouse);
        }
        if(ctx.rule){entry(r.id,"601","421",base);entry(r.id+" · destino","201","611",base);}
        else entry(r.id,"201","421",base);
        entry(r.id+" IGV",rule.tax||"401","421",r.Total-base);
        r.Saldo=r.Total;
        pay(r,-1,"421",r);
      }
      if (k === "adjust") {
        const p = find("prod", r.Producto),
          inc = r.Tipo === "Entrada";
        if(ctx.interbranch){
          const value=ctx.interbranch.value;
          const prior=p.Stock*p.Costo;
          if(inc)p.Costo=Math.round((prior+value)/(p.Stock+r.Cantidad));
          movement(p,(inc?1:-1)*r.Cantidad,r.id+" · "+r.Motivo,data.Almacén||central);
          entry(r.id,inc?"201":"16914",inc?"16914":"201",value);
          if(inc){const delta=p.Stock*p.Costo-prior-value;if(delta)entry(r.id+" · redondeo promedio",delta>0?"201":"631",delta>0?"591":"201",Math.abs(delta));}
        }else{
          movement(p, (inc ? 1 : -1) * r.Cantidad, r.id + " · " + r.Motivo, data.Almacén || central);
          entry(r.id,inc ? "201" : "631",inc ? "591" : "201",p.Costo * r.Cantidad);
        }
      }
      if (k === "expense") {
        r.Saldo = r.Importe;
        pay(r, -1, rule.expense || "631", { [r.Medio]: r.Importe });
      }
      if (k === "cash") {
        check(!cash, "Ya hay un turno abierto");
        if (db.cash.length === 1) entry("Fondo inicial", "101", "501", r.Fondo);
        r.Estado = "Abierto";
        r.Esperado = r.Fondo;
      }
      if (k === "period") r.Estado = "Cerrado";
      if (k === "asset") {
        r.Depreciación = 0;
        entry(r.id, ctx.assetRegistration35?.account || rule.equipment || "331", ctx.assetRegistration35?.credit ? "4654" : "104", r.Costo);
        if(ctx.assetRegistration35?.tax)entry(r.id,"40111",ctx.assetRegistration35.credit?"4654":"104",ctx.assetRegistration35.tax);
      }
    }
  } else {
    check(old, "Registro no encontrado");
    r = old;
    if (op === "state" && mod.states.length) {
      check(mod.states.includes(data.Estado), "Estado no válido");
      if (k === "agenda") {
        const transitions = { Programada: ["Confirmada", "Cancelada"], Confirmada: ["En sala", "Cancelada"], "En sala": ["Atendida", "Cancelada"], Atendida: [], Cancelada: [] };
        check(transitions[r.Estado]?.includes(data.Estado), "Transición de cita inválida");
      }
      if (k === "lab" || k === "warranty") {
        const transitions = k === "lab" ? {Enviado:["En fabricación"], "En fabricación":["Observado","Recibido"], Observado:["En fabricación"], Recibido:[]} : {Recibida:["En revisión"], "En revisión":["Reproceso","Resuelta"], Reproceso:["En revisión","Resuelta"], Resuelta:[]};
        check(transitions[r.Estado]?.includes(data.Estado), "Transición de trabajo inválida");
        if (k === "lab") check(!["Cancelada","Entregada"].includes(find("order", r.Orden).Estado), "Orden cerrada");
      }
      if (k === "order") {
        check(
          stages.indexOf(data.Estado) === stages.indexOf(r.Estado) + 1,
          "Avanza una etapa a la vez",
        );
        if (["Lista", "Entregada"].includes(data.Estado))
          check(!db.lab.some(l => l.Orden === r.id && l.Estado !== "Recibido"), "Trabajo de laboratorio pendiente");
        if (data.Estado === "Entregada")
          check(
            !find("sale", r.Venta).Saldo,
            "Cobra el saldo antes de entregar",
          );
      }
      if (k === "quote")
        check(
          r.Estado === "Vigente" && data.Estado === "Rechazada",
          "Cotización cerrada",
        );
      r.Estado = data.Estado;
    } else if (op === "pay" && ["sale", "purchase"].includes(k)) {
      check(
        r.Saldo > 0 && methods.some((m) => cents(data[m]) > 0),
        "Indica un importe",
      );
      const amounts = methods.map(m => cents(data[m] || 0));
      check(amounts.every(n => Number.isSafeInteger(n) && n >= 0), "Importe de pago inválido");
      check(ctx.settle || amounts.reduce((a,b) => a+b,0) <= r.Saldo, "Pago mayor que el saldo");
      check(!cents(data.Efectivo || 0) || cash, "Abre un turno de caja antes de operar en efectivo");
      check(r.Fecha <= date, "No se puede pagar antes de la fecha de origen");
      pay(
        r,
        k === "sale" ? 1 : -1,
        k === "sale" ? "121" : "421",
        Object.fromEntries(methods.map((m) => [m, cents(data[m] || 0)])),
      );
    } else if (k === "sale" && op === "refund") {
      check(r.Estado !== "Devuelta", "Venta ya devuelta");
      const paid = r.Total - r.Saldo;
      let returnedCost=0;
      for (const l of r.Detalle) {
        const p = find("prod", l.product);
        if (p.Categoría !== "Servicio") { movement(p, l.q, "Devolución " + id,ctx.inventoryLocation||central);returnedCost+=p.Costo*l.q; }
      }
      if (ctx.original?.length) {
        for (const l of ctx.original)
          entry("Devolución " + id, l.Haber, l.Debe, l.Total);
      } else {
        entry("Devolución " + id, "701", "121", net(r.Total));
        entry("IGV " + id, "401", "121", r.Total - net(r.Total));
        entry("Costo " + id, "201", "691", r.Costo);
      }
      if(ctx.inventoryLocation&&returnedCost!==r.Costo){const diff=returnedCost-r.Costo;entry("Ajuste valoración devolución "+id,diff>0?"201":"631",diff>0?"591":"201",Math.abs(diff));}
      if (paid) {
        check(methods.includes(data.Medio), "Selecciona el medio");
        r.Saldo = paid;
        pay(r, -1, "121", { [data.Medio]: paid });
      }
      r.Saldo = 0;
      r.Estado = "Devuelta";
      issue(r, true);
      for (const o of db.order) if (o.Venta === id) o.Estado = "Cancelada";
    } else if (op === "toggle") {
      if (k === "reserve" && r.Estado === "Reservada") {
        find("prod", r.Producto).Reserva -= r.Cantidad;
        r.Estado = "Liberada";
      } else if (k === "pay" && r.Medio !== "Efectivo")
        r.Estado = r.Estado === "Pendiente" ? "Conciliado" : "Pendiente";
      else if (k === "doc")
        r.Estado = r.Estado === "Borrador" ? "Aceptado (demo)" : "Borrador";
      else if (k === "user" && r.Usuario !== actor.Usuario)
        r.Estado = r.Estado === "Activo" ? "Suspendido" : "Activo";
      else if (k === "period" && actor.Rol === "Administrador")
        r.Estado = r.Estado === "Cerrado" ? "Abierto" : "Cerrado";
      else if (k === "asset") {
        const day = today().slice(0, 7);
        check(
          !r[day] && r.Depreciación < r.Costo,
          "Depreciación ya registrada",
        );
        const n = Math.min(
          r.Costo - r.Depreciación,
          Math.ceil(r.Costo / r.Meses),
        );
        entry(
          "Depreciación " + id,
          rule.depreciation || "681",
          ctx.rule ? "395" : "391",
          n,
        );
        r.Depreciación += n;
        r[day] = n;
      } else if (k === "cash" && r.Estado === "Abierto") {
        r.Conteo = cents(data.Conteo);
        check(Number.isSafeInteger(r.Conteo) && r.Conteo >= 0, "Revisa conteo");
        r.Diferencia = r.Conteo - r.Esperado;
        r.Estado = "Cerrado";
      } else if (k === "journal" && r.Manual && !r.Reversión) {
        r.Reversión = entry("Reversión " + id, r.Haber, r.Debe, r.Total).id;
      } else check(false, "Acción no disponible");
    } else check(false, "Operación no disponible");
  }
  add("audit", {
    Fecha: today(),
    Hora: new Date().toLocaleTimeString("es-PE", { timeZone: "America/Lima" }),
    Usuario: actor.Usuario,
    Acción: mod.t + " · " + op,
    Referencia: r.id,
  });
  db.version++;
  return r;
}
