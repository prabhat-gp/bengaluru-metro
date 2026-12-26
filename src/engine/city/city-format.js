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
  const squares = [0, 1, 2, 3].map((n) => ({
    i: blockX * 2 + (n & 1),
    j: blockZ * 2 + (n >> 1),
    buildings: take(counts[n * 3] * BUILDING),
    roads: take(counts[n * 3 + 1]),
    trees: take(counts[n * 3 + 2] * TREE),
  }));
  // behind them the houses with an outline, see tools/build_shapes.py
  for (const square of squares) {
    if (at + 4 > bytes.length) break;
    const length = new DataView(buffer).getUint32(at, true);
    at += 4;
    square.outlined = take(length);
  }
  return squares;
};

/**
 * Which boxes of a square lie in a house with an outline (isCovered), and these houses: middle in metres from the corner of the square,
 * height, and corners in decimetres from the middle
 */
export const readOutlined = ({ outlined, buildings }) => {
  const count = buildings.length / BUILDING,
    flags = Math.ceil(count / 8),
    houses = [];
  if (!outlined?.length) return { houses, isCovered: () => false };
  const view = new DataView(outlined.buffer, outlined.byteOffset, outlined.length);
  for (let at = flags; at < outlined.length;) {
    const corners = outlined[at + 5],
      points = new Int16Array(corners * 2);
    for (let n = 0; n < corners * 2; n++) points[n] = view.getInt16(at + 6 + n * 2, true);
    houses.push({
      x: view.getUint16(at, true) / 64,
      z: view.getUint16(at + 2, true) / 64,
      height: (outlined[at + 4] / 255) ** 2 * 200,
      points,
    });
    at += 6 + corners * 4;
  }
  return { houses, isCovered: (n) => Boolean(outlined[n >> 3] & (1 << (n & 7))) };
};
/** Two lists out of one */
export const partBuildings = ({ count, places, sizes }, isCovered) => {
  const pick = (wanted) => {
    const list = Array.from({ length: count }, (_, n) => n).filter((n) => isCovered(n) == wanted);
    return {
      count: list.length,
      places: Float32Array.from(list.flatMap((n) => [places[n * 2], places[n * 2 + 1]])),
      sizes: Uint8Array.from(list.flatMap((n) => [...sizes.subarray(n * 4, n * 4 + 4)])),
    };
  };
  return { boxes: pick(false), covered: pick(true) };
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

const CELL = 25, // metres
  ROW = 10007, // cells of a column have numbers in a row, columns are this far apart
  AROUND = [0, 1, -1, ROW, -ROW, ROW + 1, ROW - 1, 1 - ROW, -1 - ROW],
  NARROW = 9.5,
  APART = 5, // metres of open ground around it
  ONE_FLOOR = Math.round(255 * Math.sqrt(3.6 / 200));
/** A small house that stands alone has one floor. The map has no heights for them, and four floors make it a tower in a field */
export const lowerLoneHouses = ({ count, places, sizes }) => {
  const long = new Float32Array(count),
    cells = new Int32Array(count),
    next = new Int32Array(count).fill(-1), // the next house of the same cell
    first = new Map();
  for (let n = 0; n < count; n++) {
    long[n] = (Math.max(sizes[n * 4], sizes[n * 4 + 1]) / 255) ** 2 * 160;
    if (!long[n]) continue;
    cells[n] = Math.floor(places[n * 2] / CELL) * ROW + Math.floor(places[n * 2 + 1] / CELL);
    next[n] = first.get(cells[n]) ?? -1;
    first.set(cells[n], n);
  }
  const hasNeighbour = (n, cell) => {
    for (let other = first.get(cell) ?? -1; other >= 0; other = next[other]) {
      if (other == n) continue;
      const [dx, dz, near] = [
        places[other * 2] - places[n * 2],
        places[other * 2 + 1] - places[n * 2 + 1],
        (long[other] + long[n]) / 2 + APART,
      ];
      if (dx * dx + dz * dz < near * near) return true;
    }
    return false;
  };
  for (let n = 0; n < count; n++) {
    if (!long[n] || long[n] > NARROW || sizes[n * 4 + 3] <= ONE_FLOOR) continue;
    if (!AROUND.some((step) => hasNeighbour(n, cells[n] + step))) sizes[n * 4 + 3] = ONE_FLOOR;
  }
};

/** x and z in steps, then 3 bits for the kind and 5 for the height */
export const readTrees = ({ i, j, trees }, isCleared) => {
  const count = trees.length / TREE,
    places = new Float32Array(count * 2),
    looks = new Uint8Array(count * 4);
  for (let n = 0; n < count; n++) {
    const at = n * TREE,
      chance = (n * 73 + trees[at]) & 255; // moves each one a little, so they do not stand in rows
    places[n * 2] = i * SQUARE + (trees[at] + (chance & 7) / 8) * TREE_STEP;
    places[n * 2 + 1] = j * SQUARE + (trees[at + 1] + ((chance >> 3) & 7) / 8) * TREE_STEP;
    if (isCleared(places[n * 2], places[n * 2 + 1])) continue; // it stays a tree of height 0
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
