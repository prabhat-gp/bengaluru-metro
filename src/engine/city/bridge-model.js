import { clamp, smooth } from '../math.js';
import { ROAD } from './landmark-builder.js';

/* Long bridges over water. bridges.js lifts what drives there */

export const EDGE = 5; // metres beside the bridge that still belong to it

/**
 * Adds to a bridge { points: [x, z] along its middle, width, height, ramp: metres from an end until it is that high } its length and outline.
 * ends: which of its two ends are down on the ground, [true, true] if not told. widths: how wide it is at each point, if not the same
 * everywhere. isFloor: it is a square to look at from above, so the camera stays over it
 */
export const measured = (bridge) => {
  const { points, width } = bridge,
    along = [0],
    box = [Infinity, Infinity, -Infinity, -Infinity],
    reach = width / 2 + EDGE;
  points.forEach(([x, z], i) => {
    if (i) along.push(along[i - 1] + Math.hypot(x - points[i - 1][0], z - points[i - 1][1]));
    [Math.min, Math.min, Math.max, Math.max].forEach((pick, k) => (box[k] = pick(box[k], k % 2 ? z : x)));
  });
  return { ...bridge, along, box: [box[0] - reach, box[1] - reach, box[2] + reach, box[3] + reach], length: along.at(-1) };
};
export const heightAlong = ({ length, height, ramp, ends = [true, true] }, at) => {
  const away = Math.min(ends[0] ? at : Infinity, ends[1] ? length - at : Infinity);
  return away == Infinity ? height : height * smooth(clamp(away / ramp));
};

/** The road of a bridge as a model. pier: { every, width } metres */
export const deck = (b, bridge, { colour = [0.5, 0.49, 0.46], thick = 2.2, pier = { every: 50, width: 3 }, gap = 0 } = {}) => {
  const known = measured(bridge),
    { points, along, length, width } = known,
    rows = [],
    count = Math.ceil(length / 12);
  for (let i = 0, piece = 1; i <= count; i++) {
    const at = (i / count) * length;
    while (piece < points.length - 1 && along[piece] < at) piece++;
    const [ax, az] = points[piece - 1],
      [dx, dz] = [points[piece][0] - ax, points[piece][1] - az],
      long = Math.hypot(dx, dz),
      share = (at - along[piece - 1]) / long;
    const { widths } = bridge,
      wide = widths ? (widths[piece - 1] + (widths[piece] - widths[piece - 1]) * share) / width : 1;
    rows.push({
      x: ax + dx * share,
      z: az + dz * share,
      sideX: (-dz / long) * wide,
      sideZ: (dx / long) * wide,
      y: heightAlong(known, at),
    });
  }
  const at = ({ x, z, sideX, sideZ, y }, aside, up) => [x + sideX * aside, y + up, z + sideZ * aside];
  const strip = (from, to, up, toUp, paint) => {
    for (let i = 1; i < rows.length; i++)
      b.quad([at(rows[i - 1], from, up), at(rows[i], from, up), at(rows[i], to, toUp), at(rows[i - 1], to, toUp)], paint);
  };
  // the road itself, with lanes of about 3.4 metres
  const road = (from, to) => {
    const lanes = Math.max(1, Math.round(Math.abs(to - from) / 3.4)),
      [left, right] = [0.05, lanes - 0.05];
    for (let i = 1; i < rows.length; i++) {
      const [y0, y1] = [i - 1, i].map((n) => (n / count) * length);
      b.quad(
        [at(rows[i - 1], from, 0.005), at(rows[i], from, 0.005), at(rows[i], to, 0.005), at(rows[i - 1], to, 0.005)],
        asphalt,
        {
          wall: ROAD,
          uvs: [[left, y0], [left, y1], [right, y1], [right, y0]], // prettier-ignore
        },
      );
    }
  };
  const half = width / 2,
    asphalt = [0.1, 0.099, 0.1];
  for (const side of [-1, 1]) {
    const inner = gap / 2;
    road(side * half, side * inner);
    strip(side * half, side * half, 1.1, -thick * 0.5, colour);
    strip(side * (half - 0.4), side * (half - 0.4), 1.1, 0, colour);
    strip(side * half, side * (half - 0.4), 1.1, 1.1, colour);
    strip(side * half, side * (half * 0.55), -thick * 0.5, -thick, colour);
    strip(side * (half * 0.55), side * inner, -thick, -thick, colour);
    if (gap) strip(side * inner, side * inner, 0.9, -thick, colour);
    strip(side * (half - 0.9), side * (half - 1.05), 0.03, 0.03, [0.6, 0.59, 0.55]);
    if (gap) strip(side * (inner + 0.7), side * (inner + 0.85), 0.03, 0.03, [0.6, 0.46, 0.1]);
  }
  const step = Math.round((pier.every * count) / length);
  for (let i = step; i < rows.length - step / 2; i += step) {
    const row = rows[i];
    if (row.y < 3) continue;
    for (const side of gap ? [-1, 1] : [0])
      b.box(
        [pier.width, row.y - thick, pier.width],
        [row.x + row.sideX * side * half * 0.5, 0, row.z + row.sideZ * side * half * 0.5],
        colour,
      );
  }
  return rows;
};
/** Cables from a point high up on a tower down to the road: from { x, y, z } to places on it */
export const cable = (b, [ax, ay, az], [bx, by, bz], colour = [0.75, 0.75, 0.73], thick = 0.16) => {
  const long = Math.hypot(bx - ax, bz - az) || 1,
    [sx, sz] = [(-(bz - az) / long) * thick, ((bx - ax) / long) * thick];
  b.quad([[ax - sx, ay, az - sz], [bx - sx, by, bz - sz], [bx + sx, by, bz + sz], [ax + sx, ay, az + sz]], colour); // prettier-ignore
  b.quad([[ax, ay - thick, az], [bx, by - thick, bz], [bx, by + thick, bz], [ax, ay + thick, az]], colour); // prettier-ignore
};
