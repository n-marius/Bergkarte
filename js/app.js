import * as db from './db.js';
import * as G from './geo.js';
import { TYPES, typeOf, typeSvg, uiIcon, addTypeImages } from './types.js';
import { net, online, setupProtocols, addHeights, elevation, plan, download, areaState, removeArea, flushSeen } from './tiles.js';
import { buildStyle, showBase, paintMap } from './style.js';
import { gps, start as gpsStart, stop as gpsStop, once as gpsOnce, reschedule } from './gps.js';
import { parseGpx, toGpx } from './gpx.js';
import { loadIndex, loadTour, merge } from './repo.js';
const VERSION = '1.4.0';
const $ = s => document.querySelector(s);
const COLORS = ['#A3007D', '#0A5FD0', '#1D7A3E', '#C65102', '#5B3FA6', '#14212B'], COLORS_D = ['#FF6BDD', '#6BA8FF', '#5FD08A', '#FF9A4D', '#B79CFF', '#E3E9ED'];

// ---------- Zustand ----------
const S = {
  set: { offline: false, base: 'karte', slope: false, gps: 'spar', every: 30, theme: 'auto', pace: 1, sharp: false, dist: true, netz: false, drohnen: false },
  items: [], tours: [], areas: [], nav: null, follow: true, compass: false, heading: null, rec: null, draft: null, wake: null, near: null,
};
const saveSet = () => db.put('kv', S.set, 'set');
const item = id => S.items.find(i => i.id === id), tour = id => S.tours.find(t => t.id === id);
const darkQ = matchMedia('(prefers-color-scheme: dark)'), isDark = () => S.set.theme === 'dunkel' || (S.set.theme === 'auto' && darkQ.matches);
// Auf schwarzem Grund kräftigere Töne, sonst verschwinden dunkle Linien
const glow = c => { if (!isDark()) return c; const v = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); return '#' + v.map(x => Math.round(x + (255 - x) * .4).toString(16).padStart(2, '0')).join(''); };
const visible = i => i.visible !== false && (!i.tour || tour(i.tour)?.visible !== false);
const stageOf = () => { if (!S.nav) return null; const t = tour(S.nav.tour), s = t?.stages.find(x => x.id === S.nav.stage); return s ? { t, s, i: t.stages.indexOf(s) } : null; };

// ---------- Kleine Helfer für die Oberfläche ----------
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k === 'html') e.innerHTML = v; else if (k === 'cls') e.className = v; else if (k === 'value' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button') e.type = 'button';
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const svg = html => { const s = h('span', { html }); return s.firstElementChild; };
const ic = (n, z) => svg(uiIcon(n, z)), ty = (id, z) => svg(typeSvg(id, z));
const btn = (label, fn, cls = '', icon) => h('button', { cls: 'btn ' + cls, on: { click: fn } }, icon && ic(icon, 22), label);
const field = (label, el) => h('label', { cls: 'f' }, label, el);
const row = (label, sub, ctl) => h('div', { cls: 'row' }, h('div', { cls: 'grow' }, label, sub && h('small', {}, sub)), ctl);
const sw = (v, fn, label) => h('input', { type: 'checkbox', role: 'switch', cls: 'sw', checked: !!v, 'aria-label': label, on: { change: e => fn(e.target.checked, e.target) } });
const seg = (opts, val, fn) => { const d = h('div', { cls: 'seg', role: 'group' }); for (const [v, l] of opts) d.append(h('button', { cls: v === val ? 'on' : '', 'aria-pressed': v === val, on: { click: () => { for (const b of d.children) { b.className = ''; b.setAttribute('aria-pressed', 'false'); } const b = d.children[opts.findIndex(o => o[0] === v)]; b.className = 'on'; b.setAttribute('aria-pressed', 'true'); fn(v); } } }, l)); return d; };
let toastT;
function toast(t, ms = 3500) { const e = $('#toast'); e.textContent = t; e.style.top = $('#top').offsetHeight + 10 + 'px'; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, ms); }
let stack = [];
function sheet(title, build, { root = false } = {}) { if (root) stack = []; stack.push({ title, build }); paintSheet(); }
function paintSheet(keep) {
  const e = $('#sheet'), cur = stack.at(-1); if (!cur) { e.hidden = true; return; }
  const y = keep ? e.querySelector('.body')?.scrollTop : 0, b = h('div', { cls: 'body' }), add = b.append.bind(b);
  b.append = (...k) => add(...k.filter(x => x != null && x !== false && x !== ''));
  cur.build(b);
  e.replaceChildren(h('header', {}, stack.length > 1 ? h('button', { cls: 'ib', 'aria-label': 'Zurück', on: { click: back } }, ic('back')) : h('span', { cls: 'ib' }), h('h2', {}, cur.title), h('button', { cls: 'ib', 'aria-label': 'Schließen', on: { click: close } }, ic('close'))), b);
  e.setAttribute('aria-label', cur.title); e.hidden = false; if (y) b.scrollTop = y;
}
const refresh = () => stack.length && paintSheet(true);
function back() { stack.pop(); paintSheet(); }
function close() { stack = []; $('#sheet').hidden = true; setBox(null); }
// Löschen braucht zwei Berührungen auf dieselbe Taste
function delBtn(label, fn) { let arm = 0; const b = btn(label, () => { if (Date.now() - arm < 4000) return fn(); arm = Date.now(); b.textContent = 'Zum Löschen erneut tippen'; setTimeout(() => { b.textContent = label; }, 4000); }, 'red'); return b; }

// ---------- Karte ----------
setupProtocols();
let map;
try { map = new maplibregl.Map({ container: 'map', canvasContextAttributes: { powerPreference: 'low-power' }, style: buildStyle(), center: [10.4, 51.2], zoom: 5, maxZoom: 19, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 0, pixelRatio: Math.min(devicePixelRatio || 1, 2), renderWorldCopies: false, localIdeographFontFamily: 'sans-serif', maxTileCacheZoomLevels: 3, clickTolerance: 6 }); }
catch (e) { document.body.replaceChildren(h('p', { style: 'padding:80px 24px' }, 'Dieser Browser kann die Karte nicht zeichnen, weil WebGL fehlt. Öffne die Seite in Safari.')); throw e; }
map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
map.on('error', () => {}); // fehlende Kacheln sind offline normal
const ready = new Promise(ok => map.once('style.load', ok));
const posEl = h('div', { cls: 'pos', 'aria-label': 'Eigene Position' }, h('i')), posM = new maplibregl.Marker({ element: posEl });
const fc = f => ({ type: 'FeatureCollection', features: f }), ft = (geometry, properties = {}) => ({ type: 'Feature', geometry, properties });
const setSrc = (n, f) => map.getSource(n)?.setData(fc(f));
const FRAMELESS = ['korridor', 'rahmen'];
const ringOf = i => i.kind === 'circle' ? [G.circle(i.coords[0], i.radius)] : [G.closed(i.coords), ...(i.holes || []).map(G.closed)];
const xy = c => c.map(p => [p[0], p[1]]);
function drawItems() {
  const a = [], l = [], p = []; S.icon = {}; edges = null;
  const mark = (i, c, pr) => { S.icon[i.id] = xy([c])[0]; p.push(ft({ type: 'Point', coordinates: S.icon[i.id] }, pr)); };
  for (const i of S.items) {
    if (!visible(i) || i.id === S.draft?.edit) continue;
    const t = typeOf(i.type), pr = { id: i.id, name: i.name, type: t.id, color: glow(t.color), hz: t.hazard ? 1 : 0 };
    if (i.kind === 'area' || i.kind === 'circle') { a.push(ft({ type: 'Polygon', coordinates: ringOf(i).map(xy) }, pr)); if (!FRAMELESS.includes(t.id)) mark(i, i.kind === 'circle' ? i.coords[0] : center(i.coords), pr); }
    else if (i.kind === 'line' || i.kind === 'track') { l.push(ft({ type: 'LineString', coordinates: xy(i.coords) }, i.kind === 'track' ? { ...pr, color: glow('#0A5FD0') } : { ...pr, solid: t.hazard ? 1 : 0 })); if (i.kind === 'line' && t.id !== 'alternative') mark(i, i.coords[i.coords.length >> 1], pr); }
    else mark(i, i.coords[0], pr);
  }
  setSrc('areas', a); setSrc('lines', l); setSrc('points', p); distKey = null; drawDist();
}
// Abstand der letzten Messung, klein am Symbol jeder Gefahr. Veraltete Messung: keine Zahl.
let distKey = null;
function drawDist() {
  const f = gps.fix, on = S.set.dist && f && !stale() && S.icon, l = [];
  if (on) for (const it of S.items) if (visible(it) && S.icon[it.id] && typeOf(it.type).hazard) { const d = G.distTo(f.p, it); if (d < 50000) l.push([it.id, d <= 0 ? 'darin' : G.fmtM(d), Math.max(0, d)]); }
  const k = l.map(x => x[0] + x[1]).join(); if (k === distKey) return; distKey = k;
  setSrc('dist', l.map(([id, t, d]) => ft({ type: 'Point', coordinates: S.icon[id] }, { t, d })));
}
function center(c) { const [[a, b], [d, e]] = G.bounds(c), m = [(a + d) / 2, (b + e) / 2]; return G.inRing(m, c) ? m : G.nearestOnLine(m, c).pt.slice(0, 2); }
function drawTours() {
  const f = [];
  for (const t of S.tours) if (t.visible !== false) t.stages.forEach((s, i) => { const c = stageColor(t, i), on = S.nav?.stage === s.id; if (s.coords.length > 1 && s.id !== S.draft?.edit) f.push(ft({ type: 'LineString', coordinates: xy(s.coords) }, { tour: t.id, id: s.id, color: c, active: on ? 1 : 0, label: t.stages.length > 1 ? `Tag ${i + 1}` : '' })); });
  f.sort((a, b) => a.properties.active - b.properties.active); setSrc('stages', f);
}
const stageColor = (t, i) => (isDark() ? COLORS_D : COLORS)[(Math.max(0, COLORS.indexOf(t.color)) + i) % COLORS.length];
const redraw = () => { drawItems(); drawTours(); };
function setBox(b) { setSrc('box', b ? [ft({ type: 'Polygon', coordinates: [[b[0], [b[1][0], b[0][1]], b[1], [b[0][0], b[1][1]], b[0]]] })] : []); }
function fit(c) { if (!c.length) return; setFollow(false); map.fitBounds(G.bounds(c), { padding: { top: 90, bottom: ($('#sheet').hidden ? $('#dock').offsetHeight : Math.min(innerHeight * .45, $('#sheet').offsetHeight)) + 40, left: 40, right: 70 }, maxZoom: 16, animate: false }); }
function applyBase() {
  const dark = isDark(), vec = !online() || dark;
  paintMap(map, dark); showBase(map, S.set.base, S.set.slope && S.set.base !== 'ohne', vec, dark, S.set); loadExtra();
  const osm = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  $('#attr').innerHTML = S.set.base === 'ohne' ? '' : S.set.base === 'karte' && !vec && !S.set.slope ? osm : `${osm}${S.set.base === 'karte' && !vec ? '' : ' © OpenMapTiles OpenFreeMap'}${S.set.base === 'topo' || S.set.slope ? ' · Höhen: Terrain Tiles' : ''}`;
  for (const [k, t] of [['netz', 'Fjarskiptastofa'], ['drohnen', 'Samgöngustofa, Náttúruverndarstofnun']]) if (S.set[k]) $('#attr').innerHTML += ($('#attr').innerHTML ? ' · ' : '') + t;
  $('#scale').style.marginBottom = Math.max(0, $('#attr').offsetHeight - 18) + 'px';
}
// Zusatzebenen liegen als Dateien in der App, geladen wird erst beim Einschalten
const extra = {};
async function loadExtra() {
  for (const k of ['netz', 'drohnen']) {
    if (S.set[k] && !extra[k]) { extra[k] = true; try { const r = await fetch(`layers/${k}.json`); if (!r.ok) throw 0; map.getSource(k).setData(await r.json()); } catch { extra[k] = false; toast('Die Ebene konnte nicht geladen werden.'); } }
    else if (!S.set[k] && extra[k]) { extra[k] = false; setSrc(k, []); }
  }
}
let scaleT;
function drawScale() { const c = map.getCenter(), m = 40075016.7 * Math.cos(c.lat * Math.PI / 180) / 512 / 2 ** map.getZoom(), max = m * 90, p = 10 ** Math.floor(Math.log10(max)), v = [5, 2, 1].map(k => k * p).find(k => k <= max); const e = $('#scale'); e.style.width = v / m + 'px'; e.textContent = v >= 1000 ? `${v / 1000} km` : `${v} m`; }
map.on('move', () => { if (!scaleT) scaleT = setTimeout(() => { scaleT = 0; drawScale(); if (S.draft) draftInfo(); }, 120); });
map.on('dragstart', () => { if (S.follow) setFollow(false); });
map.on('moveend', () => { const c = map.getCenter(); clearTimeout(map._sv); map._sv = setTimeout(() => db.put('kv', { c: [c.lng, c.lat], z: map.getZoom() }, 'view'), 1500); });
function setFollow(v) { S.follow = v; paintTools(); if (v && gps.fix) follow(); }
function follow() {
  const dock = $('#dock').offsetHeight, z = map.getZoom();
  // Nur nachführen, wenn sich die Position sichtbar verschoben hat: jedes Neuzeichnen kostet Strom
  const q = map.project(gps.fix.p), cx = innerWidth / 2, cy = (innerHeight - dock + 60) / 2;
  if (z >= 10 && Math.hypot(q.x - cx, q.y - cy) < 24) return;
  map.jumpTo({ center: gps.fix.p, zoom: z < 10 ? 14 : z, padding: { top: 60, bottom: dock, left: 0, right: 0 } });
}
map.on('click', e => {
  if (Date.now() - (S.lp || 0) < 1500) return;
  if (S.draft) return draftTap(e);
  const ids = ['u-point', 'u-stage', 'u-line', 'u-line-d', 'u-alt', 'u-frame', 'u-area', 'u-area-h'], q = [[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]];
  const pt = map.queryRenderedFeatures(q, { layers: ids.slice(0, 6) })[0] || map.queryRenderedFeatures(e.point, { layers: ids.slice(6) })[0];
  if (!pt && S.set.drohnen) { const z = map.queryRenderedFeatures(e.point, { layers: ['x-drohnen'] }); if (z.length) return zoneSheet(z.map(f => f.properties)); }
  if (!pt) { if (stack.length) close(); return; }
  if (pt.layer.id === 'u-stage') stageSheet(pt.properties.tour, pt.properties.id, true); else itemSheet(pt.properties.id, true);
});
// Langes Drücken legt einen Punkt an
{ let t, o; const off = () => clearTimeout(t); map.on('touchstart', e => { off(); if (e.points.length > 1 || S.draft) return; o = e.point; t = setTimeout(() => { S.lp = Date.now(); newItem('point', [[e.lngLat.lng, e.lngLat.lat]]); }, 650); }); map.on('touchmove', e => { if (o && Math.hypot(e.point.x - o.x, e.point.y - o.y) > 8) off(); }); for (const n of ['touchend', 'touchcancel', 'movestart']) map.on(n, off); map.on('contextmenu', e => { if (!S.draft && matchMedia('(pointer:fine)').matches) newItem('point', [[e.lngLat.lng, e.lngLat.lat]]); }); }

// ---------- Kopfzeile, Werkzeuge, Instrumente ----------
const clock = t => t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const coord = G.fmtDMS;
const age = () => gps.fix ? (Date.now() - gps.fix.t) / 1000 : Infinity;
const stale = () => age() > Math.max(90, 3 * S.set.every);
function paintTop() {
  const f = gps.fix, off = !online(), old = stale();
  const g = gps.state === 'verboten' ? ['bad', gps.error] : gps.mode === 'aus' ? ['', 'GPS aus'] : !f ? ['mid', gps.error || 'Sucht GPS'] : old ? ['bad', `GPS alt, ${age() < 5400 ? Math.round(age() / 60) + ' min' : clock(new Date(f.t))}`] : [f.acc <= 15 ? 'ok' : f.acc <= 50 ? 'mid' : 'bad', `GPS ±${Math.round(f.acc)} m`];
  const bar = h('div', { cls: 'status' },
    h('button', { on: { click: () => gpsSheet() }, 'aria-label': 'GPS-Einstellungen, ' + g[1] }, h('i', { cls: 'dot ' + g[0] }), g[1]),
    h('button', { cls: S.set.offline ? 'act' : '', on: { click: toggleOffline }, 'aria-pressed': S.set.offline }, off && ic('offline', 20), S.set.offline ? 'Offline-Modus' : off ? 'Kein Netz' : 'Online'));
  $('#top').replaceChildren(bar);
}
function paintTools() {
  const b = (n, l, f, on) => h('button', { 'aria-label': l, cls: on ? 'on' : '', on: { click: f } }, ic(n, 26));
  $('#tools').replaceChildren(b('layers', 'Kartenansicht', layerSheet), b('locate', S.follow ? 'Karte folgt der Position' : 'Zur eigenen Position', locate, S.follow));
}
function locate() {
  if (gps.mode === 'aus' || gps.state === 'verboten') { gpsStart(S.set.gps === 'aus' ? 'spar' : S.set.gps); }
  else if (age() > 8) gpsOnce();
  setFollow(true); if (!gps.fix) toast('Position wird gesucht. Unter freiem Himmel geht es am schnellsten.');
}
function progress() {
  const n = stageOf(); if (!n || !gps.fix) return null;
  const c = n.s.coords; S.nav.cum && S.nav.cumId === n.s.id && S.nav.cum.length === c.length || (S.nav.cum = G.cumulative(c), S.nav.cumId = n.s.id, S.nav.at = null);
  const cum = S.nav.cum; let q = null;
  // Bei Hin- und Rückweg auf derselben Spur in der Nähe des letzten Stands suchen
  if (S.nav.at != null) { let a = 0, b = c.length - 1; while (a < b && cum[a + 1] < S.nav.at - 150) a++; while (b > a && cum[b - 1] > S.nav.at + 1500) b--; q = G.nearestOnLine(gps.fix.p, c, a, b); if (q.d > 80) q = null; }
  if (!q) { q = G.nearestOnLine(gps.fix.p, c); if (S.nav.at == null) { for (let i = 0; i < c.length - 1; i++) { const k = G.nearestOnLine(gps.fix.p, c, i, i + 1); if (k.d < Math.max(30, q.d + 15)) { q = G.nearestOnLine(gps.fix.p, c, i, Math.min(i + 5, c.length - 1)); break; } } } }
  const along = cum[q.i] + (cum[q.i + 1] - cum[q.i]) * q.t; if (q.d < 80) S.nav.at = along;
  const rest = [q.pt, ...c.slice(q.i + 1)], left = cum.at(-1) - along, cl = G.climb(rest);
  return { d: q.d, left, climb: cl, min: G.hikeTime(left, cl, S.set.pace), pt: q.pt };
}
function paintDock() {
  if (S.draft) return;
  const f = gps.fix, n = stageOf(), p = progress(), cell = (v, l) => h('div', {}, h('b', {}, v), h('i', {}, l)), parts = [];
  const corCell = () => { const c = S.toEdge; return h('div', { cls: c && !c.in ? 'out' : '' }, h('b', {}, c ? G.fmtM(c.d) : '–'), h('i', {}, c && !c.in ? 'außerhalb' : 'Korridorrand')); };
  if (n) {
    parts.push(h('div', { cls: 'stagebar' }, h('i', { cls: 'swatch', style: `background:${stageColor(n.t, n.i)}` }), h('span', {}, n.s.name), h('button', { cls: 'ib', 'aria-label': 'Führung beenden', on: { click: () => { S.nav = null; saveNav(); drawTours(); check(); paintDock(); } } }, ic('close', 22))));
    parts.push(h('button', { cls: 'inst', on: { click: () => stageSheet(n.t.id, n.s.id) } },
      cell(p ? G.fmtM(p.left) : '–', p?.climb ? `noch, ↑${Math.round(p.climb.up)} m` : 'noch'),
      cell(p ? clock(new Date(Date.now() + p.min * 60000)) : '–', p ? `da in ${G.fmtMin(p.min)}` : 'Ankunft'),
      cell(p ? G.fmtM(p.d) : '–', p && p.d > 40 ? `Route ${compass(G.bearing(f.p, p.pt))}` : 'zur Route'), corCell()));
  } else {
    parts.push(h('button', { cls: 'coord', on: { click: posSheet }, 'aria-label': 'Position' }, h('span', {}, f ? coord(f.p) : 'Noch keine Position'), h('span', {}, f ? clock(new Date(f.t)) : '')));
    const nr = S.near;
    parts.push(h('button', { cls: 'inst', on: { click: () => gpsSheet() } },
      cell(f?.alt != null ? `${Math.round(f.alt)} m` : '–', f?.altAcc ? `Höhe ±${Math.round(f.altAcc)} m` : 'Höhe'),
      cell(S.toRoute ? G.fmtM(S.toRoute.d) : '–', S.toRoute?.alt ? 'z. Alternative' : 'zur Route'), corCell(),
      cell(nr && nr.d < 20000 ? (nr.d <= 0 ? 'darin' : G.fmtM(nr.d)) : '–', nr && nr.d < 20000 ? nr.it.name : 'nächste Gefahr')));
  }
  const nb = (i, l, fn, on) => h('button', { cls: on ? 'on' : '', on: { click: fn } }, ic(i, 25), l);
  parts.push(h('nav', {}, nb('tours', 'Touren', tourList), nb('plus', 'Hinzufügen', addSheet), nb('gear', 'Mehr', moreSheet)));
  $('#dock').replaceChildren(...parts); dockSize();
}
let dockH = 0;
function dockSize() { const n = $('#dock').offsetHeight; if (n !== dockH) { dockH = n; document.body.style.setProperty('--dock', n + 'px'); placeCross(); } }
const compass = a => ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'][Math.round(a / 45) % 8];

// ---------- Position ----------
function posDraw() {
  const f = gps.fix; if (!f) return;
  posM.setLngLat(f.p); if (!posM._map) posM.addTo(map);
  posEl.classList.toggle('old', stale()); setSrc('acc', f.acc > 12 ? [ft({ type: 'Polygon', coordinates: [G.circle(f.p, f.acc, 40)] })] : []);
}
// Nächste eingetragene Gefahr, nur zur Anzeige
function check() {
  const f = gps.fix; if (!f) return; S.near = null;
  for (const it of S.items) if (visible(it) && typeOf(it.type).hazard) { const d = G.distTo(f.p, it); if (!S.near || d < S.near.d) S.near = { d, it }; }
  S.toRoute = toRoute(f.p); S.toEdge = toEdge(f.p);
  drawDist();
}
// Abstand zur nächsten Route. Eine Alternativroute zählt nur, wenn sie deutlich näher liegt.
function toRoute(p) {
  let m = Infinity, a = Infinity;
  for (const t of S.tours) if (t.visible !== false) for (const s of t.stages) if (s.coords.length > 1) m = Math.min(m, G.nearestOnLine(p, s.coords).d);
  for (const i of S.items) if (i.type === 'alternative' && i.kind === 'line' && visible(i)) a = Math.min(a, G.nearestOnLine(p, i.coords).d);
  const alt = a < m - 5, d = alt ? a : m; return d < 1e5 ? { d, alt } : null;
}
// Abstand zum Rand der Korridore. Aneinander grenzende Korridore gelten als ein Gebiet, gemeinsame Kanten zählen nicht.
let edges = null;
function toEdge(p) {
  const tid = stageOf()?.t.id, cor = S.items.filter(i => i.type === 'korridor' && i.kind === 'area' && visible(i) && (!tid || !i.tour || i.tour === tid)); if (!cor.length) return null;
  const key = cor.map(i => i.id).join();
  if (edges?.key !== key) {
    const seg = [];
    for (const c of cor) for (const ring of [c.coords, ...(c.holes || [])]) {
      const r = G.closed(ring);
      for (let i = 1; i < r.length; i++) {
        const a = r[i - 1], b = r[i], n = Math.max(1, Math.ceil(G.dist(a, b) / 20)), at = q => [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n];
        for (let q = 0; q < n; q++) if (!cor.some(o => o !== c && G.distTo(at(q + .5), o) < 3)) seg.push([at(q), at(q + 1)]);
      }
    }
    edges = { key, seg };
  }
  let d = Infinity; for (const s of edges.seg) d = Math.min(d, G.nearestOnLine(p, s).d);
  return d < 1e5 ? { d, in: cor.some(c => G.distTo(p, c) <= 0) } : null;
}
gps.onfix = f => {
  if (S.rec) { const l = S.rec.coords.at(-1); if (f.acc <= 40 && (!l || G.dist(l, f.p) > Math.max(8, f.acc / 2))) { S.rec.coords.push([+f.p[0].toFixed(6), +f.p[1].toFixed(6), ...(f.alt != null ? [Math.round(f.alt)] : [])]); db.put('kv', S.rec, 'rec'); drawRec(); } }
  check(); posDraw(); if (S.follow && !S.draft) follow(); paintTop(); paintDock(); if (S.draft) draftInfo();
};
gps.onstate = paintTop;
const drawRec = () => setSrc('rec', S.rec?.coords.length > 1 ? [ft({ type: 'LineString', coordinates: xy(S.rec.coords) })] : []);
setInterval(() => { if (document.hidden) return; paintTop(); if (gps.fix) { posEl.classList.toggle('old', stale()); drawDist(); } }, 15000);
function onHead(e) {
  const a = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (a == null) return;
  const now = Date.now(); if (now - (onHead.t || 0) < 200) return; onHead.t = now;
  if (Math.abs(((a - (S.heading ?? -99) + 540) % 360) - 180) < 3) return; S.heading = a; posEl.classList.add('dir'); posEl.firstChild.style.transform = `rotate(${a}deg)`;
}
async function setCompass(v) {
  if (v) { try { if (window.DeviceOrientationEvent?.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') throw 0; addEventListener('deviceorientation', onHead); } catch { toast('Kompass nicht erlaubt. iOS fragt nach einem Neustart der App erneut.'); v = false; } }
  else { removeEventListener('deviceorientation', onHead); posEl.classList.remove('dir'); S.heading = null; }
  S.compass = v; refresh();
}
async function wake(v) {
  S.wantWake = v;
  if (!v) { try { await S.wake?.release(); } catch {} S.wake = null; return true; }
  try { S.wake = await navigator.wakeLock.request('screen'); S.wake.addEventListener('release', () => { S.wake = null; }); return true; } catch { return false; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { flushSeen(); return; }
  if (S.wantWake) wake(true);
  if (document.documentElement.dataset.ready) syncRepo();
});

// ---------- Offline ----------
function toggleOffline() { S.set.offline = !S.set.offline; net.blocked = S.set.offline; if (!S.set.offline) net.bad = 0; saveSet(); netChange(); toast(S.set.offline ? 'Offline-Modus an. Die App lädt nichts aus dem Netz.' : 'Offline-Modus aus.'); refresh(); }
function netChange() { applyBase(); reloadTiles(); paintTop(); }
// Fehlgeschlagene Kacheln neu anfordern
function reloadTiles() { for (const s of ['vec', 'osm', 'hill', 'slope', 'cont']) { const q = map.getSource(s); if (q?.setTiles) q.setTiles(q.tiles); } }
net.onchange = netChange;
addEventListener('online', () => { net.bad = 0; if (!S.set.offline) netChange(); }); addEventListener('offline', netChange);

// ---------- Bögen: Ansicht, GPS ----------
function layerSheet() {
  sheet('Kartenansicht', b => {
    b.append(seg([['karte', 'Karte'], ['topo', 'Topo'], ['ohne', 'Ohne Karte']], S.set.base, v => { S.set.base = v; saveSet(); applyBase(); refresh(); }),
      h('p', { cls: 'hint' }, { karte: isDark() ? 'OSM-Daten in dunklen Farben. Die klassische OSM-Karte gibt es nur in heller Darstellung.' : 'Klassische OSM-Karte. Ohne Netz erscheint dafür die gespeicherte Karte in ähnlichen Farben.', topo: 'OSM-Daten mit Höhenlinien und Schummerung. Online und offline gleich.', ohne: 'Nur eigene Position, Touren und Einträge. Spart am meisten Strom.' }[S.set.base]));
    b.append(row('Dunkle Darstellung', 'Schwarze Karte und Oberfläche, spart Strom', sw(isDark(), v => setTheme(v ? 'dunkel' : 'hell'), 'Dunkle Darstellung')));
    if (S.set.base !== 'ohne') {
      b.append(row('Hangneigung ab 30°', 'Berechnet aus groben Höhendaten, kurze Steilstufen fehlen', sw(S.set.slope, v => { S.set.slope = v; saveSet(); applyBase(); refresh(); }, 'Hangneigung')));
      if (S.set.slope) b.append(h('div', { cls: 'leg', style: 'margin-top:10px' }, [['#F0C800', '30–35°'], ['#EB7800', '35–40°'], ['#CD1428', '40–45°'], ['#78288C', 'über 45°']].map(([c, t]) => h('span', {}, h('i', { style: `background:${c}` }), t))));
    }
    const lay = k => sw(S.set[k], v => { S.set[k] = v; saveSet(); applyBase(); refresh(); }, k), leg = l => h('div', { cls: 'leg', style: 'margin-top:10px' }, l.map(([c, t]) => h('span', {}, h('i', { style: `background:${c}` }), t)));
    b.append(row('Abstand zu Gefahren', 'Entfernung ab der letzten Messung, klein am Symbol', sw(S.set.dist, v => { S.set.dist = v; saveSet(); drawDist(); }, 'Abstand zu Gefahren')));
    b.append(h('h3', {}, 'Nur für Island'), row('Kein Handyempfang', 'Berechnete 4G-Abdeckung aller Anbieter im Freien', lay('netz')));
    if (S.set.netz) b.append(leg([[isDark() ? '#5A4D7C' : '#AD98B6', 'kein Netz'], [isDark() ? '#2B2540' : '#E0D8E3', 'nur lückenhaft']]), h('p', { cls: 'hint' }, 'Quelle: Fjarskiptastofa, abgerufen am 28.12.2026. Modellrechnung, im Gelände kann das Netz auch in freien Flächen fehlen. 2G und 3G sind in Island abgeschaltet. Notruf 112.'));
    b.append(row('Drohnenzonen', 'Verbote, Beschränkungen, Schutzgebiete', lay('drohnen')));
    if (S.set.drohnen) b.append(leg(isDark() ? [['#FF5C74', 'Verbot'], ['#FF9A4D', 'Bedingungen'], ['#5FD08A', 'Schutzgebiet']] : [['#C8102E', 'Verbot'], ['#C65102', 'Bedingungen'], ['#1D7A3E', 'Schutzgebiet']]), h('p', { cls: 'hint' }, 'Quelle: Samgöngustofa und Náttúruverndarstofnun, abgerufen am 28.12.2026. Nicht vollständig: Kontrollzonen der Flughäfen, NOTAMs und zeitweilige Sperrungen fehlen. Vor dem Flug ', h('a', { href: 'https://kort.gis.is/mapview/?app=dronar', target: '_blank', rel: 'noopener' }, 'amtliche Drohnenkarte'), ' prüfen. Tippen auf eine Zone zeigt Einzelheiten.'));
    b.append(row('Blickrichtung', 'Kompasspfeil an der Position, kostet etwas Strom', sw(S.compass, setCompass, 'Blickrichtung')),
      h('button', { cls: 'row plain', on: { click: () => offlineSheet() } }, h('span', { cls: 'grow' }, 'Karten für offline speichern'), ic('next')));
  }, { root: true });
}
function zoneSheet(z) {
  const R = { v: 'Flugverbot. Ausnahmen nur mit Genehmigung der zuständigen Stelle.', b: 'Flug nur unter Bedingungen, in der Regel 150 m Abstand zur Anlage.', s: 'Schutzgebiet. Drohnen brauchen eine Genehmigung der Naturschutzbehörde.' }, seen = new Set();
  sheet('Drohnenzone', b => { for (const p of z) { if (seen.has(p.n + p.k)) continue; seen.add(p.n + p.k); b.append(h('div', { cls: 'row' }, h('div', { cls: 'grow' }, h('strong', {}, p.n), h('small', {}, p.a), h('p', { style: 'margin:6px 0 0' }, R[p.k])))); } seen.clear(); }, { root: true });
}
function gpsSheet() {
  sheet('GPS', b => {
    const f = gps.fix;
    b.append(seg([['live', 'Dauerhaft'], ['spar', 'Sparsam'], ['aus', 'Aus']], S.set.gps, v => { S.set.gps = v; saveSet(); if (v === 'aus') { gps.mode = 'aus'; gpsStop(); } else gpsStart(v); paintTop(); refresh(); }));
    b.append(h('p', { cls: 'hint' }, { live: 'Der Empfänger läuft ständig. Genau, aber höherer Verbrauch.', spar: 'Der Empfänger schaltet sich nur kurz ein und misst im eingestellten Abstand.', aus: 'Keine Ortung. Die Zieltaste misst einmalig.' }[S.set.gps]));
    if (S.set.gps === 'spar') b.append(h('h3', {}, 'Messung alle'), seg([[10, '10 s'], [30, '30 s'], [60, '1 min'], [300, '5 min']], S.set.every, v => { S.set.every = gps.every = v; saveSet(); reschedule(); }));
    if (f) b.append(h('h3', {}, 'Letzte Messung'), h('p', { style: 'font-variant-numeric:tabular-nums' }, coord(f.p), h('br'), `${clock(new Date(f.t))}, ±${Math.round(f.acc)} m`, f.alt != null ? `, ${Math.round(f.alt)} m Höhe` : ''));
    if (gps.state === 'verboten') b.append(h('p', {}, 'Erlaube die Ortung in den iPhone-Einstellungen unter Datenschutz & Sicherheit, Ortungsdienste, Safari-Websites: „Beim Verwenden der App“ und „Genauer Standort“. Danach die App neu öffnen.'));
    b.append(h('div', { cls: 'btns' }, btn('Jetzt messen', () => { gps.state === 'verboten' ? gpsStart(S.set.gps) : gpsOnce(); toast('Messung läuft'); })));
    b.append(h('h3', {}, 'Aufzeichnung'), row(S.rec ? `Läuft, ${G.fmtM(G.length(S.rec.coords))}` : 'Weg aufzeichnen', 'Nur solange die App geöffnet ist', sw(S.rec, async v => { if (v) { S.rec = { t: Date.now(), coords: [] }; db.put('kv', S.rec, 'rec'); if (S.set.gps === 'aus') { S.set.gps = 'spar'; saveSet(); gpsStart('spar'); } } else { const r = S.rec; S.rec = null; db.del('kv', 'rec'); if (r.coords.length > 1) { await addItem({ kind: 'track', type: 'weg', name: `Aufzeichnung ${new Date(r.t).toLocaleDateString('de-DE')}, ${clock(new Date(r.t))}`, coords: r.coords }); toast('Aufzeichnung gespeichert'); } else toast('Zu wenige Punkte, nichts gespeichert'); } drawRec(); refresh(); }, 'Weg aufzeichnen')));
  }, { root: true });
}
// ---------- Hinzufügen und Zeichnen ----------
function addSheet() {
  sheet('Hinzufügen', b => {
    const r = (i, l, s, f) => h('button', { cls: 'row', on: { click: f } }, ic(i, 26), h('span', { cls: 'grow' }, l, h('small', {}, s)));
    b.append(r('locate', 'Punkt an meiner Position', gps.fix ? `±${Math.round(gps.fix.acc)} m, ${clock(new Date(gps.fix.t))}` : 'Noch keine Position', () => gps.fix ? newItem('point', [[...gps.fix.p, ...(gps.fix.alt != null ? [Math.round(gps.fix.alt)] : [])]]) : toast('Noch keine Position')),
      r('plus', 'Punkt auf der Karte', 'Gefahr, Lager, Wasser und mehr', () => startDraft('point')), r('area', 'Fläche', 'Gefahrenzone, Korridor, Lagerfläche', () => startDraft('area')), r('circle', 'Kreis', 'Mittelpunkt und Radius', () => startDraft('circle')), r('line', 'Linie', 'Absturzkante, Spaltenzone, Bachlauf', () => startDraft('line')), r('tours', 'Route zeichnen', 'Wird ein Tagesabschnitt einer Tour', () => startDraft('stage')),
      r('import', 'Datei importieren', 'GPX oder Sicherung dieser App', () => pickFile()), r('gear', 'Koordinaten eingeben', 'Grad, Minuten, Sekunden oder Dezimalgrad', coordSheet));
    b.append(h('p', { cls: 'hint', style: 'margin-top:12px' }, 'Schneller geht es mit langem Druck auf die Karte.'));
  }, { root: true });
}
function coordSheet() {
  sheet('Koordinaten', b => {
    const i = h('input', { type: 'text', placeholder: '47° 4\' 28.2" N 12° 41\' 38.0" E', autocapitalize: 'characters', autocomplete: 'off' });
    b.append(field('Breite, Länge', i), h('div', { cls: 'btns' }, btn('Punkt anlegen', () => { const c = G.parseCoord(i.value); if (!c) return toast('Format nicht erkannt. Beispiel: 47° 4\' 28.2" N 12° 41\' 38.0" E'); newItem('point', [c]); setFollow(false); map.jumpTo({ center: c, zoom: Math.max(map.getZoom(), 13) }); }, 'pri')));
    setTimeout(() => i.focus(), 50);
  });
}
function placeCross() { const e = $('#cross'); e.style.left = '50%'; e.style.top = `${map.project(map.getCenter()).y}px`; }
function startDraft(kind, o = {}) {
  close(); if (kind === 'stage' && (o.coords?.length || 0) > 400) return toast('Diese Strecke hat zu viele Punkte zum Bearbeiten von Hand. Teilen und Umkehren gehen.');
  S.draft = { kind, coords: o.coords ? o.coords.map(c => [...c]) : [], sel: -1, r: o.radius || 100, ...o, coords0: null }; if (o.coords) S.draft.coords = o.coords.map(c => [...c]);
  setFollow(false); $('#cross').hidden = kind === 'split'; redraw(); draftDock(); drawDraft(); placeCross();
}
const mid = () => { const c = map.getCenter(); return [+c.lng.toFixed(6), +c.lat.toFixed(6)]; };
function endDraft() { S.draft = null; $('#cross').hidden = true; setSrc('draft', []); redraw(); paintDock(); }
function drawDraft() {
  const d = S.draft; if (!d) return; const f = [], c = d.coords;
  if (d.kind === 'split') return setSrc('draft', d.pt ? [ft({ type: 'Point', coordinates: d.pt.slice(0, 2) }, { sel: 1 })] : []);
  if (d.kind === 'circle') f.push(ft({ type: 'Polygon', coordinates: [G.circle(mid(), d.r)] }));
  else if (d.kind !== 'point') { if (c.length > 2 && d.kind === 'area') f.push(ft({ type: 'Polygon', coordinates: [G.closed(xy(c))] })); if (c.length > 1) f.push(ft({ type: 'LineString', coordinates: d.kind === 'area' && c.length > 2 ? G.closed(xy(c)) : xy(c) })); c.forEach((p, i) => f.push(ft({ type: 'Point', coordinates: p.slice(0, 2) }, { sel: i === d.sel ? 1 : 0 }))); }
  setSrc('draft', f);
}
function draftTap(e) {
  const d = S.draft; if (d.kind === 'split') return; if (d.kind === 'point' || d.kind === 'circle') return map.easeTo({ center: e.lngLat, duration: 150 });
  let k = -1, best = 22; d.coords.forEach((p, i) => { const q = map.project(p.slice(0, 2)), l = Math.hypot(q.x - e.point.x, q.y - e.point.y); if (l < best) { best = l; k = i; } });
  if (k >= 0) d.sel = d.sel === k ? -1 : k; else if (d.sel >= 0) d.sel = -1; else d.coords.push([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]);
  drawDraft(); draftDock();
}
function draftDock() {
  const d = S.draft, n = d.coords.length, T = { point: 'Punkt setzen', area: 'Fläche zeichnen', circle: 'Kreis setzen', line: 'Linie zeichnen', stage: 'Route zeichnen', split: 'Abschnitt teilen' }, need = d.kind === 'area' ? 3 : 2;
  const e = h('div', { cls: 'draftbar' }, h('p', {}, h('strong', {}, T[d.kind]), h('span', { id: 'dinfo' })));
  const cancel = btn('Abbrechen', endDraft);
  if (d.kind === 'point') e.append(h('div', { cls: 'btns' }, cancel, btn('Hier setzen', () => { const p = [mid()]; d.edit ? draftDone(p) : (endDraft(), newItem('point', p)); }, 'pri')));
  else if (d.kind === 'circle') { const r = h('input', { type: 'range', min: 0, max: 100, value: Math.log(d.r / 10) / Math.log(500) * 100, style: 'width:100%;height:40px', 'aria-label': 'Radius', on: { input: ev => { const v = 10 * 500 ** (ev.target.value / 100), s = v < 100 ? 5 : v < 1000 ? 10 : 50; d.r = Math.round(v / s) * s; drawDraft(); draftInfo(); } } }); e.append(r, h('div', { cls: 'btns' }, cancel, btn('Hier setzen', () => { const p = [mid()], q = d.r; d.edit ? draftDone(p, q) : (endDraft(), newItem('circle', p, q)); }, 'pri'))); }
  else if (d.kind === 'split') e.append(h('input', { type: 'range', min: 0, max: 1000, value: (splitPoint(), d.at / d.cum.at(-1) * 1000), style: 'width:100%;height:40px', 'aria-label': 'Teilungspunkt entlang der Strecke', on: { input: ev => { d.at = ev.target.value / 1000 * d.cum.at(-1); splitPoint(); draftInfo(); } } }), h('div', { cls: 'btns' }, cancel, btn('Hier teilen', doSplit, 'pri')));
  else if (d.sel >= 0) e.append(h('div', { cls: 'btns' }, btn('Hierher verschieben', () => { d.coords[d.sel] = mid(); d.sel = -1; drawDraft(); draftDock(); }, 'pri'), btn('Punkt löschen', () => { d.coords.splice(d.sel, 1); d.sel = -1; drawDraft(); draftDock(); }, 'red')));
  else e.append(h('div', { cls: 'btns' }, btn('Punkt setzen', () => { d.coords.push(mid()); drawDraft(); draftDock(); }, 'pri'), h('button', { cls: 'btn', style: 'flex:0 0 56px', 'aria-label': 'Letzten Punkt entfernen', disabled: !n, on: { click: () => { d.coords.pop(); drawDraft(); draftDock(); } } }, ic('undo', 22))),
    h('div', { cls: 'btns', style: 'margin-bottom:0' }, cancel, h('button', { cls: 'btn', disabled: n < need, on: { click: () => draftDone(d.coords) } }, 'Fertig')));
  $('#dock').replaceChildren(e); dockSize(); draftInfo();
}
function draftInfo() {
  const d = S.draft, e = $('#dinfo'); if (!d || !e) return; const m = mid(), n = d.coords.length;
  if (d.kind === 'split') { e.textContent = d.info || ''; dockSize(); return; }
  if (d.kind === 'circle') drawDraft();
  e.textContent = d.kind === 'point' ? coord(m) : d.kind === 'circle' ? `Radius ${G.fmtM(d.r)}` : d.sel >= 0 ? `Punkt ${d.sel + 1} gewählt. Fadenkreuz auf die neue Stelle schieben.` : !n ? 'Karte unter das Fadenkreuz schieben oder auf die Karte tippen' : `${n} ${n === 1 ? 'Punkt' : 'Punkte'}, ${G.fmtM(G.length(d.kind === 'area' && n > 2 ? G.closed(d.coords) : d.coords))}. Bis zum Fadenkreuz ${G.fmtM(G.dist(d.coords.at(-1), m))}`;
}
async function draftDone(c, r) {
  const d = S.draft; endDraft();
  if (d.kind === 'stage') return stageDone(d, c);
  if (d.edit) { const i = item(d.edit); i.coords = c; if (r) i.radius = r; await db.put('items', i); redraw(); check(); return itemSheet(i.id); }
  newItem(d.kind, c);
}

// ---------- Einträge ----------
async function addItem(o) { const i = { id: db.uid(), note: '', ...o }; S.items.push(i); await db.put('items', i); redraw(); check(); paintDock(); return i; }
function newItem(kind, coords, radius) {
  const t = tourFor();
  itemForm({ kind, coords, radius, type: kind === 'point' ? 'weg' : 'gefahr', name: '', note: '', tour: t }, true);
}
const tourFor = () => S.nav?.tour || (S.tours.filter(t => t.visible !== false).length === 1 ? S.tours.find(t => t.visible !== false).id : '');
function itemForm(src, fresh) {
  const i = { ...src }, areaOnly = i.kind === 'area' || i.kind === 'circle';
  sheet(fresh ? 'Neuer Eintrag' : 'Bearbeiten', b => {
    const name = h('input', { type: 'text', value: i.name, placeholder: typeOf(i.type).name, maxlength: 80, on: { input: e => { i.name = e.target.value; } } });
    const note = h('textarea', { value: i.note || '', on: { input: e => { i.note = e.target.value; } } });
    const save = async () => { i.name = i.name.trim() || typeOf(i.type).name; if (fresh) { await addItem(i); close(); toast(`${i.name} gespeichert`); } else { Object.assign(item(i.id), i); await db.put('items', item(i.id)); redraw(); check(); back(); } };
    b.append(h('div', { cls: 'btns', style: 'margin-top:0' }, btn('Speichern', save, 'pri')), field('Name', name), paintTypes(i, id => { i.type = id; name.placeholder = typeOf(id).name; }, areaOnly));
    if (S.tours.length) b.append(field('Gehört zu', h('select', { on: { change: e => { i.tour = e.target.value; } } }, h('option', { value: '' }, 'Keiner Tour'), S.tours.map(t => h('option', { value: t.id, selected: t.id === i.tour }, t.name)))));
    b.append(field('Notiz', note));
  });
}
function paintTypes(i, fn, area) {
  const d = h('div'); let g = '', grid;
  for (const t of TYPES) {
    if (FRAMELESS.includes(t.id) && !area || t.id === 'alternative' && i.kind !== 'line') continue;
    if (t.group !== g) { g = t.group; d.append(h('h3', {}, g), grid = h('div', { cls: 'types' })); }
    grid.append(h('button', { cls: t.id === i.type ? 'on' : '', 'aria-pressed': t.id === i.type, on: { click: e => { for (const x of d.querySelectorAll('.types .on')) { x.className = ''; x.setAttribute('aria-pressed', 'false'); } e.currentTarget.className = 'on'; e.currentTarget.setAttribute('aria-pressed', 'true'); fn(t.id); } } }, ty(t.id, 32), t.name));
  }
  return d;
}
function measure(i) { const f = gps.fix; if (!f) return ''; const d = G.distTo(f.p, i); return d <= 0 ? 'Du bist darin' : `${G.fmtM(d)} entfernt, ${compass(G.bearing(f.p, i.kind === 'point' || i.kind === 'circle' ? i.coords[0] : G.nearestOnLine(f.p, i.coords).pt))}`; }
function itemSheet(id, root) {
  sheet('Eintrag', b => {
    const i = item(id); if (!i) return b.append('Der Eintrag wurde gelöscht.');
    const t = typeOf(i.type), info = [measure(i), i.kind === 'circle' && `Radius ${G.fmtM(i.radius)}`, (i.kind === 'line' || i.kind === 'track') && `Länge ${G.fmtM(G.length(i.coords))}`, i.kind === 'point' && i.coords[0][2] != null && `Höhe ${Math.round(i.coords[0][2])} m`].filter(Boolean);
    b.append(h('div', { cls: 'row', style: 'border:0' }, ty(i.type, 40), h('div', { cls: 'grow' }, h('strong', { style: 'font-size:19px' }, i.name), h('small', {}, i.kind === 'track' ? 'Aufzeichnung' : t.name))), i.note && h('p', { style: 'white-space:pre-wrap' }, i.note), h('p', { cls: 'hint' }, info.join('. ')));
    if (i.kind === 'point' || i.kind === 'circle') b.append(h('p', { style: 'font-variant-numeric:tabular-nums' }, coord(i.coords[0])));
    b.append(h('div', { cls: 'btns' }, btn('Auf der Karte', () => { close(); i.kind === 'point' ? (setFollow(false), map.jumpTo({ center: i.coords[0].slice(0, 2), zoom: Math.max(14, map.getZoom()) })) : fit(i.kind === 'circle' ? G.circle(i.coords[0], i.radius) : i.coords); }), btn('Bearbeiten', () => itemForm(i))),
      h('div', { cls: 'btns' }, i.kind === 'track' || i.type === 'alternative' ? btn('Als Route übernehmen', () => { const nt = { id: db.uid(), name: i.name, color: COLORS[S.tours.length % COLORS.length], stages: [{ id: db.uid(), name: i.name, coords: i.coords }] }; S.tours.push(nt); saveTour(nt); tourSheet(nt.id); }) : btn(i.kind === 'point' || i.kind === 'circle' ? 'Verschieben' : 'Punkte ändern', () => { if (i.coords.length > 400) return toast('Zu viele Punkte zum Bearbeiten von Hand.'); if (i.kind === 'point' || i.kind === 'circle') map.jumpTo({ center: i.coords[0].slice(0, 2) }); else fit(i.coords); startDraft(i.kind, { edit: i.id, coords: i.coords, radius: i.radius }); }), btn(i.visible === false ? 'Einblenden' : 'Ausblenden', async () => { i.visible = i.visible === false; await db.put('items', i); redraw(); check(); refresh(); })),
      h('div', { cls: 'btns' }, btn('Als GPX senden', () => share(`${i.name}.gpx`, toGpx(i.name, [], [i]))), delBtn('Löschen', async () => { S.items = S.items.filter(x => x !== i); await db.del('items', i.id); redraw(); check(); stack.length > 1 ? back() : close(); })));
  }, { root });
}
const itemRow = i => h('div', { cls: 'row' }, h('button', { cls: 'main', on: { click: () => itemSheet(i.id) } }, ty(i.type), h('span', {}, i.name, h('small', {}, measure(i) || typeOf(i.type).name))), h('button', { cls: 'ib', 'aria-label': i.visible === false ? 'Einblenden' : 'Ausblenden', on: { click: async () => { i.visible = i.visible === false; await db.put('items', i); redraw(); check(); refresh(); } } }, ic(i.visible === false ? 'eyeoff' : 'eye')));

// ---------- Touren ----------
const saveTour = async t => { await db.put('tours', t); redraw(); if (!S.draft) paintDock(); };
const saveNav = () => db.put('kv', S.nav ? { tour: S.nav.tour, stage: S.nav.stage } : null, 'nav');
const stats = c => { const m = G.length(c), k = G.climb(c); return { m, k, min: G.hikeTime(m, k, S.set.pace) }; };
const statTxt = s => `${G.fmtM(s.m)}${s.k ? `, ${Math.round(s.k.up)} m auf, ${Math.round(s.k.down)} m ab` : ''}, ${G.fmtMin(s.min)}`;
// ---------- Touren aus dem Repo ----------
// Verzeichnis abrufen und neue oder geänderte Touren übernehmen. Danach liegen sie auf dem Gerät und gehen offline.
const repo = { list: null, wait: {}, t: 0, busy: null, msg: '' };
const day = d => d?.split('-').reverse().join('.') || '';
function syncRepo(force) {
  if (repo.busy) return repo.busy;
  if (!online() || (!force && Date.now() - repo.t < 600000)) return Promise.resolve();
  return repo.busy = (async () => {
    try {
      repo.list = await loadIndex(); repo.t = Date.now(); repo.msg = '';
      for (const e of repo.list) {
        const old = S.tours.find(t => t.repo?.datei === e.datei);
        if (old ? old.repo.pruef === e.pruef : S.set.repoWeg?.[e.datei]) { delete repo.wait[e.datei]; continue; }
        // Während Führung, Aufzeichnung oder Zeichnen wird nichts ausgetauscht
        if (old && force !== e.datei && (S.nav?.tour === old.id || S.rec || S.draft)) { repo.wait[e.datei] = true; continue; }
        try { await takeRepo(e, old); delete repo.wait[e.datei]; } catch (x) { repo.msg = x.message === 'Prüfsumme' ? 'Eine Tour wird gerade veröffentlicht. Bitte in ein paar Minuten noch einmal aktualisieren.' : `„${e.name}“ konnte nicht geladen werden.`; repo.t = 0; }
      }
    } catch { repo.msg = 'Die Touren im Repo sind gerade nicht erreichbar.'; }
    finally { repo.busy = null; }
  })();
}
async function takeRepo(e, old) {
  const p = await loadTour(e), m = merge(old, S.items, p, e, db.uid);
  if (!old) {
    m.tour.color = COLORS[S.tours.length % COLORS.length];
    // Früherer Handimport derselben Tour: ausblenden, nicht löschen
    for (const t of S.tours) if (!t.repo && t.name === m.tour.name && S.nav?.tour !== t.id) { t.name += ' (alter Import)'; t.visible = false; await db.put('tours', t); }
  }
  await db.putMany('items', m.put.map(i => [undefined, i])); if (m.copy) await db.put('tours', m.copy); await db.put('tours', m.tour); await db.delMany('items', m.del);
  const gone = new Set([...m.del, ...m.put.map(i => i.id)]);
  S.items = [...S.items.filter(i => !gone.has(i.id)), ...m.put]; S.tours = old ? S.tours.map(t => t === old ? m.tour : t) : [...S.tours, m.tour]; if (m.copy) S.tours.push(m.copy);
  if (S.nav?.tour === m.tour.id) { S.nav = { tour: m.tour.id, stage: (m.tour.stages.find(s => s.id === S.nav.stage) || m.tour.stages[0]).id, at: null }; saveNav(); }
  if (S.set.repoWeg?.[e.datei]) { delete S.set.repoWeg[e.datei]; saveSet(); }
  redraw(); check(); paintDock(); toast(old ? `„${m.tour.name}“ aktualisiert, Stand ${day(e.stand)}` : `„${m.tour.name}“ geladen`);
}
async function takeNow(e, b) {
  if (!online()) return toast('Dafür brauchst du Netz und den Offline-Modus aus.');
  b.disabled = true; await repo.busy; if (S.set.repoWeg) delete S.set.repoWeg[e.datei]; await syncRepo(e.datei);
  if (!S.tours.some(t => t.repo?.datei === e.datei)) (S.set.repoWeg ||= {})[e.datei] = true; // Laden misslungen
  saveSet(); if (repo.msg) toast(repo.msg); refresh();
}
function repoPart(b) {
  const l = repo.list || [], out = l.filter(e => S.set.repoWeg?.[e.datei]), wait = l.filter(e => repo.wait[e.datei]);
  b.append(h('h3', {}, 'Touren im Repo'));
  for (const e of wait) b.append(row(e.name, `Neue Fassung vom ${day(e.stand)}. Wird nach Führung oder Aufzeichnung übernommen.`, btn('Jetzt', ev => takeNow(e, ev.currentTarget))));
  for (const e of out) b.append(row(e.name, 'Auf diesem Gerät gelöscht', btn('Laden', ev => takeNow(e, ev.currentTarget))));
  b.append(h('p', { cls: 'hint' }, repo.msg || (repo.t ? `Zuletzt abgeglichen um ${clock(new Date(repo.t))}.` : online() ? 'Wird beim Öffnen der App abgeglichen.' : 'Kein Abgleich ohne Netz. Geladene Touren bleiben verfügbar.')),
    h('div', { cls: 'btns' }, btn('Touren aktualisieren', async ev => {
      if (!online()) return toast('Dafür brauchst du Netz und den Offline-Modus aus.');
      const st = () => S.tours.map(t => t.repo?.pruef).join(), n = st(); ev.currentTarget.disabled = true; await repo.busy; await syncRepo(true);
      if (repo.msg) toast(repo.msg); else if (n === st()) toast(Object.keys(repo.wait).length ? 'Eine neue Fassung wartet auf das Ende der Führung.' : 'Alle Touren sind aktuell.'); refresh();
    }, 'pri')));
}
function tourList() {
  if (!repo.busy && online() && Date.now() - repo.t >= 600000) syncRepo().then(() => { if (stack.at(-1)?.title === 'Touren') refresh(); });
  sheet('Touren', b => {
    if (!S.tours.length) b.append(h('p', {}, 'Noch keine Tour auf dem Gerät.'));
    for (const t of S.tours) { const m = t.stages.reduce((a, s) => a + G.length(s.coords), 0), n = S.items.filter(i => i.tour === t.id).length; b.append(h('div', { cls: 'row' }, h('button', { cls: 'main', on: { click: () => tourSheet(t.id) } }, h('i', { cls: 'swatch', style: `background:${stageColor(t, 0)}` }), h('span', {}, t.name, h('small', {}, `${t.stages.length} ${t.stages.length === 1 ? 'Tag' : 'Tage'}, ${G.fmtM(m)}, ${n} ${n === 1 ? 'Eintrag' : 'Einträge'}${t.repo ? `. Repo, Stand ${day(t.repo.stand)}` : ''}`))), h('button', { cls: 'ib', 'aria-label': t.visible === false ? 'Einblenden' : 'Ausblenden', on: { click: async () => { t.visible = t.visible === false; await saveTour(t); check(); refresh(); } } }, ic(t.visible === false ? 'eyeoff' : 'eye')))); }
    repoPart(b);
    b.append(h('h3', {}, 'Eigene Touren'), h('div', { cls: 'btns' }, btn('Importieren', () => pickFile(), '', 'import'), btn('Neue Tour', () => { const t = { id: db.uid(), name: 'Neue Tour', color: COLORS[S.tours.length % COLORS.length], stages: [] }; S.tours.push(t); saveTour(t); tourSheet(t.id); })));
    const free = S.items.filter(i => !i.tour);
    if (free.length) { b.append(h('h3', {}, 'Einträge ohne Tour')); free.sort((a, c) => a.name.localeCompare(c.name, 'de')).forEach(i => b.append(itemRow(i))); }
  }, { root: true });
}
function tourSheet(id, root) {
  sheet('Tour', b => {
    const t = tour(id); if (!t) return;
    b.append(field('Name', h('input', { type: 'text', value: t.name, maxlength: 80, on: { change: e => { t.name = e.target.value.trim() || 'Tour'; saveTour(t); } } })), h('h3', {}, 'Tagesabschnitte'));
    t.stages.forEach((s, k) => b.append(h('button', { cls: 'row', on: { click: () => stageSheet(t.id, s.id) } }, h('i', { cls: 'swatch', style: `background:${stageColor(t, k)}` }), h('span', { cls: 'grow' }, s.name, h('small', {}, `Tag ${k + 1}, ${statTxt(stats(s.coords))}`)), ic('next'))));
    if (t.stages.length > 1) b.append(h('p', { cls: 'hint', style: 'margin-top:10px' }, 'Gesamt ', statTxt(stats(t.stages.flatMap(s => s.coords)))));
    if (!t.stages.length) b.append(h('p', { cls: 'hint' }, 'Noch kein Abschnitt.'));
    b.append(h('div', { cls: 'btns' }, btn('Abschnitt zeichnen', () => { const l = t.stages.at(-1)?.coords.at(-1); if (l) map.jumpTo({ center: l.slice(0, 2), zoom: Math.max(13, map.getZoom()) }); startDraft('stage', { tour: t.id, coords: l ? [l] : [] }); }), btn('Auf der Karte', () => { const c = [...t.stages.flatMap(s => s.coords), ...S.items.filter(i => i.tour === t.id).flatMap(i => i.coords)]; if (!c.length) return toast('Diese Tour ist noch leer.'); close(); fit(c); })));
    const its = S.items.filter(i => i.tour === t.id); if (its.length) { b.append(h('h3', {}, 'Gefahren und Orte')); its.sort((a, c) => typeOf(c.type).hazard - typeOf(a.type).hazard || a.name.localeCompare(c.name, 'de', { numeric: true })).forEach(i => b.append(itemRow(i))); }
    b.append(h('div', { cls: 'btns' }, btn('Karte offline speichern', () => offlineSheet(t)), btn('Als GPX senden', () => share(`${t.name}.gpx`, toGpx(t.name, t.stages, its)))),
      h('div', { cls: 'btns' }, delBtn('Tour mit Einträgen löschen', async () => { S.tours = S.tours.filter(x => x !== t); S.items = S.items.filter(i => i.tour !== t.id); if (t.repo) { (S.set.repoWeg ||= {})[t.repo.datei] = true; saveSet(); } await db.del('tours', t.id); await db.delMany('items', its.map(i => i.id)); if (S.nav?.tour === t.id) { S.nav = null; saveNav(); } redraw(); check(); paintDock(); back(); if (!stack.length) close(); })));
  }, { root });
}
function profile(c) {
  const q = c.filter(p => p[2] != null); if (q.length < 3) return null;
  const cum = G.cumulative(q), T = cum.at(-1), z = q.map(p => p[2]), a = Math.min(...z), b = Math.max(...z), r = Math.max(b - a, 30), X = m => m / T * 340 + 2, Y = v => 92 - (v - a) / r * 78, st = Math.max(1, Math.floor(q.length / 300));
  const d = q.map((p, i) => i % st && i < q.length - 1 ? '' : `${i ? 'L' : 'M'}${X(cum[i]).toFixed(1)} ${Y(p[2]).toFixed(1)}`).join('');
  return svg(`<svg class="prof" viewBox="0 0 344 110" role="img" aria-label="Höhenprofil von ${Math.round(a)} bis ${Math.round(b)} Meter"><path d="${d}L342 94L2 94Z" fill="var(--mist)"/><path d="${d}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/><g fill="var(--soft)" font-size="12"><text x="2" y="107">${Math.round(z[0])} m</text><text x="342" y="107" text-anchor="end">${Math.round(z.at(-1))} m</text><text x="342" y="11" text-anchor="end">max. ${Math.round(b)} m</text></g></svg>`);
}
function stageSheet(tid, sid, root) {
  sheet('Tagesabschnitt', b => {
    const t = tour(tid), k = t?.stages.findIndex(s => s.id === sid) ?? -1; if (k < 0) return;
    const s = t.stages[k], x = stats(s.coords), nums = h('div', { cls: 'nums' }), N = (v, l) => nums.append(h('div', {}, h('b', {}, v), h('span', {}, l)));
    N(G.fmtM(x.m), 'Strecke'); if (x.k) { N(`${Math.round(x.k.up)} m`, 'Aufstieg'); N(`${Math.round(x.k.down)} m`, 'Abstieg'); } N(G.fmtMin(x.min), 'Gehzeit');
    b.append(nums); const p = profile(s.coords); if (p) b.append(p);
    const on = S.nav?.stage === s.id;
    b.append(h('div', { cls: 'btns' }, btn(on ? 'Führung beenden' : 'Führung starten', () => { S.nav = on ? null : { tour: t.id, stage: s.id, at: null }; if (!on && t.visible === false) { t.visible = true; saveTour(t); } saveNav(); drawTours(); check(); paintDock(); if (!on) { close(); if (gps.mode === 'aus') locate(); else setFollow(!!gps.fix && G.nearestOnLine(gps.fix.p, s.coords).d < 5000); if (!S.follow) fit(s.coords); } else refresh(); }, on ? '' : 'pri'), btn('Auf der Karte', () => { close(); fit(s.coords); })));
    b.append(field('Name', h('input', { type: 'text', value: s.name, maxlength: 80, on: { change: e => { s.name = e.target.value.trim() || `Tag ${k + 1}`; saveTour(t); } } })));
    b.append(h('div', { cls: 'btns' }, btn('In zwei Tage teilen', () => { close(); fit(s.coords); startDraft('split', { tour: t.id, stage: s.id }); }), t.stages[k + 1] && btn('Mit nächstem verbinden', async () => { const n = t.stages[k + 1]; s.coords = [...s.coords, ...n.coords.slice(G.dist(s.coords.at(-1), n.coords[0]) < 2 ? 1 : 0)]; t.stages.splice(k + 1, 1); if (S.nav?.stage === n.id) { S.nav = null; saveNav(); } await saveTour(t); refresh(); })),
      h('div', { cls: 'btns' }, btn('Richtung umkehren', async () => { s.coords = [...s.coords].reverse(); if (S.nav) S.nav.cum = null; await saveTour(t); refresh(); toast('Richtung umgekehrt'); }), btn('Rückweg anlegen', async () => { t.stages.splice(k + 1, 0, { id: db.uid(), name: `${s.name}, Rückweg`, coords: [...s.coords].reverse() }); await saveTour(t); back(); toast('Rückweg als eigener Abschnitt angelegt'); })),
      h('div', { cls: 'btns' }, btn('Punkte ändern', () => { fit(s.coords); startDraft('stage', { edit: s.id, tour: t.id, coords: s.coords }); }), k > 0 && btn('Früher einordnen', async () => { t.stages.splice(k - 1, 0, t.stages.splice(k, 1)[0]); await saveTour(t); refresh(); toast(`Jetzt Tag ${k}`); })));
    if (!x.k) b.append(h('div', { cls: 'btns' }, btn('Höhen ergänzen', async () => { toast('Höhen werden berechnet'); s.coords = await addHeights(s.coords); await saveTour(t); refresh(); if (!G.climb(s.coords)) toast('Keine Höhendaten verfügbar. Speichere das Gebiet oder gehe online.'); })));
    b.append(h('p', { cls: 'hint' }, `Gehzeit nach DIN 33466 ohne Pausen, Tempo ${Math.round(100 / S.set.pace)} %.`), h('div', { cls: 'btns' }, delBtn('Abschnitt löschen', async () => { t.stages.splice(k, 1); if (S.nav?.stage === s.id) { S.nav = null; saveNav(); } await saveTour(t); if (stack.length > 1) back(); else close(); })));
  }, { root });
}
async function stageDone(d, c) {
  if (c.length < 2) return; let t = tour(d.tour); if (!t) { t = { id: db.uid(), name: 'Neue Tour', color: COLORS[S.tours.length % COLORS.length], stages: [] }; S.tours.push(t); }
  let s = d.edit && t.stages.find(x => x.id === d.edit); if (!s) { s = { id: db.uid(), name: `Tag ${t.stages.length + 1}`, coords: c }; t.stages.push(s); }
  s.coords = c; if (S.nav) S.nav.cum = null; await saveTour(t); sheet('', () => {}, { root: true }); stack = []; tourSheet(t.id, true); stageSheet(t.id, s.id);
  // Zwischenpunkte einfügen, damit Höhenprofil und Anstieg stimmen
  const dense = []; c.forEach((p, i) => { if (i) { const a = c[i - 1], n = Math.min(40, Math.floor(G.dist(a, p) / 50)); for (let j = 1; j < n; j++) dense.push([a[0] + (p[0] - a[0]) * j / n, a[1] + (p[1] - a[1]) * j / n]); } dense.push(p); });
  const w = await addHeights(dense); if (w.some(p => p[2] != null) && s.coords === c) { s.profil = true; s.coords = w.length <= 2000 ? w : c; await saveTour(t); refresh(); }
}
// Regler statt Kartenpunkt: eindeutig auch dann, wenn Hin- und Rückweg auf derselben Spur liegen
function splitPoint() {
  const d = S.draft, c = tour(d.tour).stages.find(x => x.id === d.stage).coords, cum = d.cum ||= G.cumulative(c), T = cum.at(-1);
  if (d.at == null) { d.at = T / 2; for (const i of S.items) if (i.type === 'lager' && i.tour === d.tour && i.kind === 'point') { const q = G.nearestOnLine(i.coords[0], c), m = cum[q.i] + (cum[q.i + 1] - cum[q.i]) * q.t; if (q.d < 300 && m > T * .05 && m < T * .95) d.at = m; } }
  let i = 0; while (i < c.length - 2 && cum[i + 1] < d.at) i++;
  const t = Math.max(0, Math.min(1, (d.at - cum[i]) / (cum[i + 1] - cum[i] || 1))), u = c[i], v = c[i + 1], pt = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]; if (u[2] != null && v[2] != null) pt.push(Math.round((u[2] + (v[2] - u[2]) * t) * 10) / 10);
  d.q = { i, pt }; d.pt = pt; d.info = `Erster Teil ${statTxt(stats([...c.slice(0, i + 1), pt]))}. Zweiter Teil ${statTxt(stats([pt, ...c.slice(i + 1)]))}.`; d.ok = d.at > 5 && T - d.at > 5; drawDraft();
}
async function doSplit() {
  const d = S.draft; if (!d.ok) return toast('Wähle eine Stelle zwischen Anfang und Ende.');
  const t = tour(d.tour), k = t.stages.findIndex(x => x.id === d.stage), s = t.stages[k], c = s.coords, { q } = d, n = { id: db.uid(), name: `Tag ${k + 2}`, coords: [q.pt, ...c.slice(q.i + 1)] };
  s.coords = [...c.slice(0, q.i + 1), q.pt]; t.stages.splice(k + 1, 0, n); if (S.nav) S.nav.cum = null; endDraft(); await saveTour(t); tourSheet(t.id, true); toast('Abschnitt geteilt');
}

// ---------- Import, Export, Sicherung ----------
let fileCb;
function pickFile() { const f = $('#file'); f.value = ''; f.multiple = true; fileCb = readFiles; f.click(); }
$('#file').addEventListener('change', e => fileCb?.([...e.target.files]));
async function readFiles(files) {
  const list = [], notes = []; let name = '';
  for (const f of files) {
    try {
      const x = await f.text();
      if (x.trimStart().startsWith('{')) { const j = JSON.parse(x); if (j.app !== 'bergkarte') throw new Error('Das ist keine Sicherung dieser App.'); return restore(j); }
      const r = parseGpx(x); list.push(...r.list.map(l => ({ ...l, use: true }))); notes.push(...r.notes); name ||= r.name || f.name.replace(/\.gpx$/i, '');
    } catch (err) { toast(`${f.name}: ${err.message}`, 6000); }
  }
  if (!list.length) return files.length && toast('In der Datei wurden keine Punkte oder Strecken gefunden.', 5000);
  importSheet(name, list, notes);
}
function importSheet(name, list, notes) {
  let dest = '';
  sheet('Importieren', b => {
    const go = async () => {
      const l = list.filter(x => x.use); if (!l.length) return toast('Nichts ausgewählt');
      let t = tour(dest); if (!t) { t = { id: db.uid(), name: name.trim() || 'Import', color: COLORS[S.tours.length % COLORS.length], stages: [] }; S.tours.push(t); }
      t.stages.push(...l.filter(x => x.as === 'stage').map(x => x.stage));
      const its = l.filter(x => x.as === 'item').map(x => ({ ...x.item, tour: t.id })); S.items.push(...its); await db.putMany('items', its.map(i => [undefined, i])); await saveTour(t); check(); paintDock(); tourSheet(t.id, true); fit([...t.stages.flatMap(s => s.coords), ...its.flatMap(i => i.coords)]); toast(`${l.length} Einträge importiert`);
    };
    b.append(h('div', { cls: 'btns', style: 'margin-top:0' }, btn('Importieren', go, 'pri')), S.tours.length ? field('Ziel', h('select', { on: { change: e => { dest = e.target.value; refresh(); } } }, h('option', { value: '' }, 'Neue Tour'), S.tours.map(t => h('option', { value: t.id, selected: t.id === dest }, t.name)))) : null, dest ? null : field('Name der Tour', h('input', { type: 'text', value: name, on: { input: e => { name = e.target.value; } } })));
    if (notes.length) b.append(h('p', { cls: 'hint' }, notes.join('. ') + '.'));
    b.append(h('p', { cls: 'hint' }, 'Art der Einträge wurde aus den Namen abgeleitet. Prüfe vor allem die Gefahren, ein Tippen ändert die Art.'));
    const st = list.filter(x => x.as === 'stage'), it = list.filter(x => x.as === 'item').sort((a, c) => typeOf(c.item.type).hazard - typeOf(a.item.type).hazard);
    if (st.length) b.append(h('h3', {}, 'Tagesabschnitte')); st.forEach(x => b.append(row(x.stage.name, statTxt(stats(x.stage.coords)), sw(x.use, v => { x.use = v; }, x.stage.name + ' importieren'))));
    if (it.length) b.append(h('h3', {}, 'Gefahren, Orte und Flächen')); it.forEach(x => { const i = x.item; b.append(h('div', { cls: 'row' }, h('button', { cls: 'main', on: { click: () => sheet(i.name, c => c.append(paintTypes(i, id => { i.type = id; back(); }, i.kind !== 'point' && i.kind !== 'line'))) } }, ty(i.type), h('span', {}, i.name, h('small', {}, `${typeOf(i.type).name}${i.kind === 'circle' ? `, Radius ${i.radius} m` : i.kind === 'area' ? ', Fläche' : i.kind === 'line' ? ', Linie' : ''}`))), sw(x.use, v => { x.use = v; }, i.name + ' importieren'))); });
  }, { root: true });
}
async function share(name, text, type = 'application/gpx+xml') {
  name = name.replace(/[\\/:*?"<>|]/g, '-'); const f = new File([text], name, { type });
  try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
  const u = URL.createObjectURL(f), a = h('a', { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}
const backup = () => share(`Bergkarte ${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'bergkarte', v: 1, tours: S.tours, items: S.items }), 'application/json');
async function restore(j) {
  const okC = c => Array.isArray(c) && c.length && c.every(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]));
  const ts = (j.tours || []).filter(t => t?.id && Array.isArray(t.stages) && t.stages.every(s => okC(s.coords))), is = (j.items || []).filter(i => i?.id && okC(i.coords));
  const mix = (a, b) => [...a.filter(x => !b.some(y => y.id === x.id)), ...b];
  S.tours = mix(S.tours, ts); S.items = mix(S.items, is); await db.putMany('tours', ts.map(t => [undefined, t])); await db.putMany('items', is.map(i => [undefined, i])); redraw(); check(); paintDock(); tourList(); toast(`${ts.length} Touren und ${is.length} Einträge wiederhergestellt`);
}

// ---------- Offline-Karten ----------
let job = null;
const mb = b => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace('.', ',')} MB`;
function offlineSheet(t) {
  let box = null;
  if (t) { const c = [...t.stages.flatMap(s => s.coords), ...S.items.filter(i => i.tour === t.id).flatMap(i => i.kind === 'circle' ? G.circle(i.coords[0], i.radius, 8) : i.coords)]; if (c.length) { box = G.bounds(c); const k = 3000 / 111320, m = k / Math.cos(box[0][1] * Math.PI / 180); box = [[box[0][0] - m, box[0][1] - k], [box[1][0] + m, box[1][1] + k]]; } }
  const cur = () => { if (box) return box; const b = map.getBounds(); return [[Math.max(-180, b.getWest()), Math.max(-85, b.getSouth())], [Math.min(180, b.getEast()), Math.min(85, b.getNorth())]]; };
  sheet('Offline-Karten', b => {
    if (job) {
      const pr = h('progress', { id: 'jobp', max: job.total || 1, value: job.done }), tx = h('p', { id: 'jobt', cls: 'hint' }, `${job.done} von ${job.total} Kacheln, ${mb(job.bytes)}`);
      b.append(h('strong', {}, job.name), h('p', {}, pr), tx, h('p', {}, 'Lass die App geöffnet, bis alles gespeichert ist.'), h('div', { cls: 'btns' }, btn('Abbrechen', () => job.ac.abort())));
    } else {
      const bb = cur(), p = plan(bb), w = G.dist(bb[0], [bb[1][0], bb[0][1]]), hh = G.dist(bb[0], [bb[0][0], bb[1][1]]), nm = h('input', { type: 'text', value: t?.name || `Gebiet ${S.areas.length + 1}`, maxlength: 60 }); setBox(p.tooBig ? null : bb);
      b.append(h('p', {}, t && box ? 'Gespeichert wird das Gebiet der Tour mit 3 km Rand.' : 'Gespeichert wird der Ausschnitt, der gerade auf der Karte zu sehen ist.', ' Karte und Topo mit Höhenlinien sind enthalten.'),
        h('p', { cls: 'hint' }, p.tooBig ? `${Math.round(w / 1000)} × ${Math.round(hh / 1000)} km sind zu groß. Zoome näher heran oder speichere mehrere Gebiete.` : `${Math.round(w / 100) / 10} × ${Math.round(hh / 100) / 10} km, ${p.vec.length + p.dem.length} Kacheln`.replaceAll('.', ',')),
        field('Name', nm), h('div', { cls: 'btns' }, h('button', { cls: 'btn pri', disabled: p.tooBig, on: { click: () => startJob({ id: db.uid(), name: nm.value.trim() || 'Gebiet', bounds: bb, dem: true, at: Date.now() }) } }, 'Gebiet speichern')));
      if (S.set.offline) b.append(h('p', { cls: 'hint' }, 'Zum Speichern muss der Offline-Modus aus sein.'));
    }
    if (S.areas.length) { b.append(h('h3', {}, 'Gespeichert')); S.areas.forEach(a => b.append(h('button', { cls: 'row', on: { click: () => areaSheet(a) } }, h('span', { cls: 'grow' }, a.name, h('small', {}, `${mb(a.bytes || 0)}, ${new Date(a.at).toLocaleDateString('de-DE')}${a.missing ? `, ${a.missing} Kacheln fehlen` : ', vollständig'}`)), ic('next')))); }
  }, { root: !stack.length || !t });
}
async function startJob(a) {
  if (job) return; if (!online()) return toast(S.set.offline ? 'Schalte zuerst den Offline-Modus aus.' : 'Kein Netz.');
  navigator.storage?.persist?.().catch(() => {});
  job = { name: a.name, done: 0, total: 0, bytes: 0, ac: new AbortController() }; const had = S.wantWake; wake(true); refresh();
  let r; const old = a.bytes || 0;
  try { r = await download(a, (d, t, b) => { Object.assign(job, { done: d, total: t, bytes: b }); if (d % 10 && d !== t) return; const p = $('#jobp'); if (p) { p.max = t; p.value = d; $('#jobt').textContent = `${d} von ${t} Kacheln, ${mb(b)}`; } }, job.ac.signal); }
  catch { r = { missing: 1, bytes: 0 }; }
  job = null; if (!had) wake(false);
  Object.assign(a, { bytes: old + r.bytes, missing: r.missing, at: Date.now() }); await db.put('areas', a); if (!S.areas.includes(a)) S.areas.push(a);
  toast(r.full ? 'Der Speicher des iPhones ist voll.' : r.limit ? '50 MB erreicht, mehr erlaubt der Kartendienst je Download nicht. Speichere kleinere Gebiete.' : r.aborted ? 'Abgebrochen. Das Geladene bleibt gespeichert.' : r.missing ? `${r.missing} Kacheln fehlen. Öffne das Gebiet, um sie nachzuladen.` : `${a.name} ist offline verfügbar`, 6000); refresh();
}
function areaSheet(a) {
  setBox(a.bounds);
  sheet(a.name, b => {
    const st = h('p', {}, 'Wird geprüft'); areaState(a).then(s => { st.textContent = s.have === s.total ? `Alle ${s.total} Kacheln sind auf dem Gerät.` : `${s.have} von ${s.total} Kacheln sind auf dem Gerät.`; if (s.have < s.total) st.after(h('div', { cls: 'btns' }, btn('Fehlende laden', () => { back(); startJob(a); }, 'pri'))); a.missing = s.total - s.have; db.put('areas', a); });
    b.append(st, h('p', { cls: 'hint' }, `${mb(a.bytes || 0)}, Stand ${new Date(a.at).toLocaleDateString('de-DE')}`), h('div', { cls: 'btns' }, btn('Auf der Karte', () => { close(); fit(a.bounds); setBox(a.bounds); setTimeout(() => setBox(null), 6000); }), delBtn('Löschen', async () => { await removeArea(a); S.areas = S.areas.filter(x => x !== a); setBox(null); back(); })));
  });
}

// ---------- Position ----------
function posSheet() {
  sheet('Position', b => {
    const f = gps.fix; if (!f) return b.append(h('p', {}, 'Noch keine Position.'), h('div', { cls: 'btns' }, btn('Jetzt messen', locate, 'pri')));
    const s = G.sun(f.p), lt = x => x.always ? (x.always === 'nie' ? 'nicht heute' : 'ganztägig') : `${clock(x.a)} bis ${clock(x.b)}`, [la, lo] = G.dmsParts(f.p);
    b.append(h('p', { cls: 'big' }, la, h('br'), lo), h('p', { cls: 'hint' }, `Gemessen ${clock(new Date(f.t))}, Genauigkeit ±${Math.round(f.acc)} m${f.alt != null ? `, Höhe ${Math.round(f.alt)} m` : ''}`),
      h('div', { cls: 'btns' }, btn('Kopieren', async () => { try { await navigator.clipboard.writeText(coord(f.p)); toast('Koordinaten kopiert'); } catch { toast('Kopieren nicht möglich'); } }), btn('Senden', () => navigator.share?.({ text: `Meine Position: ${coord(f.p)} (±${Math.round(f.acc)} m, ${clock(new Date(f.t))})` }).catch(() => {}))),
      h('h3', {}, 'Tageslicht heute, Uhrzeit des Geräts'), h('p', {}, `Sonne ${lt(s.sun)}`, h('br'), `Dämmerungslicht ${lt(s.twi)}`));
  }, { root: true });
}
// ---------- Einstellungen ----------
function setTheme(v) { S.set.theme = v; saveSet(); theme(); applyBase(); redraw(); paintDock(); refresh(); }
darkQ.addEventListener('change', () => { if (S.set.theme === 'auto') setTheme('auto'); });
function theme() { const t = S.set.theme; if (t === 'auto') document.documentElement.removeAttribute('data-t'); else document.documentElement.dataset.t = t; }
function moreSheet() {
  sheet('Mehr', b => {
    const go = (l, s, f) => h('button', { cls: 'row', on: { click: f } }, h('span', { cls: 'grow' }, l, s && h('small', {}, s)), ic('next'));
    b.append(row('Offline-Modus', 'Lädt nichts aus dem Netz', sw(S.set.offline, toggleOffline, 'Offline-Modus')), go('Offline-Karten', S.areas.length ? `${S.areas.length} gespeichert` : 'Noch keine gespeichert', () => offlineSheet()), go('Position', 'Koordinaten, Tageslicht', posSheet), go('GPS und Aufzeichnung', { live: 'Dauerhaft', spar: 'Sparsam', aus: 'Aus' }[S.set.gps], gpsSheet),
      h('h3', {}, 'Darstellung'), seg([['auto', 'Automatisch'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], S.set.theme, setTheme), row('Karte in voller Auflösung', 'Schärfer, höherer Verbrauch', sw(S.set.sharp, v => { S.set.sharp = v; saveSet(); map.setPixelRatio(Math.min(devicePixelRatio, v ? 3 : 2)); }, 'Volle Auflösung')),
      h('h3', {}, 'Gehtempo'), seg([[1.5, 'Langsam'], [1.2, 'Gemütlich'], [1, 'Normal'], [.8, 'Zügig']], S.set.pace, v => { S.set.pace = v; saveSet(); paintDock(); }),
      h('h3', {}, 'Daten'), h('div', { cls: 'btns' }, btn('Alles sichern', backup), btn('Wiederherstellen', () => pickFile())), h('div', { cls: 'btns' }, btn('Nach Update suchen', update)));
    const u = h('p', { cls: 'hint' }, `Version ${VERSION}`); navigator.storage?.estimate?.().then(e => { u.textContent = `Version ${VERSION}, ${mb(e.usage || 0)} belegt`; }); b.append(u, h('p', { cls: 'hint' }, 'Kartendaten © OpenStreetMap-Mitwirkende, OpenMapTiles, OpenFreeMap. Höhendaten: Terrain Tiles (Tilezen, registry.opendata.aws/terrain-tiles). Symbole: Material Design Icons.'));
  }, { root: true });
}
async function update() {
  if (!online()) return toast('Dafür brauchst du Netz und den Offline-Modus aus.');
  const r = await navigator.serviceWorker?.getRegistration(); if (!r) return toast('Updates gibt es erst in der installierten App.');
  toast('Suche nach Update'); try { await r.update(); } catch { return toast('Der Server ist nicht erreichbar.'); }
  const w = r.installing || r.waiting; if (!w) return toast('Du hast die neueste Version.');
  const go = () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('neu'); };
  if (w.state === 'installed') go(); else w.addEventListener('statechange', () => w.state === 'installed' && go());
}

// ---------- Start ----------
(async () => {
  try {
    const [set, items, tours, areas, view, nav, rec] = await Promise.all([db.get('kv', 'set'), db.all('items'), db.all('tours'), db.all('areas'), db.get('kv', 'view'), db.get('kv', 'nav'), db.get('kv', 'rec')]);
    Object.assign(S.set, set); Object.assign(S, { items, tours, areas, rec: rec || null }); if (nav && tour(nav.tour)) S.nav = { ...nav, at: null };
    if (view) { map.jumpTo({ center: view.c, zoom: view.z }); }
  } catch { toast('Der Gerätespeicher ist nicht verfügbar. Einträge gehen beim Schließen verloren.', 9000); }
  net.blocked = S.set.offline; gps.every = S.set.every; theme(); paintTop(); paintTools(); paintDock();
  if (S.set.sharp) map.setPixelRatio(Math.min(devicePixelRatio, 3));
  await ready; addTypeImages(map); applyBase(); redraw(); drawRec(); drawScale(); dockSize();
  gps.mode = S.set.gps; if (S.set.gps !== 'aus') gpsStart(S.set.gps); paintTop();
  addEventListener('resize', () => { dockH = 0; dockSize(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  if (!S.tours.length && !S.items.length && !navigator.standalone && /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches) toast('Für den Offline-Betrieb: Teilen-Taste, dann „Zum Home-Bildschirm“.', 9000);
  navigator.storage?.persist?.().catch(() => {});
  syncRepo(); addEventListener('online', () => syncRepo());
  document.documentElement.dataset.ready = '1';
})();
if (location.hostname === 'localhost') window.__bk = { S, map, gps, net, G, db, elevation };
