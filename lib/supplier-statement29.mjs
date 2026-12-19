export function statement29(purchases,movements,cutoff){
 const by=new Map();for(const x of movements){if(!by.has(x.purchase))by.set(x.purchase,[]);by.get(x.purchase).push(x);}
 return purchases.filter(p=>p.Fecha<=cutoff).map(p=>{
  const allMoves=(by.get(p.id)||[]),current=allMoves.reduce((n,x)=>n+x.amount,0);
  const reconciled=current===p.Total-p.Saldo;
  const dated=allMoves.filter(x=>x.day<=cutoff),settled=dated.reduce((n,x)=>n+x.amount,0);
  return {id:p.id,original:p.Total,settled,balance:reconciled?p.Total-settled:null,reconciled,movements:dated};
 });
}
