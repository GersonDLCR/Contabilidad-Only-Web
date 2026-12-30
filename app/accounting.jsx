import {valuation} from "../lib/controls.mjs";
import { useState } from "react";
import { money, today, cents } from "../lib/catalog.mjs";
import { defaults } from "../lib/finance-schema.mjs";
import { usd } from "../lib/money.mjs";
import { sum } from "../lib/views.mjs";
export function FX({
  rates = [],
  day,
  currency,
  setCurrency,
  rateId,
  setRate,
  locked,
}) {
  const list = rates.filter((r) => r.Fecha === day);
  return (
    <div className="fields">
      <label>
        Moneda
        <select
          disabled={locked}
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        >
          <option value="PEN">PEN · Soles</option>
          <option value="USD">USD · Dólares</option>
        </select>
      </label>
      {currency === "USD" && (
        <label>
          Tipo de cambio · {day}
          <select
            required
            value={rateId}
            onChange={(e) => setRate(e.target.value)}
          >
            <option value="">Selecciona la cotización</option>
            {list.map((r) => (
              <option key={r.id} value={r.rateId}>
                {r.Cambio} · {r.Tipo || "Referencial"} · {r.Fuente}
              </option>
            ))}
          </select>
          {!list.length && (
            <small>Registra la fecha en Contabilidad → Tipos de cambio.</small>
          )}
        </label>
      )}
    </div>
  );
}
const blank = (side) => ({ side, account: "", amount: "" });
export function Posting({ x, d, send, busy }) {
  const [day, date] = useState(today()),
    [currency, setCurrency] = useState("PEN"),
    [rateId, setRate] = useState(""),
    [rule, choose] = useState("goods"),
    [lines, set] = useState([blank("Debe"), blank("Haber")]);
  const accounts = (prefix = "") =>
    d.chart
      .filter((c) => c.Código.startsWith(prefix))
      .sort((a, b) => a.Código.localeCompare(b.Código))
      .map((c) => (
        <option key={c.id} value={c.Código}>
          {c.Código} · {c.Nombre}
        </option>
      ));
  const change = (i, key, value) =>
    set(lines.map((l, j) => (j === i ? { ...l, [key]: value } : l)));
  const total = (side) =>
    lines.reduce((n, l) => (l.side === side ? n + cents(l.amount || 0) : n), 0);
  const a = total("Debe"),
    b = total("Haber"),
    fmt = currency === "USD" ? usd : money;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        if (x === "journal")
          Object.assign(data, {
            Moneda: currency,
            TasaId: rateId,
            Lineas: lines,
          });
        send({ op: "save", k: x, data });
      }}
    >
      {x !== "rules" && (
        <label>
          Fecha
          <input
            required
            name="Fecha"
            type="date"
            value={day}
            onChange={(e) => {
              date(e.target.value);
              setRate("");
            }}
          />
        </label>
      )}
      {x === "rates" ? (
        <>
          <p>
            Cotización registrada en soles por dólar. El historial conserva las
            tasas anteriores.
          </p>
          <div className="fields">
            <label>
              Tipo de cambio
              <input
                required
                name="Cambio"
                type="number"
                min="1"
                max="99.9999"
                step=".0001"
                placeholder="3.6500"
              />
            </label>
            <label>
              Fuente
              <input
                required
                name="Fuente"
                maxLength={120}
                placeholder="Ej. SBS, SUNAT o Simulación"
              />
            </label>
            <label>Tipo de cotización<select name="Tipo"><option>Referencial</option><option>Compra</option><option>Venta</option></select></label>
            <label>Evidencia (URL opcional)<input name="Evidencia" type="url" maxLength={500} placeholder="https://..."/></label>
          </div>
        </>
      ) : x === "rules" ? (
        <>
          <label>
            Operación
            <select
              name="Regla"
              value={rule}
              onChange={(e) => choose(e.target.value)}
            >
              {Object.entries(defaults).map(([key, [name]]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p>Cuenta actual · {d.rules.find((r) => r.key === rule)?.Cuenta}</p>
          <label>
            Nueva cuenta
            <select name="Cuenta" key={rule} required>
              <option value="">Seleccionar</option>
              {accounts(defaults[rule][2])}
            </select>
          </label>
        </>
      ) : (
        <>
          <label>
            Concepto
            <input
              required
              name="Concepto"
              placeholder="Describe la operación"
            />
          </label>
          <FX
            {...{ day, currency, setCurrency, rateId, setRate }}
            rates={d.rates}
          />
          <h3>Distribución del asiento</h3>
          {lines.map((l, i) => (
            <div className="posting" key={i}>
              <select
                required
                aria-label="Cuenta"
                value={l.account}
                onChange={(e) => change(i, "account", e.target.value)}
              >
                <option value="">Cuenta contable</option>
                {accounts()}
              </select>
              <select
                aria-label="Movimiento"
                value={l.side}
                onChange={(e) => change(i, "side", e.target.value)}
              >
                <option>Debe</option>
                <option>Haber</option>
              </select>
              <input
                type="number"
                required
                placeholder="0.00"
                aria-label="Importe"
                min=".01"
                step=".01"
                value={l.amount}
                onChange={(e) => change(i, "amount", e.target.value)}
              />
              <button
                type="button"
                disabled={lines.length === 2}
                aria-label="Quitar línea"
                onClick={() => set(lines.filter((_, j) => i !== j))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={lines.length >= 80}
            onClick={() => set([...lines, blank("Debe")])}
          >
            + Añadir línea
          </button>
          <p className={a === b ? "notice" : "error"}>
            Debe {fmt(a)} · Haber {fmt(b)} · Diferencia {fmt(Math.abs(a - b))}
          </p>
        </>
      )}
      <button className="primary submit" disabled={busy || a !== b}>
        Guardar
      </button>
    </form>
  );
}
export function Checks({ k, d }) {
  const text = {
    trial:
      "Movimientos del periodo · Debe " +
      money(sum(d.trial, "Debe")) +
      " · Haber " +
      money(sum(d.trial, "Haber")) +
      " · Diferencia de saldos " +
      money(sum(d.trial, "Deudor") - sum(d.trial, "Acreedor")),
    books:
      "El total suma los débitos de la operación, incluidos costos y pagos. Abre un asiento para ver las cuentas.",
    review:
      "Saldos acumulados de la sede. Revisa diferencias por ajustes manuales, redondeos y operaciones históricas.",
    rules:
      "Cada cambio se aplica a las siguientes operaciones. Las versiones anteriores quedan disponibles para consulta.",
    rates:
      "Cotizaciones manuales · PEN por USD. Cada operación conserva la tasa elegida.",
    chart: "Selección del PCGE para la óptica con cuentas internas heredadas.",
  }[k];
  return text ? <p className="notice">{text}</p> : null;
}
export function BookDetail({ r, d }) {
  const rows = d.journal.filter((j) => r.Comprobante ? j.Comprobante === r.Comprobante : j.id === r.id);
  const name = (c) =>
    c + " " + (d.chart.find((a) => a.Código === c)?.Nombre || "");
  return (
    <>
      <h3>{r.Comprobante || r.id + " · Histórico sin comprobante"} · Partida doble</h3>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Debe</th>
              <th>Haber</th>
              <th>Soles</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j.id}>
                <td>{name(j.Debe)}</td>
                <td>{name(j.Haber)}</td>
                <td>
                  {money(j.Total)} {j.USD}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="notice">
        Debe y haber · {money(sum(rows, "Total"))} por lado
      </p>
    </>
  );
}

export function ClosureHistory({r}) {
  return <section><h3>Historial de cierres</h3>
    {!r.Historial?.length && <p>Cierre anterior a F2-04, sin instantánea histórica.</p>}
    {r.Historial?.map(e=><details key={e.id}><summary>{e.state} · {e.stamp} UTC · {e.actor}</summary>
      <p>{e.reason} · {e.snapshot.entries} movimientos · Débitos y créditos {money(e.snapshot.debits)}</p>
      <table><thead><tr><th>Cuenta</th><th>Saldo firmado</th></tr></thead><tbody>
      {e.snapshot.balances.map(([code,value])=><tr key={code}><td>{code}</td><td>{money(value)}</td></tr>)}
      </tbody></table></details>)}
  </section>;
}
export function Valuation({d}) {
  const [buy,setBuy]=useState(""),[sell,setSell]=useState("");
  const rates=d.rates.filter(r=>r.Fecha===today());
  const rate=id=>Math.round(Number(rates.find(r=>String(r.rateId)===id)?.Cambio||0)*10000);
  const rows=[...d.sale.filter(x=>x.saldoUSD>0).map(x=>({...x,kind:"Cobrar"})),...d.purchase.filter(x=>x.saldoUSD>0).map(x=>({...x,kind:"Pagar"}))];
  const bank=d.bankUSD;
  return <details><summary>Estimación cambiaria al día de hoy</summary>
    <p>Calcula diferencias no realizadas de documentos pendientes. El resultado es informativo y no genera asientos. Selecciona tasas verificadas de compra y venta; no se consultan en línea.</p>
    <div className="fields">{[["Compra",buy,setBuy],["Venta",sell,setSell]].map(([type,value,set])=><label key={type}>Tasa {type.toLowerCase()}
      <select value={value} onChange={e=>set(e.target.value)}><option value="">Selecciona</option>{rates.filter(r=>r.Tipo===type).map(r=><option key={r.id} value={r.rateId}>{r.Cambio} · {r.Tipo || "Referencial"} · {r.Fuente}</option>)}</select></label>)}</div>
    {bank && <p>Cuenta 10412 · saldo en libros {money(bank.book)} · USD identificados {usd(bank.amount)}{bank.unclassified? " · Movimientos sin USD identificado: "+bank.unclassified:""}. Solo movimientos manuales identificados; conciliación bancaria pendiente.</p>}
    {rows.length===0?<p>Sin documentos pendientes en dólares.</p>:rate(buy)&&rate(sell)?<table><thead><tr><th>Documento</th><th>Saldo USD</th><th>Libros</th><th>Valor estimado</th><th>Ganancia / pérdida</th></tr></thead><tbody>{rows.map(r=>{
      const v=valuation(r,rate(r.kind==="Cobrar"?buy:sell),r.kind);return <tr key={r.id}><td>{r.id}</td><td>{usd(r.saldoUSD)}</td><td>{money(r.Saldo)}</td><td>{money(v.projected)}</td><td>{money(v.gain)}</td></tr>;
    })}</tbody></table>:<p>Registra y selecciona ambas tasas de hoy.</p>}
  </details>;
}
