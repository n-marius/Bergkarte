// Kartenstil. Vektorkarte in den Farben der klassischen OSM-Karte, Topo mit Höhenlinien und Schummerung.
import { dem, DEM_MAX } from './tiles.js';
const F = ['Noto Sans Regular'], FB = ['Noto Sans Bold'], FI = ['Noto Sans Italic'];
const NAME = ['coalesce', ['get', 'name:de'], ['get', 'name:latin'], ['get', 'name']];
const lin = (...a) => ['interpolate', ['exponential', 1.5], ['zoom'], ...a];
const cls = (...c) => ['match', ['get', 'class'], c, true, false];
const V = (id, type, layer, filter, paint, layout = {}, x = {}) => ({ id: 'v-' + id, type, source: 'vec', 'source-layer': layer, ...(filter ? { filter } : {}), paint, layout, ...x });
const text = (size, font = F) => ({ 'text-field': NAME, 'text-font': font, 'text-size': size, 'text-max-width': 8 });
const halo = (c, h = '#fff') => ({ 'text-color': c, 'text-halo-color': h, 'text-halo-width': 1.4 });
const road = (id, classes, color, cas, w, min) => [
  V(id + '-c', 'line', 'transportation', cls(...classes), { 'line-color': cas, 'line-width': lin(...w.map((v, i) => i % 2 ? v + 1.6 : v)) }, { 'line-join': 'round', 'line-cap': 'round' }, { minzoom: min }),
  V(id, 'line', 'transportation', cls(...classes), { 'line-color': color, 'line-width': lin(...w) }, { 'line-join': 'round', 'line-cap': 'round' }, { minzoom: min }),
];

const XC = ['match', ['get', 'k'], 'v', '#C8102E', 'b', '#C65102', '#1D7A3E'], XD = ['match', ['get', 'k'], 'v', '#FF5C74', 'b', '#FF9A4D', '#5FD08A'];
export function buildStyle() {
  const E = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
  return {
    version: 8, glyphs: 'glyph://{fontstack}/{range}',
    sources: {
      osm: { type: 'raster', tiles: ['bk://osm/{z}/{x}/{y}'], tileSize: 256, maxzoom: 19 },
      vec: { type: 'vector', tiles: ['bk://vec/{z}/{x}/{y}'], maxzoom: 14 },
      hill: { type: 'raster-dem', tiles: ['bk://dem/{z}/{x}/{y}'], tileSize: 256, maxzoom: DEM_MAX, encoding: 'terrarium' },
      cont: { type: 'vector', maxzoom: 15, tiles: [dem.contourProtocolUrl({ overzoom: 1, thresholds: { 11: [100, 500], 12: [50, 200], 13: [20, 100] }, elevationKey: 'ele', levelKey: 'level', contourLayer: 'c' })] },
      slope: { type: 'raster', tiles: ['bk://slope/{z}/{x}/{y}'], tileSize: 256, minzoom: 10, maxzoom: DEM_MAX },
      areas: E, lines: E, stages: E, points: E, acc: E, rec: E, draft: E, box: E, dist: E, netz: E, drohnen: E,
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#F2EFE9' } },
      V('lc-farm', 'fill', 'landcover', cls('farmland'), { 'fill-color': '#EEF0D5' }),
      V('lc-grass', 'fill', 'landcover', cls('grass'), { 'fill-color': '#D3E8B4' }),
      V('lc-wood', 'fill', 'landcover', cls('wood'), { 'fill-color': '#ADD19E' }),
      V('lc-wet', 'fill', 'landcover', cls('wetland'), { 'fill-color': '#CFE3D6' }),
      V('lc-rock', 'fill', 'landcover', cls('rock'), { 'fill-color': '#DDD8D0' }),
      V('lc-sand', 'fill', 'landcover', cls('sand'), { 'fill-color': '#F5E9C6' }),
      V('lu', 'fill', 'landuse', cls('residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail'), { 'fill-color': '#E0DFDF' }),
      V('lc-ice', 'fill', 'landcover', cls('ice'), { 'fill-color': '#DDECEC' }),
      V('lc-ice-l', 'line', 'landcover', cls('ice'), { 'line-color': '#7DB8CF', 'line-width': 1, 'line-dasharray': [4, 2] }, {}, { minzoom: 9 }),
      V('water', 'fill', 'water', null, { 'fill-color': '#AAD3DF' }),
      { id: 'topo-hill', type: 'hillshade', source: 'hill', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': .42, 'hillshade-shadow-color': '#4A4238', 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#6B6256' } },
      { id: 'topo-cont', type: 'line', source: 'cont', 'source-layer': 'c', minzoom: 11, layout: { visibility: 'none' }, paint: { 'line-color': '#A8693A', 'line-opacity': ['match', ['get', 'level'], 1, .85, .5], 'line-width': ['match', ['get', 'level'], 1, 1.2, .6] } },
      V('ww', 'line', 'waterway', null, { 'line-color': '#7FBBD0', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .5, 13, ['match', ['get', 'class'], 'river', 2.4, 1.1], 17, ['match', ['get', 'class'], 'river', 7, 3]] }, { 'line-cap': 'round' }),
      V('bnd', 'line', 'boundary', ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], { 'line-color': '#AC46AC', 'line-opacity': .55, 'line-width': ['match', ['get', 'admin_level'], 2, 1.6, .7], 'line-dasharray': [6, 3] }),
      V('bld', 'fill', 'building', null, { 'fill-color': '#D9D0C9', 'fill-outline-color': '#B8A99C' }, {}, { minzoom: 13 }),
      { id: 'osm', type: 'raster', source: 'osm', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },
      { id: 'slope', type: 'raster', source: 'slope', minzoom: 10, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-opacity': .8 } },
      V('path', 'line', 'transportation', cls('path'), { 'line-color': '#C2410C', 'line-width': lin(11, .7, 15, 1.7, 18, 3), 'line-dasharray': [2.5, 1.5] }, {}, { minzoom: 11 }),
      V('track', 'line', 'transportation', cls('track'), { 'line-color': '#8F5B1E', 'line-width': lin(11, .8, 15, 1.8, 18, 4), 'line-dasharray': [6, 2] }, {}, { minzoom: 11 }),
      ...road('minor', ['minor', 'service', 'busway', 'raceway'], '#FFFFFF', '#BBB4AC', [11, .6, 14, 3, 18, 14], 12),
      ...road('tert', ['tertiary'], '#FFFFFF', '#A8A098', [9, .6, 14, 4.5, 18, 18], 9),
      ...road('sec', ['secondary'], '#F7FABF', '#A5A75A', [8, .7, 14, 5, 18, 20], 8),
      ...road('prim', ['primary'], '#FCD6A4', '#B98A4A', [7, .8, 14, 6, 18, 22], 7),
      ...road('trunk', ['trunk'], '#F9B29C', '#C0684C', [6, .8, 14, 6.5, 18, 24], 6),
      ...road('mway', ['motorway'], '#E892A2', '#B8405A', [5, .8, 14, 7, 18, 26], 5),
      V('rail', 'line', 'transportation', cls('rail', 'transit'), { 'line-color': '#777', 'line-width': 1.4, 'line-dasharray': [5, 3] }, {}, { minzoom: 11 }),
      V('lift', 'line', 'transportation', cls('aerialway'), { 'line-color': '#444', 'line-width': 1.2, 'line-dasharray': [8, 2, 1, 2] }, {}, { minzoom: 12 }),
      { id: 'topo-clab', type: 'symbol', source: 'cont', 'source-layer': 'c', minzoom: 12, filter: ['==', ['get', 'level'], 1], layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'ele']], 'text-font': F, 'text-size': 10, 'symbol-spacing': 260 }, paint: { 'text-color': '#7E4A22', 'text-halo-color': '#F6F2EA', 'text-halo-width': 1.4 } },
      V('ww-n', 'symbol', 'waterway', ['has', 'name'], halo('#2F6F8C'), { ...text(11, FI), 'symbol-placement': 'line', 'symbol-spacing': 400 }, { minzoom: 12 }),
      V('road-n', 'symbol', 'transportation_name', ['has', 'name'], halo('#333'), { ...text(11), 'symbol-placement': 'line', 'symbol-spacing': 350 }, { minzoom: 13 }),
      V('road-r', 'symbol', 'transportation_name', ['all', ['has', 'ref'], cls('motorway', 'trunk', 'primary', 'secondary')], halo('#5B4632'), { 'text-field': ['get', 'ref'], 'text-font': FB, 'text-size': 10, 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-rotation-alignment': 'viewport' }, { minzoom: 8, maxzoom: 15 }),
      V('water-n', 'symbol', 'water_name', null, halo('#2F6F8C', '#E3F1F5'), text(['interpolate', ['linear'], ['zoom'], 3, 11, 14, 13], FI)),
      V('poi', 'symbol', 'poi', ['any', cls('lodging', 'campsite', 'shelter', 'parking', 'bus', 'railway', 'hospital', 'attraction', 'castle', 'information'), ['match', ['get', 'subclass'], ['alpine_hut', 'wilderness_hut', 'shelter', 'camp_site', 'viewpoint', 'drinking_water', 'picnic_site'], true, false]], halo('#734A08'), { ...text(10.5), 'text-optional': true }, { minzoom: 13 }),
      V('peak', 'symbol', 'mountain_peak', null, halo('#6B3F14'), { 'text-field': ['concat', '▲\n', ['coalesce', NAME, ''], ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']], 'text-font': F, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 9.5, 14, 11.5], 'text-max-width': 9, 'text-line-height': 1.05 }, { minzoom: 8 }),
      V('place-s', 'symbol', 'place', cls('village', 'hamlet', 'suburb', 'isolated_dwelling', 'neighbourhood', 'quarter', 'island'), halo('#333'), text(['interpolate', ['linear'], ['zoom'], 9, 10, 15, 14]), { minzoom: 9 }),
      V('place-t', 'symbol', 'place', cls('city', 'town'), halo('#1A1A1A'), text(['interpolate', ['linear'], ['zoom'], 5, 11, 13, 18]), { minzoom: 5 }),
      V('place-c', 'symbol', 'place', cls('country', 'continent'), halo('#5B2A5B'), text(12, FB), { maxzoom: 7 }),
      // Zusatzebenen: Handyempfang und Drohnenzonen
      { id: 'x-netz', type: 'fill', source: 'netz', layout: { visibility: 'none' }, paint: { 'fill-color': '#5A2A6E', 'fill-antialias': false, 'fill-opacity': ['match', ['get', 'k'], 'kein', .42, .16] } },
      { id: 'x-drohnen', type: 'fill', source: 'drohnen', layout: { visibility: 'none' }, paint: { 'fill-color': XC, 'fill-opacity': .2 } },
      { id: 'x-drohnen-l', type: 'line', source: 'drohnen', layout: { visibility: 'none' }, paint: { 'line-color': XC, 'line-width': 1.6 } },
      { id: 'x-drohnen-n', type: 'symbol', source: 'drohnen', minzoom: 9, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': F, 'text-size': 11, 'text-max-width': 9 }, paint: { 'text-color': '#5B1420', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } },
      // eigene Inhalte
      { id: 'u-area', type: 'fill', source: 'areas', filter: ['all', ['!=', ['get', 'hz'], 1], ['!=', ['get', 'type'], 'rahmen']], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .16 } },
      { id: 'u-area-h', type: 'fill', source: 'areas', filter: ['==', ['get', 'hz'], 1], paint: { 'fill-pattern': ['concat', 'h-', ['get', 'type']] } },
      { id: 'u-area-l', type: 'line', source: 'areas', filter: ['!=', ['get', 'type'], 'rahmen'], paint: { 'line-color': ['get', 'color'], 'line-width': 2 }, layout: { 'line-join': 'round' } },
      { id: 'u-frame', type: 'line', source: 'areas', filter: ['==', ['get', 'type'], 'rahmen'], paint: { 'line-color': ['get', 'color'], 'line-width': 2.2, 'line-dasharray': [6, 2, 1, 2] }, layout: { 'line-join': 'round' } },
      { id: 'u-frame-n', type: 'symbol', source: 'areas', minzoom: 10, filter: ['==', ['get', 'type'], 'rahmen'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': 'Einträge bis hier', 'text-font': F, 'text-size': 11, 'text-offset': [0, -.9] }, paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
      { id: 'u-line-c', type: 'line', source: 'lines', filter: ['!=', ['get', 'type'], 'alternative'], paint: { 'line-color': '#fff', 'line-width': 6 }, layout: { 'line-join': 'round' } },
      { id: 'u-line', type: 'line', source: 'lines', filter: ['==', ['get', 'solid'], 1], paint: { 'line-color': ['get', 'color'], 'line-width': 2.6 }, layout: { 'line-join': 'round' } },
      { id: 'u-line-d', type: 'line', source: 'lines', filter: ['all', ['!=', ['get', 'solid'], 1], ['!=', ['get', 'type'], 'alternative']], paint: { 'line-color': ['get', 'color'], 'line-width': 3.5, 'line-dasharray': [2, 1] }, layout: { 'line-join': 'round' } },
      { id: 'u-alt-c', type: 'line', source: 'lines', filter: ['==', ['get', 'type'], 'alternative'], paint: { 'line-color': '#fff', 'line-width': 6, 'line-opacity': .7 }, layout: { 'line-join': 'round' } },
      { id: 'u-alt', type: 'line', source: 'lines', filter: ['==', ['get', 'type'], 'alternative'], paint: { 'line-color': ['get', 'color'], 'line-width': 3.6, 'line-dasharray': [2.4, 1.8] }, layout: { 'line-join': 'round' } },
      { id: 'u-alt-n', type: 'symbol', source: 'lines', minzoom: 11, filter: ['==', ['get', 'type'], 'alternative'], layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'name'], 'text-font': FB, 'text-size': 11, 'text-offset': [0, -1] }, paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
      { id: 'u-rec', type: 'line', source: 'rec', paint: { 'line-color': '#0A5FD0', 'line-width': 3, 'line-dasharray': [1, 1.2] }, layout: { 'line-join': 'round' } },
      { id: 'u-stage-c', type: 'line', source: 'stages', paint: { 'line-color': '#fff', 'line-width': 7 }, layout: { 'line-join': 'round', 'line-cap': 'round' } },
      { id: 'u-stage', type: 'line', source: 'stages', paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['==', ['get', 'active'], 1], 5, 3.6] }, layout: { 'line-join': 'round', 'line-cap': 'round' } },
      { id: 'u-stage-n', type: 'symbol', source: 'stages', minzoom: 9, layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': FB, 'text-size': 12, 'text-offset': [0, -1] }, paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#fff', 'text-halo-width': 2 } },
      { id: 'u-acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#0A5FD0', 'fill-opacity': .12, 'fill-outline-color': '#0A5FD0' } },
      { id: 'u-point', type: 'symbol', source: 'points', layout: { 'icon-image': ['concat', 't-', ['get', 'type']], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, .55, 13, .85, 16, 1.05], 'text-field': ['step', ['zoom'], '', 13, ['get', 'name']], 'text-font': FB, 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 1.2], 'text-optional': true, 'text-max-width': 10, 'symbol-sort-key': ['case', ['==', ['get', 'hz'], 1], 1, 0] }, paint: { 'text-color': '#1B2A38', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
      { id: 'u-dist', type: 'symbol', source: 'dist', minzoom: 11, layout: { 'text-field': ['get', 't'], 'text-font': FB, 'text-size': 10.5, 'text-anchor': 'bottom', 'text-offset': [0, -1.15], 'symbol-sort-key': ['get', 'd'] }, paint: { 'text-color': '#8A0F22', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
      { id: 'u-box', type: 'line', source: 'box', paint: { 'line-color': '#0A5FD0', 'line-width': 2, 'line-dasharray': [3, 2] } },
      { id: 'u-draft-f', type: 'fill', source: 'draft', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#0A5FD0', 'fill-opacity': .15 } },
      { id: 'u-draft', type: 'line', source: 'draft', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#0A5FD0', 'line-width': 3 } },
      { id: 'u-draft-p', type: 'circle', source: 'draft', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['==', ['get', 'sel'], 1], 9, 6], 'circle-color': ['case', ['==', ['get', 'sel'], 1], '#0A5FD0', '#fff'], 'circle-stroke-color': '#0A5FD0', 'circle-stroke-width': 2.5 } },
    ],
  };
}
// Welche Ebenen gehören zu welcher Karte? Nicht sichtbare Quellen laden nichts.
export function showBase(map, base, slope, useVector, dark, extra = {}) {
  const vis = id => {
    if (id === 'bg' || id.startsWith('u-')) return true;
    if (id.startsWith('x-')) return !!extra[id.split('-')[1]];
    if (id === 'slope') return slope;
    if (id === 'osm') return base === 'karte' && !useVector;
    if (id.startsWith('topo-')) return base === 'topo';
    return base === 'topo' || (base === 'karte' && useVector);
  };
  for (const l of map.getStyle().layers) { const v = vis(l.id) ? 'visible' : 'none'; if ((map.getLayoutProperty(l.id, 'visibility') || 'visible') !== v) map.setLayoutProperty(l.id, 'visibility', v); }
  map.setPaintProperty('bg', 'background-color', dark ? '#000000' : base === 'ohne' ? '#F7F8F8' : '#F2EFE9');
}

// Dunkle Karte: echtes Schwarz als Grund, denn schwarze OLED-Pixel sind aus
const L = '#C3CCD2', DARK = {
  'v-lc-farm': { 'fill-color': '#0D0E06' }, 'v-lc-grass': { 'fill-color': '#081006' }, 'v-lc-wood': { 'fill-color': '#0A1C0C' }, 'v-lc-wet': { 'fill-color': '#07140F' }, 'v-lc-rock': { 'fill-color': '#0C0B0A' }, 'v-lc-sand': { 'fill-color': '#12100A' },
  'v-lu': { 'fill-color': '#121314' }, 'v-lc-ice': { 'fill-color': '#0A1A21' }, 'v-lc-ice-l': { 'line-color': '#3F8299' }, 'v-water': { 'fill-color': '#0A2C3C' }, 'v-ww': { 'line-color': '#2F7C99' }, 'v-bnd': { 'line-color': '#B06AB0' }, 'v-bld': { 'fill-color': '#26282A', 'fill-outline-color': '#3C4043' },
  'topo-hill': { 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#4C5358', 'hillshade-accent-color': '#000000' }, 'topo-cont': { 'line-color': '#B07A4A' }, 'topo-clab': { 'text-color': '#D9A877', 'text-halo-color': '#000' },
  'v-path': { 'line-color': '#FF9B62' }, 'v-track': { 'line-color': '#C79A5C' }, 'v-rail': { 'line-color': '#8A8F93' }, 'v-lift': { 'line-color': '#AEB5BA' },
  'u-line-c': { 'line-color': '#000' }, 'u-stage-c': { 'line-color': '#000' }, 'u-stage-n': { 'text-halo-color': '#000' }, 'u-rec': { 'line-color': '#6BA8FF' }, 'u-acc': { 'fill-color': '#6BA8FF', 'fill-opacity': .2, 'fill-outline-color': '#6BA8FF' }, 'u-point': { 'text-color': '#F1F4F6', 'text-halo-color': '#000' }, 'u-area': { 'fill-opacity': .2 },
  'x-netz': { 'fill-color': '#B79CFF', 'fill-opacity': ['match', ['get', 'k'], 'kein', .4, .15] }, 'x-drohnen': { 'fill-color': XD }, 'x-drohnen-l': { 'line-color': XD }, 'x-drohnen-n': { 'text-color': '#F1D6DA', 'text-halo-color': '#000' },
  'u-frame-n': { 'text-halo-color': '#000' }, 'u-alt-c': { 'line-color': '#000' }, 'u-alt-n': { 'text-halo-color': '#000' }, 'u-dist': { 'text-color': '#FFC2CC', 'text-halo-color': '#000' },
  'u-box': { 'line-color': '#6BA8FF' }, 'u-draft-f': { 'fill-color': '#6BA8FF', 'fill-opacity': .22 }, 'u-draft': { 'line-color': '#6BA8FF' },
};
for (const [k, c] of [['minor', '#5B646B'], ['tert', '#6B757C'], ['sec', '#8B8D55'], ['prim', '#A67B45'], ['trunk', '#A9654E'], ['mway', '#A8566A']]) { DARK[`v-${k}`] = { 'line-color': c }; DARK[`v-${k}-c`] = { 'line-color': '#000' }; }
for (const [k, c] of [['ww-n', '#7FC0D8'], ['water-n', '#7FC0D8'], ['road-n', L], ['road-r', '#D8C3A4'], ['poi', '#E0B36A'], ['peak', '#E8B88A'], ['place-s', L], ['place-t', '#F1F4F6'], ['place-c', '#D6A9D6']]) DARK[`v-${k}`] = { 'text-color': c, 'text-halo-color': '#000' };
let light, now = false;
export function paintMap(map, dark) {
  if (dark === now) return; now = dark;
  light ||= Object.fromEntries(buildStyle().layers.map(l => [l.id, l.paint || {}]));
  for (const [id, p] of Object.entries(DARK)) for (const k of Object.keys(p)) map.setPaintProperty(id, k, dark ? p[k] : light[id][k]);
}
