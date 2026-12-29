import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  Star,
  Clock3,
  Bell,
  Columns3,
  ChevronRight,
  ChevronLeft,
  Package,
  ArrowUpRight,
  LayoutGrid,
  List,
  PanelsTopLeft,
  Check,
} from "lucide-react";
import { today, money, modules as M, stages } from "../lib/catalog.mjs";
import { sum } from "../lib/views.mjs";
import {cleanNavigation,roleNavigationKey} from "../lib/role-workspace-f403.mjs";

const readStored=(key,fallback={})=>{try{return JSON.parse(localStorage.getItem(key)||"null")||fallback;}catch{return fallback;}};
function displayPrefs(value){
 const rest={...value};delete rest.fav;delete rest.recent;return rest;
}
export function usePrefs(me) {
 const scope=roleNavigationKey(me),sid=me?.sid;
 const [stored,setStored]=useState({scope:"",sid:"",display:{},nav:{fav:[],recent:[]},status:""});
 const queue=useRef(Promise.resolve()),sequence=useRef(0);
 useEffect(()=>{
  let active=true;
  const display=displayPrefs(readStored("mena.e02",readStored("lumen.e01")));
  const nav=cleanNavigation({...readStored(scope),fav:me?.workspace?.fav||[]},me);
  queueMicrotask(()=>{if(active)setStored(prev=>prev.scope===scope&&prev.sid===sid?{...prev,nav:cleanNavigation(prev.nav,me)}:{scope,sid,display,nav,status:""});});
  return ()=>{active=false;};
 },[scope,sid,me]);
 const current=cleanNavigation(stored.scope===scope&&stored.sid===sid?stored.nav:{fav:me?.workspace?.fav||[]},me);
 const prefs={...stored.display,...current,favStatus:stored.scope===scope&&stored.sid===sid?stored.status:""};
 function change(patch){
  const {fav,recent,...displayPatch}=patch;
  const display={...displayPrefs(readStored("mena.e02",stored.display)),...displayPatch};
  const nav=cleanNavigation({...current,...(fav!==undefined?{fav}:{}),...(recent!==undefined?{recent}:{})},me);
  setStored({scope,sid,display,nav,status:fav!==undefined?"Guardando favoritos…":prefs.favStatus});
  try{localStorage.setItem("mena.e02",JSON.stringify(display));if(scope)localStorage.setItem(scope,JSON.stringify({recent:nav.recent}));}catch{}
  if(fav!==undefined&&scope&&sid){
   const attempt=++sequence.current;
   const update=status=>setStored(prev=>prev.scope===scope&&prev.sid===sid&&sequence.current===attempt?{...prev,status}:prev);
   queue.current=queue.current.catch(()=>{}).then(async()=>{
    try{
     const res=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"workspacePrefs42",sid,site:me.site,data:{fav:nav.fav}})});
     const result=await res.json();
     if(!res.ok||!result.workspace)throw Error("No guardado");
     update("Favoritos guardados");
    }catch{update("No se guardaron los favoritos.");}
   });
  }
 }
 return [prefs,change];
}
export function Shortcuts({ prefs, change, can, go, d, k }) {
  const [open, toggle] = useState("");
  const fav = (prefs.fav || []).filter(x=>x!=="home"&&can(x));
  const alerts = [
    [
      "order",
      "Entregas vencidas",
      d.order.filter(
        (x) =>
          x.Entrega < today() && !["Cancelada", "Entregada"].includes(x.Estado),
      ),
    ],
    [
      "delivery",
      "Listas para entregar",
      d.delivery.filter((x) => x.Estado === "Lista"),
    ],
    ["alerts", "Stock y vencimientos", d.alerts],
    [
      "agenda",
      "Citas para hoy",
      d.agenda.filter(
        (x) =>
          x.Fecha === today() && !["Cancelada", "Atendida"].includes(x.Estado),
      ),
    ],
  ].filter(([x]) => can(x));
  return (
    <div
      className="shortcuts"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle("");
      }}
    >
      {[
        [Star, "Favoritos"],
        [Clock3, "Recientes"],
        [Bell, "Avisos"],
      ].map(([Icon, text]) => (
        <button
          key={text}
          title={text}
          aria-label={text}
          aria-expanded={text === open}
          onClick={() => toggle(open === text ? "" : text)}
        >
          <Icon />
          {text === "Avisos" && alerts.some((a) => a[2].length > 0) && <i />}
        </button>
      ))}
      {open && (
        <>
          <div className="catch" onClick={() => toggle("")} />
          <section className="popover">
            <h3>{open}</h3>{open==="Favoritos"&&prefs.favStatus&&<small role="status">{prefs.favStatus}{prefs.favStatus.startsWith("No se")&&<button type="button" onClick={()=>change({fav})}>Reintentar guardado</button>}</small>}
            {open === "Favoritos" && k!=="home" && (
              <button
                className="pin"
                onClick={() =>
                  change({
                    fav: fav.includes(k)
                      ? fav.filter((x) => x !== k)
                      : [k, ...fav],
                  })
                }
              >
                <Star />
                {fav.includes(k)
                  ? "Quitar vista actual"
                  : "Guardar vista actual"}
              </button>
            )}
            {open === "Avisos"
              ? alerts.map(([x, title, items]) => (
                  <button
                    key={x}
                    onClick={() => {
                      go(x);
                      toggle("");
                    }}
                  >
                    {title}
                    <b>{items.length}</b>
                  </button>
                ))
              : (open === "Favoritos"
                  ? fav
                  : (prefs.recent || []).filter(can)
                ).map((x) => (
                  <button
                    key={x}
                    onClick={() => {
                      go(x);
                      toggle("");
                    }}
                  >
                    {M[x].t}
                    <ChevronRight />
                  </button>
                ))}
          </section>
        </>
      )}
    </div>
  );
}
export function Trend({ sales, select }) {
  const [days, set] = useState(7),
    [focus, point] = useState(null);
  const series = Array.from({ length: days * 2 }, (_, i) => {
    const day = new Date(Date.parse(today()) - (days * 2 - 1 - i) * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      day,
      n: sum(
        sales.filter((r) => r.Fecha === day),
        "Total",
      ),
    };
  });
  const prev = series.slice(0, days),
    cur = series.slice(days),
    top = Math.max(1, ...series.map((a) => a.n));
  const delta = sum(cur, "n") - sum(prev, "n");
  const x = (i) => 16 + (i * 668) / (days - 1),
    y = (n) => 143 - (120 * n) / top;
  function line(arr) {
    return arr.map(({ n }, i) => (i ? "L" : "M") + x(i) + " " + y(n)).join(" ");
  }
  const active = cur[focus] || cur.at(-1);
  return (
    <section className="trend">
      <div className="row">
        <h3>Ventas por día</h3>
        <select
          aria-label="Intervalo del gráfico"
          value={days}
          onChange={(e) => {
            set(+e.target.value);
            point(null);
          }}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              {n} días
            </option>
          ))}
        </select>
      </div>
      <div className="trendTotal">
        <b>{money(sum(cur, "n"))}</b>
        <small>
          {delta >= 0 ? "+" : ""}
          {money(delta)} frente al periodo anterior
        </small>
      </div>
      <div className="graph">
        <svg
          viewBox="0 0 700 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#26b999" stopOpacity=".32" />
              <stop offset="1" stopColor="#26b999" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[23, 63, 103, 143].map((v) => (
            <path
              key={v}
              d={"M0 " + v + "h700"}
              stroke="currentColor"
              opacity=".1"
              strokeDasharray="5 4"
            />
          ))}
          <path
            d={line(prev)}
            fill="none"
            stroke="#99a8c2"
            strokeDasharray="6 6"
            strokeWidth="2"
          />
          <path d={line(cur) + " L684 150 H16 Z"} fill="url(#area)" />
          <path
            d={line(cur)}
            stroke="#0caa8d"
            fill="none"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {cur.map(({ day, n }, i) => (
            <circle
              key={day}
              cx={x(i)}
              cy={y(n)}
              r={day === active.day ? 6 : 3}
              stroke="#07987f"
              strokeWidth="2.5"
              fill="white"
            />
          ))}
        </svg>
        {cur.map(({ day, n }, i) => (
          <button
            key={day}
            style={{ left: x(i) / 7 + "%", width: 95 / days + "%" }}
            title={day + " · " + money(n)}
            onFocus={() => point(i)}
            onMouseEnter={() => point(i)}
            onClick={() => select(day)}
            aria-label={"Ventas " + day + " " + money(n)}
          >
            {(days === 7 || !(i % Math.ceil(days / 6))) && day.slice(8)}
          </button>
        ))}
      </div>
      <div className="row">
        <small>Actual　 · · · Anterior</small>
        <button className="dayLink" onClick={() => select(active.day)}>
          {active.day.slice(5).split("-").reverse().join("/")} ·{" "}
          {money(active.n)} <ArrowUpRight />
        </button>
      </div>
    </section>
  );
}
export function Records({ k, rows, cols, table, view, label, prefs, change, printable, sortKey }) {
  const [pagination, setPagination] = useState({sortKey,number:1});
  if(pagination.sortKey!==sortKey)setPagination({sortKey,number:1});
  const number=pagination.sortKey===sortKey?pagination.number:1;
  const to=number=>setPagination({sortKey,number});
  const grid = ["prod", "stock"].includes(k),
    board = ["order", "delivery"].includes(k);
  const layouts = ["Lista",...(grid?["Galería"]:board?["Tablero"]:[])];
  const layout = layouts.includes(prefs[k+"layout"]) ? prefs[k+"layout"] : "Lista",
    size = [10,15,30,50].includes(prefs.size) ? prefs.size : 15;
  const dense = prefs[k+"dense"]===true;
  const chosen = cols.filter((c) => !(prefs[k + "hide"] || []).includes(c));
  const enabled=chosen.length ? chosen : cols;
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    index = Math.min(pages, number);
  const slice = rows.slice((index - 1) * size, index * size);
  return (
    <>
      <div className="row viewbar noPrint">
        <div className="tools">
          {(grid || board) &&
            [
              [List, "Lista"],
              [grid ? LayoutGrid : PanelsTopLeft, grid ? "Galería" : "Tablero"],
            ].map(([Icon, text]) => (
              <button
                key={text}
                aria-pressed={layout === text}
                className={layout === text ? "chosen" : ""}
                onClick={() => change({ [k + "layout"]: text })}
              >
                <Icon />
                {text}
              </button>
            ))}
          {layout==="Lista"&&<button type="button" aria-pressed={dense} onClick={()=>change({[k+"dense"]:!dense})}>{dense?"Vista cómoda":"Vista compacta"}</button>}
        </div>
        {layout === "Lista" && (
          <details className="columns">
            <summary>
              <Columns3 size={16} />
              Columnas
            </summary>
            <section>
              <button type="button" onClick={()=>change({[k+"hide"]:[]})}>Restablecer columnas</button>
              {cols.map((c) => (
                <label key={c}>
                  <input
                    type="checkbox"
                    checked={enabled.includes(c)}
                    disabled={enabled.length === 1 && enabled.includes(c)}
                    onChange={() =>
                      change({
                        [k + "hide"]: cols.filter((f) =>
                          f === c ? enabled.includes(f) : !enabled.includes(f),
                        ),
                      })
                    }
                  />
                  {c}
                </label>
              ))}
            </section>
          </details>
        )}
      </div>
      <div className={"screenRows"+(dense?" dense-rows":"")}>
        {!rows.length ? (
          <div className="empty">
            <Package />
            <h3>Sin resultados</h3><p>Prueba con otros filtros o consulta otro periodo.</p>
          </div>
        ) : layout === "Tablero" ? (
          <div className="board">
            {[...stages, "Cancelada"]
              .filter((s) => k === "order" || rows.some((r) => r.Estado === s))
              .map((s) => {
                const group = rows.filter((r) => r.Estado === s);
                return (
                  <div key={s}>
                    <b>
                      {s} · {group.length}
                    </b>
                    {group.map((r) => (
                      <button key={r.id} onClick={() => view(k, r)}>
                        <small>{r.id}</small>
                        <strong>{label(r.Paciente)}</strong>
                        <span>{r.Entrega}</span>
                        <span className={"badge " + (r.Saldo ? "amber" : "")}>
                          {r.Saldo ? money(r.Saldo) + " pendiente" : "Pagada"}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })}
          </div>
        ) : layout === "Galería" ? (
          <div className="products gallery">
            {slice.map((r) => (
              <button key={r.id} onClick={() => view(k, r)}>
                {r.Imagen > 0 ? (
                  <Image
                    unoptimized
                    alt=""
                    src={"/" + r.Imagen + ".webp"}
                    width={440}
                    height={293}
                  />
                ) : (
                  <Package />
                )}
                <small>
                  {r.SKU} · {r.Categoría}
                </small>
                <b>{r.Nombre}</b>
                <span>
                  {money(r.Precio)}
                  <small>
                    {r.Categoría !== "Servicio" && r.Disponible + " disp."}
                  </small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          table(k, slice, enabled)
        )}
        {layout !== "Tablero" && (
          <div className="row pager">
            <select
              aria-label="Filas por página"
              value={size}
              onChange={(e) => {
                to(1);
                change({ size: +e.target.value });
              }}
            >
              {[10, 15, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n} por página
                </option>
              ))}
            </select>
            <span className="page-range">{rows.length?((index-1)*size+1).toLocaleString("es-PE")+"–"+Math.min(index*size,rows.length).toLocaleString("es-PE")+" de "+rows.length.toLocaleString("es-PE"):"0 registros"}</span>
            <div className="tools">
              <button
                disabled={index === 1}
                aria-label="Anterior"
                onClick={() => to(index - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">Página {index} de {pages}</span>
              <button
                disabled={index === pages}
                aria-label="Siguiente"
                onClick={() => to(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        )}
      </div>
      {printable && <div className="printing" aria-hidden="true">{table(k, rows, enabled)}</div>}
    </>
  );
}
export function History({ items, view }) {
  const [tab, select] = useState("");
  const subset = items.filter(([a]) => !tab || a === tab);
  return (
    <div className="history noPrint">
      <h3>Historial vinculado</h3>
      <div className="tools">
        {["", ...new Set(items.map(([a]) => a))].map((a) => (
          <button
            key={a}
            aria-pressed={tab===a} className={tab === a ? "chosen" : ""}
            onClick={() => select(a)}
          >
            {a ? M[a].t : "Todo"}
          </button>
        ))}
      </div>
      {subset
        .sort((a, b) =>
          String(b[1].Fecha || b[1].Entrega).localeCompare(
            String(a[1].Fecha || a[1].Entrega),
          ),
        )
        .map(([a, z]) => (
          <button className="link" key={z.id} onClick={() => view(a, z)}>
            <Check />
            {M[a].t} · {z.id}　{z.Fecha || z.Entrega}　{z.Estado}
            <ChevronRight />
          </button>
        ))}
    </div>
  );
}
