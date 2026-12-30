// Rechnet die erste Mengenangabe einer Zutatenzeile auf andere Portionen um.
const B = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
export const Z = String.raw`(?:\d+\s+\d\s*\/\s*\d+|\d+\s*\/\s*\d+|\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])`;
const R = new RegExp(`^(\\s*(?:ca\\.?|etwa|circa|je)?\\s*)(${Z})(?:(\\s*(?:-|–|bis)\\s*)(${Z}))?(?![\\d%])`, 'i');
export function zahl(s) {
  s = s.trim();
  let m;
  if (m = /^(\d+)\s+(\d)\s*\/\s*(\d+)$/.exec(s)) return +m[1] + m[2] / m[3];
  if (m = /^(\d+)\s*\/\s*(\d+)$/.exec(s)) return m[1] / m[2];
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return +s.replace(/\./g, '');
  if (m = /^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])$/.exec(s)) return (m[1] ? +m[1].replace(',', '.') : 0) + B[m[2]];
  return +s.replace(',', '.');
}
export function schreib(n) {
  if (n >= 20) return String(Math.round(n));
  const g = Math.floor(n + .02), r = n - g;
  if (Math.abs(r) <= .02) return String(g);
  const z = Object.entries(B).find(([, v]) => Math.abs(v - r) < .02);
  if (z) return (g || '') + z[0];
  return String(+n.toFixed(n < 1 ? 2 : 1)).replace('.', ',');
}
export const rechne = (zeile, f) => f === 1 ? zeile : zeile.replace(R, (_, v, a, d, b) => v + schreib(zahl(a) * f) + (b ? d + schreib(zahl(b) * f) : '') + (/\s$/.test(b || a) ? ' ' : ''));
