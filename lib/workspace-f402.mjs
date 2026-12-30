export const normalizeTerm = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function findWorkspaceResults(query, allowed, modules, database, matches, label, limit=18) {
  const term=normalizeTerm(query);
  if(term.length<2)return {modules:[],records:[],more:false};
  const rank=value=>{const name=normalizeTerm(value);return name===term?0:name.startsWith(term)?1:name.includes(term)?2:3;};
  const modulesFound=allowed.filter(k=>rank(modules[k].t)<3).sort((a,b)=>rank(modules[a].t)-rank(modules[b].t)||modules[a].t.localeCompare(modules[b].t,"es"));
  const records=[];
  for(const k of allowed){
    const candidates=[];
    for(const row of database[k]||[]){
      if(!matches(row,term,k))continue;
      const name=String(label(row.id)??row.id??"");
      candidates.push({k,row,name,score:Math.min(rank(row.id),rank(name))});
    }
    candidates.sort((a,b)=>a.score-b.score);
    records.push(...candidates.slice(0,3));
  }
  records.sort((a,b)=>a.score-b.score);
  return {modules:modulesFound,records:records.slice(0,limit),more:records.length>limit};
}
export function periodRange(kind, today){
  if(kind==="all")return ["",""];
  if(kind==="month")return [today.slice(0,7)+"-01",today];
  if(kind==="year")return [today.slice(0,4)+"-01-01",today];
  if(kind==="last30")return [new Date(Date.parse(today+"T12:00:00Z")-29*86400000).toISOString().slice(0,10),today];
  throw Error("Periodo no reconocido");
}

// Costs are restricted by journal access, including table, detail and CSV presentation.
const costFields=new Set(["Costo","CostoDevuelto","Valor","ValorActual","ValorLocal","CostoLocal"]);
const costModules=new Set(["prod","stock","move","warehouse","lab","warranty","sale","quote"]);
export function visibleWorkspaceFields(module,fields,canReadJournal){
 return canReadJournal||!costModules.has(module)?fields:fields.filter(f=>!costFields.has(f));
}
