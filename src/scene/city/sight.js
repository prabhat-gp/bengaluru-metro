import { SQUARE } from './city-format.js';

// the numbers of a building, see city-format.js, in metres
const widthOf = (sizes, n) => (sizes[n * 4] / 255) ** 2 * 160,
  depthOf = (sizes, n) => (sizes[n * 4 + 1] / 255) ** 2 * 160,
  angleOf = (sizes, n) => (sizes[n * 4 + 2] / 255) * 3.12932,
  heightOf = (sizes, n) => (sizes[n * 4 + 3] / 255) ** 2 * 200;

/** Answers whether houses are in the way. squareAt(i, j) gives the buildings of a square of 1 km: { count, places, sizes } */
export function makeSight(squareAt) {
  /** The tallest roof along a straight line: how high the camera would have to be, in metres above `from`, to look over it */
  const blocked = (from, to) => {
    const squares = new Set(),
      dx = to.x - from.x,
      dz = to.z - from.z,
      length = Math.hypot(dx, dz),
      steps = 14;
    if (length < 1) return 0;
    for (let k = 2; k <= steps; k++) {
      const share = k / steps,
        buildings = squareAt(Math.floor((from.x + dx * share) / SQUARE), Math.floor((from.z + dz * share) / SQUARE));
      if (buildings) squares.add(buildings);
    }
    let needed = 0;
    for (const { count, places, sizes } of squares)
      for (let n = 0; n < count; n++) {
        const height = heightOf(sizes, n);
        if (height < 12) continue;
        const x = places[n * 2] - from.x,
          z = places[n * 2 + 1] - from.z,
          share = (x * dx + z * dz) / length ** 2;
        if (share < 0.16 || share > 1) continue;
        const radius = Math.max(widthOf(sizes, n), depthOf(sizes, n)) * 0.55 + 3;
        if (Math.abs(x * dz - z * dx) / length > radius) continue;
        if (height > from.y + (to.y - from.y) * share) needed = Math.max(needed, (height + 3 - from.y) / share);
      }
    return needed;
  };

  const boxesAround = (middle, reach) => {
    const boxes = [],
      squareOf = (metres) => Math.floor(metres / SQUARE);
    for (let i = squareOf(middle.x - reach); i <= squareOf(middle.x + reach); i++)
      for (let j = squareOf(middle.z - reach); j <= squareOf(middle.z + reach); j++) {
        const buildings = squareAt(i, j);
        if (!buildings) continue;
        const { count, places, sizes } = buildings;
        for (let n = 0; n < count; n++) {
          const x = places[n * 2],
            z = places[n * 2 + 1],
            height = heightOf(sizes, n);
          if (height < 5 || Math.abs(x - middle.x) > reach || Math.abs(z - middle.z) > reach) continue;
          const angle = angleOf(sizes, n);
          boxes.push({
            x,
            z,
            height,
            halfWidth: widthOf(sizes, n) / 2 + 0.8,
            halfDepth: depthOf(sizes, n) / 2 + 0.8,
            cosine: Math.cos(angle),
            sine: Math.sin(angle),
          });
        }
      }
    return boxes;
  };
  const isHidden = (point, camera, { x, z, height, halfWidth, halfDepth, cosine, sine }) => {
    const [dx, dz] = [camera.x - point.x, camera.z - point.z],
      // the line of sight in the directions of the building, and where it enters and leaves its outline: 0 at the point, 1 at the camera
      startX = (point.x - x) * cosine + (point.z - z) * sine,
      startZ = (point.z - z) * cosine - (point.x - x) * sine,
      wayX = dx * cosine + dz * sine || 1e-9,
      wayZ = dz * cosine - dx * sine || 1e-9,
      reachX = halfWidth / Math.abs(wayX),
      reachZ = halfDepth / Math.abs(wayZ),
      enters = Math.max(0, -startX / wayX - reachX, -startZ / wayZ - reachZ),
      leaves = Math.min(1, -startX / wayX + reachX, -startZ / wayZ + reachZ);
    return enters <= leaves && point.y + (camera.y - point.y) * (camera.y > point.y ? enters : leaves) < height;
  };
  /** For each camera: the share of the points it can see past the buildings, by their real outlines */
  const sight = (points, cameras) => {
    const middle = points[points.length >> 1],
      reach = Math.max(70, ...cameras.map(({ x, z }) => Math.hypot(x - middle.x, z - middle.z) + 70)),
      boxes = boxesAround(middle, reach);
    return cameras.map((camera) => {
      const seen = points.filter((point) => !boxes.some((box) => isHidden(point, camera, box)));
      return seen.length / points.length;
    });
  };
  return { blocked, sight };
}
