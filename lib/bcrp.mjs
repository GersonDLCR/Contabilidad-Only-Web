import {decimal} from "./money.mjs";
import {isDay} from "./people-helpers.mjs";
import {today} from "./catalog.mjs";
import {check} from "./core.mjs";
export const series=["PD04639PD","PD04640PD"];
const months=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Set","Oct","Nov","Dic"];
export function officialUrl(day){
 check(isDay(day)&&day>= "2000-01-01"&&day<=today(),"Fecha de consulta inválida o futura");
 return "https://estadisticas.bcrp.gob.pe/estadisticas/series/api/"+series.join("-")+"/json/"+day+"/"+day;
}
export function parseOfficial(payload,day){
 const url=officialUrl(day),names=payload?.config?.series;
 check(Array.isArray(names)&&names.length===2&&names[0]?.name?.includes("TC Sistema bancario SBS")&&names[0]?.name?.endsWith("Compra")&&names[1]?.name?.includes("TC Sistema bancario SBS")&&names[1]?.name?.endsWith("Venta"),"Series BCRP inesperadas");
 const expected=day.slice(8)+"."+months[Number(day.slice(5,7))-1]+"."+day.slice(2,4);
 const rows=payload.periods;
 check(Array.isArray(rows)&&rows.length===1&&typeof rows[0]?.name==="string"&&rows[0].name.padStart(expected.length,"0")===expected,"No hay cotización publicada para esa fecha");
 const values=rows[0].values;
 check(Array.isArray(values)&&values.length===2&&values.every(v=>/^\d+(\.\d{1,4})?$/.test(String(v))),"Cotización no disponible para esa fecha");
 const rates=values.map(v=>decimal(v,4));
 check(rates.every(n=>n>=10000&&n<=999999)&&rates[0]<=rates[1],"Cotizaciones fuera de rango");
 return rates.map((n,i)=>({Fecha:day,Cambio:(n/10000).toFixed(4),Tipo:i?"Venta":"Compra",Fuente:"BCRPData · SBS "+series[i],Evidencia:url}));
}
export async function queryOfficial(day,fetcher=fetch){
 const url=officialUrl(day);
 let r;
 try{r=await fetcher(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),headers:{Accept:"application/json","User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Mena/1.0"}});}
 catch{throw Error("BCRPData no disponible. No se registró ninguna tasa; puedes ingresar una tasa pactada manualmente.");}
 check(r.ok,"BCRPData no respondió correctamente");
 const body=await r.text();
 check(body.length<=100000,"Respuesta BCRP demasiado grande");
 let payload;try{payload=JSON.parse(body);}catch{throw Error("Respuesta BCRP inválida");}
 return parseOfficial(payload,day);
}
