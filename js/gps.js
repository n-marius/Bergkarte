// Ortung. Der GPS-Empfänger läuft nur so oft, wie es der gewählte Modus verlangt.
import { dist } from './geo.js';
export const gps = { mode: 'spar', every: 30, fast: null, fix: null, state: 'aus', error: '', onfix: null, onstate: null };
let watch = null, timer = null, busy = false, gen = 0, stream = null;
const OPT = { enableHighAccuracy: true, timeout: 25000, maximumAge: 2000 };
const setState = (s, e = '') => { gps.state = s; gps.error = e; gps.onstate?.(); };
function ok(p) {
  const c = p.coords, f = { p: [c.longitude, c.latitude], acc: c.accuracy, alt: c.altitude, altAcc: c.altitudeAccuracy, speed: c.speed, t: Math.min(Date.now(), p.timestamp || Date.now()) }, o = gps.fix;
  // Offensichtliche Ausreißer verwerfen: grob ungenau, obwohl gerade erst ein guter Wert vorlag
  if (o && f.t - o.t < 20000 && f.acc > 200 && o.acc < 50) return;
  if (f.speed == null && o && f.t > o.t && f.t - o.t < 180000) { const d = dist(o.p, f.p); f.speed = d > (o.acc + f.acc) / 2 ? d / ((f.t - o.t) / 1000) : 0; }
  gps.fix = f; setState('ok'); gps.onfix?.(f);
}
function bad(e) {
  if (e.code === 1) { stop(); setState('verboten', 'Ortung nicht erlaubt'); }
  else setState('sucht', e.code === 3 ? 'Kein Signal' : 'Ortung nicht verfügbar');
}
// Intervallbetrieb: Empfänger kurz einschalten, bis die Genauigkeit reicht (höchstens 12 s), dann aus
function burst() {
  if (busy || document.hidden) return; busy = true; if (!gps.fix) setState('sucht');
  const g = gen; let best = null, end;
  const fin = () => { clearTimeout(end); if (stream != null) navigator.geolocation.clearWatch(stream); stream = null; busy = false; if (g !== gen) return; if (best) ok(best); next(); };
  end = setTimeout(() => { if (best) fin(); else end = setTimeout(() => { setState('sucht', 'Kein Signal'); fin(); }, 18000); }, 12000);
  stream = navigator.geolocation.watchPosition(p => { if (Date.now() - p.timestamp > 15000) return; if (!best || p.coords.accuracy <= best.coords.accuracy) best = p; if (best.coords.accuracy <= 12) fin(); }, e => { if (e.code === 1) { clearTimeout(end); navigator.geolocation.clearWatch(stream); stream = null; busy = false; bad(e); } }, { ...OPT, maximumAge: 0 });
}
function next() { clearTimeout(timer); if (gps.mode === 'spar') timer = setTimeout(burst, Math.max(5, gps.fast ?? gps.every) * 1000); }
export const reschedule = () => { if (gps.mode === 'spar' && !busy && timer) next(); };
export function stop() {
  gen++; clearTimeout(timer); timer = null; busy = false;
  if (watch != null) navigator.geolocation.clearWatch(watch); if (stream != null) navigator.geolocation.clearWatch(stream);
  watch = stream = null; setState('aus');
}
export function start(mode = gps.mode) {
  stop(); gps.mode = mode;
  if (!navigator.geolocation) return setState('verboten', 'Dieses Gerät bietet keine Ortung');
  if (mode === 'aus') return;
  setState('sucht');
  if (mode === 'live') watch = navigator.geolocation.watchPosition(ok, bad, OPT); else burst();
}
export const once = () => { if (gps.mode === 'live' && watch != null) return; if (gps.mode === 'aus') gps.mode = 'einmal'; clearTimeout(timer); burst(); };
// Im Hintergrund friert iOS Web-Apps ein. Empfänger deshalb sauber abschalten und bei Rückkehr sofort neu messen.
document.addEventListener('visibilitychange', () => {
  if (gps.mode === 'aus' || gps.state === 'verboten') return;
  const m = gps.mode; if (document.hidden) { stop(); gps.mode = m; } else if (m !== 'einmal') start(m);
});
