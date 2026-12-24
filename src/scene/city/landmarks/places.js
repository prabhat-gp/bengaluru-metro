/* Where the well-known buildings stand. Metres, z is south; directions in radians */

export const VIDHANA_SOUDHA = { x: -238, z: -443, angle: -Math.atan2(161, 154) };

// the plain boxes of the city make room here: west, east, north and south edge
const ROOMS = [
  [-4560, -4505, -3810, -3732], // ISKCON temple
  [278, 320, 408, 446], // UB City
  [326, 403, 383, 473],
  [284, 358, 276, 342],
  [-4020, -3940, -4082, -4015], // World Trade Center
  [-125, 62, -342, -150], // High Court
  [-136, -66, -2572, -2496], // Bangalore Palace
];
export const isTaken = (x, z) => ROOMS.some(([west, east, north, south]) => x > west && x < east && z > north && z < south);

// their shadows are those of boxes: x, z, width, depth, direction, height
const BOXES = [
  [-4532.8, -3771, 52, 72, 0, 16],
  [-4532.8, -3769, 30, 44, 0, 36],
  [301.5, 427.5, 38, 34, 0.42, 96],
  [301.5, 427.5, 16, 14, 0.42, 116],
  [374, 456, 62, 32, 0.42, 68],
  [385, 400, 62, 24, 0.42, 48],
  [321.6, 308, 50, 50, 0, 10],
  [-3983, -4049, 84, 36, 0.42, 118],
  [-52.3, -264.2, 250, 17, -0.8065, 15],
  [-7, -220, 214, 15, -0.8065, 15],
  [-29.7, -242.2, 17, 60, -0.8065, 15],
  [-92, -2524, 30, 74, 0.73, 12],
  [-76, -2557, 34, 40, 0.73, 12],
];
// Vidhana Soudha around its two courts, from its middle: x, z, width, depth, height
const WINGS = [
  [0, -50, 206, 24, 21],
  [0, 48, 206, 24, 21],
  [-98, -1, 26, 124, 23],
  [98, -1, 26, 124, 23],
  [0, 3, 56, 126, 26],
  [0, 34, 21, 21, 54],
].map(([x, z, width, depth, height]) => {
  const { x: middleX, z: middleZ, angle } = VIDHANA_SOUDHA,
    [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
  return [middleX + x * cosine - z * sine, middleZ + x * sine + z * cosine, width, depth, angle, height];
});

// in the numbers the shader for buildings works with (see building-size.glsl). A box is at most 160 m wide, longer ones are made of several
const WIDEST = 160;
const parts = [...BOXES, ...WINGS].flatMap(([x, z, width, depth, angle, height]) => {
  const count = Math.ceil(width / WIDEST);
  return Array.from({ length: count }, (_, i) => {
    const along = ((i + 0.5) / count - 0.5) * width;
    return { x: x + along * Math.cos(angle), z: z + along * Math.sin(angle), width: width / count, depth, angle, height };
  });
});
const toByte = (share) => Math.min(255, share * 255);
export const SHADOWS = {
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
};
