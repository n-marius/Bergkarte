// Warnmodus. Rechnet vorsichtig: Die Ungenauigkeit der Ortung wird vom Abstand abgezogen.
import { distTo, nearestOnLine, fmtM } from './geo.js';
import { typeOf } from './types.js';
export const warn = { on: false, level: 0, list: [], near: null, sound: true, snooze: 0, lostSince: 0, off: 75 };
let ctx, lastTone = 0, lastKey = '';
export function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch { /* ohne Ton */ }
}
export async function tone(kind = 2) {
  if (!ctx) return;
  try { if (ctx.state !== 'running') await ctx.resume(); } catch { return; }
  const seq = kind === 2 ? [[988, 0], [740, .18], [988, .36], [740, .54], [988, .72], [740, .9]] : kind === 1 ? [[784, 0], [784, .28]] : [[440, 0], [330, .3]];
  for (const [f, t] of seq) { const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t + .02; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.5, s + .01); g.gain.setValueAtTime(.5, s + .13); g.gain.linearRampToValueAtTime(0, s + .16); o.connect(g).connect(ctx.destination); o.start(s); o.stop(s + .18); }
}
// Liefert Warnungen zu einer Position. level 2 = im Gefahrenbereich oder unmittelbar davor, 1 = Annäherung
export function evaluate(fix, items, stage, offLimit) {
  const res = [], acc = Math.min(fix.acc || 0, 100); let near = null; const cor = [];
  for (const it of items) {
    if (it.type === 'korridor' && it.kind === 'area') { cor.push(it); continue; }
    if (!it.warn || !typeOf(it.type).hazard) continue;
    const d = distTo(fix.p, it), e = d - acc;
    if (!near || d < near.d) near = { d, it };
    if (e <= it.warn) res.push({ key: it.id, d, it, level: d <= 0 || e <= it.warn * .25 ? 2 : 1, text: d <= 0 ? `${it.name}: Du bist im Gefahrenbereich` : `${it.name}: noch ${fmtM(d)}` });
  }
  if (cor.length) {
    const d = Math.min(...cor.map(c => distTo(fix.p, c)));
    // Weit entfernt (z. B. Anreise) ist kein Verlassen des Korridors
    if (d > acc && d < 3000) res.push({ key: 'kor', d, level: d > acc + 100 ? 2 : 1, text: `Außerhalb des Korridors, ${fmtM(d)} vom Rand` });
  }
  if (stage && offLimit) { const d = nearestOnLine(fix.p, stage.coords).d; if (d - acc > offLimit && d < 5000) res.push({ key: 'off', d, level: 1, text: `${fmtM(d)} neben der Route` }); }
  res.sort((a, b) => b.level - a.level || a.d - b.d);
  return { list: res, near };
}
// Je näher an einer Gefahr, desto häufiger messen. Angenommen werden 2 m/s Gehgeschwindigkeit.
export function interval(near, list, fix) {
  if (list.length) return 5;
  if (!near) return null;
  const free = near.d - near.it.warn - Math.min(fix.acc || 0, 100);
  return Math.round(Math.max(5, Math.min(60, free / 2 / 2)));
}
export function signal(list) {
  const lv = list[0]?.level || 0, key = list.filter(l => l.level === lv).map(l => l.key).sort().join(), now = Date.now(), rise = lv > warn.level || (lv && key !== lastKey);
  warn.level = lv; lastKey = key;
  if (!lv || !warn.sound || (now < warn.snooze && !rise)) return;
  if (rise || now - lastTone > (lv === 2 ? 20000 : 90000)) { lastTone = now; tone(lv); }
}
export function resetWarn() { warn.level = 0; warn.list = []; warn.near = null; warn.snooze = 0; lastKey = ''; lastTone = 0; }
