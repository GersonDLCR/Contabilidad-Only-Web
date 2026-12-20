import {ageOn,importHeaders,parseContacts,consentPurposes,representationKinds} from "../lib/people-helpers.mjs";
import { useState } from "react";
import { kin, today, money } from "../lib/catalog.mjs";
import { sum } from "../lib/views.mjs";
export const peopleFields = {
  Nombre: "text",
  Tipo: "Paciente/Cliente/Empresa/Apoderado",
  Identificación: "Sin documento/DNI/CE/Pasaporte/RUC/Otro",
  Documento: "text?",
  Nacimiento: "date?",
  Teléfono: "tel?",
  Correo: "email?",
  Canal: "Sin preferencia/Teléfono/WhatsApp/Correo",
  Dirección: "text?",
  Responsable: "text?",
  Notas: "text?",
};
export function payer(d, id) {
  const l = d.family.find(
    (l) =>
      l.Paciente === id && l.Estado === "Activo" && l.Pagador === "Habitual",
  );
  return l?.Contacto || "";
}
export function LinkForm({ d, r, send, busy }) {
  const [id, select] = useState(r.Paciente || "");
  const [contact, pick] = useState("");
  const list = d.pac.filter((p) => p.Estado === "Activo");
  const options = (rows) =>
    rows.map((p) => (
      <option value={p.id} key={p.id}>
        {p.Nombre} · {p.Documento || p.id}
      </option>
    ));
  const company = list.find((p) => p.id === contact)?.Tipo === "Empresa";
  const current = payer(d, id);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        data.Pagador = data.Pagador === "on";
        send({ k: "family", op: "save", data });
      }}
    >
      <p>
        Elige a quién se atiende y qué relación tiene el contacto con esa
        persona.
      </p>
      <label>
        Paciente
        <select
          name="Paciente"
          required
          value={id}
          onChange={(e) => {
            select(e.target.value);
            pick("");
          }}
        >
          <option value="">Selecciona al paciente</option>
          {options(list.filter((p) => p.Tipo !== "Empresa"))}
        </select>
      </label>
      <label>
        Contacto
        <select
          name="Contacto"
          required
          value={contact}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Selecciona otra ficha</option>
          {options(list.filter((p) => p.id !== id))}
        </select>
      </label>
      <label>
        Relación del contacto con el paciente
        <select key={company ? "empresa" : "persona"} name="Vínculo" required>
          {kin
            .filter((k) => (company ? k === "Empresa" : k !== "Empresa"))
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
      </label>
      {current ? (
        <p className="notice">
          Ya tiene un pagador habitual. Finaliza ese vínculo para sustituirlo.
        </p>
      ) : (
        <label className="payer">
          <input type="checkbox" name="Pagador" /> Usar como pagador habitual en
          ventas y cotizaciones
        </label>
      )}
      <small>
        Solo se aplica a operaciones nuevas. Puedes cambiar el pagador en cada
        venta.
      </small>
      <button className="primary submit" disabled={busy}>
        Guardar vínculo
      </button>
    </form>
  );
}
function age(birth) {
  if (!birth) return "";
  const now = today();
  return (
    +now.slice(0, 4) -
    Number(birth.slice(0, 4)) -
    Number(now.slice(5) < birth.slice(5))
  );
}
export function Profile({ r, d, view, edit, right, send, busy, me }) {
  const identities=new Set([r.id,...(r.FichasConsolidadas||[])]);
  const links = d.family.filter(
    (l) => l.Estado === "Activo" && [l.Paciente, l.Contacto].includes(r.id),
  );
  const orders = d.sale.filter(
    (s) => s.Estado !== "Devuelta" && identities.has(s.Responsable || s.Paciente),
  );
  const due = orders.filter((s) => s.Saldo > 0);
  const name = (id) => d.pac.find((p) => p.id === id)?.Nombre || id;
  const total = sum(orders, "Total"),
    pending = sum(due, "Saldo");
  return (
    <section className="profile">
      <div className="personHead">
        <b>
          {r.Nombre.split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join("")}
        </b>
        <div>
          <strong>{r.Nombre}</strong>
          <small>
            {r.Tipo}
            {r.Nacimiento ? " · " + age(r.Nacimiento) + " años" : ""} ·{" "}
            {r.Estado}
          </small>
        </div>
      </div>
      {!!r.Coincidencias?.length && (
        <div className="notice">
          <strong>Posibles fichas duplicadas</strong>
          <p>Coinciden nombre y nacimiento. Revisa la identidad antes de consolidar.</p>
          {r.Coincidencias.map(id => <button key={id} type="button" onClick={() => view("pac", d.pac.find(p => p.id === id))}>{name(id)} · {id}</button>)}
        </div>
      )}
      {right("sale", "read") && (
        <>
          <h3>Cuenta como pagador</h3>
          <div className="statement">
            {[
              ["Total a cargo", total],
              ["Pagado", total - pending],
              ["Pendiente", pending],
            ].map(([key, n]) => (
              <div key={key}>
                <small>{key}</small>
                <b>{money(n)}</b>
              </div>
            ))}
          </div>
          {due.map((s) => (
            <button
              className="familyRow"
              key={s.id}
              onClick={() => view("sale", s)}
            >
              <span>
                {s.id} · {name(s.Paciente)}
              </span>
              <b>{money(s.Saldo)} ›</b>
            </button>
          ))}
        </>
      )}
      {right("family", "read") && (
        <>
          <div className="row">
            <h3>Vínculos activos</h3>
            {right("family", "create") &&
              r.Estado === "Activo" &&
              r.Tipo !== "Empresa" && (
                <button onClick={() => edit("family", { Paciente: r.id })}>
                  + Vincular
                </button>
              )}
          </div>
          {links.length ? (
            links.map((l) => {
              const out = l.Paciente === r.id;
              const other = out ? l.Contacto : l.Paciente;
              return (
                <div className="familyRow" key={l.id}>
                  <button
                    onClick={() =>
                      view(
                        "pac",
                        d.pac.find((p) => p.id === other),
                      )
                    }
                  >
                    {name(other)}
                  </button>
                  <button onClick={() => view("family", l)}>
                    {out ? l.Vínculo : "Como " + l.Vínculo.toLowerCase()}
                    {l.Pagador === "Habitual"
                      ? out
                        ? " · Paga"
                        : " · A cargo"
                      : ""}{" "}
                    ›
                  </button>
                </div>
              );
            })
          ) : (
            <small>Sin vínculos activos</small>
          )}
        </>
      )}
      {[["sale", "Historial de compras como paciente"], ["quote", "Cotizaciones"], ["agenda", "Citas"], ["rx", "Recetas"], ["clinical", "Atenciones clínicas"]].map(([key, label]) => right(key, "read") && (
        <div key={key}>
          <h3>{label}</h3>
          {(d[key] || []).filter(x => identities.has(x.Paciente)).map(x => <button type="button" className="familyRow" key={x.id} onClick={() => view(key, x)}><span>{x.id} · {x.Fecha || ""}</span><span>{x.Estado || "Ver"} ›</span></button>)}
          {!(d[key] || []).some(x => identities.has(x.Paciente)) && <small>Sin registros</small>}
        </div>
      ))}
      {right("rx", "read") && (() => {
        const history = (d.rx || []).filter(x => identities.has(x.Paciente)).sort((a,b) => b.Fecha.localeCompare(a.Fecha));
        const fields = ["OD Esfera", "OD Cilindro", "OD Eje", "OI Esfera", "OI Cilindro", "OI Eje", "DP"];
        return history.length >= 2 && <section><h3>Comparación de las dos últimas recetas</h3><div style={{overflowX:"auto"}}><table><thead><tr><th>Medición</th><th>{history[1].Fecha}</th><th>{history[0].Fecha}</th></tr></thead><tbody>{fields.map(f => <tr key={f}><td>{f}</td><td>{history[1][f] ?? "—"}</td><td>{history[0][f] ?? "—"}</td></tr>)}</tbody></table></div></section>;
      })()}
      <PatientAdministration key={r.id} {...{r,d,view,send,busy,right,me}}/>
      {right("pac","privacy37")&&<PrivacyCases37 key={r.id} {...{r,send,busy}}/>}
      <h3>Datos de la ficha</h3>
    </section>
  );
}

export function ContactImport({send,busy}){
  const [csv,setCSV]=useState(""),[preview,setPreview]=useState(null),[error,setError]=useState(""),[confirmed,setConfirmed]=useState(false);
  const update=text=>{setCSV(text);setPreview(null);setConfirmed(false);setError("");};
  const template=()=>{
    const url=URL.createObjectURL(new Blob(["\uFEFF"+importHeaders.join(";")+"\r\n"],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="Mena_plantilla_contactos.csv";a.click();URL.revokeObjectURL(url);
  };
  return <section>
    <h3>Importar contactos</h3>
    <p>CSV UTF-8 separado por punto y coma. Las columnas pueden estar en cualquier orden, conservando los nombres de la plantilla. Máximo 100 fichas. La importación crea fichas nuevas y se cancela completa si hay un error. No importa consentimientos ni notas clínicas.</p>
    <button type="button" onClick={template}>Descargar plantilla CSV</button>
    <label>Archivo CSV<input type="file" accept=".csv,text/csv" onChange={async e=>{
      const file=e.target.files?.[0];if(!file)return;
      if(file.size>600000){update("");setError("El archivo supera el límite permitido");return;}
      try{update(await file.text());}catch{update("");setError("No se pudo leer el archivo");}
    }}/></label>
    <label>Contenido CSV<textarea value={csv} onChange={e=>update(e.target.value)} maxLength={200000} rows={6} placeholder={importHeaders.join(";")}/></label>
    <button type="button" disabled={busy} onClick={()=>{try{setPreview(parseContacts(csv));setError("");setConfirmed(false);}catch(e){setPreview(null);setError(e.message);}}}>Previsualizar</button>
    {error&&<p role="alert" className="error">{error}</p>}
    {preview&&<><p role="status">{preview.length} fichas detectadas. Revisa todas las filas. La validación definitiva de identidad y duplicados se realiza al guardar.</p>
      <div className="overflow"><table><thead><tr><th>Nombre</th><th>Tipo</th><th>Documento</th></tr></thead><tbody>
        {preview.map((r,i)=><tr key={i}><td>{r.Nombre}</td><td>{r.Tipo}</td><td>{r.Documento||"—"}</td></tr>)}
      </tbody></table></div>
      <label className="payer"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Revisé los registros y quiero crear las fichas</label>
      <button type="button" className="primary submit" disabled={!confirmed||busy} onClick={()=>send({k:"pac",op:"importContacts",data:{CSV:csv,Confirmar:true}})}>Importar {preview.length} fichas</button>
    </>}
  </section>;
}

function PatientAdministration({r,d,view,send,busy,right,me}){
  const [mode,setMode]=useState("");
  const minor=r.Segmento==="Menor de edad",adult=ageOn(r.Nacimiento,today())>=18;
  const active=r.Estado==="Activo"&&!r.FichaPrincipal;
  const reps=r.Representaciones||[],available=reps.filter(x=>x.Estado==="Vigente"),finalizable=reps.filter(x=>x.Estado!=="Finalizada");
  const editable=active&&right("pac","edit");
  const display=id=>d.pac.find(p=>p.id===id)?.Nombre||id;
  const open=id=>{const p=d.pac.find(p=>p.id===id);if(p)view("pac",p);};
  const candidates=d.pac.filter(p=>p.Estado==="Activo"&&p.id!==r.id&&!p.FichaPrincipal&&(r.CandidatasFusion||[]).includes(p.id));
  const formAction=e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    data.Confirmar=data.Confirmar==="on";
    data.ContactosRevisados=data.ContactosRevisados==="on";
    send({k:"pac",id:r.id,op:mode,data});
  };
  return <>
    <h3>Identidad y consolidación</h3>
    <p>{r.Segmento} · {r.IdentidadRevisada}</p>
    {r.DetalleIdentidad&&<p><small>{r.DetalleIdentidad.Registro} UTC · {r.DetalleIdentidad.Usuario} · {r.DetalleIdentidad.Evidencia}</small></p>}
    {r.FichaPrincipal&&<div className="notice">Ficha consolidada. Sus registros históricos se conservan. <button type="button" onClick={()=>open(r.FichaPrincipal)}>Abrir ficha principal</button></div>}
    {!!r.FichasConsolidadas?.length&&<div><p>Fichas de origen conservadas:</p>{r.FichasConsolidadas.map(id=><button key={id} type="button" onClick={()=>open(id)}>{display(id)} · {id}</button>)}</div>}
    {!!r.Fusiones?.length&&<details><summary>Historial de consolidaciones</summary>{r.Fusiones.map(a=><p key={a.source}>{a.source} → {a.target} · {a.actor} · {a.stamp} UTC · {a.reason}</p>)}</details>}
    {!!r.CoincidenciasSedes?.length&&<div className="notice"><strong>Posible coincidencia en otra sede</strong><p>Compara el documento de forma manual. No se unifican fichas entre sedes.</p>{r.CoincidenciasSedes.map(x=><p key={x.site+"-"+x.id}>{x.Sede} · {x.id} · {x.Estado}</p>)}</div>}
    {editable&&right("pac","identity")&&r.Documento&&!["Otro","Sin documento"].includes(r.Identificación)&&<button type="button" onClick={()=>setMode("verifyIdentity")}>Registrar revisión documental</button>}
    {editable&&right("pac","merge")&&me.Rol==="Administrador"&&!!candidates.length&&<button type="button" onClick={()=>setMode("merge")}>Consolidar en otra ficha</button>}
    <h3>Representación de menores</h3>
    {reps.length?reps.map(rep=><div className="familyRow" key={rep.id}><span>{display(rep.Contacto)} · {rep.Relación} · {rep.Estado} · {rep.Desde} a {rep.Hasta}</span>
      {rep.Evidencia&&<small>Referencia: {rep.Evidencia}</small>}
      {editable&&right("pac","represent")&&rep.Estado!=="Finalizada"&&<button type="button" onClick={()=>setMode("revokeRepresentation")}>Finalizar representación</button>}
    </div>):<p>Sin representación registrada.</p>}
    {editable&&right("pac","represent")&&minor&&<button type="button" onClick={()=>setMode("represent")}>Registrar representante</button>}
    <h3>Consentimiento documentado</h3>
    <p>Marca anterior: {r.Consentimiento||"Pendiente"}. La autorización vigente se determina por el historial y la representación, cuando corresponde.</p>
    {(r.PermisosContacto||[]).map(x=><div key={x.Finalidad} className="familyRow"><span>{x.Finalidad}</span><span className={"badge "+(x.Estado==="Autorizado"?"":"amber")}>{x.Estado}</span></div>)}
    {editable&&right("pac","consent")&&r.Tipo!=="Empresa"&&<button type="button" onClick={()=>setMode("consent")}>Registrar decisión de consentimiento</button>}
    {!!r.HistorialConsentimiento?.length&&<details><summary>Historial de decisiones</summary>{r.HistorialConsentimiento.map(c=><p key={c.id}>{c.Finalidad} · {c.Estado} · versión {c.Versión} · {c.Registro} UTC · {c.Usuario} · referencia {c.Evidencia}{c.Representación?" · REP-"+c.Representación:""}</p>)}</details>}
    {!!r.Recordatorios?.length&&<><h3>Recordatorios próximos</h3>{r.Recordatorios.map((x,i)=><div className="clinical-note" key={x.Tipo+x.id+i}><button className="familyRow" type="button" onClick={()=>{const row=d[x.Tipo].find(z=>z.id===x.id);if(row)view(x.Tipo,row);}}>{x.Fecha} · {x.id} · {x.Canal} · {display(x.Contacto)}</button>
      <p>{x.Gestión||"Pendiente de revisión"} {x.Gestor?"· "+x.Gestor+" · "+x.FechaGestión+" UTC":""}</p>
      {right("pac","reminder")&&<form className="noPrint" onSubmit={e=>{e.preventDefault();send({k:"pac",op:"reviewReminder",id:r.id,data:{Tipo:x.Tipo,Referencia:x.id,Fecha:x.Fecha,Contacto:x.Contacto,Canal:x.Canal,Resultado:new FormData(e.currentTarget).get("Resultado")}});}}><label>Resultado de gestión<select name="Resultado"><option>Revisado</option><option>Contacto manual registrado</option><option>No contactar</option></select></label><small>El registro no envía comunicaciones ni revoca el consentimiento.</small><button type="submit" disabled={busy}>Guardar revisión</button></form>}
      </div>)}</>}
    {!!r.HistorialRecordatorios?.length&&<details><summary>Historial de gestiones de recordatorio ({r.HistorialRecordatorios.length})</summary>{r.HistorialRecordatorios.map(h=><p key={h.id}>{h.Fecha} · {h.Tipo} {h.Referencia} · {h.Canal} · {h.Resultado} · {h.Usuario} · {h.Registro} UTC</p>)}</details>}
    {mode&&<form key={mode} onSubmit={formAction} className="patient-action noPrint">
      <h3>{{merge:"Consolidar fichas",represent:"Registrar representación",revokeRepresentation:"Finalizar representación",consent:"Registrar consentimiento",verifyIdentity:"Revisión documental"}[mode]}</h3>
      {mode==="merge"&&<>
        <p>La ficha actual quedará consolidada y archivada. Sus ventas, citas y recetas mantienen sus identificadores originales y se consultan también desde la ficha principal. Los consentimientos y vínculos no se transfieren.</p>
        <label>Ficha principal<select name="Destino" required><option value="">Selecciona ficha</option>{candidates.map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.Documento||p.id}</option>)}</select></label>
        <label>Motivo<input name="Motivo" required minLength={10} maxLength={200}/></label>
        <label className="payer"><input type="checkbox" name="Confirmar" required/> Verifiqué que pertenecen a la misma persona</label>
        <label className="payer"><input type="checkbox" name="ContactosRevisados"/> Revisé las diferencias de teléfono y correo; se conservan los datos originales</label>
      </>}
      {mode==="represent"&&<>
        <label>Representante adulto<select name="Representante" required><option value="">Selecciona ficha</option>{d.pac.filter(p=>p.id!==r.id&&p.Tipo!=="Empresa"&&p.Estado==="Activo"&&ageOn(p.Nacimiento,today())>=18).map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.Documento||p.id}</option>)}</select></label>
        <label>Relación<select name="Relación">{representationKinds.map(x=><option key={x}>{x}</option>)}</select></label>
        <div className="fields"><label>Desde<input type="date" name="Desde" required defaultValue={today()} max={today()}/></label><label>Hasta<input type="date" name="Hasta" required min={today()}/></label></div>
      </>}
      {mode==="revokeRepresentation"&&<>
        <label>Representación<select name="Representación" required><option value="">Selecciona</option>{finalizable.map(x=><option key={x.id} value={x.id}>{display(x.Contacto)} · REP-{x.id}</option>)}</select></label>
        <label>Motivo<input name="Motivo" required minLength={5} maxLength={200}/></label>
      </>}
      {mode==="consent"&&<>
        <p>Registra la decisión recibida. La aceptación requiere fecha de nacimiento conocida y, si es menor, representación vigente. El sistema no genera ni sustituye un consentimiento legal.</p>
        <label>Finalidad<select name="Finalidad">{consentPurposes.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Decisión<select name="Estado" defaultValue="Denegado"><option>Autorizado</option><option>Denegado</option><option>Revocado</option></select></label>
        <label>Versión del aviso<input name="Versión" required maxLength={60} placeholder="Ej. PRUEBA-v1"/></label>
        {!adult&&<label>Representante (si corresponde)<select name="Representación"><option value="">Sin representante</option>{available.map(x=><option key={x.id} value={x.id}>{display(x.Contacto)}</option>)}</select></label>}
      </>}
      {mode==="verifyIdentity"&&<label className="payer"><input type="checkbox" name="Confirmar" required/> Revisé manualmente el documento presentado</label>}
      {["represent","consent","verifyIdentity"].includes(mode)&&<label>Referencia de evidencia<input name="Evidencia" minLength={3} maxLength={200} required placeholder="Ej. Expediente interno o folio"/></label>}
      <div className="tools"><button type="submit" className="primary" disabled={busy}>Guardar decisión</button><button type="button" onClick={()=>setMode("")}>Cancelar</button></div>
    </form>}
  </>;
}
export function PatientTools({d,view,edit,right,me,segment,setSegment}){
  const reminders=d.pac.flatMap(p=>(p.Recordatorios||[]).map(r=>({...r,Person:p.id,Nombre:p.Nombre}))).sort((a,b)=>a.Fecha.localeCompare(b.Fecha));
  return <section className="noPrint">
    <div className="row"><h3>Gestión de fichas</h3>{me.Rol==="Administrador"&&right("pac","create")&&right("pac","importContacts")&&<button type="button" onClick={()=>edit("pac",{},"importContacts")}>Importar contactos</button>}</div>
    <label>Segmento<select value={segment} onChange={e=>setSegment(e.target.value)}><option value="">Todos</option>{["Menor de edad","Adulto","Adulto mayor","Edad sin registrar","Empresa"].map(x=><option key={x}>{x}</option>)}</select></label>
    <details><summary>Recordatorios autorizados próximos siete días ({reminders.length})</summary><p>Lista local para revisión manual. No envía mensajes. Se excluyen las fichas sin autorización vigente y sin canal de contacto.</p>
      {reminders.map((r,i)=><button className="familyRow" key={r.Tipo+r.id+r.Person+i} type="button" onClick={()=>view("pac",d.pac.find(p=>p.id===r.Person))}>{r.Fecha} · {r.Nombre} · {r.id} · {r.Canal} · {r.Gestión||"Pendiente"}</button>)}
    </details>
  </section>;
}

function PrivacyCases37({r,send,busy}){
 const options=["Acceso","Rectificación","Cancelación","Oposición","Conflicto de representación","Revisión de conservación","Incidente de privacidad",...(r.FichaPrincipal?["Reversión de fusión"]:[])];
 const action=(e,op,Expediente)=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));send({k:"pac",id:r.id,op,data:{...data,Expediente}});};
 return <section className="noPrint">
  <h3>Privacidad y revisión supervisada</h3>
  <p>Registra únicamente referencias internas, no documentos, contraseñas ni información clínica. La fecha es una meta interna de revisión, no un plazo legal calculado.</p>
  <details><summary>Abrir expediente</summary>
   <form className="patient-action" onSubmit={e=>action(e,"privacyOpen37")}>
    <label>Tipo<select name="Tipo">{options.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Fecha objetivo<input name="Vence" type="date" required min={today()} defaultValue={today()}/></label>
    <label>Referencia interna<input name="Referencia" minLength={5} maxLength={200} required/></label>
    <button type="submit" disabled={busy}>Registrar expediente</button>
   </form>
  </details>
  {(r.Privacidad37||[]).map(c=><details key={c.case_id}>
   <summary>{c.kind} · {c.state} · {c.due}{["Registrado","Revisado"].includes(c.state)&&c.due<today()?" · Revisión vencida":""}</summary>
   <p>{c.case_id}{c.target?" · Ficha principal "+c.target:""}</p>
   {c.original_merge&&<p>Consolidación original: {JSON.parse(c.original_merge).actor} · {JSON.parse(c.original_merge).stamp} UTC · {JSON.parse(c.original_merge).reason}</p>}
   {c.history.map(h=><p key={h.id}>{h.state} · {h.actor} · {h.stamp} UTC · {h.evidence}</p>)}
   {["Registrado","Revisado"].includes(c.state)&&<form className="patient-action" onSubmit={e=>{const op=e.nativeEvent.submitter?.value;action(e,op,c.case_id);}}>
    <label>Referencia de decisión<input name="Referencia" required minLength={5} maxLength={200}/></label>
    {c.kind==="Reversión de fusión"&&<p>El cierre restaura la ficha original sin mover ventas ni historias. Requiere un administrador distinto al solicitante; las autorizaciones anteriores no se reactivan.</p>}
    {c.kind!=="Reversión de fusión"&&<p>El cierre documenta la decisión; no elimina registros ni envía información automáticamente.</p>}
    <div className="tools"><button type="submit" value={c.state==="Registrado"?"privacyReview37":"privacyClose37"} disabled={busy}>{c.state==="Registrado"?"Registrar revisión":"Cerrar expediente"}</button><button type="submit" value="privacyReject37" disabled={busy}>Rechazar expediente</button></div>
   </form>}
  </details>)}
 </section>;
}
