import { ICONS } from './icons.js';
// Feste Zuordnung: Dreieck = Gefahr, Kreis = Ort. Farbe nach Art der Gefahr.
const ROT = '#C8102E', ORANGE = '#C65102', BLAU = '#0B6E99', VIOLETT = '#7A2E8E', BRAUN = '#7A5230', GRAU = '#4A5560', GRUEN = '#1D7A3E', TINTE = '#1B2A38';
const T = (id, name, group, color, icon, hazard = false) => ({ id, name, group, color, icon, hazard });
export const TYPES = [
  T('lawine', 'Lawinenhang', 'Schnee und Eis', ROT, 'lawine', true),
  T('wechte', 'Wechte', 'Schnee und Eis', ROT, 'wechte', true),
  T('spalte', 'Gletscherspalten', 'Schnee und Eis', ROT, 'spalte', true),
  T('rinne', 'Rinne, Triebschnee', 'Schnee und Eis', ORANGE, 'rinne', true),
  T('eis', 'Vereiste Stelle', 'Schnee und Eis', BLAU, 'eis', true),
  T('see', 'See, Seeeis', 'Schnee und Eis', BLAU, 'see', true),
  T('absturz', 'Absturzkante, Schlucht', 'Gelände', ROT, 'absturz', true),
  T('steil', 'Steilhang', 'Gelände', ORANGE, 'steil', true),
  T('steinschlag', 'Steinschlag', 'Gelände', ORANGE, 'steinschlag', true),
  T('block', 'Blockwerk, Geröll', 'Gelände', BRAUN, 'block', true),
  T('furt', 'Bach, Furt', 'Gelände', BLAU, 'furt', true),
  T('sumpf', 'Sumpf, Schneematsch', 'Gelände', BRAUN, 'sumpf', true),
  T('sicht', 'Orientierung schwierig', 'Wetter', GRAU, 'sicht', true),
  T('wind', 'Windexponiert', 'Wetter', GRAU, 'wind', true),
  T('gewitter', 'Gewitterexponiert', 'Wetter', VIOLETT, 'gewitter', true),
  T('heiss', 'Heiße Quelle, heißer Boden', 'Vulkanismus', VIOLETT, 'heiss', true),
  T('gas', 'Vulkangas', 'Vulkanismus', VIOLETT, 'gas', true),
  T('vulkan', 'Vulkanische Aktivität', 'Vulkanismus', VIOLETT, 'vulkan', true),
  T('sperr', 'Sperrzone', 'Sonstige Gefahren', ROT, 'sperr', true),
  T('tiere', 'Tiere, Herdenschutz', 'Sonstige Gefahren', BRAUN, 'tiere', true),
  T('gefahr', 'Andere Gefahr', 'Sonstige Gefahren', ROT, 'gefahr', true),
  T('weg', 'Wegpunkt', 'Tour', TINTE, 'weg'),
  T('start', 'Start', 'Tour', GRUEN, 'start'),
  T('ziel', 'Ziel', 'Tour', TINTE, 'ziel'),
  T('umkehr', 'Umkehrpunkt', 'Tour', ORANGE, 'umkehr'),
  T('treff', 'Treffpunkt', 'Tour', TINTE, 'treff'),
  T('korridor', 'Korridor', 'Tour', GRUEN, 'weg'),
  T('alternative', 'Alternativroute', 'Tour', VIOLETT, 'weg'),
  T('rahmen', 'Erfasstes Gebiet', 'Tour', GRAU, 'weg'),
  T('lager', 'Lagerplatz', 'Unterkunft und Versorgung', GRUEN, 'lager'),
  T('huette', 'Hütte', 'Unterkunft und Versorgung', GRUEN, 'huette'),
  T('schutz', 'Biwak, Schutzraum', 'Unterkunft und Versorgung', GRUEN, 'schutz'),
  T('wasser', 'Trinkwasser', 'Unterkunft und Versorgung', BLAU, 'wasser'),
  T('depot', 'Depot', 'Unterkunft und Versorgung', BRAUN, 'depot'),
  T('gipfel', 'Gipfel', 'Orte', BRAUN, 'gipfel'),
  T('pass', 'Pass, Sattel', 'Orte', BRAUN, 'pass'),
  T('aussicht', 'Aussicht', 'Orte', TINTE, 'aussicht'),
  T('denkmal', 'Sehenswürdigkeit', 'Orte', TINTE, 'denkmal'),
  T('foto', 'Fotostelle', 'Orte', TINTE, 'foto'),
  T('bruecke', 'Brücke, Übergang', 'Orte', TINTE, 'bruecke'),
  T('schneefeld', 'Schneefeld', 'Orte', BLAU, 'eis'),
  T('parken', 'Parkplatz', 'Anreise und Hilfe', TINTE, 'parken'),
  T('halt', 'Haltestelle', 'Anreise und Hilfe', TINTE, 'halt'),
  T('empfang', 'Handyempfang', 'Anreise und Hilfe', GRUEN, 'empfang'),
  T('hilfe', 'Rettung, Erste Hilfe', 'Anreise und Hilfe', GRUEN, 'hilfe'),
];
export const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
export const typeOf = id => TYPE[id] || TYPE.weg;

const TRI = 'M12 1.6 23 21.2H1Z';
export function typeSvg(id, size = 28) {
  const t = typeOf(id), p = ICONS[t.icon];
  return t.hazard
    ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRI}" fill="${t.color}" stroke="${t.color}" stroke-width="1.6" stroke-linejoin="round"/><path d="${p}" fill="#fff" transform="translate(5.7 7.4) scale(.525)"/></svg>`
    : `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${t.color}"/><path d="${p}" fill="#fff" transform="translate(4.5 4.5) scale(.625)"/></svg>`;
}
export const uiIcon = (n, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${ICONS['u_' + n]}"/></svg>`;

// Symbole als Bilddaten für die Karte (30 px bei dreifacher Auflösung)
export function addTypeImages(map) {
  const S = 96, k = S / 26;
  for (const t of TYPES) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(k, k); g.translate(1, 1); g.lineJoin = 'round';
    const shape = t.hazard ? new Path2D(TRI) : new Path2D('M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22Z');
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(shape);
    g.fillStyle = t.color; g.fill(shape);
    if (t.hazard) { g.strokeStyle = t.color; g.lineWidth = 1; g.stroke(shape); }
    g.fillStyle = '#fff';
    if (t.hazard) { g.translate(5.7, 7.4); g.scale(.525, .525); } else { g.translate(4.5, 4.5); g.scale(.625, .625); }
    g.fill(new Path2D(ICONS[t.icon]));
    map.addImage('t-' + t.id, g.getImageData(0, 0, S, S), { pixelRatio: 3.2 });
    // Schraffur für Gefahrenflächen, damit sie auch ohne Farbe erkennbar sind
    if (t.hazard) {
      const h = document.createElement('canvas'); h.width = h.height = 24; const q = h.getContext('2d', { willReadFrequently: true });
      q.fillStyle = t.color; q.globalAlpha = .16; q.fillRect(0, 0, 24, 24); q.globalAlpha = .75; q.strokeStyle = t.color; q.lineWidth = 3;
      for (const o of [-24, 0, 24]) { q.beginPath(); q.moveTo(o - 4, 28); q.lineTo(o + 28, -4); q.stroke(); }
      map.addImage('h-' + t.id, q.getImageData(0, 0, 24, 24), { pixelRatio: 2 });
    }
  }
}
