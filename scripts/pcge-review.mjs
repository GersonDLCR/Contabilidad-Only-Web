// Produce an exhaustive comparison from a read-only Mena database.
// Optional official JSON supplied by the reviewer: {source,publication,accounts:[{code,name}]}.
// The program does not infer approval from a code or label match.
import {DatabaseSync} from "node:sqlite";
import {readFileSync,writeFileSync} from "node:fs";
import {scope} from "../lib/sites.mjs";
import {accounts} from "../lib/catalog.mjs";
const [path="demo/mena.sqlite",output="docs/PCGE_F304R.csv",reference]=process.argv.slice(2);
const ref=reference?JSON.parse(readFileSync(reference,"utf8")):null;
if(ref&&(!ref.publication||!/^https:\/\//.test(ref.source)||!Array.isArray(ref.accounts)||!ref.accounts.length))throw Error("Referencia requiere fuente HTTPS, publicación y cuentas");
const official=new Map();
for(const a of ref?.accounts||[]){
 if(!/^\d{2,10}$/.test(a.code)||typeof a.name!=="string"||!a.name.trim()||official.has(a.code))throw Error("Referencia inválida o código duplicado: "+a.code);
 official.set(a.code,a.name);
}
const csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const db=new DatabaseSync(path,{readOnly:true});
const rows=[["Sede","Código local","Denominación local","Movimientos","Debe PEN céntimos","Haber PEN céntimos","Código de contraste","Denominación de referencia","Resultado técnico","Fuente de contraste","Decisión contador","Observaciones"]];
try{
 for(const {id} of db.prepare("SELECT id FROM sites ORDER BY id").all()){
  const s=scope(db,id),journal=s.prepare("SELECT Debe,Haber,Total FROM journal").all();
  for(const c of s.prepare('SELECT "Código",Nombre FROM chart ORDER BY "Código"').all()){
   const code=c.Código,posted=journal.filter(j=>j.Debe===code||j.Haber===code);
   const candidate=official.has(code)?code:[...official.keys()].filter(x=>code.startsWith(x)).sort((a,b)=>b.length-a.length)[0];
   const status=!ref?"Sin referencia oficial descargada":official.has(code)?"Código coincide; revisar semántica":candidate?"Subcuenta interna o nivel distinto; revisar":"Sin coincidencia en referencia";
   rows.push([id,code,c.Nombre,posted.length,posted.filter(j=>j.Debe===code).reduce((n,j)=>n+j.Total,0),posted.filter(j=>j.Haber===code).reduce((n,j)=>n+j.Total,0),candidate||"",official.get(candidate)||"",status,ref?ref.source+" | "+ref.publication:"MEF PCGE 2019 · descarga bloqueada", "Pendiente",accounts[code]?"Cuenta heredada E03; conservar trazabilidad":"Revisar uso, naturaleza y nivel permitido"]);
  }
 }
}finally{db.close();}
writeFileSync(output,"\uFEFF"+rows.map(r=>r.map(csv).join(";")).join("\r\n")+"\r\n");
console.log(rows.length-1+" cuentas por sede inventariadas; comparación "+(ref?"con referencia proporcionada":"sin referencia oficial")+".");
