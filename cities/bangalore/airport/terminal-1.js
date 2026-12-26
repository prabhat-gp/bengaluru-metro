import { BARE, HALL, LIGHT, LOUVRES, METAL, PIERS, SLATS } from '../../../src/engine/city/landmark-builder.js';
import { corridor, strut } from '../../../src/engine/city/landmark-parts.js';
import { T1_BRIDGES } from './bridges.js';

/*
 * Terminal 1: one roof in a long wave, like a smile. Low over the middle of the front, high near its corners, and down again along the sides.
 * Measured on the drawings of the architects and from above
 */

const WHITE = [0.47, 0.462, 0.435],
  OLD_ROOF = [0.4, 0.392, 0.365],
  EDGE = [0.25, 0.258, 0.268],
  CEILING = [0.56, 0.53, 0.48],
  STEEL = [0.74, 0.73, 0.71],
  GRANITE = [0.085, 0.088, 0.095],
  INSIDE = [0.3, 0.325, 0.315],
  SKYLIGHT = [0.15, 0.155, 0.155],
  DAYLIGHT = [0.9, 0.92, 0.9],
  WALL = [0.36, 0.36, 0.35];
const [WEST, EAST, NORTH, SOUTH] = [12453, 12881, -24961, -24767],
  // the roof of the first terminal, in the middle of the new one: shares of the length and the depth
  OLD = { west: 0.248, east: 0.748, north: 0.036, south: 0.773 },
  THICK = 2.1,
  LIP = 1.9;

const between = (from, to, share) => from + (to - from) * share,
  smooth = (from, to, x) => {
    const share = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return share * share * (3 - 2 * share);
  };
/** From the edge of the plan to its rounded corner: metres to step in. toEnd: metres to the edge that the corner leads to */
const rounded = (toEnd, radius) => (toEnd > radius ? 0 : radius - Math.sqrt(Math.max(0, radius ** 2 - (radius - toEnd) ** 2)));
/** u: from the west to the east end, v: from the planes to the road, both 0 to 1 */
const height = (u, v) => {
  const end = Math.abs(2 * u - 1),
    middle = 17 - 5.4 * smooth(0.72, 1, v),
    crest = 17 + 12 * smooth(0, 0.62, v) - 2 * smooth(0.62, 1, v),
    side = 17 - 5.6 * smooth(0, 0.34, v) + 14.8 * smooth(0.36, 0.95, v),
    toCrest = smooth(0.02, 0.8, end) ** 1.25,
    toSide = Math.max(0, (end - 0.72) / 0.28) ** 1.9;
  return between(between(middle, crest, toCrest), side, toSide);
};
const place = (u, v) => {
  const end = Math.abs(2 * u - 1),
    z = between(NORTH + 7 * u, SOUTH - 13 * end ** 2.4, v),
    inset = rounded(z - NORTH, 10) + rounded(SOUTH - 13 - z, 24) + 4 * Math.abs(2 * v - 0.95) ** 3;
  return [between(WEST + inset, EAST - inset * 0.8, u), height(u, v), z];
};
const minus = (p, q) => p.map((value, i) => value - q[i]);
const normalAt = (u, v, sign) => {
  const step = 0.004,
    [x0, y0, z0] = minus(place(Math.min(1, u + step), v), place(Math.max(0, u - step), v)),
    [x1, y1, z1] = minus(place(u, Math.min(1, v + step)), place(u, Math.max(0, v - step))),
    n = [y1 * z0 - z1 * y0, z1 * x0 - x1 * z0, x1 * y0 - y1 * x0],
    length = Math.hypot(...n) * sign;
  return n.map((value) => value / length);
};
// closer together where the plan bends, and exactly at the edges of the older roof
const pieces = (from, to, count) => Array.from({ length: count }, (_, i) => between(from, to, i / count));
const US = [
    ...[0, 0.006, 0.02, 0.045],
    ...pieces(0.075, OLD.west, 8),
    ...pieces(OLD.west, OLD.east, 22),
    ...pieces(OLD.east, 0.925, 8),
    ...[0.925, 0.955, 0.98, 0.994, 1],
  ],
  VS = [
    ...[0, 0.006, 0.018],
    ...pieces(OLD.north, OLD.south, 16),
    ...[OLD.south, 0.81, 0.85, 0.885, 0.915, 0.94, 0.96, 0.976, 0.988, 0.996, 1],
  ];

/** Where a place on the ground is under the roof */
const roofAt = (x, z) => {
  let [u, v] = [(x - WEST) / (EAST - WEST), (z - NORTH) / (SOUTH - NORTH)];
  for (let i = 0; i < 4; i++) {
    const [px, , pz] = place(u, v);
    u = Math.min(1, Math.max(0, u + (x - px) / (EAST - WEST)));
    v = Math.min(1, Math.max(0, v + (z - pz) / (SOUTH - NORTH)));
  }
  return height(u, v);
};

const makeRoof = (b) => {
  const under = ([x, y, z]) => [x, y - THICK, z];
  for (let j = 1; j < VS.length; j++)
    for (let i = 1; i < US.length; i++) {
      const ring = [[US[i - 1], VS[j]], [US[i], VS[j]], [US[i], VS[j - 1]], [US[i - 1], VS[j - 1]]], // prettier-ignore
        corners = ring.map(([u, v]) => place(u, v)),
        [u, v] = [(US[i] + US[i - 1]) / 2, (VS[j] + VS[j - 1]) / 2],
        isOld = u > OLD.west && u < OLD.east && v > OLD.north && v < OLD.south;
      b.quad(corners, isOld ? OLD_ROOF : WHITE, {
        wall: isOld ? LOUVRES : METAL,
        smooth: ring.map(([p, q]) => normalAt(p, q, 1)),
        uvs: isOld && corners.map(([x, , z]) => [(x - WEST) / 2.38, (z - NORTH) / 11.9]),
      });
      b.quad(corners.map(under), CEILING, { wall: SLATS, smooth: ring.map(([p, q]) => normalAt(p, q, -1)) });
    }
  // the rounded edge of polished sheets
  const edge = [
    ...US.map((u) => [u, 1]),
    ...VS.toReversed().slice(1).map((v) => [1, v]),
    ...US.toReversed().slice(1).map((u) => [u, 0]),
    ...VS.slice(1).map((v) => [0, v]),
  ].map(([u, v]) => place(u, v)); // prettier-ignore
  const count = edge.length - 1,
    outAt = (i) => {
      const [x, , z] = minus(edge[(i + 1) % count], edge[(i + count - 1) % count]),
        length = Math.hypot(x, z) || 1;
      return [-z / length, x / length];
    };
  const profile = [[0, 0, 1], [LIP * 0.72, -0.28, 0.6], [LIP, -THICK * 0.55, 0], [LIP * 0.6, -THICK * 0.95, -0.7], [0, -THICK, -1]], // prettier-ignore
    at = (i, [far, down]) => {
      const [x, y, z] = edge[i % count],
        [ox, oz] = outAt(i % count);
      return [x + ox * far, y + down, z + oz * far];
    },
    facing = (i, [, , up]) => {
      const [ox, oz] = outAt(i % count),
        flat = Math.sqrt(1 - up * up);
      return [ox * flat, up, oz * flat];
    };
  for (let i = 0; i < count; i++)
    profile.slice(1).forEach((low, k) => {
      const high = profile[k];
      b.quad([at(i, low), at(i + 1, low), at(i + 1, high), at(i, high)], EDGE, {
        smooth: [facing(i, low), facing(i + 1, low), facing(i + 1, high), facing(i, high)],
      });
    });
  // a line of light under it, along the front and around its corners
  const line = (v0, v1, from, to) => {
    for (let i = 0; i < 40; i++) {
      const at = (share, v) => {
        const [x, y, z] = place(between(from, to, share), v);
        return [x, y - THICK - 0.12, z];
      };
      b.quad([at(i / 40, v0), at((i + 1) / 40, v0), at((i + 1) / 40, v1), at(i / 40, v1)], [0.8, 0.86, 1], {
        wall: LIGHT,
        uvs: LAMP,
      });
    }
  };
  line(0.972, 0.976, 0.05, 0.36);
  line(0.972, 0.976, 0.64, 0.95);
};
const LAMP = Array(4).fill([0, 1.6]),
  NO_LAMP = Array(4).fill([0, 0.1]);
/** Skylights of 15 by 3.6 metres, one row between those of the next, as they lie on the map. Their light falls through the ceiling */
const makeSkylights = (b) => {
  const [wide, deep] = [15 / (EAST - WEST), 3.6 / (SOUTH - NORTH)],
    PARTS = 3;
  const panel = (u, v, grow, up, colour, look) => {
    for (let i = 0; i < PARTS; i++) {
      const at = (share, side) => {
        const [x, y, z] = place(u + (share - 0.5) * (wide + (2 * grow) / 428), v + side * (deep / 2 + grow / 194));
        return [x, y + up, z];
      };
      b.quad([at(i / PARTS, 1), at((i + 1) / PARTS, 1), at((i + 1) / PARTS, -1), at(i / PARTS, -1)], colour, look);
    }
  };
  for (let column = 0; column < 17; column++)
    for (let row = 0; row < 9; row++) {
      const u = 0.047 + column * 0.0566,
        v = 0.9 - row * 0.1228 - (column % 2 ? 0.056 : 0);
      if (v < 0.05 || (u > OLD.west - 0.022 && u < OLD.east + 0.022 && v < OLD.south + 0.02)) continue;
      panel(u, v, 0.35, 0.16, [0.5, 0.49, 0.47]);
      panel(u, v, 0, 0.3, SKYLIGHT, { wall: LOUVRES, uvs: [[0, 0.1], [1.7, 0.1], [1.7, 0.8], [0, 0.8]] }); // prettier-ignore
      panel(u, v, 0, -THICK - 0.14, DAYLIGHT, { wall: LIGHT, uvs: NO_LAMP });
    }
  // the older roof: nine bays, and a flat beam between every two
  for (let k = 0; k <= 9; k++) {
    const u = between(OLD.west, OLD.east, k / 9);
    for (let i = 0; i < 12; i++) {
      const ends = [i, i + 1].map((n) => between(OLD.north, OLD.south, n / 12)),
        at = (v, side, up) => {
          const [x, y, z] = place(u, v);
          return [x + side * 1.1, y + up, z];
        };
      const [p, q] = ends;
      b.quad([at(q, -1, 0.5), at(q, 1, 0.5), at(p, 1, 0.5), at(p, -1, 0.5)], WHITE);
      for (const side of [-1, 1])
        b.quad([at(p, side, -0.1), at(q, side, -0.1), at(q, side, 0.5), at(p, side, 0.5)], [0.33, 0.325, 0.3]);
    }
  }
};
/** Six white bars that open like a fan out of a block of dark stone */
const makeBranches = (b, x, z, isTurned = false) => {
  const foot = 3.4,
    spread = Math.max(2.6, (roofAt(x, z) - THICK - foot) * 0.36);
  b.tier([3.2, 3.2], [2, 2], foot, [x, 0, z], GRANITE);
  for (const a of [-1, 0, 1])
    for (const c of [-1, 1]) {
      const [along, aside] = [a * spread, c * (a ? 1.5 : 2.2)],
        [tx, tz] = isTurned ? [x + aside, z + along] : [x + along, z + aside],
        [fx, fz] = isTurned ? [c * 0.4, a * 0.6] : [a * 0.6, c * 0.4];
      strut(b, [x + fx, foot - 0.2, z + fz], [tx, roofAt(tx, tz) - THICK + 0.1, tz], 0.3, 0.24, STEEL, 7);
    }
};
const makeWalls = (b) => {
  const [west, east, north, south] = [WEST + 27, EAST - 25, NORTH + 12, SOUTH - 55],
    corners = [[west, south], [east, south], [east, north], [west, north]]; // prettier-ignore
  corners.forEach(([x0, z0], side) => {
    const [x1, z1] = corners[(side + 1) % 4],
      count = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 9),
      at = (i) => [between(x0, x1, i / count), between(z0, z1, i / count)],
      foot = side == 2 ? 4.2 : 0.4;
    for (let i = 0; i < count; i++) {
      const [[ax, az], [cx, cz]] = [at(i), at(i + 1)],
        top = (x, z) => roofAt(x, z) - THICK + 0.05,
        up = (y, x, z) => [x, y, z];
      b.quad([up(foot, ax, az), up(foot, cx, cz), up(top(cx, cz), cx, cz), up(top(ax, az), ax, az)], INSIDE, { wall: HALL });
      // on the side of the planes the lower floor is closed, with doors for the bags
      b.quad([up(0, ax, az), up(0, cx, cz), up(foot, cx, cz), up(foot, ax, az)], side == 2 ? WALL : GRANITE, {
        wall: side == 2 ? PIERS : BARE,
        across: 1,
      });
    }
  });
  // the entrances on the side of the road
  for (let x = west + 26; x < east - 20; x += 46) {
    b.box([13, 3.6, 5], [x, 0, south + 2.4], INSIDE, { wall: HALL }, WHITE);
    b.box([15, 0.35, 8], [x, 3.6, south + 3.4], [0.66, 0.66, 0.65]);
  }
  // pillars of dark stone between the glass
  for (let x = west + 60; x < east - 40; x += 23) b.box([2.2, roofAt(x, south) - THICK, 1.6], [x, 0, south + 1.1], GRANITE);
};
/** The narrow part to the east, where the gates are */
const makePier = (b) => {
  const [west, east, north, south] = [12880, 13098, -24945, -24901],
    [x, z] = [(west + east) / 2, (north + south) / 2];
  b.box([east - west, 4.4, south - north], [x, 0, z], WALL, { wall: PIERS, bay: 7, storey: 4.4 }, false);
  b.box([east - west, 5.8, south - north - 1], [x, 4.4, z], INSIDE, { wall: HALL }, false);
  b.box([east - west + 6, 0.9, south - north + 7], [x + 1, 10.2, z], EDGE);
  b.vault([east - west + 6, south - north + 6, 2.6], [x + 1, 11.1, z], WHITE, { wall: METAL });
  corridor(b, [13098, -24935, 4.4], [13163, -24935, 4.4], WHITE, { width: 7, tall: 4 });
};
export const makeTerminal1 = (b) => {
  makeRoof(b);
  makeSkylights(b);
  makeWalls(b);
  makePier(b);
  // every 24 metres, in two rows over the road and one along each side
  for (let i = 0; i <= 16; i++) {
    const x = WEST + 24 + i * 23.75,
      [, , edge] = place((x - WEST) / (EAST - WEST), 1);
    makeBranches(b, x, edge - 9);
    if (Math.abs(i - 8) > 2) makeBranches(b, x, edge - 33);
  }
  for (let i = 0; i < 6; i++) {
    makeBranches(b, WEST + 13, NORTH + 16 + i * 23.75, true);
    if (i > 1) makeBranches(b, EAST - 11, NORTH + 16 + i * 23.75, true); // the gates begin further north
  }
  // to the planes: a fixed way, a joint, and the bridge that moves
  for (const [start, joint, door] of T1_BRIDGES) {
    const wall = start[0] > 13100 ? -24931 : start[0] > 12880 ? -24945 : NORTH + 12;
    corridor(b, [start[0], wall, 4.4], [...start, 4.4], WHITE, { width: 3.6 });
    makeAirBridge(b, start, joint, door, WHITE);
  }
};
/** From the end of the fixed way to the door of a plane, on its two wheels */
export const makeAirBridge = (b, start, joint, door, colour, sill = 3.1, from = 4.4) => {
  const [dx, dz] = [joint[0] - start[0], joint[1] - start[1]],
    share = 0.78,
    [wx, wz] = [start[0] + dx * share, start[1] + dz * share],
    floor = between(from, sill, share);
  b.round([[2.5, 0], [2.5, 3.4], [0.2, 3.9]], [start[0], from - 0.1, start[1]], colour, { sides: 12 }); // prettier-ignore
  b.round([[0.7, 0], [0.7, from]], [start[0], 0, start[1]], EDGE, { sides: 8 }); // prettier-ignore
  corridor(b, [...start, from], [...joint, sill], colour, { width: 2.9, tall: 2.7 });
  corridor(b, [...joint, sill - 0.05], [...door, sill - 0.05], [0.3, 0.31, 0.33], { width: 3.6, tall: 3 });
  for (const side of [-1, 1]) {
    const [ox, oz] = [(-dz / Math.hypot(dx, dz)) * side * 1.7, (dx / Math.hypot(dx, dz)) * side * 1.7];
    b.box([0.4, floor + 0.4, 0.4], [wx + ox, 0.4, wz + oz], EDGE);
    b.box([1, 1.1, 1], [wx + ox, 0, wz + oz], [0.03, 0.03, 0.03]);
  }
};
