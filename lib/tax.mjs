// Local simulation only. No SUNAT transmission or official validation.
export function taxBreakdown(total) {
  if (!Number.isSafeInteger(total)) throw Error('Importe tributario inválido');
  const Base = Math.sign(total) * Math.round(Math.abs(total) * 100 / 118);
  return {Base, IGV: total - Base};
}
export function nextLocalSeries(docs, prefix) {
  const max = docs.reduce((n,d) => {
    const [series, number, ...rest] = String(d.Serie).split('-');
    return series === prefix && !rest.length && /^\d+$/.test(number) ? Math.max(n, Number(number)) : n;
  }, 0);
  if (!Number.isSafeInteger(max) || max >= 999999) throw Error('Correlativo local agotado');
  return `${prefix}-${String(max+1).padStart(6,'0')}`;
}
export function localDocument(doc, docs) {
  const original = doc.Documento === 'Nota de crédito' ? docs.find(d => d.Venta === doc.Venta && d.Documento !== 'Nota de crédito') : null;
  return {...doc, ...taxBreakdown(doc.Total), Referencia: original?.Serie || '', Validez: 'Sin valor tributario'};
}
