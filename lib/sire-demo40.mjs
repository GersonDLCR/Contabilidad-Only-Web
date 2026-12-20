// Samples independent of every real SUNAT login and of the accounting ledger.
export const demoGroups40=['Buzón electrónico','Comprobantes, XML y CDR','Declaraciones','Deudas y pagos','Recibos por honorarios','Detracciones y retenciones','Ficha RUC'];
export function demoPortal40(period){
 if(typeof period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return [];
 const samples=[
  [0,'Aviso de vencimiento','Mensaje de ejemplo','Aviso ficticio: revisar las obligaciones mensuales del negocio. No es una notificación oficial.'],
  [0,'Comunicación informativa','Leído','Ejemplo de orientación tributaria; no implica fiscalización ni plazo legal.'],
  [1,'Factura de armazones','XML de ejemplo','Compra ficticia de 10 armazones: base 500.00, IGV 90.00, total 590.00 PEN.'],
  [1,'Constancia de recepción','CDR de ejemplo','Resultado simulado: aceptación. Sin firma, sin CDR oficial, no acredita recepción.'],
  [2,'Declaración mensual IGV/Renta','Borrador de ejemplo','Base de ventas 1500.00, IGV de ventas 270.00. Base compras 500.00, IGV 90.00. Neto referencial 180.00 PEN.'],
  [2,'Declaración anual','Pendiente en ejemplo','Ejercicio de práctica: revisar ingresos, gastos y conciliación anual.'],
  [3,'Obligación de ensayo','Pendiente ficticia','Monto de ejercicio: 180.00 PEN; no es deuda de un contribuyente.'],
  [3,'Constancia de pago','Pagado ficticio','Ejemplo independiente de pago tributario por 120.00 PEN. No registra pago real.'],
  [4,'Servicio de calibración','Recibo de ensayo','Prestador de ejemplo, importe 350.00 PEN. No corresponde a una persona natural.'],
  [4,'Mantenimiento de equipo','Recibo de ensayo','Servicio ficticio por 250.00 PEN; revisar el régimen aplicable en un caso real.'],
  [5,'Depósito SPOT','Constancia de ensayo','Monto de demostración 60.00 PEN. No determina la tasa ni la aplicabilidad del SPOT.'],
  [5,'Retención de ejemplo','Constancia de ensayo','Monto ficticio 30.00 PEN. No acredita retención ni crédito tributario.'],
  [6,'Ficha del negocio ficticio','Perfil de muestra','Óptica de demostración; actividad de venta minorista de lentes y monturas. Estado y condición meramente ilustrativos.'],
  [6,'Establecimiento ficticio','Anexo de muestra','Sede de óptica de prueba, sin domicilio de contribuyente real.']
 ];
 return samples.map(([group,title,status,detail],i)=>({id:'DEMO-'+period+'-'+String(i+1).padStart(2,'0'),group:demoGroups40[group],title,status,detail,date:period+'-'+String(i+1).padStart(2,'0')}));
}
export function demoDocument40(row){
 if(!row||typeof row.id!=='string'||!/^DEMO-\d{4}-\d{2}-\d{2}$/.test(row.id))throw Error('Documento de ejemplo inválido');
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 return row.group===demoGroups40[1]?{name:row.id+'-SIN-VALOR.xml',type:'application/xml',text:'<?xml version="1.0" encoding="UTF-8"?>\n<DocumentoDemostracion valorTributario="ninguno"><Origen>SIMULACION MENA - NO SUNAT</Origen><Referencia>'+esc(row.id)+'</Referencia><Tipo>'+esc(row.status)+'</Tipo><Detalle>'+esc(row.detail)+'</Detalle></DocumentoDemostracion>'}:{name:row.id+'-SIN-VALOR.txt',type:'text/plain;charset=utf-8',text:['SIMULACIÓN MENA — SIN VALOR TRIBUTARIO','NO PROVIENE DE SUNAT',row.id,row.date,row.title,row.status,row.detail].join('\n')};
}
