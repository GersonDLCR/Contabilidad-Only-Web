import {useState} from 'react';
import {demoGroups40,demoPortal40,demoDocument40} from '../lib/sire-demo40.mjs';
export function SireDemo40({period}){
 const [group,setGroup]=useState(demoGroups40[0]),[selected,setSelected]=useState('');
 const rows=demoPortal40(period).filter(r=>r.group===group),row=rows.find(r=>r.id===selected);
 function download(r){const doc=demoDocument40(r),url=URL.createObjectURL(new Blob([doc.text],{type:doc.type})),a=document.createElement('a');a.href=url;a.download=doc.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section className="inventory-panel"><h3>Servicios tributarios · simulación</h3>
 <p>Datos ficticios de práctica, independientes de tu sesión SUNAT y del libro contable. No se consultan estos servicios en SUNAT ni se acredita presentación, emisión, pago o recepción.</p>
 <label>Servicio<select value={group} onChange={e=>{setGroup(e.target.value);setSelected('');}}>{demoGroups40.map(g=><option key={g}>{g}</option>)}</select></label>
 <div className="overflow"><table><thead><tr><th>Referencia de prueba</th><th>Fecha</th><th>Documento</th><th>Estado ficticio</th><th>Acción</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.date}</td><td>{r.title}</td><td>{r.status}</td><td><button type="button" onClick={()=>setSelected(r.id)}>Ver ejemplo</button> <button type="button" onClick={()=>download(r)}>Descargar muestra</button></td></tr>)}</tbody></table></div>
 {row&&<section className="clinical-note"><h4>{row.title} · SIN VALOR TRIBUTARIO</h4><p>{row.detail}</p><button type="button" onClick={()=>setSelected('')}>Cerrar vista</button></section>}
 </section>;
}
