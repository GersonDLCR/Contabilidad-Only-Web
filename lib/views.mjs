import {indirect35} from './financial-statements.mjs';
import {presentation34,compare34,statements20} from "./financial-statements.mjs";
import { localDocument, taxBreakdown } from "./tax.mjs";
export const sum = (arr, key) =>
  arr.reduce((s, r) => s + (Number(r[key]) || 0), 0);
const net = (n) => Math.round((n * 100) / 118);
export function derive(db, from = "", to = "") {
  const inside = (x) => (!from || x.Fecha >= from) && (!to || x.Fecha <= to);
  const day = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Lima"}).format(new Date());
  const sales = db.sale.filter((x) => x.Estado !== "Devuelta" && inside(x));
  const d = { ...db };
  d.prod = db.prod.map((p) => ({
    ...p,
    Disponible:
      p.ExistenciasLocales?.find(w=>w.Almacén===(db.principal||db.warehouse.at(-1)?.id))?.Disponible ?? ((p.ubicación?.[db.principal || db.warehouse.at(-1)?.id] || 0) - p.Reserva),
    Valor: Number.isFinite(p.Costo) ? p.Stock * p.Costo : undefined,
    DisponibleTotal: p.ExistenciasLocales?p.ExistenciasLocales.reduce((n,w)=>n+w.Disponible,0):p.Stock-p.Reserva,
  }));
  d.stock = d.prod.filter((p) => p.Categoría !== "Servicio");
  d.reserve = db.reserve.map(r => ({...r, Vigencia: r.Estado === "Reservada" && r.Vence < new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Lima"}).format(new Date()) ? "Vencida · liberar" : r.Estado}));
  // Reverse the persisted movement order, not the document date. The local
  // balance is reconstructed from current stock; no historical cost is invented.
  const balances = new Map(db.prod.map(p => [p.id, {...p.ubicación}]));
  d.move = db.move.map(m => {
    const local = balances.get(m.Producto);
    if (!local || !m.Almacén) return {...m};
    const reconstructed = local[m.Almacén] || 0;
    local[m.Almacén] = reconstructed - m.Cambio;
    return {...m, SaldoLocal:m.SaldoLocal??reconstructed};
  });
  const central = db.principal || db.warehouse.at(-1)?.id;
  const reserved = new Map();
  for (const p of db.prod) reserved.set(p.id, p.Reserva || 0);
  d.stock = d.stock.map(p => ({...p,...rotation(p,db.move,from,to,day), SalidasPeriodo: sales.reduce((n,s) => n + s.Detalle.filter(l => l.product === p.id).reduce((a,l) => a+l.q,0)-(db.NotasVenta17||[]).filter(n=>n.sale===s.id&&s.Detalle[n.line]?.product===p.id).reduce((a,n)=>a+n.quantity,0),0)}));
  d.order = db.order.map((o) => {
    const a = db.sale.find((s) => s.id === o.Venta);
    return { ...o, Total: a?.Total, Saldo: a?.Saldo };
  });
  d.delivery = d.order.filter((x) => ["Lista", "Entregada"].includes(x.Estado));
  d.warehouse = db.warehouse.map((w) => ({
    ...w,
    Unidades: d.prod.reduce((s, p) => s + (p.ubicación?.[w.id] || 0), 0),
    Reservadas: d.prod.reduce((s,p)=>s+(p.ExistenciasLocales?.find(l=>l.Almacén===w.id)?.Reservado??(w.id===central?(reserved.get(p.id)||0):0)),0),
    Disponibles: d.prod.reduce((s,p)=>s+(p.ExistenciasLocales?.find(l=>l.Almacén===w.id)?.Disponible??((p.ubicación?.[w.id]||0)-(w.id===central?reserved.get(p.id)||0:0))),0),
    ValorActual: d.prod.reduce((s,p) => s + (p.ubicación?.[w.id]||0)*p.Costo,0),
  }));
  d.purchase = db.purchase.map(p => ({...p, Almacén: p.Recepción ? [...new Set(p.Recepción.lines.map(l=>l.warehouse))].join(", ") : db.move.find(m => m.Concepto === p.id && m.Producto === p.Producto && m.Cambio > 0)?.Almacén || "", Vencimiento: !p.Saldo ? "Pagada" : p.Vence < day ? "Vencida" : "Pendiente"}));
  d.vendor = db.vendor.map(v => ({...v, Compras: sum(db.purchase.filter(p => p.Proveedor === v.id), "Total")-sum((db.NotasCompra||[]).filter(n=>n.vendor===v.id),"gross"), Saldo: sum(db.purchase.filter(p => p.Proveedor === v.id), "Saldo"), DeudaVencida: sum(db.purchase.filter(p => p.Proveedor === v.id && p.Vence < day), "Saldo"), DeudaVigente: sum(db.purchase.filter(p => p.Proveedor === v.id && p.Vence >= day), "Saldo")}));
  d.bank = db.pay.filter((x) => x.Medio !== "Efectivo");
  d.quote = db.quote.map(q => ({...q, Situación: q.Estado === "Vigente" && q.Vigencia < day ? "Vencida" : q.Estado}));
  d.sale = db.sale.map(s => ({...s, Cobrado: s.Estado === "Devuelta" ? 0 : (s.TotalVigente??s.Total) - s.Saldo, Cobranza: s.Estado === "Devuelta" ? "Devuelta" : !s.Saldo ? "Pagada" : s.Saldo === (s.TotalVigente??s.Total) ? "Pendiente" : "Parcial"}));
  d.due = [...d.sale.filter(s => s.Estado !== "Devuelta"), ...db.purchase,...(db.FacturasLab18||[]).map(b=>({id:b.id,Proveedor:b.vendor,Fecha:b.day,Vence:b.due,Total:b.amount,Saldo:b.remaining,Factura:b.document}))]
    .filter((x) => x.Saldo)
    .map((x) => ({
      ...x,
      Tipo: x.Paciente ? "Cobrar" : "Pagar",
      Contacto: x.Paciente ? x.Responsable || x.Paciente : x.Proveedor,
    }));
  d.attendance = db.attendance.map(a => {
    const minutes = v => Number(v.slice(0,2))*60 + Number(v.slice(3,5));
    const valid = v => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
    const duration = valid(a.Entrada) && valid(a.Salida) ? minutes(a.Salida)-minutes(a.Entrada) : null;
    return {...a, Duración: duration !== null && duration > 0 ? `${Math.floor(duration/60)} h ${duration%60} min` : "—", Situación: !a.Salida ? "Abierta" : duration > 0 ? "Completa" : "Revisar"};
  });
  d.staff = db.staff.map((x) => {
    const Ventas = sales.filter(s=>s.Vendedor===x.id).reduce((n,s)=>n+(s.TotalVigente??s.Total),0);
    return { ...x, Ventas, Comisión: Math.round((Ventas * x.Tasa) / 100) };
  });
  d.budget = db.budget.map((x) => {
    const Gastado = sum(
      db.expense.filter(
        (e) => e.Fecha.startsWith(x.Periodo) && e.Categoría === x.Categoría,
      ),
      "Importe",
    );
    return { ...x, Gastado, Disponible: x.Presupuesto - Gastado };
  });
  d.asset = db.asset.map((x) => ({ ...x, Valor: (db.ActivosBaja35||[]).some(a=>a.asset===x.id)?0:x.Costo - x.Depreciación, Estado: (db.ActivosBaja35||[]).some(a=>a.asset===x.id)?"Baja":"Activo" }));
  const entries = db.journal.filter(inside);
  // Opening balances and running ledger use signed integer cents.
  const running = new Map();
  for (const j of db.journal.filter(j => from && j.Fecha < from)) {
    running.set(j.Debe, (running.get(j.Debe) || 0) + j.Total);
    running.set(j.Haber, (running.get(j.Haber) || 0) - j.Total);
  }
  d.ledger = [...entries].reverse().sort((a,b) => a.Fecha.localeCompare(b.Fecha)).flatMap(x =>
    ["Debe", "Haber"].map(side => {
      const code = x[side];
      const Saldo = (running.get(code) || 0) + (side === "Debe" ? x.Total : -x.Total);
      running.set(code, Saldo);
      return {id: `${x.id}-${side}`, Cuenta: code + " · " + (db.chart.find(c => c.Código === code)?.Nombre || ""), Fecha:x.Fecha, Concepto:x.Concepto, [side]:x.Total, Saldo};
    })
  );
  d.chart = db.chart.map((x) => {
    const saldo = (side) =>
        sum(
          entries.filter((e) => e[side] === x.Código),
          "Total",
        ),
      Debe = saldo("Debe"),
      Haber = saldo("Haber");
    return { ...x, Debe, Haber, Saldo: Debe - Haber };
  });
  d.trial = d.chart
    .map((c) => {
      const Apertura = from
        ? db.journal
            .filter((j) => j.Fecha < from)
            .reduce(
              (n, j) =>
                n +
                (j.Debe === c.Código
                  ? j.Total
                  : j.Haber === c.Código
                    ? -j.Total
                    : 0),
              0,
            )
        : 0;
      const close = Apertura + c.Saldo;
      return {
        ...c,
        Apertura,
        Deudor: Math.max(close, 0),
        Acreedor: Math.max(-close, 0),
      };
    })
    .filter((c) => c.Apertura || c.Debe || c.Haber);
  const full = (code) =>
    db.journal.reduce(
      (n, j) =>
        n + (j.Debe === code ? j.Total : j.Haber === code ? -j.Total : 0),
      0,
    );
  d.treasury = [["101", "Caja", ["Efectivo"]], ["104", "Bancos (incluye 10411/10412)", ["Transferencia"]], ["105", "Billeteras digitales", ["Yape", "Plin"]], ["168", "Tarjetas por liquidar", ["Tarjeta"]]].map(([Cuenta, Concepto, medios]) => {
    const movements = db.pay.filter(p => medios.includes(p.Medio));
    return {id: Cuenta, Cuenta, Concepto, Saldo: full(Cuenta)+(Cuenta==="104"?full("10411")+full("10412"):0), PendienteConciliar: sum(movements.filter(p => p.Estado === "Pendiente"), "Importe"), Conciliado: sum(movements.filter(p => p.Estado === "Conciliado"), "Importe")};
  });
  const transferNet=medios=>db.fund.reduce((n,f)=>n+(medios.includes(f.Destino)?f.Importe:0)-(medios.includes(f.Origen)?f.Importe:0),0);
  const auxiliary=medios=>sum(db.pay.filter(p=>medios.includes(p.Medio)),"Importe")+transferNet(medios)+(medios.includes("Transferencia")?sum(db.AnticiposClientesBanco||[],"Importe")+sum(db.ReembolsosProveedorBanco||[],"Importe")-sum(db.ReembolsosCliente32||[],"Importe")-sum(db.AnticiposBanco||[],"Importe")-sum(db.PagosLab18||[],"amount")-sum(db.PagosProvision20||[],"amount")-sum(db.PagosActivos20||[],"amount")-sum(db.PagosPlanilla21||[],"amount")+sum(db.CobrosActivos35||[],"amount")-sum(db.PagosActivosCredito35||[],"amount"):0);
  d.review = [
    ["Clientes · 121", sum(db.sale, "Saldo"), full("121")],
    ...(db.CreditosCliente17?[["Anticipos y créditos · 122",sum(db.CreditosCliente17,"available"),-full("122")]]:[]),
    ["Proveedores · 421", sum(db.purchase, "Saldo")+sum(db.FacturasLab18||[],"remaining"), -full("421")],
    ...(db.CreditosProveedor?[["Anticipos y créditos · 422",sum(db.CreditosProveedor,"available"),full("422")]]:[]),
    ["Inventario · 201", sum(d.stock, "Valor"), full("201")],
    ["Caja · 101", (db.cash.at(-1)?.Fondo || 0)+auxiliary(["Efectivo"])+(db.DiferenciasCaja30||[]).filter(r=>r.reviewer).reduce((n,r)=>n+r.difference,0)-(db.EventosTesoreria16||[]).filter(e=>e.kind==="Entrega fondo"&&e.detail.source==="Efectivo").reduce((n,e)=>n+e.detail.amount,0), full("101")],
    ["Bancos · 104", auxiliary(["Transferencia"]), full("104")],
    ["Billeteras · 105", auxiliary(["Yape","Plin"]), full("105")],
    ["Tarjetas · 168", auxiliary(["Tarjeta"])-(db.Tarjetas16||[]).reduce((n,p)=>n+(p.liquidation?.gross||0),0), full("168")],
    ...(db.ActivosAlta35?[["Activos por pagar · 4654",sum(db.ActivosAlta35,"remaining"),-full("4654")]]:[]),
    ["Partida doble", sum(d.chart, "Debe"), sum(d.chart, "Haber")],
  ].map(([Concepto, Auxiliar, Contable]) => ({
    id: Concepto,
    Concepto,
    Auxiliar,
    Contable,
    Diferencia: Auxiliar - Contable,
    Estado: Auxiliar === Contable ? "Conforme" : "Revisar",
  }));
  const saleNotes=new Map((db.NotasVentaSire17||[]).map(n=>[n.doc,n]));
  d.doc = db.doc.map(x => ({...localDocument(x, db.doc),...(saleNotes.has(x.id)?{Base:-saleNotes.get(x.id).base,IGV:-saleNotes.get(x.id).tax}:{})}));
  const receiptTypes=new Map((db.RegistroCompras15||[]).map(r=>[r.purchase,r]));
  d.sire = [
    ...db.doc.filter((x) => x.Documento !== "Ticket" && !(x.Documento==="Nota de crédito"&&db.doc.some(o=>o.Venta===x.Venta&&o.Documento==="Ticket"))),
    ...db.purchase.filter(p=>receiptTypes.get(p.id)?.kind!=="Referencia interna"),
  ].map((x) => ({
    ...x,
    Tipo: x.Factura ? "RCE" : "RVIE",
    ...taxBreakdown(x.Total),
    ...(saleNotes.has(x.id)?{Base:-saleNotes.get(x.id).base,IGV:-saleNotes.get(x.id).tax}:{}),
    ...(receiptTypes.get(x.id)?{RucProveedor:receiptTypes.get(x.id).supplier_doc,CalidadFiscal:"Estructura registrada · sin verificación SUNAT"}:x.Factura?{CalidadFiscal:"Compra histórica · identidad fiscal por revisar"}:{}),
    Validez: "Registro local · no enviado",
  }));
  for(const n of db.NotasCompraSire||[])d.sire.push({id:n.id,Tipo:"RCE",Documento:"Nota de crédito",Factura:n.reference,Fecha:n.day,Referencia:n.purchase,DocumentoOrigen:n.invoice,Proveedor:n.vendor,RucProveedor:n.ruc,Total:-n.gross,Base:-n.base,IGV:-(n.gross-n.base),Validez:"Registro local · no enviado"});
  for(const a of db.FacturasActivos36||[])d.sire.push({id:a.asset,Tipo:'RCE',Documento:'Factura',Factura:a.document,Fecha:a.day,RucProveedor:a.supplier_ruc,Titular36:a.titular,Moneda36:'PEN',Base:a.base,IGV:a.tax,Total:a.base+a.tax,IGVRecuperable:a.credit_tax,Validez:'Activo · factura registrada localmente'}); 
  for(const a of db.VentasActivos36||[])d.sire.push({id:a.operation,Tipo:'RVIE',Documento:a.kind,Serie:a.document,Fecha:a.day,Contraparte36:a.party,Titular36:a.titular,Moneda36:'PEN',Base:a.base,IGV:a.tax,Total:a.base+a.tax,Validez:'Venta de activo · comprobante externo registrado localmente'});
  // Reconciliation is diagnostic, not a tax return: operational register vs ledger.
  const taxCodes=new Set(["401","4011","40111",...(db.rules||[]).filter(r=>r.key==="tax").map(r=>r.Cuenta)]);
  const taxLedger=db.journal.filter(j=>taxCodes.has(j.Debe)||taxCodes.has(j.Haber));
  const months=new Set([...d.sire.map(r=>r.Fecha?.slice(0,7)),...taxLedger.map(j=>j.Fecha?.slice(0,7)),...d.doc.map(r=>r.Fecha?.slice(0,7))].filter(Boolean));
  const excludedDocs=d.doc.filter(r=>!d.sire.some(x=>x.id===r.id));
  d.ConciliacionFiscal19=[...months].sort().reverse().map(period=>{
    const register=d.sire.filter(r=>r.Fecha.startsWith(period)),rvie=register.filter(r=>r.Tipo==="RVIE"),rce=register.filter(r=>r.Tipo==="RCE");
    const journals=taxLedger.filter(r=>r.Fecha.startsWith(period)),output=sum(rvie,"IGV"),input=rce.reduce((n,x)=>n+(x.IGVRecuperable??x.IGV),0),net=output-input;
    const excluded=sum(excludedDocs.filter(r=>r.Fecha.startsWith(period)),"IGV");
    const accounting=journals.reduce((n,j)=>n+(taxCodes.has(j.Haber)?j.Total:0)-(taxCodes.has(j.Debe)?j.Total:0),0);
    return {period,output,input,net,excluded,accounting,difference:accounting-net,unexplained:accounting-net-excluded};
  });
  const closureIds=new Set(db.CierresIds20||[]);
  const balance = code => entries.filter(j=>!closureIds.has(j.id)).reduce((n,j)=>n+(j.Debe.startsWith(code)?j.Total:0)-(j.Haber.startsWith(code)?j.Total:0),0);
  const income = -balance("70"),
    cost = balance("69"),
    expenses = balance("6") - cost - balance("67"),
    cashResult = -balance("77") - balance("67");
  const closing = prefix => d.trial.filter(c => c.Código.startsWith(prefix)).reduce((n,c) => n + c.Deudor - c.Acreedor, 0);
  const assets = closing("1") + closing("2") + closing("3"), liabilities = -closing("4"), equity = -closing("5"), accumulated = -closing("6") - closing("7") - closing("8");
  d.report = Object.entries({
    "Ventas netas": income,
    "Costo de venta": cost,
    "Utilidad bruta": income - cost,
    "Gastos y depreciación": expenses,
    "Resultado operativo": income - cost - expenses,
    "Resultado financiero": cashResult,
    "Resultado antes de impuestos":
      income -
      cost -
      expenses +
      cashResult -
      balance("7") +
      balance("70") +
      balance("77"),
    "Activos netos al cierre": assets,
    "Pasivos al cierre": liabilities,
    "Patrimonio antes del resultado al cierre": equity,
    "Resultado acumulado sin cerrar": accumulated,
    "Patrimonio total al cierre": equity + accumulated,
    "Diferencia de ecuación patrimonial": assets - liabilities - equity - accumulated,
    Débitos: sum(d.chart, "Debe"),
    Créditos: sum(d.chart, "Haber"),
  }).map(([Concepto, Importe]) => ({ id: Concepto, Concepto, Importe }));
  const fxRefs=db.FxRefs34||(db.Revaluaciones20||[]).flatMap(r=>[r.id,r.reversal].filter(Boolean));
  d.Estados20=statements20(db.journal,db.chart,db.Mapeos20||[],db.CierresIds20||[],from,to,fxRefs,db.RefsInversion35||[]);
  d.Indirecto35=indirect35(db.journal,d.Estados20,db.CierresIds20||[],from,to);
  d.Presentacion34=presentation34(d.Estados20);
  d.Comparativo34=compare34(db.journal,db.chart,db.Mapeos20||[],db.CierresIds20||[],from,to,fxRefs);
  d.flow = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"].map(
    (Medio) => {
      const movements = db.pay.filter((x) => inside(x) && x.Medio === Medio);
      const Ingresos = sum(
          movements.filter((x) => x.Importe > 0),
          "Importe",
        ),
        Egresos = -sum(
          movements.filter((x) => x.Importe < 0),
          "Importe",
        );
      const transferred = db.fund.filter(inside);
      const events=(db.EventosTesoreria16||[]).filter(e=>inside({Fecha:e.day}));
      const incoming =
        Ingresos + (Medio==="Transferencia"?sum((db.AnticiposClientesBanco||[]).filter(inside),"Importe")+sum((db.ReembolsosProveedorBanco||[]).filter(inside),"Importe")+sum((db.CobrosActivos35||[]).filter(inside),"amount"):0) + (Medio==="Transferencia"?events.reduce((n,e)=>n+(["Liquidación tarjeta","Liquidación lote tarjeta"].includes(e.kind)?e.detail.gross-e.detail.fee:e.kind==="Rendición fondo"&&e.detail.kind==="Devolución"?e.detail.amount:0),0):0) +
        sum(
          transferred.filter((t) => t.Destino === Medio),
          "Importe",
        );
      const outgoing =
        Egresos + (Medio==="Efectivo"?events.filter(e=>e.kind==="Entrega fondo"&&e.detail.source==="Efectivo").reduce((n,e)=>n+e.detail.amount,0):0) + (Medio==="Tarjeta"?events.filter(e=>["Liquidación tarjeta","Liquidación lote tarjeta"].includes(e.kind)).reduce((n,e)=>n+e.detail.gross,0):0) + (Medio==="Transferencia"?events.filter(e=>["Entrega fondo","Reposición fondo"].includes(e.kind)&&e.detail.source!=="Efectivo").reduce((n,e)=>n+e.detail.amount,0):0) + (Medio==="Transferencia"?sum((db.ReembolsosCliente32||[]).filter(inside),"Importe")+sum((db.AnticiposBanco||[]).filter(inside),"Importe")+sum((db.PagosLab18||[]).filter(inside),"amount")+sum((db.PagosProvision20||[]).filter(inside),"amount")+sum((db.PagosActivos20||[]).filter(inside),"amount")+sum((db.PagosPlanilla21||[]).filter(inside),"amount")+sum((db.PagosActivosCredito35||[]).filter(inside),"amount"):0) +
        sum(
          transferred.filter((t) => t.Origen === Medio),
          "Importe",
        );
      return {
        id: Medio,
        Medio,
        Ingresos: incoming,
        Egresos: outgoing,
        Neto: incoming - outgoing,
      };
    },
  );
  d.analysis = d.staff.map((r) => {
    const Operaciones = sales.filter((s) => s.Vendedor === r.id).length;
    return {
      ...r,
      Operaciones,
      Promedio: Operaciones ? Math.round(r.Ventas / Operaciones) : 0,
    };
  });
  // Calendar dates use the same Lima business day as receivables.
  const cutoffDate = new Date(day + "T00:00:00Z");
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() + 30);
  const cutoff = cutoffDate.toISOString().slice(0, 10);
  d.alerts = d.stock.flatMap(p => {
    const reasons = [];
    if (p.Disponible <= p.Mínimo) reasons.push("Reponer");
    if (p.Máximo&&p.Stock>p.Máximo)reasons.push("Exceso sobre máximo");
    if(p.Partidas?.some(l=>l.Vencimiento&&l.Vencimiento<day))reasons.push("Partidas vencidas");
    if(p.Partidas?.some(l=>l.Vencimiento&&l.Vencimiento>=day&&l.Vencimiento<=cutoff))reasons.push("Partidas próximas a vencer");
    if (p.Partidas && p.Vencimiento && p.Vencimiento<=cutoff&&!p.Partidas.some(l=>l.Lote===p.Lote&&l.Vencimiento===p.Vencimiento))reasons.push("Revisar vencimiento de ficha sin partida confirmada");
    if (!p.Partidas && p.Vencimiento && p.Vencimiento <= cutoff) {
      reasons.push(p.Vencimiento < day ? "Vencido" : p.Vencimiento === day ? "Vence hoy" : "Próximo a vencer");
    }
    return reasons.length ? [{...p, Estado: reasons.join(" · ")}] : [];
  });
  // Allocate the net sale base by cumulative gross line weights, preserving cents.
  const map = new Map();
  for (const s of sales) {
    const gross = s.Detalle.reduce((n,l) => n + l.Precio*l.q, 0);
    if (gross <= 0) continue;
    const base = net(s.Total);
    let weight = 0, allocated = 0;
    for (const [line,l] of s.Detalle.entries()) {
      const returns=(db.NotasVenta17||[]).filter(n=>n.sale===s.id&&n.line===line);
      const r = map.get(l.product) || {id:l.product, Producto:l.product, Unidades:0, Base:0, Costo:0};
      weight += l.Precio*l.q;
      const next = Number((BigInt(base)*BigInt(weight)*2n+BigInt(gross))/(2n*BigInt(gross)));
      r.Unidades += l.q-sum(returns,"quantity");
      r.Base += (s.LineasDevolucion17?.find(x=>x.line===line)?.base??(next-allocated))-sum(returns,"base");
      allocated = next;
      r.Costo += l.Costo*l.q-sum(returns,"cost");
      r.Margen = r.Base-r.Costo;
      map.set(l.product,r);
    }
  }
  d.margin = [...map.values()];
  d.config = [
    {
      id: "Local",
      Empresa: db.branch.at(-1)?.Nombre,
      Sede: db.branch.at(-1)?.Sede,
      Moneda: "PEN · USD",
      Entorno: "SQLite · Demo",
    },
  ];
  return d;
}

export function rotation(p,moves,from,to,day){
 const end=to&&to<day?to:day;
 if(!Number.isFinite(Date.parse(end)))return {};
 const start=from||new Date(Date.parse(end)-29*86400000).toISOString().slice(0,10);
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 if(!Number.isSafeInteger(days)||days<1||days>3660||!moves.length)return {};
 const ms=moves.filter(m=>m.Producto===p.id);
 if(!ms.length)return {};
 let balance=p.Stock-ms.filter(m=>m.Fecha>=start).reduce((n,m)=>n+m.Cambio,0);
 if(balance<0)return {};
 const byDay=new Map();let outs=0,returns=0;
 for(const m of ms.filter(m=>m.Fecha>=start&&m.Fecha<=end)){
  byDay.set(m.Fecha,(byDay.get(m.Fecha)||0)+m.Cambio);
  if(m.Concepto.startsWith('Venta · '))outs-=m.Cambio;
  if(m.Cambio>0&&(m.Concepto.startsWith('Devolución ')||m.Concepto.startsWith('NCC17-')))returns+=m.Cambio;
 }
 let weighted=0,last=Date.parse(start);
 for(const [date,delta] of [...byDay].sort((a,b)=>a[0].localeCompare(b[0]))){
  const t=Date.parse(date);weighted+=balance*(t-last)/86400000;balance+=delta;last=t;
  if(balance<0)return {};
 }
 weighted+=balance*(Date.parse(end)+86400000-last)/86400000;
 const avg=weighted/days,net=outs-returns;
 return {PromedioUnidades:avg.toFixed(2),SalidasNetas:net,Rotación:avg>0&&net>=0?(net/avg).toFixed(2):'—',DíasInventario:net>0?(avg*days/net).toFixed(1):'—'};
}
