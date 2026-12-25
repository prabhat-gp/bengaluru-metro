// Places and station exits with their signs: OpenStreetMap, from the map tiles of OpenFreeMap
//
//   npm install --no-save @mapbox/vector-tile@3 pbf@5
//   node tools/get_places.mjs WORK TILES
//
// Reads WORK/gtfs to know where the stations and lines are: near them it takes the detailed tiles, elsewhere the coarse ones.
// Writes the tiles and pois.json into TILES, an empty folder.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { fetchTiles, openFreeMap, tilesOf } from './tiles.mjs';

const [work, folder] = process.argv.slice(2),
  AREA = [77.32, 12.65, 77.84, 13.27], // west, south, east, north
  NEAR = 0.0035, // degrees around a station or a line
  COARSE = 12,
  DETAILED = 14;

const rowsOf = (file) => readFileSync(`${work}/gtfs/${file}`, 'utf8').split('\n').slice(1);
const pointsOfMetro = () => {
  const stations = rowsOf('stops.txt')
      .map((row) => row.match(/,(1[23]\.\d+),(77\.\d+),1,/))
      .filter(Boolean),
    shapes = rowsOf('shapes.txt')
      .map((row) => row.split(','))
      .filter((row) => row[1]);
  return [...stations, ...shapes].map(([, lat, lon]) => [+lat, +lon]);
};
const detailedTiles = pointsOfMetro().flatMap(([lat, lon]) =>
  tilesOf([lon - NEAR, lat - NEAR, lon + NEAR, lat + NEAR], DETAILED).map(String),
);
const tiles = [...tilesOf(AREA, COARSE), ...[...new Set(detailedTiles)].map((tile) => tile.split(',').map(Number))];
await fetchTiles(folder, tiles, 'pbf', await openFreeMap());

const round = (degrees) => +degrees.toFixed(5);
const placesIn = (file) => {
  const [zoom, x, y] = file.replace('.pbf', '').split('_').map(Number),
    { layers } = new VectorTile(new PbfReader(readFileSync(`${folder}/${file}`))),
    size = 2 ** zoom,
    places = [];
  for (const kind of ['poi', 'place']) {
    const layer = layers[kind];
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const feature = layer.feature(i),
        { extent } = layer,
        { class: group, subclass, rank, ...names } = feature.properties,
        [[point]] = feature.loadGeometry(),
        name = names['name:en'] || names['name:latin'] || names.name,
        isInTile = point.x >= 0 && point.y >= 0 && point.x < extent && point.y < extent;
      if (!name || !isInTile) continue;
      const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + point.y / extent)) / size))) * 180) / Math.PI,
        lon = ((x + point.x / extent) / size) * 360 - 180;
      places.push([kind, zoom, group, subclass || '', name, round(lat), round(lon), rank || 0]);
    }
  }
  return places;
};
const places = readdirSync(folder)
    .filter((file) => file.endsWith('.pbf'))
    .flatMap(placesIn),
  exits = places.filter(([, , , subclass]) => subclass == 'subway_entrance');
writeFileSync(`${folder}/pois.json`, JSON.stringify(places));
console.log(tiles.length, 'tiles,', places.length, 'names, of which', exits.length, 'station exits');
