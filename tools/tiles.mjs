// Map tiles: their numbers, and fetching them into a folder
import { existsSync, writeFileSync } from 'node:fs';

// the origin of the app's map. x is metres to the east of it, z to the south
const LON = 77.5929,
  LAT = 12.9757,
  METRES_PER_LON = 108480,
  METRES_PER_LAT = 110640;

export const toX = (lon) => (lon - LON) * METRES_PER_LON;
export const toZ = (lat) => -(lat - LAT) * METRES_PER_LAT;
export const toLon = (x) => LON + x / METRES_PER_LON;
export const toLat = (z) => LAT - z / METRES_PER_LAT;

/** The number of the tile at a longitude, with a fraction for the place in it */
export const tileX = (lon, zoom) => ((lon + 180) / 360) * 2 ** zoom;
export const tileY = (lat, zoom) => {
  const angle = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(angle) + 1 / Math.cos(angle)) / Math.PI) / 2) * 2 ** zoom;
};
/** All tiles [zoom, x, y] that touch an area */
export const tilesOf = ([west, south, east, north], zoom) => {
  const tiles = [];
  for (let x = Math.floor(tileX(west, zoom)); x <= tileX(east, zoom); x++)
    for (let y = Math.floor(tileY(north, zoom)); y <= tileY(south, zoom); y++) tiles.push([zoom, x, y]);
  return tiles;
};

export const fileOf = (folder, tile, type) => `${folder}/${tile.join('_')}.${type}`;

/** Fetches the tiles that are not in the folder yet, a few at a time. addressOf: [zoom, x, y] => address */
export const fetchTiles = async (folder, tiles, type, addressOf) => {
  const missing = tiles.filter((tile) => !existsSync(fileOf(folder, tile, type)));
  let failed = 0;
  const fetchNext = async () => {
    for (let tile = missing.pop(); tile; tile = missing.pop()) {
      try {
        const response = await fetch(addressOf(tile), { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(response.status);
        writeFileSync(fileOf(folder, tile, type), Buffer.from(await response.arrayBuffer()));
      } catch {
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, fetchNext));
  if (!failed) return;
  console.error(`${failed} of ${tiles.length} tiles failed. Run it again: it goes on from here`);
  process.exit(1);
};

/** The addresses of OpenFreeMap's tiles, which are new every week */
export const openFreeMap = async () => {
  const { tiles } = await (await fetch('https://tiles.openfreemap.org/planet')).json();
  return ([zoom, x, y]) => tiles[0].replace('{z}', zoom).replace('{x}', x).replace('{y}', y);
};
