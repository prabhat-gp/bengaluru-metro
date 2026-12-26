/* Outlines for surfaces.js, and rows of parked vehicles for traffic.js. Metres; directions in radians, clockwise seen from above */

export const oval = (x, z, width, depth = width, corners = 28) =>
  Array.from({ length: corners }, (_, i) => {
    const angle = (i / corners) * 2 * Math.PI;
    return [x + (Math.cos(angle) * width) / 2, z + (Math.sin(angle) * depth) / 2];
  });
/** A rectangle turned around its middle */
export const block = (x, z, width, depth, angle = 0) => {
  const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => {
    const [px, pz] = [(a * width) / 2, (b * depth) / 2];
    return [x + px * cosine - pz * sine, z + px * sine + pz * cosine];
  });
};
/** Vehicles side by side: from x, z on, so many, metres from one to the next. angle: where they look, along: where the row goes */
export const row = (kind, x, z, count, gap, angle, along) =>
  Array.from({ length: count }, (_, i) => ({ kind, x: x + Math.cos(along) * gap * i, z: z + Math.sin(along) * gap * i, angle }));
