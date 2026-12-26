import { ARCHES, CURTAIN, GLOW, HALL, NICHES, PLAIN, makeBuilder } from './landmark-builder.js';

/* Parts that many landmarks are made of. b is a builder (see landmark-builder.js); places are in its metres, y up */

export const GOLD = [0.78, 0.5, 0.11],
  MARBLE = [0.74, 0.72, 0.68],
  LAWN = [0.085, 0.17, 0.045];

/** Outlines to turn around: [radius, height], from the bottom to the top */
const DOMES = {
  half: [[1, 0], [0.99, 0.18], [0.92, 0.42], [0.78, 0.66], [0.56, 0.85], [0.28, 0.97], [0, 1]],
  onion: [[0.86, 0], [0.97, 0.08], [1.05, 0.2], [1.05, 0.32], [0.94, 0.47], [0.72, 0.62], [0.42, 0.77], [0.18, 0.88], [0.05, 0.97], [0.05, 1.06], [0.11, 1.11], [0.04, 1.17], [0, 1.3]],
  pointed: [[1, 0], [0.98, 0.22], [0.84, 0.5], [0.58, 0.75], [0.26, 0.92], [0.05, 1], [0.05, 1.1], [0.1, 1.14], [0, 1.28]],
  bell: [[1, 0], [0.99, 0.06], [0.9, 0.12], [0.86, 0.22], [0.78, 0.36], [0.6, 0.48], [0.38, 0.56], [0.24, 0.62], [0.18, 0.7], [0.12, 0.8], [0.05, 0.92], [0, 1]],
}; // prettier-ignore
const smoothed = (rows) =>
  rows.slice(1).flatMap(([r, h], i) => {
    const [before, from, after] = [rows[Math.max(0, i - 1)], rows[i], rows[Math.min(rows.length - 1, i + 2)]];
    const at = (k, t) => {
      const [p0, p1, p2, p3] = [before[k], from[k], [r, h][k], after[k]];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);
    };
    return [...(i ? [] : [from]), [Math.max(0, at(0, 0.5)), at(1, 0.5)], [r, h]];
  });
const ROUND_DOMES = Object.fromEntries(Object.entries(DOMES).map(([kind, rows]) => [kind, smoothed(rows)]));
export const dome = (b, radius, height, at, colour, { kind = 'half', sides = 24 } = {}) =>
  b.round(
    (radius > 3 ? ROUND_DOMES : DOMES)[kind].map(([r, h]) => [r * radius, h * height]),
    at,
    colour,
    { sides },
  );

/** A pavilion on thin columns with a dome, as on palaces and gates */
export const chhatri = (
  b,
  radius,
  height,
  [x, y, z],
  colour,
  { dome: domeColour = colour, columns = 8, kind = 'onion' } = {},
) => {
  b.round([[radius * 1.12, 0], [radius * 1.12, height * 0.06]], [x, y, z], colour, { sides: columns }); // prettier-ignore
  for (let i = 0; i < columns; i++) {
    const angle = ((i + 0.5) / columns) * 2 * Math.PI,
      [px, pz] = [x + Math.cos(angle) * radius * 0.92, z + Math.sin(angle) * radius * 0.92];
    b.round([[radius * 0.09, 0], [radius * 0.09, height * 0.5]], [px, y, pz], colour, { sides: 5 }); // prettier-ignore
  }
  b.round([[radius * 0.98, 0.5], [radius * 1.3, 0.5], [radius * 1.3, 0.56], [radius * 0.98, 0.62]].map(([r, h]) => [r, h * height]), [x, y, z], colour, { sides: columns }); // prettier-ignore
  dome(b, radius * 0.95, height * 0.36, [x, y + height * 0.62, z], domeColour, { kind, sides: 14 });
};
/** A round tower with balconies: storeys is how many */
export const minaret = (
  b,
  radius,
  height,
  [x, y, z],
  colour,
  { storeys = 3, top = colour, narrower = 0.75, cap = true, sides = 14 } = {},
) => {
  const profile = [];
  for (let i = 0; i < storeys; i++) {
    const [low, high] = [i / storeys, (i + 1) / storeys],
      at = (share) => radius * (1 - (1 - narrower) * share);
    profile.push([at(low), low * height], [at(high), high * height - radius * 0.5]);
    profile.push(
      [at(high) * 1.45, high * height - radius * 0.12],
      [at(high) * 1.45, high * height + radius * 0.12],
      [at(high), high * height + radius * 0.14],
    );
  }
  b.round(profile, [x, y, z], colour, { sides });
  if (cap) chhatri(b, radius * narrower * 0.95, radius * 3.4, [x, y + height, z], colour, { dome: top, columns: 6 });
};
/**
 * A wall with an opening through it, along x. size: [width, height, depth], opening: [width, height up to where the arch begins, height of
 * the arch]. isPointed: like those of the Mughals
 */
export const archway = (
  b,
  [width, height, depth],
  [open, spring, rise],
  [x, y, z],
  colour,
  { isPointed = true, wall = PLAIN, inside = colour, bay = 4, storey = 5 } = {},
) => {
  const pier = (width - open) / 2,
    steps = 10,
    arch = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = Math.PI - (i / steps) * Math.PI,
        up = isPointed ? 1 - Math.abs(Math.cos(angle)) ** 1.75 : Math.sin(angle);
      return [(Math.cos(angle) * open) / 2, spring + up * rise];
    });
  for (const side of [-1, 1]) b.box([pier, height, depth], [x + (side * (open + pier)) / 2, y, z], colour, { wall, bay, storey });
  for (const front of [1, -1])
    for (let i = 0; i < steps; i++) {
      const [[ax, ay], [bx, by]] = front > 0 ? [arch[i], arch[i + 1]] : [arch[i + 1], arch[i]],
        at = (px, py) => [x + px, y + py, z + (front * depth) / 2];
      b.quad([at(ax, ay), at(bx, by), at(bx, height), at(ax, height)], colour);
    }
  for (let i = 0; i < steps; i++) {
    const [[ax, ay], [bx, by]] = [arch[i], arch[i + 1]],
      at = (px, py, front) => [x + px, y + py, z + (front * depth) / 2];
    b.quad([at(ax, ay, -1), at(bx, by, -1), at(bx, by, 1), at(ax, ay, 1)], inside);
  }
  b.box([width, 0.3, depth], [x, y + height, z], colour);
};
/** Points of an ellipse, turned in the plane by the builder */
export const oval = (width, depth, corners = 40, x = 0, z = 0) =>
  Array.from({ length: corners }, (_, i) => {
    const angle = (i / corners) * 2 * Math.PI;
    return [x + (Math.cos(angle) * width) / 2, z + (Math.sin(angle) * depth) / 2];
  });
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
  for (const [end, other] of [
    [from, to],
    [to, from],
  ])
    // prettier-ignore
    b.quad([at(end, -1, 0), at(end, 1, 0), at(end, 1, tall), at(end, -1, tall)], end == from || other ? [0.08, 0.08, 0.085] : colour);
};
const isWithin = (share, parts) => parts.some(([from, to]) => share >= from && share < to);
/**
 * A stadium around an oval field. field and outside: [width, depth]. seats: colours of the blocks one after the other. roof: { colour,
 * parts: shares of the way round that have one, [from, to], reach: how far in, from 0 to 1 }
 */
export const stadium = (b, { field, outside, height, seats, colour = MARBLE, roof, grass = LAWN, tiers = 2, wall = ARCHES }) => {
  const count = 72,
    ring = (share, up) => {
      const [width, depth] = [0, 1].map((k) => field[k] + (outside[k] - field[k]) * share);
      return Array.from({ length: count + 1 }, (_, i) => {
        const angle = (i / count) * 2 * Math.PI;
        return [(Math.cos(angle) * width) / 2, up, (Math.sin(angle) * depth) / 2];
      });
    };
  b.walls(oval(field[0], field[1], 48), 0.25, 0.05, grass, {}, grass);
  const strip = (inner, outer, colourAt, share = () => true) => {
    for (let i = 0; i < count; i++) if (share(i / count)) b.quad([inner[i + 1], inner[i], outer[i], outer[i + 1]], colourAt(i));
  };
  for (let tier = 0; tier < tiers; tier++) {
    const [from, to] = [tier / tiers, (tier + 0.94) / tiers],
      [low, high] = [1.4 + (height - 3) * from * 1.02, 1 + (height - 2) * to];
    strip(ring(0.06 + from * 0.86, low), ring(0.06 + to * 0.86, high), (i) =>
      i % 6 == 0 ? [0.42, 0.41, 0.39] : seats[(Math.floor(i / 6) + tier) % seats.length],
    );
    strip(ring(0.06 + from * 0.86, low - 1.4), ring(0.06 + from * 0.86, low), () => [0.5, 0.49, 0.46]);
  }
  const top = ring(1, height),
    foot = ring(1, 0),
    inside = ring(0.9, height - 1.6);
  for (let i = 0; i < count; i++) {
    b.quad([foot[i + 1], foot[i], top[i], top[i + 1]], colour, { wall, across: 1, up: Math.max(1, Math.round(height / 6)) });
    b.quad([inside[i + 1], inside[i], top[i], top[i + 1]], colour);
  }
  if (!roof) return;
  const edge = ring(1.03, height + 5),
    inner = ring(1 - (roof.reach ?? 0.7), height + (roof.rise ?? 9));
  strip(
    inner,
    edge,
    () => roof.colour,
    (share) => isWithin(share, roof.parts ?? [[0, 1]]),
  );
  for (let i = 0; i < count; i += 3)
    if (isWithin(i / count, roof.parts ?? [[0, 1]]))
      b.box([0.7, 6, 0.7], [edge[i][0] * 0.985, height - 1, edge[i][2] * 0.985], [0.6, 0.61, 0.62]);
};
/** Lamps on masts, around a field: at an oval of this size */
export const floodlights = (b, size, height, count = 4) => {
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * 2 * Math.PI,
      [x, z] = [(Math.cos(angle) * size[0]) / 2, (Math.sin(angle) * size[1]) / 2];
    b.tier([1.6, 1.6], [0.8, 0.8], height, [x, 0, z], [0.55, 0.56, 0.57]);
    b.box([8, 6, 1], [x, height, z], [0.85, 0.85, 0.8]);
  }
};
/** A modern tower: an outline drawn in towards the top in steps. parts: [share of the height, how wide, …] */
export const skyscraper = (
  b,
  outline,
  height,
  {
    colour = [0.42, 0.45, 0.48],
    glass = [0.05, 0.085, 0.12],
    parts = [[1, 1]],
    wall = CURTAIN,
    bay = 3.4,
    storey = 3.8,
    crown,
  } = {},
) => {
  let from = 0;
  for (const [upTo, size] of parts) {
    const points = outline.map(([x, z]) => [x * size, z * size]);
    b.walls(points, from * height, (upTo - from) * height, wall == CURTAIN ? glass : colour, { wall, bay, storey });
    b.walls(points.map(([x, z]) => [x * 1.015, z * 1.015]), upTo * height - 1, 1.6, colour); // prettier-ignore
    from = upTo;
  }
  if (crown) crown(b, height);
};
/** Outlines around 0, 0 */
export const rectangle = (width, depth) => [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]]; // prettier-ignore
/** An outline as it is on the map, seen from the middle of a landmark at { x, z, angle } */
export const fromMap = (points, { x, z, angle = 0 }) => {
  const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([px, pz]) => [(px - x) * cosine + (pz - z) * sine, (pz - z) * cosine - (px - x) * sine]);
};
/** A temple tower: steps with niches, a crown on top */
export const shikhara = (b, width, height, [x, y, z], colour, { steps = 6, top = GOLD } = {}) => {
  let [up, size] = [y, width];
  for (let i = 0; i < steps; i++) {
    const next = width * (1 - ((i + 1) / steps) ** 1.7 * 0.74),
      tall = (height * 0.86) / steps;
    b.tier([size, size], [next, next], tall, [x, up, z], colour, {
      wall: NICHES,
      bay: Math.max(1.2, width / 7),
      storey: tall / 2,
    });
    [up, size] = [up + tall, next];
  }
  b.round([[size * 0.4, 0], [size * 0.72, 0.03], [size * 0.72, 0.07], [size * 0.3, 0.1]].map(([r, h]) => [r, h * height]), [x, up, z], colour, { sides: 12 }); // prettier-ignore
  b.round([[0, 0.08], [size * 0.2, 0.1], [size * 0.24, 0.13], [size * 0.08, 0.17], [0, 0.24]].map(([r, h]) => [r, h * height]), [x, up, z], top, { sides: 10 }); // prettier-ignore
};

/**
 * Puts the landmarks of a city together. Each: { x, z, angle, room: [width, depth] around it where no plain houses are, isClear: no trees
 * either, boxes: [[x, z, width, depth, height]] for its shadow, in its own metres, make: (b) => … }
 */
export const landmarkSet = (list) => {
  const rooms = [],
    clearings = [],
    boxes = [];
  for (const { x, z, angle = 0, room, isClear, boxes: own = [] } of list) {
    const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
    if (room) rooms.push({ x, z, width: room[0], depth: room[1], angle });
    if (isClear) clearings.push([x, z, Math.hypot(...room) / 2]);
    for (const [bx, bz, width, depth, height] of own)
      boxes.push([x + bx * cosine - bz * sine, z + bx * sine + bz * cosine, width, depth, angle, height]);
  }
  const buildings = list.map(({ x, z, angle = 0, make }) => () => {
    const b = makeBuilder();
    b.moveTo(x, z, angle);
    make(b);
    return b.finish();
  });
  return { buildings, rooms, clearings, boxes };
};
