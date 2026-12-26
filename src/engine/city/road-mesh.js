import * as THREE from 'three';
import { bridgeAt } from './bridges.js';

const WIDTHS = [10.5, 10, 8.6, 7.4, 6.2, 5.4, 3.6], // metres, for each class of road
  BOTH_WAYS = 10, // added to the class, for the shader
  SMALL = 5; // from this class on there are no lanes and no pavement

const halfWidthOf = ({ rank, isOneWay }) => {
  const isMain = rank < SMALL;
  return (WIDTHS[rank] * (isMain && !isOneWay ? 1.55 : 1)) / 2 + (isMain ? 1.7 : 0);
};

/** Adds to each road { halfWidth, length } and puts all of them into one geometry, the largest on top */
export const makeRoads = (roads) => {
  roads.sort((a, b) => b.rank - a.rank);
  const points = roads.reduce((sum, road) => sum + road.points.length / 2, 0),
    positions = new Float32Array(points * 4),
    looks = new Int16Array(points * 8),
    indices = new (points * 2 > 65535 ? Uint32Array : Uint16Array)((points - roads.length) * 6);
  let corner = 0,
    last = 0;
  for (const road of roads) {
    const { points: p, rank } = road,
      halfWidth = halfWidthOf(road),
      end = p.length - 2;
    let along = 0,
      wasLifted = false;
    for (let k = 0; k <= end; k += 2) {
      const isLifted = bridgeAt(p[k], p[k + 1]) !== null; // a bridge has a road of its own
      const before = Math.max(0, k - 2),
        after = Math.min(end, k + 2),
        dx = p[after] - p[before],
        dz = p[after + 1] - p[before + 1],
        length = Math.hypot(dx, dz) || 1;
      if (k) along += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
      for (const side of [-halfWidth, halfWidth]) {
        positions[corner * 2] = p[k] - (dz / length) * side;
        positions[corner * 2 + 1] = p[k + 1] + (dx / length) * side;
        looks[corner * 4] = side * 100;
        looks[corner * 4 + 1] = Math.min(32000, along * 10);
        looks[corner * 4 + 2] = halfWidth * 100;
        looks[corner * 4 + 3] = rank + (road.isOneWay ? 0 : BOTH_WAYS);
        corner++;
      }
      if (k && !(isLifted && wasLifted)) for (const back of [4, 3, 2, 3, 1, 2]) indices[last++] = corner - back;
      wasLifted = isLifted;
    }
    road.halfWidth = halfWidth;
    road.length = along;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 2));
  geometry.setAttribute('aRoad', new THREE.BufferAttribute(looks, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
};
const LAMP_EVERY = 34; // as in road.frag.glsl
/** Where the lamps stand along the main roads: [x, z, direction x, direction z] towards the middle of the road */
export const lampsOf = (roads) => {
  const lamps = [];
  for (const { points: p, rank, halfWidth, length } of roads) {
    if (rank >= SMALL - 1 || length < 60) continue;
    let along = 0,
      next = LAMP_EVERY / 2,
      side = 1;
    for (let k = 2; k < p.length; k += 2) {
      const [dx, dz] = [p[k] - p[k - 2], p[k + 1] - p[k - 1]],
        step = Math.hypot(dx, dz) || 1;
      for (; next < along + step; next += LAMP_EVERY) {
        const share = (next - along) / step,
          [ux, uz] = [dx / step, dz / step];
        side = -side;
        const [x, z] = [
          p[k - 2] + dx * share - uz * side * (halfWidth - 0.7),
          p[k - 1] + dz * share + ux * side * (halfWidth - 0.7),
        ];
        if (bridgeAt(x, z) === null) lamps.push([x, z, uz * side, -ux * side]);
      }
      along += step;
    }
  }
  return lamps;
};
/** Long and wide enough for cars */
export const hasTraffic = ({ rank, length }) => length > (rank < SMALL ? 45 : 90) && rank <= SMALL;
