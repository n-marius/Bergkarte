// Kachelbezug: erst Gerätespeicher, dann Netz, und das nur, wenn es erlaubt ist.
import * as db from './db.js';
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium', OFM = 'https://tiles.openfreemap.org/planet', OSM = 'https://tile.openstreetmap.org';
export const DEM_MAX = 13, VEC_MAX = 14;
export const net = { blocked: false, bad: 0, fails: 0, onchange: null };
export const online = () => !net.blocked && navigator.onLine !== false && Date.now() > net.bad;
const NoNet = () => Object.assign(new Error('offline'), { offline: true });

async function load(url, signal, ms = 9000) {
  if (!online()) throw NoNet();
  const c = new AbortController(), t = setTimeout(() => c.abort('timeout'), ms), stop = () => c.abort('stop');
  signal?.addEventListener('abort', stop);
  try {
    const r = await fetch(url, { signal: c.signal });
    const b = r.ok && r.status !== 204 ? await r.arrayBuffer() : null;
    net.fails = 0;
    if (r.status === 404 || r.status === 204) return new ArrayBuffer(0);
    if (!b) throw new Error('HTTP ' + r.status);
    return b;
  } catch (e) {
    // Kein brauchbares Netz: nach drei Fehlschlägen zwei Minuten Ruhe, das spart Funk und Akku
    if (!signal?.aborted && !/^HTTP/.test(e.message || '') && ++net.fails >= 3) { net.fails = 0; net.bad = Date.now() + 120000; net.onchange?.(); setTimeout(() => net.onchange?.(), 121000); }
    throw e;
  } finally { clearTimeout(t); signal?.removeEventListener('abort', stop); }
}
let tj, tjAt = 0;
async function vecUrl() {
  if (tj && Date.now() - tjAt < 864e5) return tj;
  const old = await db.get('kv', 'tilejson');
  if (old && Date.now() - old.at < 864e5) { tjAt = old.at; return tj = old.url; }
  try { tj = JSON.parse(new TextDecoder().decode(await load(OFM))).tiles[0]; tjAt = Date.now(); await db.put('kv', { url: tj, at: tjAt }, 'tilejson'); }
  catch (e) { if (!old) throw e; tj = old.url; tjAt = Date.now() - 828e5; }
  return tj;
}
const fill = (u, z, x, y) => u.replace('{z}', z).replace('{x}', x).replace('{y}', y);
async function fromNet(src, z, x, y, signal) {
  if (src === 'vec') return load(fill(await vecUrl(), z, x, y), signal);
  if (src === 'dem') return load(`${DEM}/${z}/${x}/${y}.png`, signal);
  return load(`${OSM}/${z}/${x}/${y}.png`, signal);
}
// Zuletzt angesehene Vektor- und Höhenkacheln merken (höchstens 1500)
let seen = null;
async function remember(key, data) {
  try {
    seen ||= (await db.get('kv', 'seen')) || [];
    seen.push(key); await db.put('tiles', data, key);
    if (seen.length > 1500) {
      const keep = await savedKeys(), old = seen.splice(0, 300).filter(k => !keep.has(k) && !seen.includes(k));
      await db.delMany('tiles', old);
    }
    if (seen.length % 25 === 0) await db.put('kv', seen, 'seen');
  } catch { /* Speicher voll: Anzeige geht vor */ }
}
export const flushSeen = () => seen && db.put('kv', seen, 'seen').catch(() => {});
export async function tile(src, z, x, y, signal) {
  if (src === 'osm') return fromNet(src, z, x, y, signal);
  const key = `${src}/${z}/${x}/${y}`, hit = await db.get('tiles', key);
  if (hit) return hit;
  const b = await fromNet(src, z, x, y, signal);
  remember(key, b);
  return b;
}

// ---- Höhendaten: Höhenlinien, Hangneigung, Höhenabfrage ----
export const dem = new mlcontour.DemSource({ url: 'dem/{z}/{x}/{y}', encoding: 'terrarium', maxzoom: DEM_MAX, worker: false, cacheSize: 60, timeoutMs: 20000 });
dem.manager.getTile = async (url, ac) => {
  const [, z, x, y] = url.split('/').map(Number), b = await tile('dem', z, x, y, ac?.signal);
  if (!b.byteLength) throw new Error('leer');
  return { data: new Blob([b], { type: 'image/png' }) };
};
async function slopeTile(z, x, y, ac) {
  const m = dem.manager, n = await m.fetchNeighbors(z, z, x, y, ac), h = mlcontour.HeightTile.combineNeighbors(n).materialize(1), S = 256;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / 2 ** z))), px = 40075016.7 * Math.cos(lat) / 2 ** z / S;
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
  for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o += 4) {
    const s = Math.atan(Math.hypot(h.get(i + 1, j) - h.get(i - 1, j), h.get(i, j + 1) - h.get(i, j - 1)) / (2 * px)) * 57.29578;
    const q = s < 30 ? null : s < 35 ? [240, 200, 0] : s < 40 ? [235, 120, 0] : s < 45 ? [205, 20, 40] : [120, 40, 140];
    if (q) { d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 135; }
  }
  g.putImageData(im, 0, 0);
  return createImageBitmap(c);
}
export async function elevation(p) {
  for (const z of [13, 12, 11, 10]) {
    const n = 2 ** z, fx = (p[0] + 180) / 360 * n, s = Math.sin(p[1] * Math.PI / 180), fy = (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, x = Math.floor(fx), y = Math.floor(fy);
    try {
      const t = await dem.manager.fetchAndParseTile(z, x, y, new AbortController());
      return t.data[Math.min(t.height - 1, Math.floor((fy - y) * t.height)) * t.width + Math.min(t.width - 1, Math.floor((fx - x) * t.width))];
    } catch { /* nächstgröbere Stufe */ }
  }
  return null;
}
export async function addHeights(coords) {
  const out = [];
  for (const p of coords) out.push(p[2] != null ? p : await elevation(p).then(e => e == null ? p : [p[0], p[1], Math.round(e)]));
  return out;
}
export function setupProtocols() {
  maplibregl.addProtocol('bk', async (rq, ac) => {
    const [src, z, x, y] = rq.url.slice(5).split('/'), [a, b, c] = [+z, +x, +y];
    if (src === 'slope') return { data: await slopeTile(a, b, c, ac) };
    return { data: await tile(src, a, b, c, ac.signal) };
  });
  maplibregl.addProtocol('glyph', async rq => {
    const [stack, range] = decodeURIComponent(rq.url.slice(8)).split('/');
    try { const r = await fetch(`fonts/${stack.split(',')[0].replaceAll(' ', '-')}/${range}.pbf`); return { data: r.ok ? await r.arrayBuffer() : new ArrayBuffer(0) }; }
    catch { return { data: new ArrayBuffer(0) }; }
  });
  dem.setupMaplibre(maplibregl);
}

// ---- Gebiete speichern ----
const tx = (lon, z) => Math.min(2 ** z - 1, Math.max(0, Math.floor((lon + 180) / 360 * 2 ** z)));
const ty = (lat, z) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return Math.min(2 ** z - 1, Math.max(0, Math.floor((.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z))); };
export function plan([[w, s], [e, n]], withDem = true) {
  const out = { vec: [], dem: [] };
  const add = (src, z0, z1, pad) => {
    for (let z = z0; z <= z1; z++) {
      const m = 2 ** z - 1, x0 = Math.max(0, tx(w, z) - pad), x1 = Math.min(m, tx(e, z) + pad), y0 = Math.max(0, ty(n, z) - pad), y1 = Math.min(m, ty(s, z) + pad);
      if (out[src].length + (x1 - x0 + 1) * (y1 - y0 + 1) > 20000) { out.tooBig = true; return; }
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out[src].push(`${src}/${z}/${x}/${y}`);
    }
  };
  add('vec', 0, VEC_MAX, 0); if (withDem) add('dem', 5, DEM_MAX, 1);
  // Nutzungsbedingungen von OpenFreeMap: je Download höchstens 3000 Kacheln
  if (out.vec.length > 3000 || out.dem.length > 3000) out.tooBig = true;
  return out;
}
async function savedKeys(except) {
  const s = new Set();
  for (const a of await db.all('areas')) if (a.id !== except) { const p = plan(a.bounds, a.dem); for (const k of [...p.vec, ...p.dem]) s.add(k); }
  return s;
}
export async function download(area, onProgress, signal) {
  const p = plan(area.bounds, area.dem), have = new Set(await db.keys('tiles')), list = [...p.vec, ...p.dem].filter(k => !have.has(k));
  let i = 0, done = 0, bytes = 0, vecBytes = 0, failed = 0, buf = [], limit = false, full = false;
  const flush = async () => { const b = buf; buf = []; if (b.length) try { await db.putMany('tiles', b); } catch { full = true; } };
  const worker = async () => {
    while (i < list.length && !signal.aborted && !limit && !full) {
      const k = list[i++], [src, z, x, y] = k.split('/'); let b = null;
      for (let t = 0; t < 3 && !b && !signal.aborted; t++) { try { b = await fromNet(src, +z, +x, +y, signal); } catch (e) { if (e.offline) { await new Promise(r => setTimeout(r, 1500)); } else await new Promise(r => setTimeout(r, 400 * (t + 1))); } }
      if (b) { buf.push([k, b]); bytes += b.byteLength; if (src === 'vec' && (vecBytes += b.byteLength) > 50e6) limit = true; } else failed++;
      done++; if (buf.length >= 40) await flush();
      onProgress(done, list.length, bytes);
    }
  };
  await Promise.all([1, 2, 3, 4].map(worker)); await flush();
  return { missing: failed + (list.length - done), bytes, limit, full, aborted: signal.aborted };
}
export async function areaState(a) { const p = plan(a.bounds, a.dem), have = new Set(await db.keys('tiles')), l = [...p.vec, ...p.dem]; return { total: l.length, have: l.filter(k => have.has(k)).length }; }
export async function removeArea(a) {
  const keep = await savedKeys(a.id), p = plan(a.bounds, a.dem);
  await db.delMany('tiles', [...p.vec, ...p.dem].filter(k => !keep.has(k))); await db.del('areas', a.id);
}
