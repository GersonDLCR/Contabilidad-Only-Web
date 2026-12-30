import {check} from './core.mjs';
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const next=x=>new Date(Date.parse(x)+86400000).toISOString().slice(0,10);
// Events use UTC timestamps; date filters use Peru's UTC-05 calendar.
export function audit54(sql,site,user,rights,data){
 check(rights.audit?.includes('read'),'Sin permiso para consultar auditoría');
 const scope=data.scope??'site';
 check(scope==='site'||scope==='all'&&user.Rol==='Administrador','Alcance de auditoría no autorizado');
 check(date(data.from)&&date(data.to)&&data.from<=data.to&&(Date.parse(data.to)-Date.parse(data.from))/86400000<=365,'Selecciona un intervalo de hasta 366 días');
 const query=data.query??'',cursor=data.before??null;
 check(typeof query==='string'&&query.length<=100,'Búsqueda demasiado extensa');
 check(cursor===null||Number.isSafeInteger(cursor)&&cursor>0,'Cursor inválido');
 const where=['at>=?','at<?'],args=[data.from+' 05:00:00',next(data.to)+' 05:00:00'];
 if(scope==='site'){where.push('site=?');args.push(site);}
 if(cursor!==null){where.push('id<?');args.push(cursor);}
 if(query.trim()){where.push("(instr(lower(actor),lower(?))>0 OR instr(lower(action),lower(?))>0 OR instr(lower(ref),lower(?))>0)");args.push(...Array(3).fill(query.trim()));}
 const rows=sql.prepare('SELECT id,at,actor,action,site,ref FROM events WHERE '+where.join(' AND ')+' ORDER BY id DESC LIMIT 51').all(...args);
 const page=rows.slice(0,50);
 return {rows:page,next:rows.length>50?page.at(-1).id:null,scope,from:data.from,to:data.to};
}
