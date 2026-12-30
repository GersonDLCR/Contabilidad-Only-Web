"use client";
import {QuoteDetail46,QuotePipeline46,Collections46,CashWorkspace46,SalePayments46,ChangeCalculator46} from "./commercial46";
import {visibleWorkspaceFields} from "../lib/workspace-f402.mjs";
import {change46} from "../lib/commercial46.mjs";
import {Reception45,AppointmentDetail45,CareFollowups45} from "./care45";
import {canAdvanceRole} from "../lib/roles-f401.mjs";
import {RoleHome} from "./role-home.jsx";
import {initialWorkspace,canNavigate,canCreateFromHome,queueFor,queueMatches,roleNavigationKey} from "../lib/role-workspace-f403.mjs";
import {MaintenancePanel} from "./maintenance.jsx";
import {Stock27,Reservation27,Transit27} from "./inventory-f306r.jsx";
import {Inventory26Panel,InventoryReport26,TransferRequestPanel} from "./inventory-f306.jsx";
import {CatalogPanel} from "./catalog-f305.jsx";
import {RecoveryPanel,ApprovalPanel,LedgerPanel,recoveryKey,approvalDemoKey} from "./accounting-f304r.jsx";
import {BcrpPanel,FxAuditPanel} from "./accounting-f304.jsx";
import {extraProductFields,effectivePrice,displayTier} from "../lib/catalog-pricing.mjs";
import { peopleFields, Profile, LinkForm, payer, ContactImport, PatientTools } from "./people";
import {AgendaTools,CalendarAdmin,ClinicalDetails,ClinicalPrint} from "./clinical";
import {clinicalTemplates,asClock,weekDays} from "../lib/clinical-helpers.mjs";
import { useFocusBoundary } from "./focus";
import { Posting, FX, Checks, BookDetail, Valuation, ClosureHistory } from "./accounting";
import { dollars, usd } from "../lib/money.mjs";
import { Records, Trend, History, Shortcuts, usePrefs } from "./workspace";
import {
  PanelLeft,
  WalletCards,
  ClipboardList,
  PackageCheck,
  Receipt,
  Star,
  ArrowDownUp,
} from "lucide-react";
import { Login, Account, Manage, Branch, Events } from "./access";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import {
  Glasses,
  House,
  Eye,
  ShoppingBag,
  Boxes,
  Truck,
  Wallet,
  BookOpen,
  FileText,
  Users,
  ChartColumn,
  Settings,
  ChevronDown,
  Plus,
  Printer,
  Download,
  X,
  Menu,
  LogOut,
  ArrowUpRight,
  Check,
  ChevronRight,
  Sun,
  Moon,
  Package,
} from "lucide-react";
import {
  modules as M,
  methods,
  areas,
  money,
  today,
  stages,
  payments,
  cents,
} from "../lib/catalog.mjs";
import {StockDetail,CountPanel,BranchPanel,MovementLots} from "./inventory";
import {TreasuryPanel,CashPanel} from "./treasury";
import {Trace50,Trial50,Reconcile50,Financial50,Close50} from "./accounting50.jsx";
import {DueBoard49} from "./treasury49.jsx";
import {ReportsPanel,availableReports} from "./reports";
import {WorkspaceFinder,ModuleNavigation,ModuleSection,ModulePeriod,jumpTo} from "./module-workspace.jsx";
import {PayrollPanel} from "./payroll";
import {NotificationCenter} from "./notifications";
import {AdvancedPanel,ManagedAsset} from "./advanced-accounting";
import {FiscalPanel,FiscalDetail} from "./fiscal";
import {WorkPanel,WorkDetail,WorkPayments} from "./laboratory";
import {LabBoard48,OrderBoard48,WarrantyBoard48,PickupDetail48} from "./lab48.jsx";
import {SalesPanel,SaleDetail} from "./sales";
import {PurchasesPanel,PurchaseDetail,DebtPanel} from "./purchases";
import {SupplierBoard47} from "./logistics47.jsx";
import { sum, derive } from "../lib/views.mjs";
const icons = [
  House,
  Eye,
  ShoppingBag,
  Boxes,
  Truck,
  Wallet,
  BookOpen,
  FileText,
  Users,
  ChartColumn,
  Settings,
];
const amounts = [
  "Mayorista", "Convenio", "Promoción", "Compras",
  "PendienteConciliar", "Conciliado",
  "Apertura",
  "Deudor",
  "Acreedor",
  "Auxiliar",
  "Contable",
  "Ganancia",
  "Ingresos",
  "Egresos",
  "Neto",
  "Promedio",
  "Importe",
  "Total",
  "Saldo",
  "Cobrado","TotalVigente","Vencido",
  "Precio",
  "Costo",
  "Valor", "ValorActual", "ValorLocal", "CostoLocal",
  "Fondo",
  "Esperado",
  "Conteo",
  "Diferencia",
  "Base",
  "IGV",
  "Gastado",
  "Presupuesto",
  "Ventas",
  "Comisión",
  "Descuento",
  "Depreciación",
  "Meta",
  "Margen",
  ...methods,
];
const actions = {
  family: "Finalizar vínculo",
  pac: "Archivar o reactivar",
  reserve: "Liberar reserva",
  cash: "Cerrar turno",
  period: "Cambiar cierre",
  pay: "Cambiar conciliación",
  asset: "Depreciar este mes",
  user: "Activar o suspender",
  journal: "Revertir asiento completo",
  doc: "Cambiar estado simulado",
};
const norm = (x) =>
  String(x ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function Logo() {
  return (
    <div className="logo">
      <Glasses size={42} />
      Mena
    </div>
  );
}
function Cards({ items, links }) {
  return (
    <div className="cards">
      {items.map(([a, b], i) => (
        <section key={a}>
          <div className="metric">
            {[
              <WalletCards key="a" />,
              <ClipboardList key="b" />,
              <PackageCheck key="c" />,
              <Receipt key="d" />,
            ][i] || <ArrowDownUp />}
          </div>
          {links && (
            <button
              className="cover"
              aria-label={"Ver " + a}
              onClick={links[i]}
            />
          )}
          <span>{a}</span>
          <strong>{b}</strong>
        </section>
      ))}
    </div>
  );
}
export default function App() {
  const [session, set] = useState(),
    [k, page] = useState("home"),
    [expanded, expand] = useState(0),
    [mobile, menu] = useState(false),
    [q, search] = useState(""),
    [global, lookup] = useState(""),
    [modal, show] = useState(null),
    [error, fail] = useState(""),
    [msg, notify] = useState(""),
    [busy, wait] = useState(false),
    [sort, order] = useState(""),
    [reverse, flip] = useState(false),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [state, filter] = useState(""),
    [segment,setSegment] = useState(""),
    [workQueue,setWorkQueue] = useState(""),
    [prefs, change] = usePrefs(session?.me);
  const [cartKey, resetCart] = useState(0);
  const dark = prefs.dark;
  const sid = session?.me?.sid,
    site = session?.me?.site;
  useEffect(() => {
    if (!sid) return;
    let disposed = false;
    const check = () =>
      fetch("/api?status=1")
        .then((r) => {if(!r.ok)throw Error("Comprobación temporal no disponible");return r.json();})
        .then((info) => {
          if (!disposed && (info.sid !== sid || info.site !== site))
            window.location.reload();
        })
        .catch(() => {});
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [sid, site]);
  useEffect(() => {
    function key(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!modal) document.querySelector(".finder input")?.focus();
      }
      if (e.key === "Escape") {
        if (!busy) {
          show(null);
          menu(false);
          lookup("");
          fail("");
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal, busy]);
  useFocusBoundary(!!modal,".dialog","[data-dialog-title]");
  useFocusBoundary(mobile && !modal,"#menu-principal",".drawer-close");
  useEffect(()=>{
    const mq=window.matchMedia("(min-width:1101px)");
    const reset=e=>{if(e.matches)menu(false);};
    mq.addEventListener("change",reset);
    return ()=>mq.removeEventListener("change",reset);
  },[]);
  const lock = useRef(false);
  async function send(body) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      if(body?.k&&(["journal","adjust","period"].includes(body.k)&&["save","toggle"].includes(body.op||"save")||["closeYear20","openYear20","revalue20","reverseFx20","provision20","release20","settle20"].includes(body.op))&&sessionStorage.getItem(approvalDemoKey(session.me))==="1")body={...body,propose:true};
      const identity=body?.k&&(["pos","sale","purchase","expense","journal","fund","cash","pay","stock","transfer","adjust","prod","reserve","quote","treasury","rates","rules","period","chart","asset","budget","commission","lab","warranty","doc","sire"].includes(body.k)||body.k==="order"&&["pickupNotice48","confirmPickup48"].includes(body.op))&&!["downloadClinical","report22","bcrpPreview23"].includes(body.op)?JSON.stringify([session?.me?.id,session?.me?.site,body],(_key,value)=>value&&typeof value==="object"&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value):null;
      let requestId,recovery;
      if(identity){
        const key=recoveryKey(session.me),hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity))),b=>b.toString(16).padStart(2,"0")).join("");
        const existing=JSON.parse(sessionStorage.getItem(key)||"null");
        if(existing&&existing.hash!==hash)throw Error("Hay una solicitud interrumpida. Comprueba su estado antes de registrar otra operación.");
        requestId=existing?.requestId||crypto.randomUUID();
        recovery={key,hash,requestId};sessionStorage.setItem(key,JSON.stringify({hash,requestId}));
      }
      const payload=body?JSON.stringify({...body,requestId,version:session?.db?.version,site:session?.me?.site,sid:session?.me?.sid}):undefined;
      const options=body?{method:"POST",headers:{"content-type":"application/json"},body:payload}:{};
      let response;
      try{response=await fetch("/api",options);}
      catch(error){
        if(!identity)throw error;
        response=await fetch("/api",options);
      }
      const result=await response.json();
      if(identity && (response.status===400||response.ok&&result.me)){sessionStorage.removeItem(recovery.key);}
      if (result.error) throw Error(result.error);
      set(result);
      if (body) {
        show(null);
        if (result.login || body.op === "switch" || body.op === "switchRole42" || body.op === "login" || (result.me&&!canNavigate(result.me,k)))
          go(initialWorkspace(result.me)||"home",{},result.me);
        else {
          notify(result.proposed?"Solicitud pendiente de aprobación.":result.duplicate?"La operación ya estaba registrada; no se duplicó.":"Cambios guardados");
          setTimeout(() => notify(""), 2300);
          if (body.k === "pos") {
            go(result.me.rights.sale.length ? "sale" : "pos",{},result.me);
            resetCart((n) => n + 1);
          }
        }
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    fetch("/api")
      .then((r) => r.json())
      .then((x) => {
        if (x.error) return fail(x.error);
        if (x.me) {
          const first = initialWorkspace(x.me)||"home";
          page(first);
          expand(M[first].g);
        }
        set(x);
      })
      .catch(() => fail("No se pudo iniciar el servidor"));
  }, []);
  function go(x,options={},target=session?.me) {
    if(target&&!canNavigate(target,x))return;
    if(!target&&x!=="home")return;
    const selectedQueue=queueFor(target,options.queue,x);
    page(x);
    expand(M[x].g);
    search("");
    lookup("");
    show(options.create&&x!=="pos"&&canCreateFromHome(target,x)?{x,r:{},mode:"save"}:null);
    fail("");
    menu(false);
    order("");
    flip(false);
    start(options.from||"");
    end(options.to||"");
    filter("");
    setSegment("");
    setWorkQueue(selectedQueue?.mode==="records"?options.queue:"");
    if(target&&roleNavigationKey(target)===roleNavigationKey(session?.me)&&x!=="home"&&target.Rol!=="Contador físico")change({
      recent: [x, ...(prefs.recent || []).filter((t) => t !== x)].slice(0, 8),
    });
    window.scrollTo(0, 0);
    if(!(options.create&&x!=="pos"&&canCreateFromHome(target,x)))requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(options.section&&document.getElementById(options.section))jumpTo(options.section);
      else document.getElementById("contenido")?.focus({preventScroll:true});
    }));
  }
  if (!session || session.login)
    return (
      <Login
        key={session?.notice || (session?.setup ? "setup" : session?.rotate ? "rotate" : session?.enroll ? "enroll" : "login")}
        {...{ session, send, error, busy }}
      />
    );
  const { db, me } = session,
    d = derive(db, from, to),
    mod = M[k];
  const right = (x, a) => me.rights[x]?.includes(a),
    can = (x) => right(x, "read"),
    list = Object.keys(M).filter(can);
  const refs = new Map();
  for (const x of Object.keys(M)) for (const r of db[x]) refs.set(r.id, [x, r]);
  function label(v) {
    const ref = refs.get(v);
    if (!ref) return v;
    const [, r] = ref;
    return (
      r.Nombre ||
      r.Serie ||
      (r.Paciente ? v + " · " + (refs.get(r.Paciente)?.[1].Nombre || "") : v)
    );
  }
  function fmt(f, v, x = k) {
    if (v === undefined || v === null || v === "")
      return f === "Responsable" && ["sale", "quote"].includes(x)
        ? "Pago propio"
        : "—";
    if(f==="Duración"&&x==="agenda")return v+" min";
    if (["Código", "Comprobante", "Origen", "Revierte"].includes(f))
      return String(v);
    if (f === "Cuenta" && x === "rules")
      return v + " · " + (db.chart.find((c) => c.Código === v)?.Nombre || "");
    if(f==="Almacén")return String(v).split(", ").map(id=>d.AlmacenesInventario?.find(w=>w.id===id)?.Nombre||label(id)).join(" · ");
    if (f === "ubicación")
      return Object.entries(v)
        .map(([a, n]) => label(a) + " · " + n)
        .join(" / ");
    if (f==="DuplicadosCatálogo")return v.join(" · ");
    if (Array.isArray(v))
      return v
        .map((l) => l.q + " × " + l.Nombre + " · " + money(l.q * l.Precio))
        .join(" / ");
    if (
      typeof v === "number" &&
      (amounts.includes(f) ||
        f === "Debe" ||
        f === "Haber" ||
        (f === "Disponible" && x === "budget"))
    )
      return money(v);
    if (["Debe", "Haber"].includes(f) && x === "journal")
      return v + " · " + db.chart.find((a) => a.Código === v)?.Nombre;
    return String(f === "id" ? v : label(v));
  }
  const match = (r, s, x) =>
    Object.entries(r).some(
      ([f, v]) =>
        !["Recepción","NotasCredito","CreditosAplicados","ExistenciasLocales","Partidas","Valorizaciones","Fusiones","Representaciones","HistorialConsentimiento","DetalleIdentidad","Recordatorios","PermisosContacto","CoincidenciasSedes","Adjuntos","Enmiendas","Atestaciones","PuedeAtestiguar"].includes(f) && (norm(fmt(f, v, x)).includes(norm(s)) || norm(v).includes(norm(s))),
    );
  function view(x, r) {
    if (
      [
        "alerts",
        "delivery",
        "stock",
        "bank",
        "due",
        "ledger",
        "margin",
        "sire",
      ].includes(x) &&
      refs.has(r.id)
    )
      [x, r] = refs.get(r.id);
    if (!can(x)) return;
    fail("");
    show({ x, r, mode: "view" });
  }
  function edit(x, r = {}, mode = "save", source) {
    fail("");
    show({ x, r, mode, source });
  }
  const sales = d.sale.filter((s) => s.Estado !== "Devuelta").map(s=>({...s,Total:s.TotalVigente??s.Total})),
    active = d.order.filter(
      (o) => !["Cancelada", "Entregada"].includes(o.Estado),
    ),
    day = today();
  const periodRows = (k==="review"&&d.ControlContable50 ? d.ControlContable50 : d[k]).filter(r=>!r.Fecha||(!from||r.Fecha>=from)&&(!to||r.Fecha<=to));
  const activeQueue=queueFor(me,workQueue,k);
  const rows = periodRows.filter(r=>(!state||r.Estado===state)&&(k!=="pac"||!segment||r.Segmento===segment)&&match(r,q.trim(),k)&&(!activeQueue||queueMatches(me,workQueue,k,r,day)));
  if (sort)
    rows.sort(
      (a, b) =>
        (reverse ? -1 : 1) *
        (typeof a[sort] === "number"
          ? a[sort] - b[sort]
          : String(label(a[sort])).localeCompare(String(label(b[sort])), "es", {
              numeric: true,
            })),
    );
  const statuses = [...new Set([...periodRows.map((r) => r.Estado),state].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  const hasPeriod = !!db[k][0]?.Fecha || ["chart","trial","margin","staff","report","flow","analysis","stock"].includes(k);
  const hasOperations = ["order","delivery","stock","staff","attendance","commission","journal","period","prod","rates","chart","asset","budget","doc","sire","lab","warranty","purchase","cash","quote","agenda","rx","clinical","pac","user","branch","config"].includes(k) || (k==="reserve"&&right("reserve","toggle")&&right("reserve","create")) || (k==="transfer"&&right("transfer","interbranch")) || (["sale","due"].includes(k)&&right("sale","read")&&!!d.Cartera17) || (k==="vendor"&&right("purchase","read")) || (["treasury","due","bank"].includes(k) && right("treasury","read"));
  const hasAnalysis = availableReports(k,right).length>0 || ["report","journal","rates","review","audit","trial","books","rules","chart","ledger","period"].includes(k) || (k==="stock"&&me.Rol!=="Contador físico"&&right("move","read"));
  function csv() {
    if (!right(k, "export")) return;
    const cols = ["id", ...visibleWorkspaceFields(k,mod.cols,can("journal"))],
      cell = (s) =>
        '"' + (/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    const url = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
            [cols, ...rows.map((r) => cols.map((f) => fmt(f, r[f])))]
              .map((row) => row.map(cell).join(";"))
              .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = k + "-" + today() + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function table(x, data, cols = M[x].cols) {
    cols=visibleWorkspaceFields(x,cols,can("journal"));
    return (
      <div className="overflow" tabIndex={0} role="region" aria-label={"Tabla de " + M[x].t}>
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th
                  className={
                    data.some((r) => typeof r[c] === "number") ? "numeric" : ""
                  }
                  scope="col" aria-sort={sort===c?(reverse?"descending":"ascending"):undefined}
                  key={c}
                >
                  <button className="sort-button" type="button" onClick={()=>{order(c);flip(sort===c && !reverse);}}>
                    {c === "id" ? "Código" : c}
                    {sort === c ? (reverse ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {data.map((r, i) => (
              <tr key={r.id ?? i} onClick={() => view(x, r)}>
                {cols.map((f, j) => (
                  <td
                    key={f}
                    title={fmt(f, r[f], x)}
                    className={typeof r[f] === "number" ? "numeric" : ""}
                  >
                    {!j && r.Imagen > 0 && (
                      <Image
                        unoptimized
                        width={440}
                        height={293}
                        className="tiny"
                        src={"/" + r.Imagen + ".webp"}
                        alt=""
                      />
                    )}
                    <span
                      className={
                        f === "Estado"
                          ? "badge " +
                            (/Pendiente|Borrador|Observado|Programada/.test(
                              r[f],
                            )
                              ? "amber"
                              : "")
                          : ""
                      }
                    >
                      {fmt(f, r[f], x)}
                    </span>
                  </td>
                ))}
                <td>
                  <button type="button" aria-label={"Abrir detalle de " + (r.Nombre || r.id || i + 1)} onClick={(e) => { e.stopPropagation(); view(x, r); }}>
                    <ChevronRight />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.length && <p className="empty">Sin registros para mostrar</p>}
      </div>
    );
  }
  function tableLines(s) {
    return (
      <div className="overflow">
        <table>
          <thead>
            <tr>
              <th>Descripción</th>
              <th>Cant.</th>
              <th>Precio</th>
              <th>Importe</th>
            </tr>
          </thead>
          <tbody>
            {s.Detalle.map((l, j) => (
              <tr key={j}>
                <td>{l.Nombre}</td>
                <td>{l.q}</td>
                <td>{money(l.Precio)}</td>
                <td>{money(l.Precio * l.q)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Descuento {money(s.Descuento)} · Base{" "}
          {money(Math.round((s.Total * 100) / 118))} · IGV{" "}
          {money(s.Total - Math.round((s.Total * 100) / 118))}
        </p>
      </div>
    );
  }
  function detail({ x, r }) {
    const def = M[x],
      sale = d.sale.find((s) => s.id === r.Venta),
      change = (op, data = {}) => {
        if (confirm("¿Confirmar esta operación en " + r.id + "?"))
          send({ k: x, op, id: r.id, data });
      };
    const related = ["pac", "sale", "order", "prod"].includes(x)
      ? [
          "agenda",
          "quote",
          "reserve",
          "rx",
          "clinical",
          "sale",
          "order",
          "lab",
          "doc",
          "pay",
          "move",
          "warranty",
        ].flatMap((a) =>
          d[a]
            .filter(
              (z) =>
                (Object.values(z).includes(r.id) ||
                  (x === "pac" &&
                    ["doc", "pay"].includes(a) &&
                    d.sale.some(
                      (s) =>
                        s.id === (z.Venta || z.Referencia) &&
                        [s.Paciente, s.Responsable].includes(r.id),
                    ))) &&
                z.id !== r.id,
            )
            .map((z) => [a, z]),
        )
      : [];
    return (
      <>
        <p>
          {r.id} · {d.branch.at(-1)?.Nombre || "Mena"}
          {x === "doc" && " · SIN VALOR TRIBUTARIO"}
        </p>
        {r.Imagen > 0 && (
          <Image
            unoptimized
            width={440}
            height={293}
            className="preview"
            src={"/" + r.Imagen + ".webp"}
            alt=""
          />
        )}
        {r.Detalle && tableLines(r)}
        {x==="order"&&<PickupDetail48 {...{d,r,right,send,busy}}/>}
        {["order","lab","warranty"].includes(x)&&<WorkDetail {...{d,x,r,right,send,busy,me}}/>}
        {x==="asset"&&<ManagedAsset {...{d,r}}/>}
        {x==="doc"&&<FiscalDetail {...{d,r,right,send,busy,me}}/>}
        {x==="sale"&&<SaleDetail {...{d,r,right,send,busy}}/>}
        {r.Catalogo25&&<details><summary>Auditoría comercial y unidades originales</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(r.Catalogo25,null,2)}</pre></details>}
        {x === "prod" && <section><h3>Catálogo comercial</h3><p>{r.Familia || "Sin familia"} · {r.Variante || "Sin variante"} · {r.Unidad} · {r.Activo === "No" ? "Inactivo" : "Activo"}</p><p>Mayorista: {money(r.Mayorista || 0)} · Convenio: {money(r.Convenio || 0)}</p>{r.DuplicadosCatálogo?.length>0&&<p role="alert">Posibles duplicados históricos: {r.DuplicadosCatálogo.join(" · ")}. Corrige los códigos tras verificar los productos.</p>}<p>{r.Material} {r.Color} · {r.Calibre} / {r.Puente} / {r.Varilla} · {r.Índice} {r.Tratamiento}</p><p>Equivalencias: caja {r.UnidadesCaja||"—"} · par {r.UnidadesPar||"—"} (unidades base). Promoción: {money(r.Promoción||0)} {r.InicioPromo} – {r.FinPromo}</p><h4>Historial de precios</h4>{(r.HistorialPrecios || []).map((h,i)=><p key={i}>{h.created} UTC · {money(h.retail)} · Mayorista {money(h.wholesale)} · Convenio {money(h.agreement)} · {h.actor}</p>)}</section>}
        {["prod","stock"].includes(x)&&r.Categoría!=="Servicio"&&<StockDetail {...{d,r}}/>}
        {x==="move"&&<MovementLots r={r}/> }
        {x === "rx" && (
          <div className="overflow">
            <table>
              <thead>
                <tr>
                  <th>Ojo</th>
                  {[
                    "Esfera",
                    "Cilindro",
                    "Eje",
                    "Adición",
                    "DNP",
                    "Altura",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["OD", "OI"].map((side) => (
                  <tr key={side}>
                    <td>{side}</td>
                    {[
                      "Esfera",
                      "Cilindro",
                      "Eje",
                      "Adición",
                      "DNP",
                      "Altura",
                    ].map((t) => (
                      <td key={t}>{fmt(t, r[side + " " + t])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {x === "order" && (
          <div className="steps">
            {stages.map((s, i) => (
              <span
                key={s}
                className={i <= stages.indexOf(r.Estado) ? "done" : ""}
              >
                {s}
              </span>
            ))}
          </div>
        )}
        {["rx","clinical"].includes(x) && <ClinicalDetails key={r.id} {...{x,r,d,me,right,send,busy}}/>}
        {["rx","clinical"].includes(x)&&right(x,"export")&&<ClinicalPrint {...{x,r,d,me}}/>}
        {x==="purchase"&&<PurchaseDetail key={r.id} {...{d,r,right,send,busy}}/>}
        {x==="vendor"&&right("purchase","read")&&<DebtPanel {...{d,view}} vendorId={r.id}/>}
        {x==="sale"&&<SalePayments46 {...{d,r,right,view}}/>}
        {x==="quote"&&<QuoteDetail46 key={r.id} {...{r,d,right,send,busy,view,edit}}/>}
        {x==="agenda"&&<AppointmentDetail45 key={r.id} {...{r,d,right,me,send,busy,view,edit}}/>}
        {x === "pac" && <Profile {...{ r, d, view, edit, right, send, busy, me }} />}
        {["books", "journal"].includes(x) && <BookDetail {...{ r, d }} />}
        {x==="period" && <ClosureHistory r={r}/>}
        {x==="chart" && r.Revisión && <p>{r.Revisión}</p>}
        {x==="rates" && r.Evidencia && <p>Evidencia registrada: {r.Evidencia}</p>}
        <div className="details">
          {Object.entries(r)
            .filter(
              ([f, v]) =>
                visibleWorkspaceFields(x,[f],can("journal")).length>0 &&
                !(
                  x === "rx" &&
                  /^(OD|OI) (Esfera|Cilindro|Eje|Adición|DNP|Altura)$/.test(f)
                ) &&
                !["Recepción","NotasCredito","CreditosAplicados","ExistenciasLocales","Partidas","Valorizaciones","sites", "deny", "rateId", "key", "saldoUSD", "HistorialPrecios","Reglas25","Similares25","HistorialCatalogo25","Catalogo25","ContratosAplicables25","DuplicadosCatálogo","Coincidencias","CandidatasFusion","Fusiones","FichasConsolidadas","CoincidenciasSedes","Representaciones","PermisosContacto","HistorialConsentimiento","DetalleIdentidad","Recordatorios","Adjuntos","Enmiendas","Atestaciones","PuedeAtestiguar","ConsentimientoClínico","ProfesionalId"].includes(f) &&
                f !== "Detalle" &&
                !(x==="purchase"&&r.Recepción&&["Producto","Cantidad"].includes(f)) &&
                f !== "id" &&
                v !== "" &&
                !(methods.includes(f) && !v),
            )
            .map(([f, v]) => (
              <div key={f}>
                <small>{x==="pac"&&f==="Consentimiento"?"Marca anterior de consentimiento":f}</small>
                <b>{fmt(f, v, x)}</b>
              </div>
            ))}
        </div>
        {sale && (
          <>
            <h3>Venta vinculada</h3>
            {tableLines(sale)}
            <p>
              Cliente · {label(sale.Paciente)}　 Total {money(sale.Total)}　
              Saldo {money(sale.Saldo)}
            </p>
          </>
        )}
        <div className="tools noPrint">
          {x === "user" && r.id !== me.id && (
            <button className="primary" onClick={() => edit(x, r, "grant")}>
              Gestionar acceso
            </button>
          )}
          {x === "user" && r.id === me.id && (
            <button onClick={() => edit("config", {}, "account")}>
              Mi cuenta
            </button>
          )}
          {!r.Gestion18 && def.fields && def.editable && right(x, "edit") && !(x==="pac"&&r.FichaPrincipal) && !(x === "agenda" && ["Atendida", "Cancelada"].includes(r.Estado)) && (
            <button onClick={() => edit(x, r)}>Editar</button>
          )}
          {def.states.map(
            (s, i) =>
              !r.Gestion18 && right(x, "state") && canAdvanceRole(me.Rol,x,s) &&
              s !== r.Estado &&
              (x !== "order" ||
                (i === stages.indexOf(r.Estado) + 1 &&
                  r.Estado !== "Cancelada")) &&
              x !== "quote" && !(x==="order"&&s==="Entregada"&&right("delivery","read")&&right("pac","read")&&right("sale","read")) &&
              (x !== "agenda" || (s!=="Cancelada"&&({ Programada: ["Confirmada", "Cancelada"], Confirmada: ["En sala", "Cancelada"], "En sala": ["Atendida", "Cancelada"] }[r.Estado] || []).includes(s))) && (
                <button key={s} onClick={() => change("state", { Estado: s })}>
                  {s}
                </button>
              ),
          )}
          {x === "pac" &&
            r.Estado === "Activo" &&
            (r.Tipo === "Empresa"
              ? ["pos", "quote"]
              : ["agenda", "rx", "clinical", "pos", "quote"]
            )
              .filter((y) => right(y, "create"))
              .map((y) => (
                <button key={y} onClick={() => edit(y, { Paciente: r.id })}>
                  + {M[y].t}
                </button>
              ))}
          {x === "agenda" && r.Estado === "Atendida" && right("clinical", "create") && !d.clinical.some(c=>c.Cita===r.id) && (
            <button onClick={() => edit("clinical", { Paciente: r.Paciente, Cita: r.id, Profesional: r.Profesional, ProfesionalId:r.ProfesionalId, Fecha: r.Fecha })}>Registrar atención clínica</button>
          )}
          {x === "rx" && right(x, "create") && (
            <button
              onClick={() => edit("rx", { ...r, id: undefined, Fecha: day })}
            >
              Nueva versión
            </button>
          )}
          {x==="quote"&&r.Estado==="Vigente"&&right("quote","create")&&right("quote","state")&&<button onClick={()=>edit("quote",{...r,id:undefined,Fecha:day,Vigencia:day,RevisionCotizacion32:r.id})}>{r.Vigencia<day?"Renovar cotización":"Revisar cotización"}</button>}
          {x==="quote"&&(d.RevisionesCotizacion32||[]).filter(q=>q.old_quote===r.id||q.new_quote===r.id).map(q=><p key={q.old_quote}>Revisión {q.old_quote} → {q.new_quote} · {q.reason} · {q.actor}</p>)}
          {x === "quote" &&
            right("pos", "create") &&
            ((!r.Descuento && ["Público","Histórica sin lista"].includes(r.ListaPrecio)) || right("pos", "discount")) &&
            right(x, "state") &&
            r.Estado === "Vigente" && r.Vigencia >= day && (
              <button
                className="primary"
                onClick={() =>
                  edit("pos", { ...r, id: undefined, Fecha: day }, "save", r.id)
                }
              >
                Convertir en venta
              </button>
            )}
          {["sale", "purchase"].includes(x) &&
            right(x, "pay") &&
            r.Saldo > 0 && (
              <button className="primary" onClick={() => edit(x, r, "pay")}>
                {x === "sale" ? "Cobrar" : "Pagar"} {money(r.Saldo)}
              </button>
            )}
          {x === "sale" && right(x, "refund") && r.Estado !== "Devuelta" && !r.TotalNotas && !d.AplicacionesCliente17?.some(a=>a.sale===r.id) && (
            <button onClick={() => edit(x, r, "refund")}>
              Devolver venta completa
            </button>
          )}
          {sale && can("sale") && (
            <button onClick={() => view("sale", sale)}>Abrir venta</button>
          )}
          {x === "order" && sale?.Saldo > 0 && right("sale", "pay") && (
            <button
              className="primary"
              onClick={() => edit("sale", sale, "pay")}
            >
              Cobrar saldo
            </button>
          )}
          {x === "reserve" &&
            right("pos", "create") &&
            right(x, "toggle") &&
            r.Estado === "Reservada" && r.Vence >= today() && (
              <button
                className="primary"
                onClick={() =>
                  edit("pos", {
                    Reserva: r.id,
                    Almacén: r.Almacén,
                    Paciente: r.Paciente,
                    Detalle: [{ product: r.Producto, q: r.Cantidad }],
                  })
                }
              >
                Vender reserva
              </button>
            )}
          {actions[x] &&
            !(x==="doc"&&r.Fiscal19) &&
            !(x==="asset"&&d.PlanesActivo20?.some(p=>p.asset===r.id)) &&
            right(x, "toggle") &&
            !(x === "user" && r.id === me.id) &&
            !(x === "family" && r.Estado !== "Activo") && !(x==="pac"&&r.FichaPrincipal) &&
            !(x === "reserve" && r.Estado !== "Reservada") &&
            !(
              (x === "pay" && r.Medio === "Efectivo") ||
              (x === "cash" && (r.Estado === "Cerrado" || d.Turnos16?.some(t=>t.turn===r.id))) ||
              (x === "journal" && (!r.Manual || r.Reversión)) ||
              (x === "period" && me.Rol !== "Administrador")
            ) && (
              <button
                onClick={() =>
                  ["cash","period"].includes(x) ? edit(x, r, "toggle") : change("toggle")
                }
              >
                {x === "pac"
                  ? r.Estado === "Activo"
                    ? "Archivar ficha"
                    : "Reactivar ficha"
                  : actions[x]}
              </button>
            )}
          {right(x, "export") && <button onClick={() => window.print()}>
            <Printer /> Imprimir
          </button>}
        </div>
        {related.length > 0 && (
          <History key={r.id} items={related} view={view} />
        )}
      </>
    );
  }
  const totals = visibleWorkspaceFields(k,mod.cols,can("journal")).filter(
    (f) =>
      [
        "Total",
        "Saldo",
        "Importe",
        "Valor",
        "IGV",
        "Margen",
        "Comisión",
        "Costo",
        "Ventas",
        "Gastado",
        "Presupuesto",
        "Debe",
        "Haber",
      ].includes(f) &&
      rows.some((r) => typeof r[f] === "number") &&
      k !== "report" &&
      k !== "move",
  );
  const dashboard = (
    <>
      <div className="split">
        <Trend
          sales={sales}
          select={(date) => {
            go("sale");
            start(date);
            end(date);
          }}
        />
        <section>
          <h3>Órdenes activas</h3>
          {stages.slice(0, 5).map((s) => {
            const n = active.filter((x) => x.Estado === s).length;
            return (
              <button
                className="bar"
                key={s}
                onClick={() => {
                  go("order");
                  filter(s);
                }}
              >
                {s}
                <i
                  style={{
                    width: (100 * n) / Math.max(1, active.length) + "%",
                  }}
                />
                <b>{n}</b>
              </button>
            );
          })}
        </section>
      </div>
      <section>
        <div className="row">
          <h3>Próximas entregas</h3>
          <button onClick={() => go("order")}>
            Ver órdenes <ArrowUpRight />
          </button>
        </div>
        {table(
          "order",
          active.sort((a, b) => a.Entrega.localeCompare(b.Entrega)).slice(0, 6),
          ["id", "Paciente", "Entrega", "Saldo", "Estado"],
        )}
      </section>
    </>
  );
  return (
    <div
      className={
        "app " + (dark ? "dark " : "") + (prefs.compact ? "compact" : "")
      }
    >
      <a className="skip-link" inert={!!modal || mobile} href="#contenido">Ir al contenido</a>
      <aside id="menu-principal" role={mobile ? "dialog" : undefined} aria-modal={mobile || undefined} tabIndex={-1} inert={!!modal} aria-label="Menú principal" className={mobile ? "shown" : ""}>
        <button className="drawer-close" type="button" onClick={()=>menu(false)}><X/> Cerrar menú</button>
        <div className="sidebar-brand"><Logo /><span>Gestión óptica</span></div>
        <nav aria-label="Módulos de Mena" className="sidebar-nav">
        {me.Rol!=="Contador físico"&&!!prefs.fav?.length&&<div className="sidebar-priority"><small>Favoritos</small>{prefs.fav.filter(can).slice(0,4).map(x=><button type="button" key={x} title={M[x].t} onClick={()=>go(x)}><Star size={15}/><span>{M[x].t}</span></button>)}</div>}
        {areas.map((group, i) => {
          const children = list.filter((x) => M[x].g === i),
            I = icons[i];
          const family=i===0?0:i<5?1:i<10?5:10;
          const firstGroup=!list.some(x=>M[x].g>=family&&M[x].g<i);
          if (!children.length) return null;
          return (
            <div key={group} className="nav-group">
              {firstGroup && (
                <small>
                  {
                    {
                      0: "General",
                      1: "Operación",
                      5: "Gestión",
                      10: "Sistema",
                    }[family]
                  }
                </small>
              )}
              <button
                title={group} aria-label={group}
                aria-current={children.length===1 && children[0]===k?"page":undefined}
                aria-expanded={children.length > 1 ? expanded === i : undefined}
                className={"nav-parent " + (mod.g === i ? "selected" : "")}
                onClick={() =>
                  children.length === 1
                    ? go(children[0])
                    : (change({ compact: false }),
                      expand(expanded === i && !prefs.compact ? -1 : i))
                }
              >
                <I />
                <span className="nav-label">{group}</span>
                {children.length > 1 && <ChevronDown className={"nav-chevron " + (expanded === i ? "is-expanded" : "")} />}
              </button>
              {children.length > 1 &&
                expanded === i &&
                <div className="nav-children">{children.map((x) => (
                  <button
                    aria-current={x === k ? "page" : undefined}
                    className={"child " + (x === k ? "current" : "")}
                    key={x}
                    onClick={() => go(x)}
                  >
                    {M[x].t}
                  </button>
                ))}</div>}
            </div>
          );
        })}
        </nav>
        <div className="sidebar-footer"><span className="environment-dot" aria-hidden="true"/><div><strong>{me.Rol}</strong><span>{me.hostedDemo?"Demo web temporal":"Datos de prueba"}</span></div></div>
      </aside>
      {mobile && <div className="shade" onClick={() => menu(false)} />}
      <main inert={!!modal || mobile}>
        <header className="workspace-header">
          <div className="header-context">
          <button
            className="fold"
            aria-label={prefs.compact?"Expandir menú":"Plegar menú"} aria-pressed={!!prefs.compact}
            onClick={() => change({ compact: !prefs.compact })}
          >
            <PanelLeft />
          </button>
          <button
            aria-label="Abrir menú"
            aria-expanded={mobile}
            aria-controls="menu-principal"
            className="burger"
            onClick={() => menu(true)}
          >
            <Menu />
          </button>
          <select
            className="sitePicker"
            aria-label="Empresa y sede"
            value={site}
            disabled={busy||prefs.favStatus==="Guardando favoritos…"}
            onChange={(e) => {
              if (
                confirm(
                  "¿Cambiar de sede? Se descartará el formulario sin guardar.",
                )
              )
                send({ op: "switch", data: { site: Number(e.target.value) } });
            }}
          >
            {me.places.map((a) => (
              <option key={a.id} value={a.id}>
                {a.Nombre} · {a.Sede}
              </option>
            ))}
          </select>
          </div>
          <WorkspaceFinder query={global} setQuery={lookup} allowed={list} modules={M} db={db} match={match} label={label} go={go} view={view}/>
          <div className="header-actions">
          {me.Rol!=="Contador físico"&&<Shortcuts key={roleNavigationKey(me)} {...{ prefs, change, k, d, can, go }} />}
          {!["Contador físico","Auditor"].includes(me.Rol)&&<NotificationCenter key={me.sid+"-"+me.site} me={me} version={db.version} go={go}/>}
          <button aria-label={dark ? "Activar tema claro" : "Activar tema oscuro"} title="Tema" onClick={() => change({ dark: !dark })}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            title="Mi cuenta y sesiones" aria-label="Mi cuenta y sesiones"
            className="avatar"
            onClick={() => edit("config", {}, "account")}
          >
            {me.Nombre.split(" ")
              .slice(0, 2)
              .map((w) => w[0])
              .join("")}
          </button>
          <div className="who">
            <b>{me.Nombre}</b>
            {me.roles?.length>1?<label className="active-profile"><span>Perfil activo</span><select aria-label="Perfil activo" value={me.Rol} disabled={busy||prefs.favStatus==="Guardando favoritos…"} onChange={e=>{if(confirm("¿Cambiar de perfil? Se descartarán los formularios sin guardar.")){resetCart(n=>n+1);send({op:"switchRole42",data:{role:e.target.value}});}}}>{me.roles.map(role=><option key={role}>{role}</option>)}</select></label>:<small>{me.Rol}</small>}
          </div>
          <button title="Cerrar sesión" aria-label="Cerrar sesión" onClick={() => send({ op: "logout" })}>
            <LogOut />
          </button>
          </div>
        </header>
        {me.hostedDemo&&<div role="status" className="demo-banner noPrint"><div><strong>Entorno de demostración</strong><span>Datos ficticios · cambios temporales de hasta 2 horas. No ingreses datos reales.</span></div><button disabled={busy} onClick={()=>{if(confirm("¿Descartar todos los cambios de esta copia?"))send({op:"demoReset"});}}>Reiniciar demo</button></div>}
        <article key={site+"-"+me.Rol} id="contenido" tabIndex={-1} aria-busy={busy}>
          <RecoveryPanel me={me}/>
          {busy && <div className="operation-status noPrint" role="status">Procesando operación…</div>}
          <div className="row heading">
            <div>
              <div className="page-breadcrumb">{areas[mod.g]} <ChevronRight size={14} aria-hidden="true"/> {mod.t}</div>
              <h1>{mod.t}</h1>
              <small className="page-date">
                {new Date(day + "T12:00Z").toLocaleDateString("es-PE", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </small>
            </div>
            <div className="tools noPrint">
              {k !== "home" && k !== "pos" && <button type="button" className="records-jump" onClick={()=>jumpTo("registros-modulo")}><ClipboardList/> Ver registros</button>}
              {k !== "home" && k !== "pos" && right(k, "export") && (
                <>
                  <button onClick={csv}>
                    <Download /> CSV
                  </button>
                  <button title="Imprimir" aria-label="Imprimir" onClick={() => window.print()}>
                    <Printer />
                  </button>
                </>
              )}
              {(mod.fields ||
                ["rates", "rules", "family"].includes(k) ||
                k === "home" ||
                k === "sale") &&
                k !== "pos" &&
                right(k === "home" || k === "sale" ? "pos" : k, "create") && (
                  <button
                    className="primary"
                    onClick={() =>
                      ["home", "sale"].includes(k) ? go("pos") : edit(k)
                    }
                  >
                    <Plus />
                    {["home", "sale"].includes(k) ? "Nueva venta" : "Agregar"}
                  </button>
                )}
            </div>
          </div>
          {error && !modal && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {mod.g === 7 && (
            <p className="notice">
              Simulación local · No se envían documentos a SUNAT. Los importes
              incluyen IGV del 18 % para la demostración.
            </p>
          )}
          {k === "home" ? (
            <RoleHome key={roleNavigationKey(me)} {...{me,d,go,prefs,change}}>{me.Rol==="Administrador"?dashboard:null}</RoleHome>
          ) : k === "pos" ? (
            <Editor
              key={cartKey}
              {...{ d, busy, send, label, right }}
              x="pos"
              r={{}}
              mode="save"
            />
          ) : (
            <>
              <ModuleNavigation operations={hasOperations} analysis={hasAnalysis}/>
              {hasPeriod&&<ModulePeriod {...{from,to,start,end}} today={day}/>}
              {totals.length > 0 && (
                <Cards
                  items={[
                    ["Registros", rows.length],
                    ...totals.slice(0, 3).map((f) => [f, money(sum(rows, f))]),
                  ]}
                />
              )}
              {["stock", "transfer", "reserve", "prod"].includes(k) && (
                <p>
                  Stock físico en todos los almacenes. Disponible para venta en
                  el almacén seleccionado, descontando reservas y lotes vencidos. Las reservas vencidas se liberan automáticamente al acceder a la sede.
                </p>
              )}
              {k === "move" && <p>{can("journal")?"Valor local al costo promedio de la sede en cada registro; las filas anteriores conservan el saldo reconstruido y el valor global.":"Consulta las cantidades y movimientos físicos. Los importes valorizados están reservados a los perfiles con acceso contable."}</p>}
              {k === "flow" && (
                <p>
                  Movimientos por medio de pago. Las tarjetas incluyen cobros
                  pendientes de liquidar.
                </p>
              )}
              {k === "commission" && (
                <p>
                  La planilla gestionada utiliza tasas de comisión congeladas y ajustes por devolución en PEN. La liquidación histórica es independiente y no puede duplicar la planilla del mismo trabajador y mes.
                </p>
              )}
              {k === "family" && (
                <p className="notice">
                  Vincula fichas existentes. El contacto puede asumir el pago
                  habitual de las compras del paciente.
                </p>
              )}
              {hasOperations&&<ModuleSection id="operaciones-modulo" title="Operaciones del módulo">
              {k==="stock"&&<Stock27 key={me.site+"-"+me.id+"-27"} {...{d,me,right,send,busy}}/>}{k==="stock"&&me.Rol!=="Contador físico"&&<><p>Rotación por unidades: salidas netas / promedio diario físico; por defecto últimos 30 días. Requiere acceso a Kardex. Stock máximo = alerta, no límite de ingreso.</p><Inventory26Panel key={me.site+"-"+me.id} {...{d,me,right,send,busy}}/><CountPanel {...{d,right,send,busy}}/></>}
              {k==="reserve"&&<Reservation27 {...{d,right,send,busy}}/>}{k==="transfer"&&<><Transit27 key={me.site+"-"+me.id+"-transit"} {...{d,me,right,send,busy}}/><TransferRequestPanel key={me.site+"-"+me.id} {...{d,me,right,send,busy}}/>{!me.approvalRequired&&me.Rol==="Administrador"&&<BranchPanel {...{d,me,right,send,busy}}/>}</>}
              {["staff","attendance","commission"].includes(k)&&<PayrollPanel key={k+me.site+me.id} {...{d,k,right,send,busy,me}}/>}
              {["journal","period"].includes(k)&&<ApprovalPanel {...{d,me,right,send,busy}}/>}
              {k==="prod"&&<CatalogPanel {...{d,right,send,busy}}/>}
              {k==="rates"&&<><BcrpPanel {...{me,right,send,busy}}/></>}
              {["chart","asset","journal","budget","period","rates"].includes(k)&&<AdvancedPanel {...{d,k,right,send,busy,from,to}}/>}
              {["doc","sire"].includes(k)&&<FiscalPanel key={me.site+"-"+me.sid+"-"+k} {...{d,k,right,send,busy,view,me}}/>}
              {k==="lab"&&<LabBoard48 {...{d,right,view}}/>}
              {k==="warranty"&&<WarrantyBoard48 {...{d,right,view}}/>}
              {["order","delivery"].includes(k)&&right("order","read")&&<OrderBoard48 key={k} {...{d,k,right,view}}/>}
              {["lab","warranty"].includes(k)&&<WorkPanel {...{d,k,right,send,busy,view}}/>}
              {k==="due"&&right("treasury","read")&&<DueBoard49 {...{d,right,view,edit}}/>}
              {["treasury","due"].includes(k)&&right("treasury","read")&&<WorkPayments {...{d,right,send,busy}}/>}
              {k==="quote"&&<QuotePipeline46 {...{d,right,view,edit}}/>}
              {k==="cash"&&<CashWorkspace46 {...{d,right,view,me}}/>}
              {["sale","due","cash"].includes(k)&&right("sale","read")&&<Collections46 key={k} {...{d,right,view,edit}}/>}
              {["sale","due"].includes(k)&&right("sale","read")&&<SalesPanel {...{d,right,send,busy,view,me}}/>}
              {k==="purchase"&&<PurchasesPanel {...{d,right,send,busy,view}}/>}
              {k==="vendor"&&right("purchase","read")&&<><SupplierBoard47 d={d}/><DebtPanel {...{d,view}}/></>}
              {["treasury","bank"].includes(k)&&right("treasury","read")&&<TreasuryPanel {...{d,right,send,busy,me}}/>}
              {k==="cash"&&<CashPanel {...{d,right,send,busy,me}}/>}
              {k==="agenda"&&<Reception45 {...{d,me,edit,view,right,send,busy}}/>}
              {["rx","clinical"].includes(k)&&<CareFollowups45 key={k} {...{k,d,right,view,send,busy,edit}}/>}
              {k==="agenda" && <AgendaTools {...{d,me,edit,view,right,label,send,busy}}/>}
              {k==="pac" && <PatientTools {...{d,view,edit,right,me,segment,setSegment}}/>}
              {k === "user" && (
                <section>
                  <div className="row">
                    <h3>Control de acceso</h3>
                    <button onClick={() => edit("config", {}, "account")}>
                      Sesiones activas · {me.sessions.length}
                    </button>
                  </div>
                  <p>
                    Abre una cuenta para editar su rol, permisos y sedes. Los
                    administradores tienen acceso global.
                  </p>
                </section>
              )}
              {k === "branch" && (
                <section>
                  <h3>Empresas y sedes</h3>
                  <p>
                    Usa Agregar para crear una empresa o abrir otra sede. Cambia
                    de sede en la barra superior.
                  </p>
                  {me.places
                    .filter(
                      (a, i, arr) =>
                        arr.findIndex((b) => b.company === a.company) === i,
                    )
                    .map((a) => (
                      <button
                        key={a.company}
                        onClick={() => {
                          const name = prompt(
                            "Nuevo nombre para todas las sedes de esta empresa",
                            a.Nombre,
                          );
                          if (name && name !== a.Nombre)
                            send({
                              op: "rename",
                              data: { company: a.company, name },
                            });
                        }}
                      >
                        Renombrar · {a.Nombre}
                      </button>
                    ))}
                </section>
              )}
              {k === "config" && (
                <section>
                  <h3>{me.hostedDemo?"Base temporal · demo":"Base local · data/mena.sqlite"}</h3>
                  <p>
                    {me.hostedDemo?"Copia ficticia temporal sin persistencia ni respaldos garantizados.":"Respaldo cifrado local disponible. Moneda PEN e IGV de demostración fijo."}
                  </p>
                  <button onClick={() => go("branch")}>Editar empresa</button>
                  <MaintenancePanel key={me.sid+":"+me.site} me={me} version={db.version}/>
                </section>
              )}
              </ModuleSection>}
              {hasAnalysis&&<ModuleSection id="analisis-modulo" title="Análisis y control">
               {k!=="review"&&<Checks {...{k,d}}/>}
               {["journal","books","ledger"].includes(k)&&right("journal","read")&&<Trace50 key={k+me.site} {...{d,from,to,view,right}}/>}
               {["trial","ledger"].includes(k)&&right("journal","read")&&<Trial50 {...{d,from,to}}/>}
               {k==="review"&&d.ControlContable50&&<Reconcile50 {...{d,right,go}}/>}
               {k==="report"&&right("journal","read")&&<Financial50 {...{d,from,to}}/>}
               {k==="period"&&right("journal","read")&&<Close50 key={me.site} {...{d,right,go}}/>}
               {k==="stock"&&me.Rol!=="Contador físico"&&<InventoryReport26 key={me.site+"-"+me.id+"-report"} {...{d,me,right}}/>}
               {k==="journal"&&<LedgerPanel {...{me,right}}/>}
               {k==="rates"&&<FxAuditPanel {...{me,right}}/>}
               {k==="report"&&<AdvancedPanel key={k} {...{d,k,right,send,busy,from,to}}/>}
               {k==="review"&&<Valuation d={d}/>}
               {k==="audit"&&<Events key={me.sid+"-"+me.site} {...{me}}/>}
               <ReportsPanel {...{k,me,right}}/>
              </ModuleSection>}
              <section className="records-panel" id="registros-modulo" tabIndex={-1}>
                <div className="records-heading"><h2>Registros de {mod.t.toLocaleLowerCase("es-PE")}</h2><span aria-live="polite">{rows.length.toLocaleString("es-PE")} de {periodRows.length.toLocaleString("es-PE")} registros del periodo</span></div>
                {activeQueue&&<div className="work-queue-filter noPrint" role="status"><span><strong>Vista de trabajo: {activeQueue.title}</strong><small>{activeQueue.description}</small></span><button type="button" onClick={()=>setWorkQueue("")}><X size={15}/> Quitar filtro</button></div>}
                <div className="tools filters noPrint">
                  <input
                    value={q}
                    onChange={(e) => search(e.target.value)}
                    aria-label="Buscar registros"
                    placeholder="Buscar en estos registros…"
                  />
                  {statuses.length > 0 && (
                    <select
                      aria-label="Filtrar por estado"
                      value={state}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">Todos los estados</option>
                      {statuses.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  )}
                  <button type="button" onClick={()=>{search("");filter("");setSegment("");order("");flip(false);setWorkQueue("");}}>Limpiar</button>
                </div>
                <Records
                  key={[k, q, state, segment, from, to, workQueue].join("/")} sortKey={sort+":"+reverse}
                  {...{ k, rows, table, view, label, prefs, change }}
                  cols={visibleWorkspaceFields(k,mod.cols,can("journal"))} printable={right(k,"export")}
                />
              </section>
            </>
          )}
        </article>
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (!busy && e.target === e.currentTarget) show(null);
          }}
        >
          <section
            className={
              "dialog " +
              (["pos", "quote"].includes(modal.x) && modal.mode === "save"
                ? "large"
                : "")
            }
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title" tabIndex={-1}
          >
            <div className="row">
              <h2 id="dialog-title" data-dialog-title tabIndex={-1}>
                {modal.mode === "account"
                  ? "Mi cuenta y sesiones"
                  : M[modal.x].t}
              </h2>
              <button
                className="noPrint"
                aria-label="Cerrar ventana"
                disabled={busy}
                onClick={() => {
                  show(null);
                  fail("");
                }}
              >
                <X />
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {modal.mode === "account" ? (
              <Account {...{ me, busy, send }} />
            ) : modal.mode !== "view" && modal.x === "user" ? (
              <Manage {...{ me, send, busy }} r={modal.r} />
            ) : modal.mode==="calendarAdmin" && modal.x==="agenda" ? (
              <CalendarAdmin {...{d,me,busy,send}}/>
            ) : modal.mode==="importContacts" && modal.x==="pac" ? (
              <ContactImport {...{send,busy}}/>
            ) : modal.mode === "save" && modal.x === "family" ? (
              <LinkForm {...{ d, send, busy }} r={modal.r} />
            ) : modal.mode === "save" && modal.x === "branch" ? (
              <Branch {...{ me, busy, send }} r={modal.r} />
            ) : modal.mode === "save" &&
              ["rates", "rules", "journal"].includes(modal.x) ? (
              <Posting x={modal.x} {...{ d, send, busy }} />
            ) : modal.mode === "view" ? (
              detail(modal)
            ) : (
              <Editor
                key={modal.x + modal.mode + modal.r.id}
                {...modal}
                {...{ d, busy, send, label, right }}
              />
            )}
          </section>
        </div>
      )}
      {msg && (
        <div className="toast" role="status" aria-live="polite">
          <Check />
          {msg}
        </div>
      )}
    </div>
  );
}
const productFields = {Familia:"text?", Variante:"text?", Unidad:"Unidad/Par/Caja/Servicio", Activo:"Sí/No", Mayorista:"$?", Convenio:"$?"};
function Editor({ d, x, r, mode, source, busy, send, label, right }) {
  const fields =
    mode === "pay"
      ? payments
      : mode === "refund"
        ? { Medio: methods.join("/") }
        : mode === "toggle"
          ? x==="period" ? {Motivo:"text"} : { Conteo: "$" }
          : x === "pac"
            ? {...peopleFields,ListaPreferida:"Público/Mayorista/Convenio?"}
            : ["agenda","rx","clinical"].includes(x) ? {...M[x].fields,ProfesionalId:"text?",...(x==="agenda"?{Duración:"qty"}:{})} : x === "prod" ? {...M[x].fields,...productFields,...extraProductFields,Máximo:"qty?"} : ["adjust", "purchase"].includes(x) ? {...M[x].fields, Almacén:"@warehouse?",LotePartida:"text?",VencePartida:"date?",Series27:"text?",...(x==="purchase"?{UnidadCompra:"Base/Caja/Par"}:{})} : mode==="save"&&["reserve","pos"].includes(x)?{...M[x].fields,Almacén:"@warehouse?",...(x==="reserve"?{UnidadOperacion:"Base/Caja/Par",LoteReserva:"text?"}:{Series27:"text?"})}:mode==="save"&&x==="transfer"?{...M[x].fields,UnidadOperacion:"Base/Caja/Par",Series27:"text?"}:M[x].fields;
  const cart = !!fields.Detalle;
  const canCollect=mode==="pay"||!["pos","purchase"].includes(x)||right(x==="pos"?"sale":"purchase","pay");
  const [values, set] = useState(() =>
    Object.fromEntries(
      Object.entries(fields).map(([f, type]) => {
        const t = type.replace("?", "");
        let v = mode === "save" ? r[f] : undefined;
        if(f==="Duración"&&v==null)v=30;
        if(f==="Almacén"&&v==null)v=(d.AlmacenesInventario||d.warehouse).some(w=>w.id===d.principal)?d.principal:"";
        if (cart && f === "Responsable" && v == null && r.Paciente && !source)
          v = payer(d, r.Paciente);
        if (v != null && ["positive", "$"].includes(t)) v = v / 100;
        return [
          f,
          v ??
            (type.endsWith("?")
              ? ""
              : t === "date"
                ? today()
                : t === "month"
                  ? today().slice(0, 7)
                  : t.includes("/")
                    ? t.split("/")[0]
                    : ""),
        ];
      }),
    ),
  );
  const [unitChoices,setUnitChoices]=useState({});
  const [lines, update] = useState(r.Detalle || []),
    [term, search] = useState(""),
    [cat, choose] = useState("");
  const put = (f, v) => set((prev) => ({ ...prev, [f]: v, ...(x==="agenda"&&f==="Servicio"&&d.DuracionesServicio?.some(a=>a.Nombre.toLowerCase()===v.toLowerCase())?{Duración:d.DuracionesServicio.find(a=>a.Nombre.toLowerCase()===v.toLowerCase()).Duración}:{}), ...(x === "prod" && f === "Categoría" ? {Unidad:v === "Servicio" ? "Servicio" : "Unidad"} : {}) }));
  const product = (id) => d.prod.find((p) => p.id === id);
  const available=p=>{const w=values.Almacén||d.principal;const n=p.ExistenciasLocales?.find(l=>l.Almacén===w)?.Disponible??p.Disponible;return n+(r.Reserva? (d.reserve.find(z=>z.id===r.Reserva&&z.Producto===p.id&&z.Almacén===w)?.Cantidad||0):0);};
  const [tier, setTier] = useState(source?r.ListaPrecio||"Histórica sin lista":right(x,"discount")?"Automática":"Público");
  const effectiveTier=tier==="Automática"?displayTier(d,values.Paciente,values.Fecha):tier;
  const price = p => effectivePrice(p,effectiveTier,values.Fecha);
  const locked = ["pay", "refund"].includes(mode);
  const [coupon,setCoupon]=useState(""),[firstDue,setFirstDue]=useState(""),[installments,setInstallments]=useState("1"),[approval,setApproval]=useState(""),[retro,setRetro]=useState(""),[modeInstall,setModeInstall]=useState("30 días"),[customInstall,setCustomInstall]=useState(""),[quoteReason,setQuoteReason]=useState("");
  const [currency, setCurrency] = useState(locked ? r.Moneda || "PEN" : "PEN"),
    [rateId, setRate] = useState("");
  const fx =
    (mode === "save" && ["purchase", "expense", "pos"].includes(x) && !source) ||
    (locked && currency === "USD");
  const day = locked ? today() : values.Fecha;
  const rate = Math.round(
    Number(
      d.rates?.find((z) => z.Fecha === day && String(z.rateId) === rateId)
        ?.Cambio || 0,
    ) * 10000,
  );
  const foreign = fx && currency === "USD",
    fmt = foreign ? usd : money;
  const gross = cart
    ? lines.reduce((s, l) => s + l.q * (source?l.Precio:price(product(l.product))), 0)
    : 0;
  const campaign=(d.Campañas17||[]).find(c=>String(c.id)===coupon);
  const useCampaign=x==="pos"&&mode==="save"&&!source&&!foreign&&effectiveTier==="Público"&&campaign&&values.Fecha===today();
  const total = cart
    ? (foreign ? (rate ? dollars(gross, rate) : 0) : gross) -
      (useCampaign?Math.round(gross*campaign.percentage/10000):cents(values.Descuento || 0))
    : mode === "pay"
      ? foreign
        ? r.saldoUSD
        : r.Saldo
      : cents(values.Total || values.Importe || 0);
  const due = total - methods.reduce((s, m) => s + cents(values[m] || 0), 0);
  const [received,setReceived]=useState("");
  const cashApplied=cents(values.Efectivo||0),showChange=!foreign&&canCollect&&cashApplied>0&&(x==="pos"||x==="sale"&&mode==="pay");
  const changeResult=showChange?change46(received,cashApplied):null;
  const cashTurn=d.cash.find(t=>t.Estado==="Abierto");
  const factorFor=(p,unit)=>unit==="Caja"?p.UnidadesCaja||1:unit==="Par"?p.UnidadesPar||1:1;
  const change = (id, n) =>
    !source && update((ls) =>
      ls.some((l) => l.product === id)
        ? ls
            .map((l) => (l.product === id ? { ...l, q: l.q + n*factorFor(product(id),unitChoices[id]) } : l))
            .filter((l) => l.q > 0)
        : [...ls, { product: id, q: factorFor(product(id),unitChoices[id]) }],
    );
  const field = ([f, type]) => {
    if(f==="ProfesionalId")return null;
    if(f==="Duración")return <label key={f}>Duración (minutos)<input type="number" name="Duración" min={5} max={240} step={1} required value={values[f]} onChange={e=>put(f,e.target.value)}/></label>;
    if(f==="Profesional"&&["agenda","clinical","rx"].includes(x)&&d.Especialistas?.length&&!(x==="rx"&&values.Procedencia==="Externa")){
      const selected=d.Especialistas.find(p=>p.id===values.ProfesionalId);
      const windows=(d.Disponibilidad||[]).filter(w=>w.ProfesionalId===selected?.id&&w.Sede===d.SedeAgenda);
      return <label key={f}>Profesional registrado<select name="ProfesionalId" required value={values.ProfesionalId} onChange={e=>{const p=d.Especialistas.find(p=>p.id===e.target.value);set(prev=>({...prev,ProfesionalId:e.target.value,Profesional:p?.Nombre||""}));}}><option value="">Selecciona especialista</option>{d.Especialistas.filter(p=>p.Activo==="Sí").map(p=><option value={p.id} key={p.id}>{p.Nombre} · {p.id}</option>)}</select>{x==="agenda"&&selected&&<small>{windows.length?windows.map(w=>weekDays[w.Día-1]+" "+asClock(w.Inicio)+"–"+asClock(w.Fin)).join(" · "):"Sin horario disponible"}</small>}</label>;
    }

    if (
      x === "pac" &&
      ((f === "Notas" && !right("rx", "read")) ||
        (f === "Responsable" && !r.Responsable) ||
        (f === "Nacimiento" && values.Tipo === "Empresa"))
    )
      return null;
    if (f === "Descuento" && (!right(x, "discount")||useCampaign)) return null;
    if (
      x === "pos" &&
      ((f === "Entrega" && !right("order", "create")) ||
        (f === "Receta" && !right("rx", "read")))
    )
      return null;
    if (
      f === "Detalle" ||
      (r.id &&
        mode === "save" &&
        ((x === "prod" && ["Stock", "Costo", "Categoría"].includes(f)) ||
          (x === "order" && f === "Venta")))
    )
      return null;
    const t = type.replace("?", ""),
      required =
        t === type ||
        (x === "pac" &&
          f === "Documento" &&
          values.Identificación !== "Sin documento");
    const opts = t.startsWith("@")
      ? (t==="@warehouse"?(d.AlmacenesInventario||d.warehouse):d[t.slice(1)])
          .filter((a) =>
            t === "@pac"
              ? a.Estado === "Activo" &&
                (f !== "Responsable" || a.id !== values.Paciente) &&
                (!["agenda", "rx", "clinical"].includes(x) || a.Tipo !== "Empresa")
              : t === "@prod" ? (a.Activo !== "No" || !["reserve", "purchase"].includes(x)) : !["@rx", "@agenda"].includes(t) ||
                !values.Paciente ||
                values.Paciente === a.Paciente,
          )
          .map((a) => [
            a.id,
            t === "@pac"
              ? a.Nombre +
                " · " +
                (a.Documento || a.id) +
                (f === "Responsable" && payer(d, values.Paciente) === a.id
                  ? " · Habitual"
                  : "")
              : label(a.id),
          ])
      : t === "account"
        ? d.chart.map((a) => [a.Código, a.Código + " · " + a.Nombre])
        : t.includes("/")
          ? t.split("/").map((a) => [a, a])
          : null;
    const num = ["qty", "decimal", "axis", "$", "percent", "positive"].includes(
      t,
    );
    const props = {
      required,
      disabled: (!!source && ["Paciente","Responsable","Descuento"].includes(f)) || (!!r.Reserva&&f==="Almacén"),
      value: values[f],
      onChange: (e) => {
        put(f, e.target.value);
        if (f === "Fecha") setRate("");
        if(x==="rx"&&f==="Procedencia"&&e.target.value==="Externa")put("ProfesionalId","");
        if (f === "Paciente" && cart)
          put("Responsable", payer(d, e.target.value));
        if (
          x === "pac" &&
          f === "Identificación" &&
          e.target.value === "Sin documento"
        )
          put("Documento", "");
        if (x === "pac" && f === "Tipo" && e.target.value === "Empresa") {
          put("Identificación", "RUC");
          put("Nacimiento", "");
        }
        if (f === "Paciente" && fields.Receta) put("Receta", "");
        if (f === "Paciente" && fields.Cita) put("Cita", "");
      },
    };
    return (
      <label key={f}>
        {cart && f === "Responsable"
          ? "Responsable de pago"
          : x === "pac" && f === "Responsable"
            ? "Referencia anterior"
            : x === "pac" && f === "Nombre" && values.Tipo === "Empresa"
              ? "Razón social"
              : f==="LotePartida"?"Lote de la partida":f==="VencePartida"?"Vencimiento de la partida (entrada)":f}
        {["$", "positive"].includes(t)
          ? foreign
            ? " (USD)"
            : " (S/)"
          : t === "percent"
            ? " (%)"
            : ""}
        {required ? " *" : ""}
        {opts ? (
          <select {...props}>
            <option value="">
              {cart && f === "Responsable"
                ? "Paga el paciente o cliente"
                : "Seleccionar…"}
            </option>
            {opts.map(([a, b]) => (
              <option value={a} key={a}>
                {b}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            disabled={
              (!!source&&f==="Descuento") || x === "pac" &&
              f === "Documento" &&
              values.Identificación === "Sin documento"
            }
            type={num ? "number" : t}
            min={
              num && t !== "decimal" ? (t === "positive" ? 0.01 : 0) : undefined
            }
            step={["qty", "axis"].includes(t) ? 1 : 0.01}
            max={t === "axis" ? 180 : f === "Nacimiento" ? today() : undefined}
            maxLength={500}
          />
        )}
      </label>
    );
  };
  return (
    <form
      className={cart && !source ? "shop" : ""}
      onSubmit={(e) => {
        e.preventDefault();
        send({
          op: mode,
          k: x,
          id: r.id,
          source,
          data: {
            ...values,
            ...(x==="quote"&&r.RevisionCotizacion32?{RevisionCotizacion32:r.RevisionCotizacion32,MotivoRevision32:quoteReason}:{}),
            ...(x==="pac"?{Consentimiento:r.Consentimiento||"Pendiente"}:{}),
            ...(fx ? { Moneda: currency, TasaId: rateId, CuentaBancoUSD:foreign&&mode!=="refund"?values.CuentaBancoUSD||"":"", CuentaBancoPEN:!foreign&&mode!=="refund"?values.CuentaBancoPEN||"":"" } : {}),
            ...(r.Reserva && x === "pos" ? { Reserva: r.Reserva } : {}),
            ...(cart ? { Detalle: source?lines:lines.map(l=>({...l,q:l.q/factorFor(product(l.product),unitChoices[l.product]),unit:unitChoices[l.product]||"Base"})), ListaPrecio: tier } : {}),
            ...(x==="pos"&&mode==="save"?{MotivoRetroactivo:retro,...(!foreign?{Cuotas:installments,PrimerVencimiento:firstDue,ModoCuotas32:modeInstall,CuotasPersonalizadas32:due>0?customInstall:""}:{}),...(useCampaign?{Campaña:coupon,Descuento:"0"}:{}),...(due>0&&approval?{Aprobación:approval}:{})}:{}),
          },
        });
      }}
    >
      {x === "agenda" && mode === "save" && <p role="note">{(d.DuracionesServicio||[]).length>0&&<span>Servicios configurados: {d.DuracionesServicio.map(a=>a.Nombre+" ("+a.Duración+" min)").join(", ")}. </span>}Duración de 5 a 240 minutos. Se controlan cruces del paciente en esta sede y del especialista entre sedes de la misma empresa.</p>}
      {x==="clinical"&&mode==="save"&&<label>Plantilla de atención<select defaultValue="" onChange={e=>{const t=[...clinicalTemplates,...(d.PlantillasClinicas||[])].find(t=>t.Nombre===e.target.value);if(t&&!values.Motivo)put("Motivo",t.Motivo);}}><option value="">Sin plantilla</option>{[...clinicalTemplates,...(d.PlantillasClinicas||[])].map((t,i)=><option key={t.Nombre+i}>{t.Nombre}</option>)}</select><small>Propone el motivo cuando está vacío. Registra solo los hallazgos reales y el plan indicado.</small></label>}
      {cart && !source && (
        <section>
          <h3>Catálogo</h3>
          <input
            aria-label="Buscar producto por nombre, SKU o código" placeholder="Buscar nombre, SKU o código…"
            value={term}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const hit = d.prod.find(
                  (p) =>
                    p.Activo!=="No"&&term.trim() &&
                    [p.SKU, p.Código].some(
                      (code) => norm(code) === norm(term.trim()),
                    ),
                );
                if (hit && hit.Activo !== "No" && !hit.DuplicadosCatálogo?.length) {
                  change(hit.id, 1);
                  search("");
                }
              }
            }}
          />
          <div className="tools types">
            {["", ...new Set(d.prod.map((p) => p.Categoría))].map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={a===cat} className={a === cat ? "selected" : ""}
                onClick={() => choose(a)}
              >
                {a || "Todos"}
              </button>
            ))}
          </div>
          <div className="products">
            {[...d.prod]
              .reverse()
              .filter(
                (p) =>
                  p.Activo !== "No" && (!cat || cat === p.Categoría) &&
                  norm([p.Nombre,p.SKU,p.Código,p.Familia,p.Variante,p.Material,p.Color,p.Tratamiento,p.Calibre,p.Índice].join(" ")).includes(norm(term)),
              )
              .map((p) => (
                <button
                  type="button"
                  key={p.id}
                  disabled={
                    x === "pos" &&
                    p.Categoría !== "Servicio" &&
                    available(p) <=
                      (lines.find((l) => l.product === p.id)?.q || 0)
                  }
                  onClick={() => change(p.id, 1)}
                >
                  {p.Imagen > 0 ? (
                    <Image
                      unoptimized
                      width={440}
                      height={293}
                      src={"/" + p.Imagen + ".webp"}
                      alt=""
                    />
                  ) : (
                    <Package size={48} />
                  )}
                  <b>{p.Nombre}</b>
                  <span>
                    {money(price(p))}{" "}
                    <small>
                      {p.Categoría === "Servicio"
                        ? "Servicio"
                        : available(p) + " disp."}
                    </small>
                  </span>
                </button>
              ))}
          </div>
        </section>
      )}
      <div className={cart ? "basket" : ""}>
        {cart && (
          <>
            <h3>Detalle del pedido</h3>
            {source ? <p>Oferta original · {tier}. Artículos, precios y descuento conservados en PEN.</p> : right(x,"discount") && <label>Lista de precios<select value={tier} onChange={e=>setTier(e.target.value)}><option>Automática</option><option>Público</option><option>Mayorista</option><option>Convenio</option></select><small>Lista aplicada: {effectiveTier}</small></label>}
            {!source && effectiveTier !== "Público" && <p>Si no existe precio especial, se aplica el precio público. Las promociones vigentes solo reducen el precio.</p>}
            {!lines.length && <p>Selecciona productos del catálogo.</p>}
            {lines.map((l,i) => (
              <div className="row line" key={l.product+"-"+i}>
                <span>{product(l.product).Nombre}</span>{x==="pos"&&product(l.product).Seriado27&&<label>Series de {product(l.product).SKU}<input value={l.Series27||""} onChange={e=>update(ls=>ls.map((row,j)=>j===i?{...row,Series27:e.target.value}:row))} placeholder="S001; S002"/></label>}
                <button type="button" disabled={!!source} aria-label={"Quitar una unidad de "+product(l.product).Nombre} onClick={() => change(l.product, -1)}>
                  −
                </button>
                {l.q}{!source&&((product(l.product).UnidadesCaja||0)>0||(product(l.product).UnidadesPar||0)>0)&&<label>Presentación<select value={unitChoices[l.product]||"Base"} onChange={e=>{const unit=e.target.value,factor=factorFor(product(l.product),unit);setUnitChoices(prev=>({...prev,[l.product]:unit}));update(ls=>ls.map(row=>row.product===l.product?{...row,q:factor}:row));}}><option>Base</option>{product(l.product).UnidadesCaja>0&&<option>Caja</option>}{product(l.product).UnidadesPar>0&&<option>Par</option>}</select><small>{l.q/factorFor(product(l.product),unitChoices[l.product])} presentación(es)</small></label>}
                <button type="button" aria-label={"Agregar una unidad de "+product(l.product).Nombre} disabled={!!source || x==="pos" && product(l.product).Categoría!=="Servicio" && l.q+factorFor(product(l.product),unitChoices[l.product])>available(product(l.product))} onClick={() => change(l.product, 1)}>
                  +
                </button>
                <b>{money(l.q * (source?l.Precio:price(product(l.product))))}</b>
              </div>
            ))}
          </>
        )}
        {fx && (
          <FX
            rates={d.rates}
            {...{ day, currency, setCurrency, rateId, setRate, locked }}
          />
        )}
        {foreign&&mode!=="refund"&&["pos","sale","purchase","expense"].includes(x)&&<label>Cuenta bancaria USD (si hay transferencia)<select value={values.CuentaBancoUSD||""} onChange={e=>put("CuentaBancoUSD",e.target.value)}><option value="">Sin asignación automática (histórico)</option>{(d.CuentasUSD24||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {!foreign&&mode!=="refund"&&["pos","sale","purchase","expense"].includes(x)&&<label>Cuenta bancaria PEN (transferencia)<select value={values.CuentaBancoPEN||""} onChange={e=>put("CuentaBancoPEN",e.target.value)}><option value="">Sin asignación automática</option>{(d.CuentasPEN30||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {foreign && cart && (
          <p>Catálogo en soles. Ingresa descuentos y pagos en dólares.</p>
        )}
        {mode === "refund" && (
          <p>
            Se repondrán los artículos y se registrará un reembolso por{" "}
            {foreign
              ? "el importe cobrado en USD al cambio seleccionado"
              : money(r.Total - r.Saldo)}
            . No se transferirá dinero real.
          </p>
        )}
        {x === "period" && (
          <p>El cierre bloquea nuevas operaciones contables de este mes y los anteriores. Para modificarlo se exigirá un motivo.</p>
        )}
        {x==="purchase" && mode==="save" && values.UnidadCompra!=="Base" && <p>La cantidad se multiplica por la equivalencia configurada: {product(values.Producto)?.[values.UnidadCompra==="Caja"?"UnidadesCaja":"UnidadesPar"]||0} unidades base por {values.UnidadCompra}. El total corresponde a la compra completa.</p>}
        {x === "prod" && (
          <p>
            Precio con IGV. Costo inicial sin IGV. Para modificar existencias
            usa compras o ajustes.
          </p>
        )}
        <div className="fields">
          {x === "rx" ? (
            <>
              {Object.entries(fields)
                .filter(([f]) => !/^O[DI] /.test(f))
                .map(field)}
              <h3 className="both">Medidas visuales</h3>
              <b>OD · Derecho</b>
              <b>OI · Izquierdo</b>
              {Object.keys(fields)
                .filter((f) => f.startsWith("OD "))
                .flatMap((f) => [f, f.replace("OD ", "OI ")])
                .map((f) => field([f, fields[f]]))}
            </>
          ) : (
            Object.entries(fields)
              .filter(([f]) => !methods.includes(f))
              .map(field)
          )}
        </div>
        {x === "pos" && (
          <small>
            Selecciona una fecha de entrega para crear la orden. La venta
            descuenta el stock al guardarse.
          </small>
        )}
        {x==="quote"&&r.RevisionCotizacion32&&<label>Motivo de revisión de cotización<input required minLength={5} maxLength={200} value={quoteReason} onChange={e=>setQuoteReason(e.target.value)}/></label>}
        {x==="pos"&&mode==="save"&&<section className="purchase-card"><h3>Condiciones comerciales</h3>
          {values.Fecha<today()&&<label>Motivo del registro retroactivo<input required minLength={5} maxLength={200} value={retro} onChange={e=>setRetro(e.target.value)}/></label>}
          {!source&&!foreign&&effectiveTier==="Público"&&right("pos","discount")&&values.Fecha===today()&&<label>Campaña comercial<select value={coupon} onChange={e=>{setCoupon(e.target.value);if(e.target.value)put("Descuento","");}}><option value="">Sin campaña</option>{(d.Campañas17||[]).filter(c=>!c.disabled&&c.start<=today()&&c.finish>=today()).map(c=><option key={c.id} value={c.id}>{c.code} · {c.percentage/100}%</option>)}</select></label>}
          {useCampaign&&<p>Descuento de campaña: {money(Math.round(gross*campaign.percentage/10000))}. No combina promociones de producto.</p>}
          {!foreign&&due>0&&<div className="purchase-fields"><label>Cuotas de saldo<input type="number" min="1" max="12" step="1" required value={installments} onChange={e=>setInstallments(e.target.value)}/></label><label>Primer vencimiento (por defecto +30 días)<input type="date" min={values.Fecha} value={firstDue} onChange={e=>setFirstDue(e.target.value)}/></label><label>Periodicidad<select value={modeInstall} onChange={e=>setModeInstall(e.target.value)}><option>30 días</option><option>Mensual</option></select></label><label>Cuotas personalizadas (fecha|importe por línea, opcional)<textarea rows={3} value={customInstall} onChange={e=>setCustomInstall(e.target.value)} placeholder="AAAA-MM-DD|100.00"/></label></div>}
          {due>0&&<label>Aprobación de excepción<select value={approval} onChange={e=>setApproval(e.target.value)}><option value="">Sin excepción</option>{(d.Aprobaciones17||[]).filter(a=>!a.used&&!a.revoked&&a.expiry>=today()&&a.payer===(values.Responsable||values.Paciente)).map(a=><option key={a.id} value={a.id}>#{a.id} · hasta {money(a.maximum)} · {a.expiry}</option>)}</select></label>}
          {foreign&&due>0&&<p>USD: se conserva el flujo de cambio y deuda anterior; no se genera cronograma PEN.</p>}
        </section>}
        {cart && <h2>Total　{fmt(total)}</h2>}
        {fields.Efectivo && !canCollect && <p className="notice">Esta operación quedará pendiente de cobro o pago. El responsable autorizado registrará el movimiento de dinero.</p>}
        {fields.Efectivo && canCollect && (
          <>
            <h3>
              {mode === "pay"
                ? "Saldo " + fmt(total)
                : "Pagos · deja en blanco para crédito"}
            </h3>
            <div className="tools fast">
              {methods.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={due <= 0}
                  onClick={() =>
                    put(m, ((cents(values[m] || 0) + due) / 100).toFixed(2))
                  }
                >
                  Completar · {m}
                </button>
              ))}
            </div>
            <div className="fields">{Object.entries(payments).map(field)}</div>
            {showChange&&<ChangeCalculator46 {...{received,setReceived}} applied={cashApplied} turn={cashTurn}/>}
            <p role="status" className={due < 0 ? "error" : "balance"}>
              {due < 0 ? "Exceso de pago" : "Saldo restante"}　
              {fmt(Math.abs(due))}
            </p>
          </>
        )}
        <button
          disabled={
            busy ||
            (foreign && !rate) ||
            (fields.Efectivo && due < 0) ||
            (showChange&&(changeResult?.valid===false||!cashTurn)) ||
            (cart && (!lines.length || total <= 0))
          }
          className="primary submit"
        >
          {busy
            ? "Guardando…"
            : x === "pos"
              ? "Registrar venta"
              : mode === "refund"
                ? "Confirmar devolución"
                : "Guardar"}
          <Check />
        </button>
      </div>
    </form>
  );
}
