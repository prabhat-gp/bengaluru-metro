/* Where a city has models of its own: the plain boxes and the trees of the map make room, and the shadows are those of boxes */

const WIDEST = 160, // metres. Longer boxes are made of several
  toByte = (share) => Math.min(255, share * 255);

const isIn = (room, x, z) => {
  if (Array.isArray(room)) return x > room[0] && x < room[1] && z > room[2] && z < room[3];
  const [dx, dz] = [x - room.x, z - room.z],
    [cosine, sine] = [Math.cos(room.angle), Math.sin(room.angle)];
  return Math.abs(dx * cosine + dz * sine) < room.width / 2 && Math.abs(dz * cosine - dx * sine) < room.depth / 2;
};

/**
 * rooms: [west, east, north, south] or { x, z, width, depth, angle }, no houses there. clearings: [x, z, radius], no trees either. boxes: [x, z,
 * width, depth, direction, height], what throws a shadow there, and what the camera keeps out of. roofs: the same, but open below
 */
export const makePlaces = ({ rooms = [], clearings = [], boxes = [], roofs = [] }) => {
  const isTaken = (x, z) => rooms.some((room) => isIn(room, x, z)),
    isCleared = (x, z) => isTaken(x, z) || clearings.some(([cx, cz, radius]) => (x - cx) ** 2 + (z - cz) ** 2 < radius ** 2);
  const partsOf = (list) =>
    list.flatMap(([x, z, width, depth, angle, height]) => {
      const count = Math.ceil(width / WIDEST);
      return Array.from({ length: count }, (_, i) => {
        const along = ((i + 0.5) / count - 0.5) * width;
        return { x: x + along * Math.cos(angle), z: z + along * Math.sin(angle), width: width / count, depth, angle, height };
      });
    });
  // in the numbers the shader for buildings works with, see building-size.glsl
  const packed = (parts) => ({
    count: parts.length,
    places: Float32Array.from(parts.flatMap(({ x, z }) => [x, z])),
    sizes: Uint8Array.from(
      parts.flatMap(({ width, depth, angle, height }) => [
        toByte(Math.sqrt(width / 160)),
        toByte(Math.sqrt(depth / 160)),
        toByte((((angle % Math.PI) + Math.PI) % Math.PI) / 3.12932),
        toByte(Math.sqrt(height / 200)),
      ]),
    ),
  });
  return { isTaken, isCleared, shadows: packed(partsOf([...boxes, ...roofs])), solids: packed(partsOf(boxes)) };
};
