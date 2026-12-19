export const consentPurposes=["Recordatorios de atención","Comunicaciones comerciales","Tratamiento de datos","Atención clínica"];
export const representationKinds=["Madre","Padre","Tutor/a","Representante legal"];
export function ageOn(birth,day){
 if(!birth || !isDay(birth) || !isDay(day) || birth>day)return null;
 return Number(day.slice(0,4))-Number(birth.slice(0,4))-Number(day.slice(5)<birth.slice(5));
}
export function isDay(day){
 return typeof day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}
export const importHeaders=["Nombre","Tipo","Identificación","Documento","Nacimiento","Teléfono","Correo","Canal","Dirección"];
// Strict UTF-8 semicolon-delimited text, standard doubled quote escaping.
export function parseContacts(input){
 if(typeof input!=="string" || input.length>200000)throw Error("Archivo de texto demasiado grande (máximo 200 000 caracteres)");
 const rows=[],source=input.replace(/^\uFEFF/,"");
 let row=[],field="",quoted=false,ended=false;
 const pushField=()=>{row.push(field.trim());field="";ended=false;};
 const pushRow=()=>{pushField();if(row.some(Boolean))rows.push(row);row=[];if(rows.length>101)throw Error("Máximo 100 fichas por lote");};
 for(let i=0;i<source.length;i++){
   const c=source[i];
   if(quoted){
     if(c==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;ended=true;}}
     else field+=c;
   }else if(c===";" ){pushField();}
   else if(c==="\r"||c==="\n"){if(c==="\r"&&source[i+1]==="\n")i++;pushRow();}
   else if(c==='"'&&!field&&!ended){quoted=true;}
   else if(ended || c==='"'){throw Error("Comillas CSV inválidas");}
   else field+=c;
   if(field.length>500)throw Error("Campo demasiado largo");
 }
 if(quoted)throw Error("Comillas CSV sin cerrar");
 if(row.length||field||ended)pushRow();
 if(!rows.length || rows[0].length!==importHeaders.length || new Set(rows[0]).size!==importHeaders.length || !importHeaders.every(h=>rows[0].includes(h)))throw Error("La cabecera debe coincidir con la plantilla (separador punto y coma)");
 if(rows.length<2)throw Error("Agrega por lo menos una ficha");
 return rows.slice(1).map((r,i)=>{
   if(r.length!==importHeaders.length)throw Error("Fila "+(i+2)+": número de columnas incorrecto");
   const record=Object.fromEntries(rows[0].map((key,j)=>[key,r[j]]));
   if(!record.Canal)record.Canal="Sin preferencia";
   if(!record.Identificación&&!record.Documento)record.Identificación="Sin documento";
   return {...record,Consentimiento:"Pendiente"};
 });
}
export const normalizedDoc=v=>String(v||"").toUpperCase().replace(/[\s.-]/g,"");
export const normalizedName=v=>String(v||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/\s+/g," ");
export function rucChecksum(doc){
 if(!/^\d{11}$/.test(doc))return false;
 const weights=[5,4,3,2,7,6,5,4,3,2];
 return (11-weights.reduce((n,w,i)=>n+w*Number(doc[i]),0)%11)%10===Number(doc[10]);
}
