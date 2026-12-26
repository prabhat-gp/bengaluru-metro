import { SQUARE } from './city-format.js';
import { CITY_SCENE } from '../../core/city-scene.js';

const LOWEST = 5, // metres: what is lower hides nothing
  WALL = 0.8, // balconies and the like
  TREE_WIDTHS = [1.08, 1.55, 0.62, 0.98, 1.4, 1.15, 1.7]; // compared with the height, see tree-size.glsl

// a building from its four numbers, see building-size.glsl
const buildingBox = ({ places, sizes }, n) => {
  const [width, depth, turn, tall] = [0, 1, 2, 3].map((k) => sizes[n * 4 + k] / 255),
    angle = turn * 3.12932;
  return {
    x: places[n * 2],
    z: places[n * 2 + 1],
    bottom: 0,
    top: tall ** 2 * 200,
    halfWidth: width ** 2 * 80 + WALL,
    halfDepth: depth ** 2 * 80 + WALL,
    cosine: Math.cos(angle),
    sine: Math.sin(angle),
  };
};
// half of its longer side
const halfOf = ({ sizes }, n) => (Math.max(sizes[n * 4], sizes[n * 4 + 1]) / 255) ** 2 * 80 + WALL;
const treeBox = ({ places, looks }, n) => {
  const top = looks[n * 4 + 1] / 10,
    half = top * (TREE_WIDTHS[looks[n * 4]] ?? 1) * 0.42;
  return {
    x: places[n * 2],
    z: places[n * 2 + 1],
    bottom: 0,
    top,
    halfWidth: half,
    halfDepth: half,
    cosine: 1,
    sine: 0,
    isTree: true,
  };
};
const { solids: SOLIDS } = CITY_SCENE.places,
  LANDMARKS = Array.from({ length: SOLIDS.count }, (_, n) => buildingBox(SOLIDS, n));

/**
 * Knows what stands where, so the camera can keep out of it and see past it. squareAt(i, j) gives a square of 1 km:
 * { buildings: { count, places, sizes }, trees: { count, places, looks } }
 */
export function makeSight(squareAt) {
  const solids = new Map(); // 'i,j' → boxes of tracks and stations
  const keyOf = (x, z) => `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`;
  /**
   * box: { x, z, bottom, top, halfWidth, halfDepth, cosine, sine }. The camera keeps out of it, but it does not count as hiding a train.
   * Only a roof does, from above
   */
  const addSolid = (box) => {
    const key = keyOf(box.x, box.z);
    if (!solids.has(key)) solids.set(key, []);
    solids.get(key).push({ ...box, isSolid: !box.isRoof });
  };

  /** All boxes within reach metres of a point */
  const boxesAround = (middle, reach) => {
    const boxes = [],
      squareOf = (metres) => Math.floor(metres / SQUARE),
      isNear = (x, z, more) => Math.abs(x - middle.x) < reach + more && Math.abs(z - middle.z) < reach + more,
      isNearBox = ({ x, z, halfWidth, halfDepth }) => isNear(x, z, Math.max(halfWidth, halfDepth));
    for (let i = squareOf(middle.x - reach); i <= squareOf(middle.x + reach); i++)
      for (let j = squareOf(middle.z - reach); j <= squareOf(middle.z + reach); j++) {
        const { buildings, trees } = squareAt(i, j) ?? {};
        for (let n = 0; n < (buildings?.count ?? 0); n++)
          if (isNear(buildings.places[n * 2], buildings.places[n * 2 + 1], halfOf(buildings, n)))
            boxes.push(buildingBox(buildings, n));
        for (let n = 0; n < (trees?.count ?? 0); n++)
          if (isNear(trees.places[n * 2], trees.places[n * 2 + 1], 10)) boxes.push(treeBox(trees, n));
        boxes.push(...(solids.get(`${i},${j}`) ?? []).filter(isNearBox));
      }
    boxes.push(...LANDMARKS.filter(isNearBox));
    return boxes.filter(({ top }) => top >= LOWEST);
  };

  const isHidden = (point, camera, { x, z, bottom, top, halfWidth, halfDepth, cosine, sine }) => {
    if (top <= point.y && top <= camera.y) return false;
    const [dx, dy, dz] = [camera.x - point.x, camera.y - point.y, camera.z - point.z],
      // the line of sight in the directions of the box, and where it enters and leaves its outline: 0 at the point, 1 at the camera
      startX = (point.x - x) * cosine + (point.z - z) * sine,
      startZ = (point.z - z) * cosine - (point.x - x) * sine,
      wayX = dx * cosine + dz * sine || 1e-9,
      wayZ = dz * cosine - dx * sine || 1e-9,
      reachX = halfWidth / Math.abs(wayX),
      reachZ = halfDepth / Math.abs(wayZ),
      enters = Math.max(0, -startX / wayX - reachX, -startZ / wayZ - reachZ),
      leaves = Math.min(1, -startX / wayX + reachX, -startZ / wayZ + reachZ);
    if (enters > leaves) return false;
    const [y0, y1] = [point.y + dy * enters, point.y + dy * leaves];
    return Math.min(y0, y1) < top && Math.max(y0, y1) > bottom;
  };
  /** The share of the points that can be seen from a place past the boxes */
  const seenFrom = (camera, points, boxes) =>
    points.filter((point) => !boxes.some((box) => !box.isSolid && isHidden(point, camera, box))).length / points.length;
  /** For each camera: the share of the points it can see past the buildings and trees. The roof of a station can be opened, so it does not count */
  const sight = (points, cameras) => {
    const middle = points[points.length >> 1],
      reach = Math.max(70, ...cameras.map(({ x, z }) => Math.hypot(x - middle.x, z - middle.z) + 70)),
      boxes = boxesAround(middle, reach).filter(({ isRoof }) => !isRoof);
    return cameras.map((camera) => seenFrom(camera, points, boxes));
  };

  // metres from a place to the outline of a box, seen from above
  const asideOf = (place, { x, z, halfWidth, halfDepth, cosine, sine }) => {
    const [dx, dz] = [place.x - x, place.z - z];
    return Math.hypot(
      Math.max(0, Math.abs(dx * cosine + dz * sine) - halfWidth),
      Math.max(0, Math.abs(dz * cosine - dx * sine) - halfDepth),
    );
  };
  /** Metres from a place to the nearest of the boxes, 0 inside one */
  const roomAt = (place, boxes) => {
    let room = Infinity;
    for (const box of boxes)
      room = Math.min(room, Math.hypot(asideOf(place, box), Math.max(0, place.y - box.top, box.bottom - place.y)));
    return room;
  };
  /** How high something has to be there to keep `gap` metres away from the boxes */
  const heightOver = (place, boxes, gap) => {
    let height = 0;
    for (const box of boxes) {
      const aside = asideOf(place, box);
      if (aside >= gap || place.y < box.bottom - gap) continue;
      height = Math.max(height, box.top + Math.sqrt(gap ** 2 - aside ** 2));
    }
    return height;
  };
  return { addSolid, boxesAround, seenFrom, sight, roomAt, heightOver };
}
