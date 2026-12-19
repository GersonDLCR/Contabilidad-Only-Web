// Enteros: céntimos de moneda y diezmilésimos de PEN por dólar.
export function decimal(input, scale = 2) {
  const raw = String(input ?? "")
    .trim()
    .replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(raw)) throw Error("Ingresa un número positivo");
  const [whole, part = ""] = raw.split(".");
  if (part.length > scale) throw Error("Máximo " + scale + " decimales");
  const n = Number(whole + part.padEnd(scale, "0"));
  if (!Number.isSafeInteger(n)) throw Error("Importe fuera de rango");
  return n;
}
export function proportion(n, m, d) {
  if (![n, m, d].every(Number.isSafeInteger) || n < 0 || m < 0 || d <= 0)
    throw Error("Proporción inválida");
  const result = Number(
    (2n * BigInt(n) * BigInt(m) + BigInt(d)) / (2n * BigInt(d)),
  );
  if (!Number.isSafeInteger(result)) throw Error("Importe fuera de rango");
  return result;
}
export const soles = (usd, rate) => proportion(usd, rate, 10000);
export const dollars = (pen, rate) => proportion(pen, 10000, rate);
export const usd = (n) =>
  "US$ " +
  (n / 100).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function splitLines(lines, rate) {
  if (!Array.isArray(lines) || lines.length < 2 || lines.length > 80)
    throw Error("Agrega de 2 a 80 líneas");
  const sides = [[], []],
    totals = [0, 0],
    used = new Set();
  for (const row of lines) {
    const side = row.side === "Debe" ? 0 : row.side === "Haber" ? 1 : -1,
      n = decimal(row.amount);
    if (!n || side < 0 || !row.account || used.has(row.account))
      throw Error("Revisa cuentas repetidas o importes en cero");
    used.add(row.account);
    totals[side] += n;
    if (totals[side] > 100000000) throw Error("Asiento fuera del límite local");
    sides[side].push({ code: row.account, n });
  }
  if (totals[0] !== totals[1]) throw Error("Debe y haber no coinciden");
  const pairs = [];
  let pending = 0;
  while (sides[0].length) {
    const [a, b] = sides.map((side) => side[0]),
      amount = Math.min(a.n, b.n);
    const pen = soles(pending + amount, rate) - soles(pending, rate);
    if (!pen) throw Error("Ajusta importes demasiado pequeños");
    pairs.push({ Debe: a.code, Haber: b.code, pen, amount });
    pending += amount;
    for (const side of sides) if (!(side[0].n -= amount)) side.shift();
  }
  return pairs;
}
