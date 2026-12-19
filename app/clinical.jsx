import {useState} from "react";
import {today} from "../lib/catalog.mjs";
import {weekDays,asClock,clock,weekday,fileLimit} from "../lib/clinical-helpers.mjs";
const datePlus=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const monday=day=>datePlus(day,1-weekday(day));
export function AgendaTools({d,me,edit,view,right,label}){
 const [week,setWeek]=useState(monday(today())),[calendar,showCalendar]=useState(true);
 const date=Array.from({length:7},(_,i)=>datePlus(week,i));
 const place=id=>me.places.find(p=>p.id===id)?.Sede||"Sede "+id;
 return <section className="noPrint clinical-calendar">
   <div className="row"><h3>Agenda semanal</h3><div className="tools">{right("agenda","manageClinical")&&<button type="button" onClick={()=>edit("agenda",{},"calendarAdmin")}>Especialistas y horarios</button>}
   <button type="button" aria-expanded={calendar} onClick={()=>showCalendar(!calendar)}>{calendar?"Ocultar calendario":"Ver calendario"}</button></div></div>
   {calendar&&<><div className="tools">
    <button type="button" aria-label="Semana anterior" onClick={()=>setWeek(datePlus(week,-7))}>‹</button>
    <label>Semana del <input type="date" value={week} onChange={e=>{if(e.target.value)setWeek(monday(e.target.value));}}/></label>
    <button type="button" aria-label="Semana siguiente" onClick={()=>setWeek(datePlus(week,7))}>›</button>
    <button type="button" onClick={()=>setWeek(monday(today()))}>Hoy</button>
   </div>
   <div className="week-grid">
   {date.map((day,i)=><div className={"week-day "+(day===today()?"current":"")} key={day}>
    <strong>{weekDays[i]}</strong><small>{day.slice(8)}/{day.slice(5,7)}</small>
    <div className="calendar-event-list">{d.agenda.filter(a=>a.Fecha===day&&a.Estado!=="Cancelada").sort((a,b)=>a.Hora.localeCompare(b.Hora)).map(a=><button key={a.id} type="button" onClick={()=>view("agenda",a)} className="calendar-event"><b>{a.Hora} – {asClock(clock(a.Hora)+(a.Duración||30))}</b><span>{label(a.Paciente)}</span><small>{a.Profesional} · {a.Estado}</small></button>)}</div>
    {right("agenda","create")&&<button className="new-slot" type="button" aria-label={"Agregar cita "+day} onClick={()=>edit("agenda",{Fecha:day})}>+ Cita</button>}
   </div>)}
   </div></>}
   {right("agenda","manageClinical")&&<details><summary>Revisión histórica y cruces ({(d.CrucesAgenda||[]).length})</summary>
    <p>Se comparan intervalos de citas no canceladas en esta empresa. Los registros anteriores sin duración conservan 30 minutos. La revisión no modifica los originales. Se muestran hasta 200 cruces.</p>
    {(d.CrucesAgenda||[]).map((r,i)=><div key={i} className="familyRow"><span>{r.Fecha} · {r.Cita} / {r.Otra} · {place(r.Sede)}</span><button type="button" onClick={()=>view("agenda",d.agenda.find(a=>a.id===r.Cita))}>Revisar cita local</button></div>)}
    <p>{d.agenda.filter(r=>!r.ProfesionalId).length} citas sin identificador profesional.</p>
   </details>}
 </section>;
}
export function CalendarAdmin({d,me,busy,send}){
 const [selected,setSelected]=useState(""),[mode,setMode]=useState("professional");
 const p=(d.Especialistas||[]).find(x=>x.id===selected),places=me.places.filter(x=>x.company===me.places.find(s=>s.id===me.site)?.company);
 const submit=(e,op,id)=>{e.preventDefault();send({k:"agenda",op,id,data:Object.fromEntries(new FormData(e.currentTarget))});};
 return <section>
   <h3>Directorio profesional</h3><p>Identificador compartido por las sedes de la misma empresa. Vincula una cuenta de Optometría o Administración si el especialista necesita atestiguar documentos.</p>
   <div className="tools"><button type="button" aria-pressed={mode==="professional"} onClick={()=>setMode("professional")}>Especialistas</button><button type="button" aria-pressed={mode==="availability"} onClick={()=>setMode("availability")}>Disponibilidad semanal</button></div>
   {mode==="professional"?<>
   <label>Especialista<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Nuevo especialista</option>{(d.Especialistas||[]).map(x=><option value={x.id} key={x.id}>{x.Nombre} · {x.id} · {x.Activo==="Sí"?"Activo":"Inactivo"}</option>)}</select></label>
   <form key={selected} className="patient-action" onSubmit={e=>submit(e,"professional",selected||undefined)}>
    <label>Nombre profesional<input name="Nombre" required minLength={3} maxLength={120} defaultValue={p?.Nombre}/></label>
    <label>Referencia profesional / credencial<input name="Credencial" required minLength={2} maxLength={100} defaultValue={p?.Credencial} placeholder="Ej. referencia interna ficticia"/></label>
    <label>Cuenta vinculada<select name="Cuenta" defaultValue={p?.Cuenta||""}><option value="">Sin cuenta</option>{d.user.filter(u=>["Administrador","Optometría"].includes(u.Rol)&&u.Estado==="Activo").map(u=><option value={u.id} key={u.id}>{u.Nombre} · {u.Usuario}</option>)}</select></label>
    <label>Activo<select name="Activo" defaultValue={p?.Activo||"Sí"}><option>Sí</option><option>No</option></select></label>
    <button type="submit" className="primary" disabled={busy}>Guardar especialista</button>
   </form>
   </>:<>
   <p>Las franjas semanales deben ser contiguas o separadas, sin superposición para el mismo especialista entre sedes.</p>
   <form className="patient-action" onSubmit={e=>submit(e,"availability")}>
    <label>Especialista<select name="ProfesionalId" required><option value="">Selecciona</option>{(d.Especialistas||[]).filter(x=>x.Activo==="Sí").map(x=><option value={x.id} key={x.id}>{x.Nombre}</option>)}</select></label>
    <label>Sede<select name="Sede" defaultValue={me.site}>{places.map(s=><option value={s.id} key={s.id}>{s.Sede}</option>)}</select></label>
    <label>Día<select name="Día">{weekDays.map((w,i)=><option value={i+1} key={w}>{w}</option>)}</select></label>
    <div className="fields"><label>Desde<input type="time" name="Inicio" required defaultValue="09:00"/></label><label>Hasta<input type="time" name="Fin" required defaultValue="18:00"/></label></div>
    <button type="submit" className="primary" disabled={busy}>Añadir horario</button>
   </form>
   {(d.Disponibilidad||[]).map(w=><div className="familyRow" key={w.id}><span>{d.Especialistas.find(p=>p.id===w.ProfesionalId)?.Nombre} · {places.find(p=>p.id===w.Sede)?.Sede} · {weekDays[w.Día-1]} · {asClock(w.Inicio)}–{asClock(w.Fin)}</span><button type="button" disabled={busy} onClick={()=>{if(confirm("¿Retirar este horario semanal?"))send({k:"agenda",op:"removeAvailability",id:w.id,data:{}});}}>Retirar horario</button></div>)}
   </>}
 </section>;
}
const amendmentFields={rx:["Observaciones","Medidas","Profesional","Otros"],clinical:["Motivo","Antecedentes","Hallazgos","Evaluación","Plan","Control","Otros"]};
export function ClinicalDetails({x,r,d,me,right,send,busy}){
 const [mode,setMode]=useState(""),[file,setFile]=useState(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const selectFile=async e=>{
   const f=e.target.files?.[0];setFile(null);setError("");
   if(!f)return;
   if(f.size>fileLimit||!["image/png","image/jpeg","application/pdf"].includes(f.type)){setError("Elige PNG, JPEG o PDF de hasta 512 KiB.");return;}
   try{const b=new Uint8Array(await f.arrayBuffer());let value="";for(let i=0;i<b.length;i+=8192)value+=String.fromCharCode(...b.subarray(i,i+8192));setFile({Nombre:f.name,Mime:f.type,Contenido:btoa(value)});}
   catch{setError("No se pudo leer el archivo");}
 };
 const download=async a=>{
   setLoading(true);setError("");
   try{
     const response=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({k:x,op:"downloadClinical",id:r.id,site:me.site,sid:me.sid,version:d.version,data:{Adjunto:a.id}})});
     const res=await response.json();if(!response.ok||!res.download)throw Error(res.error||"No se pudo recuperar el adjunto");
     const bytes=Uint8Array.from(atob(res.download.content),c=>c.charCodeAt(0));
     const url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
     const link=document.createElement("a");link.href=url;link.download=res.download.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }catch(e){setError(e.message);}finally{setLoading(false);}
 };
 const submit=e=>{
   e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));data.Confirmar=data.Confirmar==="on";
   if(mode==="attach"&&!file)return;
   send({k:x,op:mode,id:r.id,data:{...data,...(mode==="attach"?file:{})}});
 };
 const edit=right(x,"create");
 return <section className="clinical-details">
   <h3>Control documental</h3>
   <p>{r.ProfesionalId?"Profesional · "+r.ProfesionalId:"Profesional histórico sin identificador"} · {r.ConsentimientoClínico}</p>
   {right(x,"attachments")&&<><h4>Adjuntos protegidos</h4>{!r.Adjuntos?.length&&<p>Sin adjuntos registrados.</p>}{(r.Adjuntos||[]).map(a=><div key={a.id} className="familyRow"><span>{a.name} · {Math.ceil(a.size/1024)} KiB · {a.actor}</span><button type="button" disabled={loading||busy} onClick={()=>download(a)}>Descargar</button></div>)}
   {edit&&<button type="button" onClick={()=>setMode("attach")}>Adjuntar archivo</button>}</>}
   <h4>Enmiendas al registro</h4>
   {!r.Enmiendas?.length&&<p>Sin enmiendas.</p>}
   {(r.Enmiendas||[]).map(a=><div className="clinical-note" key={a.id}><strong>{a.field} · {a.stamp} UTC · {a.actor}</strong><p>Motivo: {a.motive}</p><p>{a.content}</p></div>)}
   {edit&&right(x,"amend")&&<button type="button" onClick={()=>setMode("amend")}>Registrar enmienda</button>}
   <h4>Atestación profesional</h4>
   <p>Confirmación interna autenticada. No es firma digital certificada.</p>
   {!r.Atestaciones?.length&&<p>Sin atestación registrada.</p>}
   {(r.Atestaciones||[]).map(a=><div className="clinical-note" key={a.id}><strong>{a.Estado} · {a.actor} · {a.stamp} UTC</strong><p>Especialista {a.professional} · consentimiento {a.consent}</p><small className="hash-text">SHA-256 {a.hash}</small></div>)}
   {edit&&r.PuedeAtestiguar&&<button type="button" onClick={()=>setMode("attest")}>Atestiguar documento</button>}
   {edit&&!r.ProfesionalId&&right(x,"bindClinical")&&!!d.Especialistas?.length&&<button type="button" onClick={()=>setMode("bindClinical")}>Vincular profesional histórico</button>}
   {error&&<p role="alert" className="error">{error}</p>}
   {mode&&<form key={mode} className="patient-action noPrint" onSubmit={submit}>
     <h4>{{attach:"Adjuntar archivo",amend:"Registrar enmienda",attest:"Atestiguar documento",bindClinical:"Vincular profesional histórico"}[mode]}</h4>
     {mode==="attach"&&<><p>PNG, JPEG o PDF, hasta 512 KiB. Se conserva el original. No se visualiza contenido activo en la aplicación. Requiere la clave de respaldo de Mena.</p><label>Archivo clínico<input type="file" accept="image/png,image/jpeg,application/pdf" required onChange={selectFile}/></label></>}
     {mode==="amend"&&<><p>La anotación no reemplaza los datos originales. Una receta nueva debe registrarse por separado.</p><label>Campo<select name="Campo">{amendmentFields[x].map(f=><option key={f}>{f}</option>)}</select></label>
       <label>Motivo<input name="Motivo" minLength={10} maxLength={200} required/></label><label>Enmienda<textarea name="Enmienda" rows={4} minLength={5} maxLength={2000} required/></label></>}
     {mode==="bindClinical"&&<><label>Especialista<select name="ProfesionalId" required><option value="">Selecciona</option>{(d.Especialistas||[]).map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.id}</option>)}</select></label><label>Motivo<input name="Motivo" minLength={10} maxLength={200} required/></label></>}
     {mode==="attest"&&<><p>Confirma la versión actual y la autorización clínica vigente. Una enmienda o adjunto nuevo requiere revisar y atestiguar de nuevo.</p><label>Contraseña actual<input name="Clave" type="password" required autoComplete="current-password"/></label><label className="payer"><input type="checkbox" name="Confirmar" required/> Revisé el contenido y confirmo mi autoría</label></>}
     <div className="tools"><button className="primary" type="submit" disabled={busy||(mode==="attach"&&!file)}>Guardar registro</button><button type="button" onClick={()=>{setMode("");setFile(null);setError("");}}>Cancelar</button></div>
   </form>}
 </section>;
}
export function ClinicalPrint({x,r,d,me}){
 const patient=d.pac.find(p=>p.id===r.Paciente),site=me.places.find(p=>p.id===me.site);
 const fields=x==="rx"?["Esfera","Cilindro","Eje","Adición","Prisma","Base","DNP","Altura","Agudeza"]:["Motivo","Antecedentes","Hallazgos","Evaluación","Plan","Control"];
 return <section className="clinical-print">
   <header><h1>{site?.Nombre||"Mena"} · {site?.Sede||""}</h1><h2>{x==="rx"?"Receta visual":"Atención clínica"}</h2><p>Documento interno de prueba · {r.id} · {r.Fecha}</p></header>
   <p>Paciente: {patient?.Nombre||r.Paciente} {patient?.Documento?"· "+patient.Documento:""}</p><p>Profesional: {r.Profesional} {r.ProfesionalId||""}</p>
   {x==="rx"?<><p>Uso: {r.Uso} · Procedencia: {r.Procedencia} · DP: {r.DP||"—"}</p><table><thead><tr><th>Medida</th><th>OD</th><th>OI</th></tr></thead><tbody>{fields.map(f=><tr key={f}><th>{f}</th><td>{r["OD "+f]===""?"—":r["OD "+f]??"—"}</td><td>{r["OI "+f]===""?"—":r["OI "+f]??"—"}</td></tr>)}</tbody></table><p>Observaciones: {r.Observaciones||"—"}</p><p>Control: {r.Control||"—"}</p></>:fields.map(f=><div key={f}><h3>{f}</h3><p>{r[f]||"—"}</p></div>)}
   <p>{r.ConsentimientoClínico}</p>
   {!!r.Enmiendas?.length&&<><h3>Enmiendas (no sustituyen los originales)</h3>{r.Enmiendas.map(a=><p key={a.id}>{a.field} · {a.stamp} UTC · {a.actor}: {a.content} (Motivo: {a.motive})</p>)}</>}
   <h3>Atestación interna</h3>{r.Atestaciones?.length?<>{r.Atestaciones.map(a=><p key={a.id}>{a.Estado} · {a.actor} · {a.stamp} UTC · <span className="hash-text">{a.hash}</span></p>)}</>:<p>Sin atestación.</p>}
   <p>No constituye firma digital certificada. Solo para pruebas.</p>
 </section>;
}
