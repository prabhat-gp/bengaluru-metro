// Places and station exits with their signs: OpenStreetMap, read from OpenFreeMap map tiles -> pois.json in the current folder.
//
//   copy this file into an empty folder, then:  npm i @mapbox/vector-tile pbf  &&  node get_places.mjs WORK
//
// WORK/gtfs says where the stations and lines are: close to them the detailed tiles are read, elsewhere the coarse ones.
import fs from 'fs'; import { VectorTile } from '@mapbox/vector-tile'; import * as Pbf from 'pbf';
const G = process.argv[2] + '/gtfs/', Reader = Pbf.PbfReader || Pbf.default, tiles = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
const X = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), Y = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z) };

const want = new Set(), near = [], d = .0035; for (let x = X(77.32, 12); x <= X(77.84, 12); x++) for (let y = Y(13.27, 12); y <= Y(12.65, 12); y++) want.add(`12/${x}/${y}`);
for (const r of fs.readFileSync(G + 'stops.txt', 'utf8').split('\n').slice(1)) { const m = r.match(/,(1[23]\.\d+),(77\.\d+),1,/); if (m) near.push([+m[1], +m[2]]) }
for (const r of fs.readFileSync(G + 'shapes.txt', 'utf8').split('\n').slice(1)) { const p = r.split(','); if (p[1]) near.push([+p[1], +p[2]]) }
for (const [a, o] of near) for (const i of [-d, d]) for (const j of [-d, d]) want.add(`14/${X(o + j, 14)}/${Y(a + i, 14)}`);

const queue = [...want]; let failed = 0; // tiles already in the folder are not fetched again
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) { const k = queue.pop(), f = k.replaceAll('/', '_') + '.pbf'; if (fs.existsSync(f)) continue; const [z, x, y] = k.split('/'); try { const r = await fetch(tiles.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw r.status; fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())) } catch { failed++ } } }));
if (failed) { console.log(failed, 'of', want.size, 'tiles failed: run it again'); process.exit(1) }

const out = [];
for (const f of fs.readdirSync('.').filter(f => f.endsWith('.pbf'))) { const [z, x, y] = f.replace('.pbf', '').split('_').map(Number), t = new VectorTile(new Reader(fs.readFileSync(f)));
  for (const name of ['poi', 'place']) { const L = t.layers[name]; for (let i = 0; L && i < L.length; i++) { const F = L.feature(i), p = F.properties, g = F.loadGeometry()[0][0], n = 2 ** z, e = L.extent, title = p['name:en'] || p['name:latin'] || p.name; if (!title || g.x < 0 || g.y < 0 || g.x >= e || g.y >= e) continue;
    out.push([name, z, p.class, p.subclass || '', title, +(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + g.y / e) / n))) * 180 / Math.PI).toFixed(5), +((x + g.x / e) / n * 360 - 180).toFixed(5), p.rank || 0]) } } }
fs.writeFileSync('pois.json', JSON.stringify(out)); console.log(want.size, 'tiles,', out.length, 'names, of which', out.filter(o => o[3] == 'subway_entrance').length, 'station exits');
