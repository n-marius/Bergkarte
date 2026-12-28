// Geometrie. Koordinaten immer [Länge, Breite, Höhe?]. Entfernungen in Metern.
const R = 6371008.8, D = Math.PI / 180;
export function dist(a, b) {
  const p = Math.sin((b[1] - a[1]) * D / 2), q = Math.sin((b[0] - a[0]) * D / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(p * p + Math.cos(a[1] * D) * Math.cos(b[1] * D) * q * q)));
}
export function bearing(a, b) {
  const l = (b[0] - a[0]) * D, y = Math.sin(l) * Math.cos(b[1] * D), x = Math.cos(a[1] * D) * Math.sin(b[1] * D) - Math.sin(a[1] * D) * Math.cos(b[1] * D) * Math.cos(l);
  return (Math.atan2(y, x) / D + 360) % 360;
}
const wrap = d => d > 180 ? d - 360 : d < -180 ? d + 360 : d;
const local = (o, p) => [wrap(p[0] - o[0]) * D * R * Math.cos(o[1] * D), (p[1] - o[1]) * D * R];
// Nächster Punkt auf einer Linie: {d, i, t, along, pt}
export function nearestOnLine(p, line, from = 0, to = line.length - 1) {
  let best = { d: Infinity, i: from, t: 0 };
  if (line.length === 1) return { d: dist(p, line[0]), i: 0, t: 0, pt: line[0] };
  let a = local(p, line[from]);
  for (let i = from; i < to; i++) {
    const b = local(p, line[i + 1]), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / l)) : 0, d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    if (d < best.d) best = { d, i, t };
    a = b;
  }
  const u = line[best.i], v = line[Math.min(best.i + 1, line.length - 1)];
  best.pt = [u[0] + (v[0] - u[0]) * best.t, u[1] + (v[1] - u[1]) * best.t];
  if (u[2] != null && v[2] != null) best.pt.push(u[2] + (v[2] - u[2]) * best.t);
  return best;
}
export function inRing(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export const closed = r => r.length && (r[0][0] !== r.at(-1)[0] || r[0][1] !== r.at(-1)[1]) ? [...r, r[0]] : r;
export function circle(c, r, n = 64) {
  const o = [];
  for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; o.push([c[0] + r * Math.sin(a) / (R * D * Math.cos(c[1] * D)), c[1] + r * Math.cos(a) / (R * D)]); }
  return o;
}
// Abstand zu einem Eintrag. Negativ = innerhalb der Fläche.
export function distTo(p, it) {
  if (it.kind === 'circle') return dist(p, it.coords[0]) - it.radius;
  if (it.kind === 'area') {
    const holes = it.holes || [], edge = Math.min(...[it.coords, ...holes].map(r => nearestOnLine(p, closed(r)).d));
    return inRing(p, it.coords) && !holes.some(h => inRing(p, h)) ? -edge : edge;
  }
  return nearestOnLine(p, it.coords).d;
}
export const length = l => { let s = 0; for (let i = 1; i < l.length; i++) s += dist(l[i - 1], l[i]); return s; };
export function cumulative(l) { const o = [0]; for (let i = 1; i < l.length; i++) o.push(o[i - 1] + dist(l[i - 1], l[i])); return o; }
// Auf- und Abstieg mit 5 m Schwelle gegen Höhenrauschen
export function climb(l) {
  let up = 0, down = 0, ref = null, any = false;
  for (const p of l) { if (p[2] == null) continue; if (ref === null) { ref = p[2]; continue; } any = true; const d = p[2] - ref; if (Math.abs(d) >= 5) { d > 0 ? up += d : down -= d; ref = p[2]; } }
  return any ? { up, down } : null;
}
// Gehzeit: 4 km/h, 300 Hm/h auf, 500 Hm/h ab; größerer Wert plus halber kleinerer (DIN 33466). Ergebnis in Minuten.
export function hikeTime(m, c, factor = 1) { const h = m / 4000, v = c ? c.up / 300 + c.down / 500 : 0; return (Math.max(h, v) + Math.min(h, v) / 2) * 60 * factor; }
export function bounds(pts) { let a = 180, b = 90, c = -180, d = -90; for (const p of pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [[a, b], [c, d]]; }
export const fmtM = m => m < 995 ? `${Math.round(m / (m < 100 ? 1 : 5)) * (m < 100 ? 1 : 5)} m` : `${(m / 1000).toFixed(m < 99500 ? 1 : 0).replace('.', ',')} km`;
export const fmtMin = t => { t = Math.round(t / 5) * 5; return t < 60 ? `${t} min` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} h`; };
// 64° 41' 25.8" N 20° 52' 29.3" W. Punkt und E, damit andere Karten-Apps die Kopie verstehen
export function dmsParts(p) {
  const f = (v, a, b) => { const t = Math.round(Math.abs(v) * 36000), d = Math.floor(t / 36000), m = Math.floor(t % 36000 / 600); return `${d}° ${String(m).padStart(2, '0')}' ${(t % 600 / 10).toFixed(1).padStart(4, '0')}" ${v < 0 ? b : a}`; };
  return [f(p[1], 'N', 'S'), f(p[0], 'E', 'W')];
}
export const fmtDMS = p => dmsParts(p).join(' ');
// Eingabe „64.70, -20.87“, „64,70 -20,87“ oder „64° 41.7' N 20° 52' W“
export function parseCoord(s) {
  s = s.trim(); let m = s.match(/^([+-]?\d{1,2}(?:[.,]\d+)?)\s*°?\s*([NS]?)\s*[,;\s]\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([EOW]?)$/i);
  const n = v => parseFloat(v.replace(',', '.')); let la, lo;
  if (m) { la = n(m[1]) * (/s/i.test(m[2]) ? -1 : 1); lo = n(m[3]) * (/w/i.test(m[4]) ? -1 : 1); }
  else {
    m = s.match(/^(\d{1,2})\s*°\s*(\d{1,2}(?:[.,]\d+)?)\s*['′’]?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*["″”]\s*)?([NS])[,;\s]*(\d{1,3})\s*°\s*(\d{1,2}(?:[.,]\d+)?)\s*['′’]?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*["″”]\s*)?([EOW])$/i);
    if (!m) return null;
    la = (+m[1] + n(m[2]) / 60 + (m[3] ? n(m[3]) / 3600 : 0)) * (/s/i.test(m[4]) ? -1 : 1); lo = (+m[5] + n(m[6]) / 60 + (m[7] ? n(m[7]) / 3600 : 0)) * (/w/i.test(m[8]) ? -1 : 1);
  }
  return Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [lo, la] : null;
}
// Sonnenauf- und -untergang sowie bürgerliche Dämmerung (NOAA-Näherung)
export function sun(p, date = new Date()) {
  const noon = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12) - p[0] * 240000, n = noon / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + .98560028 * n) * D, q = 280.459 + .98564736 * n, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, e = 23.439 * D;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)); let ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / D, eq = ((q - ra) % 360 + 540) % 360 - 180;
  const tr = noon - eq * 240000, at = h => { const c = (Math.sin(h * D) - Math.sin(p[1] * D) * Math.sin(dec)) / (Math.cos(p[1] * D) * Math.cos(dec)); return c > 1 ? 'nie' : c < -1 ? 'immer' : Math.acos(c) / D * 240000; };
  const s = at(-.833), t = at(-6), mk = v => typeof v === 'string' ? { always: v } : { a: new Date(tr - v), b: new Date(tr + v) };
  return { sun: mk(s), twi: mk(t) };
}
