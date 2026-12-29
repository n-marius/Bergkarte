// Touren aus dem Ordner touren/ im Repo. Dieses Modul lädt und gleicht ab, gespeichert wird in app.js.
import { parseGpx } from './gpx.js';
const hash = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const itemHash = i => hash(JSON.stringify([i.kind, i.type, i.name, i.note || '', i.coords, i.holes || 0, i.radius || 0]));
const stageHash = l => hash(JSON.stringify(l.map(s => [s.name, s.coords])));
const get = u => fetch(`touren/${u}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout?.(20000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r; });
export const loadIndex = async () => { const l = (await (await get('index.json')).json()).touren; if (!Array.isArray(l)) throw new Error('Verzeichnis ungültig'); return l; };
// Lädt die GPX-Datei und prüft sie gegen die Prüfsumme im Verzeichnis. Halb veröffentlichte Stände werden so nie übernommen.
export async function loadTour(e) {
  const buf = await (await get(encodeURIComponent(e.datei))).arrayBuffer();
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (!sum.startsWith(e.pruef)) throw new Error('Prüfsumme');
  const p = parseGpx(new TextDecoder().decode(buf)); if (!p.list.some(x => x.as === 'stage')) throw new Error('Keine Tagesabschnitte');
  return p;
}
// Neue Fassung mit dem Stand auf dem Gerät zusammenführen. Eigene Einträge und eigene Änderungen bleiben erhalten.
export function merge(old, items, parsed, e, fresh) {
  const id = old?.id || 'r:' + e.datei, was = new Set(old?.repo.ids || []), mine = items.filter(i => i.tour === id || i.repo === e.datei), byKey = new Map(mine.filter(i => i.repo === e.datei).map(i => [i.id, i]));
  const next = [], ids = [], seen = {};
  for (const x of parsed.list) if (x.as === 'item') {
    const hs = itemHash(x.item); seen[hs] = (seen[hs] || 0) + 1; const k = `${id}#${hs}${seen[hs] > 1 ? '-' + seen[hs] : ''}`; ids.push(k);
    if (was.has(k)) continue; // unverändert: Stand auf dem Gerät behalten, auch wenn dort geändert, ausgeblendet oder gelöscht
    next.push({ ...x.item, id: k, tour: id, repo: e.datei, h: hs });
  }
  const keep = new Set(ids), del = [], own = [];
  for (const [k, i] of byKey) if (!keep.has(k)) { if (itemHash(i) === i.h) del.push(k); else { const { repo, h, ...rest } = i; own.push({ ...rest, id: fresh() }); del.push(k); } }
  const stages = parsed.list.filter(x => x.as === 'stage').map((x, n) => ({ ...x.stage, id: `${id}#tag${n + 1}` })), sh = stageHash(stages);
  const changed = old && stageHash(old.stages) !== old.repo.sh;
  const copy = changed && sh !== old.repo.sh ? { id: fresh(), name: old.name + ' (eigene Fassung)', color: old.color, visible: false, stages: old.stages.map(s => ({ ...s, id: fresh() })) } : null;
  const tour = { ...(old || {}), id, name: old && old.name !== old.repo.name ? old.name : parsed.name || e.name, stages: changed && sh === old.repo.sh ? old.stages : stages, repo: { datei: e.datei, pruef: e.pruef, stand: e.stand, name: parsed.name || e.name, ids, sh } };
  return { tour, put: [...next, ...own], del, copy };
}
