// GPX lesen und schreiben. Namen wie „!SEE 1“, „KRATER 520m“ oder „ZELT A 175m“ werden als Gefahr bzw. Fläche mit Radius erkannt.
import { uid } from './db.js';
import { inRing, dist } from './geo.js';
import { TYPE, typeOf } from './types.js';
const RULES = [
  [/lawin|avalanch/, 'lawine'], [/wächte|wechte|cornice|krater(?!rand)|crater/, 'wechte'], [/spalte|crevasse/, 'spalte'],
  [/schl(ucht)?\b|schlucht|absturz|kante|klippe|cliff|gorge|canyon/, 'absturz'], [/rinne|gully|triebschnee|graben/, 'rinne'],
  [/steinschlag|rockfall/, 'steinschlag'], [/steil|steep/, 'steil'], [/\bsee\b|seeeis|\blake\b/, 'see'], [/\bbach\b|furt|\bford\b|fluss|\briver\b/, 'furt'],
  [/sumpf|moor|slush|swamp/, 'sumpf'], [/vereist|eisfl/, 'eis'], [/block|geröll/, 'block'], [/sperr|verbot|closed/, 'sperr'], [/gefahr|danger|hazard|warnung/, 'gefahr'],
  [/korridor|corridor/, 'korridor'], [/schneefeld|snowfield/, 'schneefeld'], [/zelt|lager|camp/, 'lager'], [/hütte|\bhut\b|refuge|rifugio/, 'huette'], [/biwak|bivouac|shelter|schutz/, 'schutz'],
  [/umkehr|turnaround/, 'umkehr'], [/^start\b|trailhead/, 'start'], [/^\W*\d*\W*ziel\b|^finish/, 'ziel'], [/tafel|denkmal|monument|memorial/, 'denkmal'], [/gipfel|summit|\bpeak\b/, 'gipfel'],
  [/\bpass\b|sattel|\bsaddle\b/, 'pass'], [/park(platz|ing)/, 'parken'], [/quelle|trinkwasser|water/, 'wasser'], [/aussicht|viewpoint/, 'aussicht'], [/brücke|bridge/, 'bruecke'], [/halte|\bbus\b/, 'halt'], [/depot|cache/, 'depot'],
];
export function guess(name, sym = '') {
  const n = `${name} ${sym}`.toLowerCase();
  const hit = RULES.find(([r]) => r.test(n))?.[1];
  if (name.startsWith('!')) return hit && TYPE[hit].hazard ? hit : 'gefahr';
  return hit || 'weg';
}
const AREA = /grenze|korridor|lagerbereich|lagerfläche|zone|fläche|sperr|gebiet|\barea\b/i;
const kids = (e, n) => [...e.getElementsByTagNameNS('*', n)], txt = (e, n) => [...e.children].find(c => c.localName === n)?.textContent?.trim() || '';
const warnOf = (e, d) => { const t = kids(e, 'warn')[0]?.textContent.trim(); return t && isFinite(+t) && +t >= 0 ? +t : d; };
const pts = l => l.map(p => { const o = [+p.getAttribute('lon'), +p.getAttribute('lat')], e = txt(p, 'ele'); if (e !== '' && isFinite(+e)) o.push(+e); return o; }).filter(p => isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[1]) <= 90 && Math.abs(p[0]) <= 180);
export function parseGpx(text) {
  const d = new DOMParser().parseFromString(text, 'application/xml');
  if (d.getElementsByTagName('parsererror').length || d.documentElement.localName !== 'gpx') throw new Error('Das ist keine gültige GPX-Datei.');
  const out = [], notes = [], edges = {};
  for (const w of kids(d, 'wpt')) {
    const c = pts([w])[0]; if (!c) continue;
    const name = txt(w, 'name') || 'Wegpunkt', ext = kids(w, 'typ')[0]?.textContent, type = TYPE[ext] ? ext : guess(name, txt(w, 'sym') + ' ' + txt(w, 'type')), note = txt(w, 'desc') || txt(w, 'cmt');
    const m = name.match(/^(.*\S)\s+(\d{2,5})\s?m$/i), rad = +(kids(w, 'radius')[0]?.textContent || 0);
    const it = { id: uid(), kind: 'point', type, name: name.replace(/^!/, ''), note, coords: [c], warn: typeOf(type).warn };
    if (rad || (m && ['wechte', 'sperr', 'gefahr', 'lager', 'absturz', 'lawine', 'spalte', 'see'].includes(type))) { it.kind = 'circle'; it.radius = rad || +m[2]; if (m) it.name = m[1].replace(/^!/, ''); if (!ext && it.warn) it.warn = 50; }
    else if (!ext && name.startsWith('!') && type === 'see') it.warn = 250;
    it.warn = typeOf(type).hazard ? warnOf(w, it.warn) : 0;
    const s = name.match(/^!(SCHL\S*)\s*(\d+)$/i);
    if (s) (edges[s[1]] ||= []).push([+s[2], it]);
    out.push({ as: 'item', item: it });
  }
  // Nummerierte Kantenpunkte zu einer Linie verbinden, damit auch zwischen ihnen gewarnt wird
  for (const [, l] of Object.entries(edges)) {
    l.sort((a, b) => a[0] - b[0]);
    if (l.length > 1 && l.every((p, i) => !i || dist(l[i - 1][1].coords[0], p[1].coords[0]) < 500)) {
      for (const [, it] of l) out.splice(out.findIndex(o => o.item === it), 1);
      out.push({ as: 'item', item: { id: uid(), kind: 'line', type: 'absturz', name: 'Schluchtkante', note: '', coords: l.map(p => p[1].coords[0]), warn: 100 } });
      notes.push(`${l.length} nummerierte Kantenpunkte zu einer Linie verbunden`);
    }
  }
  const areas = [];
  for (const t of [...kids(d, 'trk'), ...kids(d, 'rte')]) {
    const name = txt(t, 'name') || 'Route', ext = kids(t, 'typ')[0]?.textContent, form = kids(t, 'form')[0]?.textContent, note = txt(t, 'desc'), segs = t.localName === 'rte' ? [kids(t, 'rtept')] : kids(t, 'trkseg').map(s => kids(s, 'trkpt'));
    if (form === 'area' || (!form && AREA.test(name))) {
      segs.map(pts).forEach((c, i) => { if (c.length > 2) areas.push({ name: name.replace(/^GRENZE\s+/i, ''), type: TYPE[ext] ? ext : guess(name), coords: c, note, warn: warnOf(t, NaN) }); });
    } else {
      const c = segs.flatMap(pts); if (c.length < 2) continue;
      if (form === 'line' || form === 'track') out.push({ as: 'item', item: { id: uid(), kind: form, type: TYPE[ext] ? ext : 'weg', name, note, coords: c, warn: typeOf(ext).hazard ? warnOf(t, typeOf(ext).warn) : 0 } });
      else out.push({ as: 'stage', stage: { id: uid(), name, coords: c } });
    }
  }
  // Umrisse innerhalb eines gleichartigen Umrisses sind Aussparungen
  const top = []; let holes = 0;
  for (const a of areas) {
    const p = areas.find(b => b !== a && b.type === a.type && b.coords.length > 2 && a.coords.every(q => inRing(q, b.coords)));
    if (p) { (p.holes ||= []).push(a.coords); holes++; } else top.push(a);
  }
  for (const a of top) out.push({ as: 'item', item: { id: uid(), kind: 'area', type: a.type, name: a.name, note: a.note, coords: a.coords, ...(a.holes ? { holes: a.holes } : {}), warn: isFinite(a.warn) ? a.warn : typeOf(a.type).warn } });
  if (holes) notes.push(`${holes} Aussparung${holes > 1 ? 'en' : ''} übernommen`);
  const meta = kids(d, 'metadata')[0];
  return { name: meta ? txt(meta, 'name') : '', list: out, notes };
}
const X = s => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const P = (n, p) => `<${n} lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${p[2] != null ? `<ele>${Math.round(p[2] * 10) / 10}</ele>` : ''}`;
export function toGpx(name, stages, items) {
  const o = [`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Bergkarte" xmlns="http://www.topografix.com/GPX/1/1" xmlns:bk="https://github.com/n-marius/Bergkarte">\n<metadata><name>${X(name)}</name></metadata>`];
  for (const i of items.filter(i => i.kind === 'point' || i.kind === 'circle')) o.push(`${P('wpt', i.coords[0])}<name>${X(i.name)}</name>${i.note ? `<desc>${X(i.note)}</desc>` : ''}<sym>${X(typeOf(i.type).name)}</sym><extensions><bk:typ>${i.type}</bk:typ>${i.kind === 'circle' ? `<bk:radius>${i.radius}</bk:radius>` : ''}<bk:warn>${i.warn || 0}</bk:warn></extensions></wpt>`);
  const seg = c => `<trkseg>${c.map(p => P('trkpt', p) + '</trkpt>').join('')}</trkseg>`;
  for (const s of stages) o.push(`<trk><name>${X(s.name)}</name>${seg(s.coords)}</trk>`);
  for (const i of items.filter(i => ['line', 'area', 'track'].includes(i.kind))) o.push(`<trk><name>${X(i.name)}</name>${i.note ? `<desc>${X(i.note)}</desc>` : ''}<extensions><bk:typ>${i.type}</bk:typ><bk:form>${i.kind}</bk:form><bk:warn>${i.warn || 0}</bk:warn></extensions>${[i.coords, ...(i.holes || [])].map(seg).join('')}</trk>`);
  return o.join('\n') + '\n</gpx>\n';
}
