/** map.bin, written by tools/build_map.py: shapes and lines as { kind, points: [x, z] }. Each number takes 7 bits of a byte, or more bytes.
    paths.bin of tools/build_paths.py is the same in steps of 25 cm */
export const readMap = (bytes, step = 2) => {
  const items = [];
  let at = 0;
  const nextNumber = () => {
    let value = 0,
      shift = 0,
      byte;
    do {
      byte = bytes[at++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return value;
  };
  const nextStep = () => {
    const value = nextNumber();
    return value & 1 ? -(value + 1) / 2 : value / 2;
  };
  while (at < bytes.length) {
    const kind = nextNumber(),
      count = nextNumber();
    let [x, z] = [0, 0];
    const points = Array.from({ length: count }, () => [(x += nextStep()) * step, (z += nextStep()) * step]);
    items.push({ kind, points });
  }
  return items;
};

/** roads.bin, written by tools/build_roads.py: for each main road its class, how many points, and the points in steps of 2 m */
export const readMainRoads = (bytes) => {
  const numbers = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1),
    roads = [];
  for (let at = 0; at < numbers.length;) {
    const kind = Math.min(3, numbers[at]),
      count = numbers[at + 1];
    at += 2;
    const points = Array.from({ length: count }, (_, i) => [numbers[at + i * 2] * 2, numbers[at + i * 2 + 1] * 2]);
    at += count * 2;
    roads.push({ kind, points });
  }
  return roads;
};
