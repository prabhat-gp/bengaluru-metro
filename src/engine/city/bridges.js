import { CITY_SCENE } from '../../core/city-scene.js';
import { clamp } from '../math.js';
import { EDGE, heightAlong, measured } from './bridge-model.js';

/* The streets of the map are flat. On the long bridges of a city the road is lifted, and so is what drives there */

const SNAP = 10, // vehicles stand at steps of 10 cm: their shader reads the rest
  bridges = (CITY_SCENE.bridges ?? []).map(measured);

const heightOn = (bridges, x, z) => {
  for (const bridge of bridges) {
    const { points, along, box, width } = bridge;
    if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) continue;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1],
        [dx, dz] = [points[i][0] - ax, points[i][1] - az],
        length = Math.hypot(dx, dz),
        share = clamp(((x - ax) * dx + (z - az) * dz) / length ** 2);
      if (Math.hypot(ax + dx * share - x, az + dz * share - z) < width / 2 + EDGE)
        return heightAlong(bridge, along[i - 1] + share * length);
    }
  }
  return null;
};
/** How high the road is at a place, null where no bridge is near */
export const bridgeAt = (x, z) => heightOn(bridges, x, z);
const floors = bridges.filter(({ isFloor }) => isFloor);
/** How high the ground is that one stands on: a square on pillars counts, a road over a river does not */
export const floorAt = floors.length ? (x, z) => heightOn(floors, x, z) ?? 0 : () => 0;
export const liftAt = bridges.length ? (x, z) => Math.floor((bridgeAt(x, z) ?? 0) * SNAP) / SNAP : () => 0;
