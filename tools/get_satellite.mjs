// Fetches the satellite picture of the city in tiles: Sentinel-2 cloudless 2016/2017 by EOX, CC BY 4.0
//
//   node tools/get_satellite.mjs TILES
//
// Writes the tiles and meta.json, which says where the city lies in them, for build_ground.py.
import { writeFileSync } from 'node:fs';
import { fetchTiles, tilesOf, tileX, tileY, toLat, toLon } from './tiles.mjs';

const [folder] = process.argv.slice(2),
  ZOOM = 14,
  CITY = { left: -14500, top: -13500, right: 18500, bottom: 19500 }, // metres
  [west, north, east, south] = [toLon(CITY.left), toLat(CITY.top), toLon(CITY.right), toLat(CITY.bottom)];

const inTiles = {
  zoom: ZOOM,
  left: tileX(west, ZOOM),
  right: tileX(east, ZOOM),
  top: tileY(north, ZOOM),
  bottom: tileY(south, ZOOM),
};
writeFileSync(`${folder}/meta.json`, JSON.stringify(inTiles));

const tiles = tilesOf([west, south, east, north], ZOOM);
await fetchTiles(
  folder,
  tiles,
  'jpg',
  ([zoom, x, y]) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${zoom}/${y}/${x}.jpg`,
);
console.log(tiles.length, 'tiles');
