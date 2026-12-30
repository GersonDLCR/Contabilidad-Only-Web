import { useState } from "react";
import {
  ShieldCheck,
  Glasses,
  KeyRound,
  Monitor,
  LogOut,
  Building2,
} from "lucide-react";
import { roles, permissions, labels } from "../lib/policy.mjs";
import {additionalRolesFor} from "../lib/role-combinations-f403r.mjs";
import {roleDescriptions,legacyRoles} from "../lib/roles-f401.mjs";
import { modules as M,today } from "../lib/catalog.mjs";
const date = (ms) =>
  new Date(ms).toLocaleString("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
function Secret({ name = "nueva", label = "Nueva contraseña" }) {
  return (
    <label>
      {label}
      <input
        type="password"
        name={name}
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
        required
        placeholder="Mínimo 12 caracteres"
      />
    </label>
  );
}
function newReserve(){return Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");}
function newEnrollment(){return {seed:Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[b&31]).join(""),rescue:newReserve()};}
function Enrollment({draft}){return <>
  <p>Configura Mena en tu autenticador (TOTP, SHA-1, 6 dígitos, 30 segundos).</p>
  <code style={{overflowWrap:"anywhere"}}>{draft.seed}</code>
  <p>Guarda el código de recuperación en un lugar seguro y separado del teléfono.</p>
  <code style={{overflowWrap:"anywhere"}}>{draft.rescue}</code>
  <label><input type="checkbox" required/> Guardé el código de recuperación</label>
</>;}
export function Login({ session, busy, send, error }) {
  const [recover,changeMode] = useState(false);
  const [issue, set] = useState(""),
    first = session?.setup,
    rotate = session?.rotate;
  const [enrollment,setEnrollment]=useState(null);
  const mandatory=session?.enroll;
  if(session?.demoGate)return <main className="login"><section><div className="logo"><Glasses size={42}/> Mena</div><h1>Demo en línea</h1><p>Datos ficticios. Las modificaciones son temporales y pueden perderse al cambiar de instancia. No ingreses datos personales ni credenciales SOL.</p><form onSubmit={e=>{e.preventDefault();const Clave=new FormData(e.currentTarget).get("Clave");e.currentTarget.reset();send({op:"demoStart",Clave});}}><label>Clave de acceso demo<input name="Clave" type="password" required maxLength={256} autoComplete="off"/></label><button className="primary" disabled={busy}>Abrir demo <ShieldCheck/></button></form>{session.notice&&<p>{session.notice}</p>}{error&&<p className="error" role="alert">{error}</p>}</section></main>;
  return (
    <main className="login">
      <section>
        <div className="logo">
          <Glasses size={42} /> Mena
        </div>
        <h1>
          {first
            ? "Configura tu acceso"
            : mandatory ? "Activa la verificación obligatoria" : rotate
              ? "Renueva tu contraseña"
              : "Acceso al sistema"}
        </h1>
        <p>
          {first
            ? "Elige una contraseña para la cuenta admin. Guárdala en un lugar seguro."
            : mandatory ? "Tu rol requiere un autenticador antes de acceder a los datos." : rotate
              ? "Cambia la contraseña inicial para entrar. Vuelve a escribirla en el primer campo."
              : session?.hostedDemo ? "Óptica Mena · Demo en línea (datos ficticios)" : "Óptica Mena · Entorno local de prueba"}
        </p>
        {!session && !error && (
          <p role="status">Preparando el entorno local…</p>
        )}
        {session?.hostedDemo && <p>Usa las credenciales de demostración proporcionadas por el administrador. No ingreses datos reales.</p>}
        {session && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = Object.fromEntries(new FormData(e.currentTarget));
              if (
                (rotate || first) &&
                body.repetir !== (rotate ? body.nueva : body.Clave)
              ) {
                set("Las contraseñas no coinciden");
                return;
              }
              set("");
              delete body.repetir;
              if (recover && body.Clave !== body.confirm) return set("Las contraseñas no coinciden");
              delete body.confirm;
              if(mandatory){
                if(!enrollment)return set("Genera tu clave de autenticador primero.");
                body.enrollment={...enrollment,code:body.code};
              }
              send({ op: first ? "setup" : recover ? "recover" : "login", ...body });
            }}
          >
            <label>
              Usuario
              <input
                name="Usuario"
                defaultValue={session.account || "admin"}
                readOnly={first||mandatory}
                autoComplete="username"
                required
              />
            </label>
            {recover ? <><Secret name="Clave"/><Secret name="confirm" label="Confirma la nueva contraseña"/></> : first ? (
              <Secret name="Clave" />
            ) : (
              <label>
                {rotate ? "Contraseña inicial" : "Contraseña"}
                <input
                  type="password"
                  name="Clave"
                  autoComplete="current-password"
                  required
                  maxLength={256}
                />
              </label>
            )}
            {mandatory && (enrollment?<Enrollment draft={enrollment}/>:<button type="button" onClick={()=>setEnrollment(newEnrollment())}>Generar clave y reserva</button>)}
            {!first && <>
              <label>Código del autenticador {recover ? "" : "(si está activo)"}
                <input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required={recover||mandatory} placeholder="6 dígitos"/>
              </label>
              {!rotate && !mandatory && <details>
                <summary>Recuperar acceso</summary>
                <p>{recover ? "Escribe arriba una nueva contraseña y el código del autenticador." : "Si perdiste el autenticador, deja vacío el campo de 6 dígitos y usa tu contraseña con el código de recuperación. Se retirará el segundo factor."}</p>
                <label>Código de recuperación<input type="password" name="rescue" autoComplete="off" required={recover}/></label>
                <button type="button" onClick={e=>{e.currentTarget.form.reset();changeMode(!recover);set("");}}>{recover?"Volver al ingreso":"Olvidé mi contraseña"}</button>
              </details>}
            </>}
            {rotate && <Secret />}
            {(first || rotate) && (
              <Secret name="repetir" label="Confirmar contraseña" />
            )}
            <button className="primary" disabled={busy}>
              {first
                ? "Crear contraseña" : recover ? "Recuperar contraseña"
                : mandatory ? "Activar autenticador" : rotate
                  ? "Actualizar e ingresar"
                  : "Ingresar"}
              <ShieldCheck />
            </button>
            {session.notice && <p>{session.notice}</p>}
          </form>
        )}
        {(issue || error) && (
          <p role="alert" className="error">
            {issue || error}
          </p>
        )}
      </section>
    </main>
  );
}
function Factor({me,busy,send}) {
  const [draft,setDraft]=useState(null),[renew,setRenew]=useState(null);
  return <section>
    <h3><ShieldCheck/> Verificación en dos pasos</h3>
    {me.mfaRequired && <p>La verificación es obligatoria para tu rol.</p>}
    {!me.mfa && !draft && <button type="button" onClick={()=>setDraft(newEnrollment())}>Configurar autenticador</button>}
    {me.mfa && !renew && <button type="button" onClick={()=>setRenew(newReserve())}>Renovar código de recuperación</button>}
    {(draft||renew||(me.mfa&&!me.mfaRequired)) && <form onSubmit={e=>{
      e.preventDefault();
      send({op:renew?"renewRescue":"factor",data:{...draft,...(renew?{rescue:renew}:{}),...Object.fromEntries(new FormData(e.currentTarget))}});
    }}>
      {draft && <Enrollment draft={draft}/>}
      {renew && <>
        <p>Guarda la nueva reserva. La anterior dejará de funcionar.</p>
        <code style={{overflowWrap:"anywhere"}}>{renew}</code>
        <label><input type="checkbox" required/> Guardé la nueva reserva</label>
      </>}
      <div className="fields">
        <label>Contraseña actual<input type="password" autoComplete="current-password" name="actual" required/></label>
        <label>Código del autenticador<input inputMode="numeric" autoComplete="one-time-code" name="code" pattern="[0-9]{6}" required/></label>
      </div>
      <button disabled={busy}>{renew?"Renovar reserva y cerrar sesiones":me.mfa?"Desactivar autenticador":"Activar y cerrar sesiones"}</button>
      {(draft||renew) && <button type="button" onClick={()=>{setDraft(null);setRenew(null);}}>Cancelar</button>}
    </form>}
  </section>;
}

export function Account({ me, send, busy }) {
  const [err, fail] = useState("");
  return (
    <div className="account">
      <Factor {...{me,busy,send}}/>
      <h3>
        <KeyRound /> Cambiar contraseña
      </h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (data.nueva !== data.repetir)
            return fail("Las contraseñas no coinciden");
          fail("");
          send({ op: "password", data });
        }}
      >
        <div className="fields">
          <label>
            Contraseña actual
            <input
              name="actual"
              autoComplete="current-password"
              type="password"
              required
            />
          </label>
          <Secret />
          <Secret name="repetir" label="Repite la nueva contraseña" />
        </div>
        {err && <p role="alert">{err}</p>}
        <button className="primary" disabled={busy}>
          Actualizar y cerrar sesiones
        </button>
      </form>
      <h3>
        <Monitor /> Sesiones activas
      </h3>
      <p>
        Las sesiones vencen tras 30 minutos de inactividad o al cumplir 8 horas.
      </p>
      {me.sessions.map((s) => (
        <div className="row device" key={s.sid}>
          <div>
            <b>
              {s.Usuario} · {me.places.find((p) => p.id === s.site)?.Sede}
            </b>{" "}
            {me.sid === s.sid && <span className="badge">Actual</span>}
            <br />
            <small>
              Inicio {date(s.created)} · Última actividad {date(s.last)}
            </small>
          </div>
          <button
            disabled={busy}
            onClick={() =>
              confirm("¿Cerrar esta sesión?") &&
              send({ op: "revoke", data: { sid: s.sid } })
            }
          >
            <LogOut />
            Cerrar
          </button>
        </div>
      ))}
    </div>
  );
}
export function Manage({ r, me, send, busy }) {
  const [role, choose] = useState(r.Rol || "Vendedor"),
    [deny, block] = useState(r.deny || []),
    [additionalRole,setAdditionalRole]=useState(r.additional?.role||""),
    [additionalDeny,setAdditionalDeny]=useState(r.additional?.deny||[]),
    [err, fail] = useState("");
  const rights = permissions(role);
  return (
    <>
      <form
        className="account"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            data = Object.fromEntries(f);
          data.sites = f.getAll("sites").map(Number);
          data.deny = deny;
          data.additionalRole=additionalRole;data.additionalDeny=additionalDeny;
          if (role !== "Administrador" && !data.sites.length)
            return fail("Selecciona al menos una sede.");
          fail("");
          send({ k: "user", id: r.id, op: r.id ? "grant" : "save", data });
        }}
      >
        {r.id ? (
          <h3>
            {r.Nombre} · {r.Usuario}
          </h3>
        ) : (
          <div className="fields">
            <label>
              Nombre completo
              <input name="Nombre" required />
            </label>
            <label>
              Usuario
              <input name="Usuario" autoComplete="off" required />
            </label>
            <Secret name="Clave" label="Contraseña temporal" />
          </div>
        )}
        <label>
          Rol base
          <select
            name="Rol"
            value={role}
            onChange={(e) => {
              choose(e.target.value);
              block([]);setAdditionalRole("");setAdditionalDeny([]);
            }}
          >
            <optgroup label="Perfiles especializados">{roles.filter(a=>!legacyRoles.includes(a)).map(a=><option key={a}>{a}</option>)}</optgroup>
            <optgroup label="Perfiles originales (compatibilidad)">{legacyRoles.map(a=><option key={a}>{a}</option>)}</optgroup>
          </select>
        </label>
        <p className="notice">{roleDescriptions[role]}</p>
        {role === "Administrador" ? (
          <p className="notice">
            Acceso total a todas las empresas y sedes, incluida la gestión de
            cuentas y permisos.
          </p>
        ) : (
          <>
            <h3>
              <Building2 /> Sedes autorizadas
            </h3>
            <div className="checks">
              {me.places.map((a) => (
                <label key={a.id}>
                  <input
                    name="sites"
                    value={a.id}
                    type="checkbox"
                    defaultChecked={r.sites?.includes(a.id) ?? a.id === me.site}
                  />
                  {a.Nombre} · {a.Sede}
                </label>
              ))}
            </div>
            <h3>
              <ShieldCheck /> Permisos por módulo
            </h3>
            <p>
              Desmarca acciones para restringir el rol. “Acción especial”
              incluye, según el módulo, cerrar caja, liberar reservas, conciliar
              o revertir. Algunos reportes requieren acceso a sus datos de
              origen.
            </p>
            {Object.entries(rights)
              .filter(([, arr]) => arr.length)
              .map(([k, arr]) => (
                <div className="rights" key={k}>
                  <b>{M[k].t}</b>
                  <div className="checks">
                    {arr.map((a) => {
                      const code = k + "." + a;
                      return (
                        <label key={a}>
                          <input
                            type="checkbox"
                            disabled={
                              a !== "read" && deny.includes(k + ".read")
                            }
                            checked={
                              !deny.includes(code) &&
                              (a === "read" || !deny.includes(k + ".read"))
                            }
                            onChange={() =>
                              block(
                                deny.includes(code)
                                  ? deny.filter((x) => x !== code)
                                  : [...deny, code],
                              )
                            }
                          />
                          {labels[a]}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
          </>
        )}
        {additionalRolesFor(role).length>0&&<section className="account secondary-profile"><h3>Perfil adicional</h3><p>Un perfil activo a la vez, con las mismas sedes. No se combinan permisos.</p><label>Perfil compatible<select value={additionalRole} onChange={e=>{setAdditionalRole(e.target.value);setAdditionalDeny([]);}}><option value="">Ninguno</option>{additionalRolesFor(role).map(a=><option key={a}>{a}</option>)}</select></label>{additionalRole&&<><p>{roleDescriptions[additionalRole]}</p>{Object.entries(permissions(additionalRole)).filter(([,arr])=>arr.length).map(([k,arr])=><div className="rights" key={k}><b>{M[k].t}</b><div className="checks">{arr.map(a=>{const code=k+"."+a;return <label key={a}><input type="checkbox" checked={!additionalDeny.includes(code)&&(a==="read"||!additionalDeny.includes(k+".read"))} disabled={a!=="read"&&additionalDeny.includes(k+".read")} onChange={()=>setAdditionalDeny(prev=>prev.includes(code)?prev.filter(x=>x!==code):[...prev,code])}/>{labels[a]}</label>;})}</div></div>)}</>}</section>}
        {err && <p className="error">{err}</p>}
        <button className="primary submit" disabled={busy}>
          {r.id ? "Guardar y revocar sus sesiones" : "Crear usuario"}
        </button>
      </form>
      {r.id && (
        <form
          className="account"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              confirm(
                "¿Asignar una clave temporal y cerrar todas las sesiones de esta cuenta?",
              )
            )
              send({
                op: "reset",
                id: r.id,
                data: Object.fromEntries(new FormData(e.currentTarget)),
              });
          }}
        >
          <h3>Restablecer acceso</h3>
          <Secret label="Contraseña temporal" />
          <button disabled={busy}>Restablecer contraseña</button>
        </form>
      )}
    </>
  );
}
export function Branch({ r, me, send, busy }) {
  const companies = [...new Set(me.places.map((p) => p.Nombre))];
  const [company, set] = useState(r.Nombre || companies[0] || "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        send({ k: "branch", id: r.id, op: "save", data });
      }}
    >
      {!r.id && (
        <label>
          Empresa
          <select value={company} onChange={(e) => set(e.target.value)}>
            {companies.map((v) => (
              <option key={v}>{v}</option>
            ))}
            <option value="">＋ Nueva empresa</option>
          </select>
        </label>
      )}
      <p>
        Las sedes nuevas empiezan con un almacén y el plan contable, sin ventas
        ni pacientes. Solo los administradores tienen acceso automático.
      </p>
      <div className="fields">
        <label>
          Nombre de empresa
          <input
            name="Nombre"
            key={company}
            readOnly={!!company}
            defaultValue={company}
            required
          />
        </label>
        {["Sede", "Documento", "Dirección", "Teléfono", "Correo"].map((f) => (
          <label key={f}>
            {f === "Documento" ? "RUC o documento" : f}
            <input name={f} defaultValue={r[f]} required={f === "Sede"} />
          </label>
        ))}
      </div>
      <button className="primary" disabled={busy}>
        Guardar sede
      </button>
    </form>
  );
}
export function Events({ me }) {
 const [query,setQuery]=useState(""),[from,setFrom]=useState(()=>new Date(Date.parse(today())-29*86400000).toISOString().slice(0,10)),[to,setTo]=useState(today),[scope,setScope]=useState("site"),[result,setResult]=useState(null),[history,setHistory]=useState([null]),[pending,setPending]=useState(false),[error,setError]=useState("");
 const change=setter=>e=>{setter(e.target.value);setResult(null);setHistory([null]);setError("");};
 const search=async(before=null,trail=[null])=>{
  if(pending)return;setPending(true);setError("");
  try{
   const res=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"audit54",sid:me.sid,site:me.site,data:{from,to,query,scope,before}})});
   const body=await res.json();if(!res.ok||!body.audit)throw Error(body.error||"Sesión no disponible. Recarga la página.");
   setResult(body.audit);setHistory(trail);
  }catch(e){setError(e.message);}finally{setPending(false);}
 };
 const rows=result?result.rows:me.events.filter(e=>scope==="all"||e.site===me.site).slice(0,50);
 return <section className="inventory-panel">
  <h3>Bitácora de seguridad y operaciones</h3>
  <p>Consulta registros protegidos por fecha, usuario, evento o referencia. Las fechas se interpretan en horario de Lima. No permite editar ni eliminar eventos.</p>
  <form className="inventory-form noPrint" onSubmit={e=>{e.preventDefault();search();}}>
   <label>Desde<input type="date" required disabled={pending} value={from} onChange={change(setFrom)}/></label>
   <label>Hasta<input type="date" required disabled={pending} value={to} onChange={change(setTo)}/></label>
   {me.Rol==="Administrador"&&<label>Alcance<select value={scope} disabled={pending} onChange={change(setScope)}><option value="site">Sede activa</option><option value="all">Todas las sedes y eventos globales</option></select></label>}
   <label>Buscar<input type="search" value={query} disabled={pending} maxLength={100} onChange={change(setQuery)} placeholder="Usuario, evento o referencia"/></label>
   <button className="primary" disabled={pending}>{pending?"Consultando…":"Consultar auditoría"}</button>
  </form>
  {error&&<p role="alert" className="notice">{error}</p>}
  <p role="status">{result?"Página "+history.length+" · "+rows.length+" eventos":"Vista rápida de hasta 50 eventos recientes; consulta para aplicar los filtros a todo el historial."}</p>
  <div className="overflow" role="region" aria-label="Registros de auditoría" tabIndex={0}><table><thead><tr>{["Fecha","Usuario","Evento","Sede","Referencia"].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>
   {rows.map(e=><tr key={e.id}><td>{date(e.at.replace(" ","T")+"Z")}</td><td>{e.actor}</td><td>{e.action}</td><td>{me.places.find(p=>p.id===e.site)?.Sede||(e.site===null?"Global":"Sede "+e.site)}</td><td>{e.ref}</td></tr>)}
  </tbody></table></div>
  {!rows.length&&<p>No hay eventos para esta consulta.</p>}
  {result&&<div className="tools noPrint"><button type="button" disabled={pending||history.length===1} onClick={()=>search(history.at(-2),history.slice(0,-1))}>Anterior</button><button type="button" disabled={pending||result.next===null} onClick={()=>search(result.next,[...history,result.next])}>Siguiente</button></div>}
 </section>;
}
