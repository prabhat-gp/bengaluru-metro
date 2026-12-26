import { GLOW, HALL } from './landmark-builder.js';

/* Parts that several landmarks are made of. b is a builder (see landmark-builder.js); places are in its metres, y up */

/** A round bar from one place to another, thinner or thicker at its end */
export const strut = (b, from, to, radius, end, colour, sides = 6) => {
  const ahead = to.map((value, i) => value - from[i]),
    length = Math.hypot(...ahead),
    d = ahead.map((value) => value / length),
    flat = Math.hypot(d[0], d[2]),
    right = flat > 0.01 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0],
    up = [d[1] * right[2] - d[2] * right[1], d[2] * right[0] - d[0] * right[2], d[0] * right[1] - d[1] * right[0]],
    out = (angle) => right.map((value, i) => value * Math.cos(angle) + up[i] * Math.sin(angle)),
    at = (place, normal, size) => place.map((value, i) => value + normal[i] * size);
  for (let i = 0; i < sides; i++) {
    const [n, m] = [i, i + 1].map((k) => out((k / sides) * 2 * Math.PI));
    b.quad([at(from, n, radius), at(from, m, radius), at(to, m, end), at(to, n, end)], colour, { smooth: [n, m, m, n] });
  }
};
/** A closed corridor on the way to a plane or between two halls. from and to: [x, z, height of the floor] */
export const corridor = (b, from, to, colour, { width = 3, tall = 2.9, wall = GLOW, glass = [0.1, 0.14, 0.17] } = {}) => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]],
    length = Math.hypot(dx, dz),
    [ax, az] = [(-dz / length) * (width / 2), (dx / length) * (width / 2)],
    at = ([x, z, floor], side, up, wider = 1) => [x + ax * side * wider, floor + up, z + az * side * wider],
    bays = Math.max(1, Math.round(length / (wall == HALL ? 6 : 2.4)));
  for (const side of [-1, 1]) {
    const [p, q] = side > 0 ? [from, to] : [to, from],
      band = (low, high, tint, look) =>
        b.quad([at(p, side, low), at(q, side, low), at(q, side, high), at(p, side, high)], tint, look);
    band(0, tall * 0.34, colour);
    band(tall * 0.34, tall * 0.8, glass, { wall, across: bays });
    band(tall * 0.8, tall, colour);
  }
  for (const [up, isRoof] of [
    [0, false],
    [tall, true],
  ]) {
    // prettier-ignore
    const wide = isRoof ? 1.12 : 1;
    b.quad([at(from, -1, up, wide), at(to, -1, up, wide), at(to, 1, up, wide), at(from, 1, up, wide)], colour);
  }
  for (const end of [from, to]) b.quad([at(end, -1, 0), at(end, 1, 0), at(end, 1, tall), at(end, -1, tall)], [0.08, 0.08, 0.085]);
};
