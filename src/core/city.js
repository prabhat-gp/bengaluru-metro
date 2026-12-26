import BANGALORE from '../../cities/bangalore/index.js';

/** Everything that belongs to the city: see cities/README.md */
export const CITY = { id: 'bangalore', ...BANGALORE };

/** Metres east and south of the middle of the city */
export const toMetres = (lat, lon) => ({ x: (lon - CITY.lon) * CITY.metresPerLon, z: (CITY.lat - lat) * CITY.metresPerLat });
