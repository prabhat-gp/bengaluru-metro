// Parks, forests, lakes, campuses, runways and place names for the drawn map: OpenStreetMap, from the map tiles of OpenFreeMap
//
//   npm install --no-save @mapbox/vector-tile@3 pbf@5
//   node tools/get_map.mjs TILES
//
// Writes the tiles and map_shapes.json into TILES, an empty folder.
import { readFileSync, writeFileSync } from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { fetchTiles, fileOf, openFreeMap, tilesOf, toX, toZ } from './tiles.mjs';

const [folder] = process.argv.slice(2),
  AREA = [77.3, 12.62, 77.9, 13.3], // west, south, east, north
  ZOOM = 12,
  KINDS = {
    landcover: { grass: 'grass', wood: 'wood', wetland: 'grass' },
    landuse: {
      cemetery: 'grass',
      stadium: 'grass',
      pitch: 'grass',
      zoo: 'park',
      university: 'campus',
      college: 'campus',
      military: 'campus',
      hospital: 'campus',
    },
    aeroway: { aerodrome: 'field', apron: 'apron', runway: 'runway', taxiway: 'taxiway' },
  },
  SMALLEST = { campus: 30000, water: 6000 }, // square metres
  SMALLEST_OTHER = 9000,
  TOLERANCE = { polygon: 7, line: 6 }; // metres that a simpler outline may be off

const kindOf = (layer, group) => {
  if (layer == 'water') return group == 'swimming_pool' ? null : 'water';
  if (layer == 'park') return 'park';
  if (layer == 'waterway') return group == 'river' ? 'river' : null;
  return KINDS[layer]?.[group] ?? null;
};
const isLineKind = (kind) => ['river', 'runway', 'taxiway'].includes(kind);

/** Drops the points that hardly change an outline (Douglas-Peucker) */
const simplify = (points, tolerance) => {
  if (points.length < 4) return points;
  const last = points.length - 1,
    kept = new Set([0, last]),
    parts = [[0, last]];
  while (parts.length) {
    const [from, to] = parts.pop(),
      [x0, z0] = points[from],
      dx = points[to][0] - x0,
      dz = points[to][1] - z0,
      length = Math.hypot(dx, dz);
    let farthest = -1,
      most = 0;
    for (let i = from + 1; i < to; i++) {
      const x = points[i][0] - x0,
        z = points[i][1] - z0,
        distance = length < 1 ? Math.hypot(x, z) : Math.abs(x * dz - z * dx) / length;
      if (distance > most) [farthest, most] = [i, distance];
    }
    if (most <= tolerance) continue;
    kept.add(farthest);
    parts.push([from, farthest], [farthest, to]);
  }
  return points.filter((_, i) => kept.has(i));
};
const areaOf = (ring) => {
  const twice = ring.map(([x, z], i) => {
    const [px, pz] = ring.at(i - 1);
    return (px + x) * (pz - z);
  });
  return Math.abs(twice.reduce((sum, part) => sum + part, 0) / 2);
};
const toMetres = (points) => points.map(([lon, lat]) => [toX(lon), toZ(lat)]);
const rounded = (points) => points.map((point) => point.map(Math.round));

const shapes = [],
  lines = [],
  names = new Map();
const addName = ({ class: group, rank, ...words }, [lon, lat]) => {
  const key = words.name + group,
    english = words['name:en'] || words['name:latin'] || words.name;
  if (!words.name || names.has(key)) return;
  names.set(key, [
    english,
    group,
    rank ?? 99,
    Math.round(toX(lon)),
    Math.round(toZ(lat)),
    words['name:kn'] || '',
    words['name:hi'] || '',
  ]);
};
const addLine = (kind, points) => lines.push([kind, rounded(simplify(toMetres(points), TOLERANCE.line))]);
const addShape = (kind, points) => {
  const ring = simplify(toMetres(points), TOLERANCE.polygon);
  if (ring.length > 3 && areaOf(ring) > (SMALLEST[kind] ?? SMALLEST_OTHER)) shapes.push([kind, rounded(ring)]);
};
const addFeature = (layer, { properties, geometry: { type, coordinates } }) => {
  if (layer == 'place' || layer == 'water_name') {
    if (type == 'Point') addName(properties, coordinates);
    return;
  }
  const kind = kindOf(layer, properties.class),
    parts = type.startsWith('Multi') ? coordinates : [coordinates];
  if (type.endsWith('LineString') && isLineKind(kind)) parts.forEach((part) => addLine(kind, part));
  if (type.endsWith('Polygon') && kind) parts.forEach(([outline]) => addShape(kind, outline));
};

const tiles = tilesOf(AREA, ZOOM);
await fetchTiles(folder, tiles, 'pbf', await openFreeMap());
for (const tile of tiles) {
  const [zoom, x, y] = tile,
    { layers } = new VectorTile(new PbfReader(readFileSync(fileOf(folder, tile, 'pbf'))));
  for (const name of ['park', 'landcover', 'landuse', 'water', 'aeroway', 'waterway', 'place', 'water_name'])
    for (let i = 0; i < (layers[name]?.length ?? 0); i++) addFeature(name, layers[name].feature(i).toGeoJSON(x, y, zoom));
}
writeFileSync(`${folder}/map_shapes.json`, JSON.stringify({ shapes, lines, names: [...names.values()] }));
console.log(tiles.length, 'tiles,', shapes.length, 'shapes,', lines.length, 'lines,', names.size, 'names');
