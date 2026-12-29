import test from "node:test";
import assert from "node:assert/strict";
import {findWorkspaceResults,normalizeTerm,periodRange} from "../lib/workspace-f402.mjs";

const modules={home:{t:"Inicio"},sale:{t:"Ventas"},quote:{t:"Cotizaciones de ventas"},payroll:{t:"Planilla confidencial"},pac:{t:"Pacientes"}};
const db={home:[],sale:[{id:"V-01",name:"Ana"},{id:"V-02",name:"Venta"},{id:"V-03",name:"Venta adicional"},{id:"V-04",name:"Otra venta"}],quote:[{id:"C-01",name:"Venta"}],payroll:[{id:"P-01",name:"Venta privada"}],pac:[{id:"A-01",name:"María"}]};
const matches=(r,q)=>normalizeTerm(r.id+" "+r.name).includes(q);
const label=id=>Object.values(db).flat().find(r=>r.id===id)?.name;
test("F4-02: búsqueda prioriza coincidencia exacta, normaliza acentos, limita registros y respeta módulos autorizados",()=>{
 const result=findWorkspaceResults("  VENTAS ",["quote","sale"],modules,db,matches,label);
 assert.deepEqual(result.modules,["sale","quote"]);
 const records=findWorkspaceResults("venta",["quote","sale"],modules,db,matches,label,2);
 assert.equal(records.records.length,2);
 assert.equal(records.more,true);
 assert(records.records.every(r=>r.k!=="payroll"));
 const privateSearch=findWorkspaceResults("planilla",["sale","pac"],modules,db,matches,label);
 assert.deepEqual(privateSearch.modules,[]);
 assert.deepEqual(privateSearch.records,[]);
 assert.equal(findWorkspaceResults("maria",["pac"],modules,db,matches,label).records[0].name,"María");
 assert.equal(findWorkspaceResults("a",["pac"],modules,db,matches,label).records.length,0);
 assert.equal(findWorkspaceResults("venta",["sale"],modules,db,matches,label).records.length,3);
});
test("F4-02: rangos inclusivos con cambio de año y febrero bisiesto",()=>{
 assert.deepEqual(periodRange("all","2026-12-29"),["",""]);
 assert.deepEqual(periodRange("month","2026-12-29"),["2026-12-01","2026-12-29"]);
 assert.deepEqual(periodRange("year","2026-12-29"),["2026-01-01","2026-12-29"]);
 assert.deepEqual(periodRange("last30","2027-01-02"),["2026-12-04","2027-01-02"]);
 assert.deepEqual(periodRange("last30","2028-03-01"),["2028-02-01","2028-03-01"]);
 assert.throws(()=>periodRange("invalid","2026-12-29"),/Periodo/);
});
