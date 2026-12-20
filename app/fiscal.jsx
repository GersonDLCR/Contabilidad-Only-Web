import {Sire36} from './sire36';
import {useState} from 'react';
import {money,today} from '../lib/catalog.mjs';
const values=e=>Object.fromEntries(new FormData(e.currentTarget));
const format=(amount,currency)=>(amount/100).toLocaleString('es-PE',{style:'currency',currency});
function Grid({cols,rows}){return rows.length?<div className="overflow"><table><thead><tr>{cols.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>:<p>Sin registros.</p>;}
function Field({name,label=name,type="text",...props}){return <label>{label}<input name={name} type={type} required {...props}/></label>;}
function Select({name,items}){return <select required name={name}><option value="">Seleccionar…</option>{items.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>;}
function Form({onSubmit,busy,label,children}){return <form className="inventory-form noPrint" onSubmit={onSubmit}>{children}<button className="primary" disabled={busy}>{label}</button></form>;}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function csv(rows){return rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[=+@\-](?!\d+(?:\.\d+)?$)/,c=>"'"+c).replaceAll('"','""')+'"').join(';')).join('\r\n');}
export function FiscalPanel({d,k,right,send,busy,view,me}){
 const [tab,setTab]=useState('Emisión local');
 const [month,setMonth]=useState(today().slice(0,7));
 const submit=(op,id)=>e=>{e.preventDefault();send({k,op,id,data:values(e)});};
 if(k==='sire'){
  const summary=(d.ConciliacionFiscal19||[]).find(x=>x.period===month),register=d.sire.filter(r=>r.Fecha.startsWith(month));
  return <section className="inventory-panel purchase-layout">
  <h3>Conciliación tributaria de prueba</h3><p>RVIE y RCE locales, no son declaraciones ni archivos oficiales SIRE. El IGV de compras no equivale a crédito fiscal validado.</p>
  <label>Periodo<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
  <Grid cols={['Registro','Documentos','Base PEN','IGV PEN','Total PEN']} rows={['RVIE','RCE'].map(t=>{const rr=register.filter(r=>r.Tipo===t),sum=k=>rr.reduce((n,r)=>n+r[k],0);return [t,rr.length,money(sum('Base')),money(sum('IGV')),money(sum('Total'))];})}/>
  {summary&&right('journal','read')&&<Grid cols={['IGV ventas','IGV compras','Neto referencial','Mayor IGV','Diferencia','Tickets excluidos','Diferencia por revisar']} rows={[[money(summary.output),money(summary.input),money(summary.net),money(summary.accounting),money(summary.difference),money(summary.excluded),money(summary.unexplained)]]}/>}
  {right(k,'export')&&<button onClick={()=>download('SIRE-LOCAL-NO-OFICIAL-'+month+'.csv','\uFEFF'+csv([['Registro local no oficial','Referencia','Fecha','Tipo documento','Base PEN','IGV PEN','Total PEN'],...register.map(r=>[r.Tipo,r.Serie||r.Factura||r.id,r.Fecha,r.Documento||'Compra',(r.Base/100).toFixed(2),(r.IGV/100).toFixed(2),(r.Total/100).toFixed(2)])]),'text/csv;charset=utf-8')}>Exportar borrador mensual CSV</button>}
  {right(k,'manageTax')&&<Sire36 key={month+'-'+(d.PerfilSire36?.ruc||'')} {...{d,month,me}}/>}
  {right(k,"manageTax")&&<NormPanel39 {...{d,busy,send,month}}/>}
  <h3>Calendario de obligaciones</h3><p>Fechas ingresadas manualmente a partir de una fuente revisada. Marcar como revisada no significa presentar ni pagar la obligación.</p>
  {right(k,'manageTax')&&<Form busy={busy} label="Registrar obligación" onSubmit={submit('obligation19')}><Field name="Periodo" type="month" defaultValue={today().slice(0,7)}/><Field name="Obligacion" label="Obligación"/><Field name="Vence" type="date"/><Field name="Fuente" label="Fuente / referencia normativa"/></Form>}
  {(d.Obligaciones19||[]).map(o=><div key={o.id}><p>{o.period} · {o.kind} · {o.due} · {o.state}{o.state==='Pendiente'&&o.due<today()?' · vencida':''} · {o.source} {o.evidence}</p>{o.state==='Pendiente'&&right(k,'manageTax')&&<Form busy={busy} label="Marcar revisada" onSubmit={submit('reviewObligation19',o.id)}><Field name="Evidencia" label="Evidencia de revisión"/></Form>}</div>)}
  </section>;
 }
 const profiles=d.PerfilesFiscales19||[],series=d.SeriesFiscales19||[],snap=d.SnapshotsFiscales19||[],env=d.SobresFiscales19||[];
 return <section className="inventory-panel purchase-layout">
 <h3>Comprobantes · entorno de prueba</h3><p>Sin emisión real, firma digital, conexión SUNAT/OSE ni respuesta CDR oficial.</p>
 <div className="tools purchase-tabs noPrint">{['Emisión local','Perfil y series','Notas de débito'].map(t=><button type="button" key={t} aria-pressed={t===tab} className={t===tab?'primary':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
 {tab==='Perfil y series'&&<>
  {right(k,'manageTax')&&<Form busy={busy} label="Guardar versión fiscal" onSubmit={submit('profile19')}>
   <Field name="RUC" pattern="[0-9]{11}" maxLength="11"/><Field name="RazonSocial" label="Razón social"/><Field name="Direccion" label="Domicilio fiscal"/><Field name="Establecimiento" label="Código de establecimiento" pattern="[0-9]{4}" maxLength="4" defaultValue="0000"/>
   <label>Régimen<Select name="Regimen" items={['NRUS','RER','RMT','General','Por revisar'].map(t=>[t,t])}/></label><Field name="Fuente" label="Fuente / referencia normativa"/><Field name="Revisado" label="Fecha de revisión" type="date" max={today()} defaultValue={today()}/>
  </Form>}
  <p>Validación de estructura y dígito del RUC, no de estado o condición en SUNAT. El régimen queda como metadato; el cálculo del núcleo contable sigue al 18% del modelo de prueba.</p>
  <Grid cols={['RUC','Razón social','Establecimiento','Régimen','Revisión','Fuente']} rows={profiles.map(p=>[p.ruc,p.name,p.establishment,p.regime,p.reviewed,p.source])}/>
  {right(k,'manageTax')&&profiles.length>0&&<details><summary>Revisión documental de identidad fiscal (prueba)</summary><p>Registro manual con fuente oficial. No es una consulta automática de RUC. Usa sólo datos ficticios para esta ficha contable.</p><Form busy={busy} label="Registrar revisión" onSubmit={submit('profileReview39',profiles[0].id)}><label>Estado<Select name="Estado" items={["Activo","Suspensión temporal","Baja","Por revisar"].map(x=>[x,x])}/></label><label>Condición<Select name="Condicion" items={["Habido","No habido","No hallado","Por revisar"].map(x=>[x,x])}/></label><Field name="RazonSocial" label="Razón social revisada"/><Field name="Direccion" label="Domicilio revisado"/><Field name="Fuente" type="url" label="URL oficial"/><Field name="Referencia" label="Referencia documental ficticia"/></Form><Grid cols={["Perfil","Estado","Condición","Razón social","Referencia","Usuario"]} rows={(d.RevisionFiscal39||[]).map(x=>[x.profile,x.state,x.condition,x.name,x.ref,x.actor])}/></details>}
  {right(k,'manageTax')&&profiles.length>0&&<Form busy={busy} label="Registrar serie de prueba" onSubmit={submit('series19')}><label>Tipo<Select name="Tipo" items={['Factura','Boleta','NC factura','NC boleta'].map(t=>[t,t])}/></label><Field name="Serie" label="Serie (Fxxx o Bxxx)" maxLength="4"/></Form>}
  <Grid cols={['RUC','Establecimiento','Tipo','Serie de prueba','Estado','Acción']} rows={series.map(s=>[s.ruc,s.establishment,s.kind,s.prefix,s.active?'Activa':'Desactivada',s.active&&right(k,'manageTax')?<button key={s.id} disabled={busy} onClick={()=>send({k,op:'disableSeries19',id:s.id,data:{}})}>Desactivar</button>:'—'])}/>
 </>}
 {tab==='Emisión local'&&<>
  <p>El perfil y destinatario se congelan al crear cada venta. Los comprobantes históricos y tickets conservan sus registros locales.</p>
  <Grid cols={['Documento','Fecha','Tipo','Importe en moneda original','Estado fiscal','Serie de prueba']} rows={snap.map(x=>{const e=env.find(r=>r.doc===x.doc),r=d.doc.find(r=>r.id===x.doc);return [<button key={x.doc} onClick={()=>view('doc',r)}>{r?.Serie||x.doc}</button>,x.day,x.kind,format(x.original_total,x.currency),e?.state||(x.profile?'Sin preparar':'Sin perfil al emitir'),e?.label||'—'];})}/>
 </>}
 {tab==='Notas de débito'&&<>
  <p>Borradores de revisión: no consumen correlativo, no generan deuda, asientos ni XML. No se pueden enviar.</p>
  {right(k,'simulateTax')&&<form className="inventory-form noPrint" onSubmit={e=>{e.preventDefault();const a=values(e);send({k,op:'debit19',id:a.Original,data:a});}}><label>Comprobante de referencia<Select name="Original" items={snap.filter(s=>s.currency==='PEN'&&['Factura','Boleta'].includes(s.kind)&&env.find(e=>e.doc===s.doc)?.state==='Aceptación simulada').map(s=>[s.doc,env.find(e=>e.doc===s.doc).label])}/></label><Field name="Importe" label="Importe bruto S/" type="number" min=".01" step=".01"/><Field name="Motivo" minLength="5"/><button disabled={busy} className="primary">Guardar borrador</button></form>}
  <Grid cols={['Referencia','Fecha','Importe','Motivo','Estado','Acción']} rows={(d.BorradoresDebito19||[]).map(n=>[n.original,n.day,money(n.amount),n.reason,n.state,n.state==='Borrador sin asiento'&&right(k,'simulateTax')?<button key={n.id} disabled={busy} onClick={()=>send({k,op:'discardDebit19',id:n.id,data:{}})}>Descartar</button>:'—'])}/>
 </>}
 </section>;
}
export function FiscalDetail({d,r,right,send,busy}){
 const x=d.SnapshotsFiscales19?.find(x=>x.doc===r.id),e=d.SobresFiscales19?.find(e=>e.doc===r.id),p=d.PerfilesFiscales19?.find(p=>p.id===x?.profile);
 const submit=op=>ev=>{ev.preventDefault();send({k:'doc',id:r.id,op,data:values(ev)});};
 if(!x)return <p>Comprobante histórico: sin identidad fiscal congelada. No se permite reconstruir documentos oficiales a partir de información actual.</p>;
 const original=d.SnapshotsFiscales19.find(s=>s.doc===x.reference),kind=x.kind==='Nota de crédito'?(original?.kind==='Factura'?'NC factura':'NC boleta'):x.kind,can=right('doc','simulateTax');
 return <section className="inventory-panel">
 <h3>Representación de prueba · SIN VALOR TRIBUTARIO</h3>
 {p&&<p>{p.name} · RUC {p.ruc} · establecimiento {p.establishment} · {p.address}</p>}
 <p>{x.kind} · {e?.label||r.Serie} · {x.day} · {e?.state||'Sin preparar'}</p>
 {can&&<p>Destinatario: {x.recipient} · {x.identity_kind} {x.identity_number}</p>}
 {x.reference&&<p>Referencia: {d.SobresFiscales19.find(e=>e.doc===x.reference)?.label||x.reference} · {x.reason}</p>}
 <p>Moneda original: {format(x.original_total,x.currency)}{x.rate?' · TC '+(x.rate/10000).toFixed(4):''}</p>
 <Grid cols={['Descripción','Cantidad','Base PEN','IGV PEN']} rows={(x.lines||[]).map(l=>[l.description,l.quantity,money(l.base),money(l.tax)])}/>
 <p>Base en libros: {money(x.base)} · IGV: {money(x.tax)} · total: {money(x.total)}</p>
 {!e&&can&&x.kind!=='Ticket'&&x.currency==='PEN'&&p&&<Form busy={busy} label="Preparar XML de prueba" onSubmit={submit('prepare19')}><label>Serie de prueba<Select name="Serie" items={d.SeriesFiscales19.filter(s=>s.active&&s.kind===kind&&s.ruc===p.ruc&&s.establishment===p.establishment).map(s=>[s.id,s.prefix])}/></label></Form>}
 {e&&<>
  <p>SHA-256 del borrador XML: <code style={{overflowWrap:'anywhere'}}>{e.digest}</code></p>
  {can&&right('doc','export')&&e.xml&&<button className="noPrint" onClick={()=>download('BORRADOR-NO-ENVIAR-'+e.label+'.xml',e.xml,'application/xml')}>Descargar XML sin firma</button>}
  {can&&['Preparado','Contingencia local','Rechazo simulado'].includes(e.state)&&<Form busy={busy} label="Simular respuesta local" onSubmit={submit('simulate19')}><label>Escenario<select name="Resultado"><option>Aceptar</option><option>Rechazar</option></select></label></Form>}
  {can&&['Preparado','Rechazo simulado'].includes(e.state)&&<Form busy={busy} label="Registrar contingencia de prueba" onSubmit={submit('contingency19')}><Field name="Motivo" minLength="5"/></Form>}
  {can&&right('doc','manageTax')&&e.state==='Aceptación simulada'&&<Form busy={busy} label="Simular baja (no revierte asiento)" onSubmit={submit('void19')}><Field name="Motivo" minLength="5"/></Form>}
  <h4>Historial fiscal de prueba</h4>{d.EventosFiscales19.filter(a=>a.doc===x.doc).map(a=><p key={a.id}>{a.stamp} UTC · {a.next} · {a.detail} · {a.response.code||''} · {a.actor}</p>)}
 </>}
 </section>;
}

function NormPanel39({d,busy,send,month}){
 const submit=(op,id)=>e=>{e.preventDefault();const data=values(e);data.Confirmar=data.Confirmar==="on";send({k:"sire",op,id,data});};
 return <details className="noPrint"><summary>Catálogo normativo por periodo (prueba)</summary>
 <p>Los valores son ingresados y revisados manualmente. Una URL oficial no certifica la veracidad de los datos. No se extrapola UIT, régimen ni vencimientos a otro periodo ni se presenta una declaración.</p>
 <Form busy={busy} label="Registrar borrador normativo" onSubmit={submit("normDraft39")}>
 <label>Régimen<Select name="Regimen" items={["NRUS","RER","RMT","General"].map(x=>[x,x])}/></label><Field name="Periodo" type="month" defaultValue={month}/><Field name="Obligacion" label="Obligación"/><Field name="UIT" label="UIT de referencia (S/)" type="number" min="1" step=".01"/><Field name="Vence" type="date"/><Field name="Fuente" type="url" label="URL oficial"/><Field name="Referencia" label="Norma y vigencia"/>
 </Form>
 {(d.Normas39||[]).map(n=><section key={n.id} className="clinical-note"><p><strong>{n.regime} · {n.period} · {n.kind} · {n.status}</strong> · UIT {money(n.uit)} · Vence {n.due}</p><p>{n.ref} · {n.source} · {n.decision||"Sin revisión"}</p>
 {n.status==="Borrador"&&<Form busy={busy} label="Aprobar referencia de prueba" onSubmit={submit("normApprove39",n.id)}><Field name="Referencia" minLength={5} label="Evidencia de revisión"/><label className="payer"><input name="Confirmar" type="checkbox" required/> Revisé el periodo, régimen, norma y vencimiento</label></Form>}
 {n.status==="Aprobada"&&<><Form busy={busy} label="Crear obligación para este periodo" onSubmit={submit("normObligation39",n.id)}><Field name="Periodo" type="month" defaultValue={n.period}/></Form><Form busy={busy} label="Retirar referencia" onSubmit={submit("normRetire39",n.id)}><Field name="Referencia" label="Motivo de retiro" minLength={5}/></Form></>}
 </section>)}
 </details>;
}
