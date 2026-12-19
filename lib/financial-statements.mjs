// Pure reporting, integer PEN cents. The mapping is a configurable didactic
// subset, not certification of PCGE or NIIF presentation.
export const groups20={
 AC:'Activo corriente', ANC:'Activo no corriente', PC:'Pasivo corriente', PNC:'Pasivo no corriente', P:'Patrimonio',
 V:'Ingresos ordinarios', CV:'Costo de ventas', GO:'Gastos e ingresos operativos', GF:'Gastos e ingresos financieros', R:'Otras partidas de resultado', O:'Cuentas de orden', A:'Cuentas analíticas'
};
export function defaultGroup(code){
 if(code.startsWith('0'))return 'O';if(code.startsWith('9'))return 'A';
 if(code.startsWith('1')||code.startsWith('2'))return 'AC';if(code.startsWith('3'))return 'ANC';
 if(code.startsWith('4'))return /^45/.test(code)?'PNC':'PC';if(code.startsWith('5'))return 'P';
 if(code.startsWith('70'))return 'V';if(code.startsWith('69'))return 'CV';if(/^(67|77)/.test(code))return 'GF';
 if(code.startsWith('8'))return 'R';return 'GO';
}
export const allowedGroups=code=>({0:['O'],1:['AC','ANC'],2:['AC','ANC'],3:['AC','ANC'],4:['PC','PNC'],5:['P'],6:['CV','GO','GF','R'],7:['V','GO','GF','R'],8:['R'],9:['A']}[code[0]]||[]);
export const ledgerType=code=>code[0]==='0'?'orden':code[0]==='9'?'analítica':'financiera';
export const nominal=code=>/^[678]/.test(code);
const sum=(a,k)=>a.reduce((n,r)=>n+r[k],0);
export const cashAccount=code=>/^(101|102|103|104|105|106)/.test(code);
function balances(rows){
 const map=new Map();for(const j of rows)for(const [c,sign] of [[j.Debe,1],[j.Haber,-1]])map.set(c,(map.get(c)||0)+sign*j.Total);
 return map;
}
const breakdown=(rows)=>[...new Set(rows.map(r=>r.group))].map(group=>({group,label:groups20[group],amount:sum(rows.filter(r=>r.group===group),'amount')}));
export function statements20(journal,chart,mappings=[],closing=[],from='',to='',fxRefs=[],investmentRefs=[]){
 const closingSet=new Set(closing),present=new Map(mappings.map(r=>[r.code,r.group]));
 const byCode=new Map(chart.map(c=>[c.Código,c.Nombre]));
 const prior=journal.filter(j=>from&&j.Fecha<from),through=journal.filter(j=>!to||j.Fecha<=to),period=through.filter(j=>!from||j.Fecha>=from);
 const opening=balances(prior),end=balances(through),operatingRows=period.filter(j=>!closingSet.has(j.id)),movement=balances(operatingRows);
 const detail=(map,predicate,sign)=>[...map].filter(([code,n])=>n&&predicate(code)).map(([code,n])=>({code,name:byCode.get(code)||code,group:present.get(code)||defaultGroup(code),amount:n*sign(code)})).sort((a,b)=>a.code.localeCompare(b.code));
 const assets=detail(end,c=>/^[123]/.test(c),()=>1),liabilities=detail(end,c=>c.startsWith('4'),()=>-1),equity=detail(end,c=>c.startsWith('5'),()=>-1);
 const result=detail(movement,nominal,()=>-1),accrued=-[...end].filter(([c])=>nominal(c)).reduce((n,[,v])=>n+v,0)||0;
 const openEquity=-[...opening].filter(([c])=>/^[5678]/.test(c)).reduce((n,[,v])=>n+v,0)||0,endEquity=sum(equity,'amount')+accrued;
 const resultTotal=sum(result,'amount'),nonResultChange=endEquity-openEquity-resultTotal;
 // A closure is a transfer between nominal accounts and equity, not income.
 const capital=operatingRows.filter(j=>/^[5]/.test(j.Debe)||/^[5]/.test(j.Haber)).reduce((n,j)=>n+(j.Haber.startsWith('5')&&!j.Debe.startsWith('5')?j.Total:0)-(j.Debe.startsWith('5')&&!j.Haber.startsWith('5')?j.Total:0),0);
 const flow={Operación:0,Inversión:0,Financiación:0,'Por clasificar':0};
 const flowLines=[];let fxCash=0;const fxSet=new Set(fxRefs),investmentSet=new Set(investmentRefs);
 for(const j of period){
  const debit=cashAccount(j.Debe),credit=cashAccount(j.Haber);if(debit===credit)continue;
  const c=debit?j.Haber:j.Debe,amount=(debit?1:-1)*j.Total;
  if(fxSet.has(j.Concepto)){fxCash+=amount;continue;}
  const activity=investmentSet.has(j.Concepto)?'Inversión':/^(33|34|35|36|30|31|32)/.test(c)?'Inversión':/^(45|50|51|52|58|59)/.test(c)?'Financiación':/^(12|13|14|16|18|20|25|40|41|42|46|48|6|7)/.test(c)?'Operación':'Por clasificar';
  flow[activity]+=amount;flowLines.push({id:j.id,day:j.Fecha,account:c,activity,amount});
 }
 const openCash=[...opening].filter(([c])=>cashAccount(c)).reduce((n,[,v])=>n+v,0),endCash=[...end].filter(([c])=>cashAccount(c)).reduce((n,[,v])=>n+v,0);
 const netCash=Object.values(flow).reduce((n,v)=>n+v,0);
 const memoranda=detail(end,c=>ledgerType(c)!=='financiera',()=>1);
 const assetTotal=sum(assets,'amount'),liabilityTotal=sum(liabilities,'amount');
 return {assets,liabilities,equity,result,assetGroups:breakdown(assets),liabilityGroups:breakdown(liabilities),resultGroups:breakdown(result),assetTotal,liabilityTotal,accrued,endEquity,openEquity,resultTotal,nonResultChange,capital,equityDifference:endEquity-openEquity-resultTotal-capital,
 difference:assetTotal-liabilityTotal-endEquity,flow,flowLines,openCash,endCash,netCash,fxCash,cashDifference:endCash-openCash-netCash-fxCash,memoranda,memorandaDifference:sum(memoranda,'amount')};
}

// Budget execution from booked class-6 entries, with reversals inherited from
// the original book. Current assignments are versioned; previous versions remain.
export function budgetExecution20(journal,books,assignments,budgets,centers,closing,month,splits=[]){
 const bookIndex=new Map(books.map(b=>[b.id,b])),close=new Set(closing);
 const assigned=book=>assignments.find(a=>a.book===book)?.center||assignments.find(a=>a.book===bookIndex.get(book)?.Revierte)?.center;
 const rows=journal.filter(j=>j.Fecha.startsWith(month)&&!close.has(j.id));
 const expense=j=>(j.Debe.startsWith('6')?j.Total:0)-(j.Haber.startsWith('6')?j.Total:0);
 const distributed=j=>{const book=j.Comprobante,split=splits.find(x=>x.book===book)||splits.find(x=>x.book===bookIndex.get(book)?.Revierte);const amount=expense(j);if(!split)return [{center:assigned(book),amount}];
  let previous=0,cumulative=0;return split.allocation.map(x=>{cumulative+=x.share;const end=Math.sign(amount)*Number((BigInt(Math.abs(amount))*BigInt(cumulative)+5000n)/10000n),part=end-previous;previous=end;return {center:x.center,amount:part};});};
 const allocations=rows.flatMap(distributed);
 const actual=center=>allocations.filter(x=>x.center===center).reduce((n,x)=>n+x.amount,0);
 return {centers:centers.map(c=>{const b=budgets.find(b=>b.center===c.id&&b.period===month),used=actual(c.id);return {...c,budget:b?.amount??null,used,available:b?b.amount-used:null};}),unassigned:actual(undefined)};
}

// Management presentation of legacy customer/supplier advances without editing the ledger.
export function presentation34(report){
 const customer=report.assets.find(r=>r.code==='122'&&r.amount<0),supplier=report.liabilities.find(r=>r.code==='422'&&r.amount<0);
 const adjustments=[...(customer?[{code:'122',name:customer.name,from:'Activo',to:'Pasivo',amount:-customer.amount}]:[]),...(supplier?[{code:'422',name:supplier.name,from:'Pasivo',to:'Activo',amount:-supplier.amount}]:[])];
 const adjustment=adjustments.reduce((n,r)=>n+r.amount,0);
 return {assets:report.assetTotal+adjustment,liabilities:report.liabilityTotal+adjustment,equity:report.endEquity,difference:report.difference,adjustments,
  anomalies:[...report.assets,...report.liabilities].filter(r=>r.amount<0&&!/^(19|29|36|39|122|422)/.test(r.code))};
}
export function compare34(journal,chart,maps,closing,from,to,fxRefs=[]){
 if(!from||!to||from>to)return null;
 const shift=day=>{const [y,m,d]=day.split('-').map(Number),last=new Date(Date.UTC(y-1,m,0)).getUTCDate();return String(y-1).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(last,d)).padStart(2,'0');};
 const a=shift(from),b=shift(to),p=statements20(journal,chart,maps,closing,a,b,fxRefs);
 return {from:a,to:b,...presentation34(p),result:p.resultTotal,flow:p.netCash};
}

export function indirect35(journal,report,closing=[],from='',to=''){
 const ids=new Set(closing),labels={'1':'Activos monetarios y otros','2':'Inventarios','3':'Activos no corrientes','4':'Pasivos','5':'Patrimonio'},adjustments=Object.fromEntries(Object.values(labels).map(x=>[x,0]));
 for(const j of journal){if(ids.has(j.id)||(from&&j.Fecha<from)||(to&&j.Fecha>to))continue;
  for(const [code,sign] of [[j.Debe,-1],[j.Haber,1]])if(labels[code[0]]&&!cashAccount(code))adjustments[labels[code[0]]]+=sign*j.Total;
 }
 const rows=[['Resultado del periodo',report.resultTotal],...Object.entries(adjustments),['Excluir inversión',-report.flow.Inversión],['Excluir financiación',-report.flow.Financiación],['Excluir no clasificado',-report.flow['Por clasificar']],['Excluir efecto cambiario en efectivo',-report.fxCash]];
 const operating=rows.reduce((n,r)=>n+r[1],0);
 return {rows,operating,difference:operating-report.flow.Operación};
}
