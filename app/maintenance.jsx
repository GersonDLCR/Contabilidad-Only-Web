import {useState} from 'react';
import {money} from '../lib/catalog.mjs';

export function MaintenancePanel({me,version}){
 const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const run=async()=>{
  setBusy(true);setResult(null);setError('');
  try{
   const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'diagnostic42',site:me.site,sid:me.sid,version})});
   const body=await res.json();
   if(!res.ok||!body.diagnostic)throw Error(body.error||'No se pudo completar la revisión.');
   setResult({...body.diagnostic,version});
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 return <div className="maintenance-panel">
  <h3>Integridad y continuidad operativa</h3>
  <p>{me.hostedDemo?'Demostración en Vercel: los datos duran mientras exista la copia temporal. No hay respaldos persistentes ni tareas de servidor programadas.':'Modo local: ejecuta npm run automation:daily para crear y verificar el respaldo cifrado. La programación y custodia de la clave requieren configuración del equipo.'}</p>
  <p>Diagnóstico de la sede actual: consistencia de existencias, importes de líneas, depreciación y conciliación de auxiliares con el mayor. No sustituye una auditoría.</p>
  <button type="button" className="primary" disabled={busy} onClick={run}>{busy?'Comprobando…':'Ejecutar diagnóstico de sede'}</button>
  {error&&<p role="alert" className="notice">{error}</p>}
  {result&&<div aria-live="polite">
   <p><strong>{result.basic&&result.rows.every(r=>r.ok)?'Sin diferencias en las comprobaciones ejecutadas':'Se requiere revisión'}</strong> · SQLite v{result.schema} · {new Date(result.at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>
   {result.version!==version&&<p className="notice">Los datos cambiaron desde la comprobación. Actualiza el diagnóstico.</p>}
   <p>Reglas básicas: {result.basic?'Conformes':'Revisar'}. Las diferencias indican partidas que deben conciliarse; no se realizan ajustes automáticos.</p>
   <div className="overflow" role="region" aria-label="Resultados de conciliación" tabIndex={0}><table><thead><tr><th scope="col">Conciliación</th><th scope="col">Diferencia</th><th scope="col">Estado</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.concept}><td>{r.concept}</td><td>{money(r.difference)}</td><td>{r.ok?'Conforme':'Revisar'}</td></tr>)}</tbody></table></div>
  </div>}
 </div>;
}
