/* The files public/data/city/X_Z.bin and far.bin, written by tools/pack.py */

export const SQUARE = 1000; // metres
const HEADER = 48, // bytes
  BUILDING = 7,
  TREE = 3,
  FAR_BUILDING = 8,
  TREE_STEP = 3.90625, // metres
  ONE_WAY = 128;

/** A block of 2 km has four squares of 1 km. The first bytes say how many buildings, bytes of roads and trees each of them has */
export const splitBlock = (name, buffer) => {
  const bytes = new Uint8Array(buffer),
    counts = new Uint32Array(buffer, 0, 12),
    [blockX, blockZ] = name.split('_').map(Number);
  let at = HEADER;
  const take = (length) => bytes.subarray(at, (at += length));
  return [0, 1, 2, 3].map((n) => ({
    i: blockX * 2 + (n & 1),
    j: blockZ * 2 + (n >> 1),
    buildings: take(counts[n * 3] * BUILDING),
    roads: take(counts[n * 3 + 1]),
    trees: take(counts[n * 3 + 2] * TREE),
  }));
};

/** x and z in steps of 25 cm with 12 bits each, then width, depth, direction and height */
export const readBuildings = ({ i, j, buildings }, isTaken) => {
  const count = buildings.length / BUILDING,
    places = new Float32Array(count * 2),
    sizes = new Uint8Array(count * 4);
  for (let n = 0; n < count; n++) {
    const at = n * BUILDING;
    places[n * 2] = i * SQUARE + (buildings[at] | ((buildings[at + 1] & 15) << 8)) / 4;
    places[n * 2 + 1] = j * SQUARE + ((buildings[at + 1] >> 4) | (buildings[at + 2] << 4)) / 4;
    if (isTaken(places[n * 2], places[n * 2 + 1])) continue; // it stays a box of size 0
    for (let k = 0; k < 4; k++) sizes[n * 4 + k] = buildings[at + 3 + k];
  }
  return { count, places, sizes };
};

/** x and z in steps, then 3 bits for the kind and 5 for the height */
export const readTrees = ({ i, j, trees }) => {
  const count = trees.length / TREE,
    places = new Float32Array(count * 2),
    looks = new Uint8Array(count * 4);
  for (let n = 0; n < count; n++) {
    const at = n * TREE,
      chance = (n * 73 + trees[at]) & 255; // moves each one a little, so they do not stand in rows
    places[n * 2] = i * SQUARE + (trees[at] + (chance & 7) / 8) * TREE_STEP;
    places[n * 2 + 1] = j * SQUARE + (trees[at + 1] + ((chance >> 3) & 7) / 8) * TREE_STEP;
    looks[n * 4] = trees[at + 2] >> 5;
    looks[n * 4 + 1] = (3 + (trees[at + 2] & 31) * 0.57) * 10;
    looks[n * 4 + 2] = chance;
  }
  return { count, places, looks };
};

/** For each road its class, how many points, the first point, and the steps from there */
export const readRoads = ({ i, j, roads }) => {
  const view = new DataView(roads.buffer, roads.byteOffset, roads.length),
    result = [];
  for (let at = 0; at < roads.length;) {
    const flags = roads[at],
      count = roads[at + 1];
    let x = i * SQUARE + view.getInt16(at + 2, true),
      z = j * SQUARE + view.getInt16(at + 4, true);
    at += 6;
    const points = [x, z];
    for (let n = 1; n < count; n++, at += 2) {
      x += view.getInt8(at);
      z += view.getInt8(at + 1);
      points.push(x, z);
    }
    result.push({ rank: flags & (ONE_WAY - 1), isOneWay: flags >= ONE_WAY, points });
  }
  return result;
};

/** The large buildings of the whole city, by squares of this many metres: [{ x, z, count, places, sizes }], the biggest buildings first */
export const readFarBuildings = (bytes, square, isTaken) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset),
    groups = new Map();
  for (let at = 0; at < bytes.length; at += FAR_BUILDING) {
    const x = view.getInt16(at, true),
      z = view.getInt16(at + 2, true);
    if (isTaken(x, z)) continue;
    const [column, row] = [Math.floor(x / square), Math.floor(z / square)],
      id = column * 1000 + row,
      size = bytes.subarray(at + 4, at + FAR_BUILDING),
      volume = size[0] * size[1] * size[3];
    if (!groups.has(id)) groups.set(id, { x: (column + 0.5) * square, z: (row + 0.5) * square, buildings: [] });
    groups.get(id).buildings.push({ x, z, size, volume });
  }
  return [...groups.values()].map(({ x, z, buildings }) => {
    const count = buildings.length,
      places = new Float32Array(count * 2),
      sizes = new Uint8Array(count * 4);
    buildings.sort((a, b) => b.volume - a.volume);
    buildings.forEach((building, n) => {
      places.set([building.x, building.z], n * 2);
      sizes.set(building.size, n * 4);
    });
    return { x, z, count, places, sizes };
  });
};
