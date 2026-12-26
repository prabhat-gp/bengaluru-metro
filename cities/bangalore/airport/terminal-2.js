import {
  CAGE,
  CANES,
  CURTAIN,
  GLOW,
  HALL,
  HEDGE,
  LATTICE,
  METAL,
  ROAD,
  SLATS,
  SOLAR,
} from '../../../src/engine/city/landmark-builder.js';
import { deck } from '../../../src/engine/city/bridge-model.js';
import { corridor, strut } from '../../../src/engine/city/landmark-parts.js';
import { T2_EAST_BRIDGES, T2_NORTH_BRIDGES } from './bridges.js';
import { FORECOURT, LEVEL, RAMPS } from './roads.js';
import { makeAirBridge } from './terminal-1.js';

/*
 * Terminal 2, the one in a garden. One flat roof in two halves, with a band of glass between them, over bamboo and glass. The cars for the
 * departures drive up to its doors on a deck, those for the arrivals below it. A strip of forest behind it, and the gates in brick beyond.
 * Places are from the map and from above, heights from photos: the ceiling is 14 metres over the deck
 */

const PARAPET = [0.37, 0.35, 0.305],
  FASCIA = [0.31, 0.235, 0.155],
  BAMBOO = [0.56, 0.42, 0.265],
  ROOM = [0.5, 0.36, 0.2], // the hall behind the glass
  CANE = [0.33, 0.228, 0.125],
  BASKET = [0.5, 0.36, 0.19],
  BRICK = [0.2, 0.098, 0.07],
  CREAM = [0.45, 0.42, 0.36],
  STONE = [0.36, 0.35, 0.33],
  STEEL = [0.44, 0.43, 0.41],
  GLASS_ROOF = [0.1, 0.17, 0.2],
  PLANTS = [0.036, 0.062, 0.022],
  LEAVES = [0.06, 0.115, 0.035],
  ASPHALT = [0.1, 0.099, 0.1],
  CEILING = LEVEL + 14,
  ROOF = CEILING + 2.3,
  BAY = 18, // metres from column to column
  METRES = true,
  NO_LINES = Array(4).fill([0.5, 0]);

/** A box between its edges on the map: [west, east, north, south] */
const block = (b, [west, east, north, south], low, high, colour, look, roof) =>
  b.box([east - west, high - low, south - north], [(west + east) / 2, low, (north + south) / 2], colour, look, roof);
const grow = ([west, east, north, south], by) => [west - by, east + by, north - by, south + by];
/** A flat piece. isBelow: seen from below */
const level = (b, [west, east, north, south], y, colour, look) =>
  b.quad([[west, y, south], [east, y, south], [east, y, north], [west, y, north]], colour, look); // prettier-ignore

/** Four bundles of canes with light between them, tied together three times */
const makeColumn = (b, x, z, low, high) => {
  for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) // prettier-ignore
    b.round([[0.46, low], [0.46, high]], [x + a * 0.55, 0, z + c * 0.55], CANE, { sides: 8, wall: CANES, windows: 14, inMetres: METRES }); // prettier-ignore
  const tall = high - low;
  for (const share of [0.12, 0.42, 0.72])
    for (const up of [-0.28, 0.28])
      b.box([2.24, 0.16, 2.24], [x, low + tall * share + up, z], [CANE[0] * 0.8, CANE[1] * 0.78, CANE[2] * 0.72]);
};
/** Baskets that hang from the ceiling, one below the other */
const makeLantern = (b, x, z, size, drop) => {
  const top = CEILING - drop,
    shape = [[0.12, 0], [0.8, 0.5], [0.95, 1], [0.6, 1.7], [0.24, 2.2], [0.62, 2.8], [0.66, 3.2], [0.3, 3.8], [0.12, 4.6]]; // prettier-ignore
  b.round(shape.map(([r, y]) => [r * size, y * size]), [x, top - 4.6 * size, z], BASKET, { sides: 9, wall: CAGE, windows: 22, inMetres: METRES }); // prettier-ignore
  b.round([[0.05, 0], [0.05, drop]], [x, top, z], BASKET, { sides: 4 }); // prettier-ignore
};

/** The roof: pale edges, dark panels and skylights on it, a ceiling of crossed boards, and a deep band of wood around it */
const makeRoof = (b, plan) => {
  const [west, east, north, south] = plan;
  block(b, plan, CEILING, ROOF, FASCIA, { wall: SLATS }, false);
  level(b, plan, CEILING, BAMBOO, { wall: LATTICE });
  const inner = grow(plan, -4.5);
  level(b, inner, ROOF, PARAPET, { wall: SOLAR });
  for (const edge of [
    [west, east, north, inner[2]],
    [west, east, inner[3], south],
    [west, inner[0], inner[2], inner[3]],
    [inner[1], east, inner[2], inner[3]],
  ])
    level(b, edge, ROOF, PARAPET, { wall: METAL });
};
const HALF_ROOFS = [
  [13260, 13492, -24760, -24602],
  [13508, 13683, -24760, -24602],
];
const makeHall = (b) => {
  HALF_ROOFS.forEach((plan) => makeRoof(b, plan));
  // between the two, and in the roof: glass over the gardens inside
  const pane = (plan, y, high) => {
    const [west, east, north, south] = plan;
    block(b, plan, y, y + high, PARAPET, {}, false);
    level(b, plan, y + high, GLASS_ROOF, {
      wall: CURTAIN,
      across: Math.round((east - west) / 3),
      up: Math.round((south - north) / 3),
    });
  };
  pane([13491, 13509, -24744, -24604], ROOF - 1.6, 0.5);
  for (const plan of [
    [13360, 13399, -24718, -24697],
    [13399, 13463, -24710, -24705],
    [13360, 13399, -24663, -24642],
    [13399, 13463, -24655, -24650],
    [13616, 13659, -24716, -24692],
  ])
    pane(plan, ROOF - 0.2, 1);

  const glass = [13312, 13676, -24751, -24611],
    [west, east, north, south] = glass;
  block(b, glass, LEVEL, CEILING + 0.2, ROOM, { wall: HALL }, false);
  // the floor of the hall sticks out all around; below it brick and glass, further in
  block(b, [west, east + 4, north - 4, south + 4], LEVEL - 1.1, LEVEL - 0.02, CREAM, {}, STONE);
  level(b, [west, east + 4, north - 4, south + 4], LEVEL - 1.1, CREAM);
  const [left, right, back, front] = [west - 1, east - 3, north + 3, south - 3],
    count = 20;
  for (let i = 0; i < count; i++) {
    const [x0, x1] = [i, i + 1].map((n) => left + ((right - left) * n) / count),
      isBrick = i % 4 == 2;
    for (const [p, q, z] of [
      [x0, x1, front],
      [x1, x0, back],
    ])
      b.quad([[p, 0, z], [q, 0, z], [q, LEVEL - 1.1, z], [p, LEVEL - 1.1, z]], isBrick ? BRICK : ROOM, { wall: isBrick ? SLATS : HALL }); // prettier-ignore
  }
  b.quad([[left, 0, back], [left, 0, front], [left, LEVEL - 1.1, front], [left, LEVEL - 1.1, back]], ROOM, { wall: HALL }); // prettier-ignore
  b.quad([[right, 0, front], [right, 0, back], [right, LEVEL - 1.1, back], [right, LEVEL - 1.1, front]], BRICK, { wall: SLATS }); // prettier-ignore
  // slender posts of steel from the ground to the roof, and round pillars of brick under the floor
  for (let x = west + 9; x < east + 4; x += BAY)
    for (const [z, inside] of [
      [north - 5.4, 4],
      [south + 5.4, -4],
    ]) {
      strut(b, [x, 0, z], [x, CEILING + 0.1, z], 0.22, 0.22, STEEL, 8);
      b.round([[0.8, 0], [0.8, LEVEL - 1.1]], [x, 0, z + inside], BRICK, { sides: 12 }); // prettier-ignore
    }
};

/** The deck with three roads in front of the doors */
const makeForecourt = (b) => {
  const [west, east, north, south] = FORECOURT,
    road = LEVEL - 0.02,
    kerb = LEVEL + 0.14,
    top = (plan, y, colour, look) => level(b, plan, y, colour, look);
  // what is under the roof is told by 100 more across: see ROAD in landmark.frag.glsl
  const ground = ([w, e], y, colour, left, right) => {
    const cuts = [north, -24760, -24602, south, ...CROSSINGS.flatMap((at) => [at - 5, at + 5])].sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) {
      const [n, s] = [cuts[i - 1], cuts[i]],
        middle = (n + s) / 2,
        more = w > 13262 && middle > -24760 && middle < -24602 ? 100 : 0,
        isCrossing = CROSSINGS.some((at) => Math.abs(at - middle) < 5), // no lines there
        [p, q] = (isCrossing ? [left, left] : [left, right]).map((across) => across + more);
      top([w, e, n, s], y, colour, { wall: ROAD, uvs: [[p, s], [q, s], [q, n], [p, n]] }); // prettier-ignore
    }
  };
  // from the west: an edge with plants, a road, an island, a road, an island with columns, a road, and the pavement at the doors
  const ROADS = [
      [13251.6, 13264.4],
      [13266.6, 13278.6],
      [13287.4, 13298.8],
    ],
    ISLANDS = [
      [13264.4, 13266.6],
      [13278.6, 13287.4],
      [13298.8, east],
    ],
    CROSSINGS = [-24778, -24682, -24585, -24497];
  for (const [w, e] of ROADS) {
    const lanes = Math.round((e - w) / 3.3);
    ground([w, e], road, ASPHALT, 0.05, lanes - 0.05);
    for (const at of CROSSINGS)
      for (let x = w + 0.7; x < e - 0.5; x += 1.2)
        top([x, x + 0.6, at - 2.2, at + 2.2], road + 0.05, [0.6, 0.59, 0.56], { wall: ROAD, uvs: NO_LINES });
  }
  for (const [w, e] of ISLANDS) {
    block(b, [w, e, north, south], road, kerb, STONE, {}, false);
    ground([w, e], kerb, [0.42, 0.4, 0.36], 200.5, 200.5);
  }
  // the edge of the deck: a pale band, and a hedge along it
  block(b, [west, 13251.6, north, south], LEVEL - 1.5, LEVEL + 0.9, CREAM, {}, PLANTS);
  // bougainvillea hangs over it
  const across = (z) => {
    const [wide, high] = [
      1 + 0.22 * Math.sin(z * 0.9) + 0.14 * Math.sin(z * 2.3),
      1.7 + 0.4 * Math.sin(z * 0.63 + 1) + 0.25 * Math.sin(z * 1.9),
    ];
    return [[-1.1 * wide, -0.7], [-1.35 * wide, 0.5], [-0.75 * wide, high * 0.9], [0.45 * wide, high], [1.15 * wide, 0.9], [1.1, 0]] // prettier-ignore
      .map(([x, y]) => [west + 1 + x, LEVEL + y, z]);
  };
  for (let z = north; z < south; z += 1.5) {
    const [p, q] = [across(z), across(Math.min(south, z + 1.5))];
    for (let i = 1; i < p.length; i++) b.quad([p[i - 1], q[i - 1], q[i], p[i]], LEAVES, { wall: HEDGE });
  }
  level(b, [west, east, north, south], LEVEL - 1.5, STONE); // seen from below
  for (const [z, turn] of [
    [north, 1],
    [south, -1],
  ])
    // prettier-ignore
    b.quad([[turn > 0 ? east : west, LEVEL - 1.5, z], [turn > 0 ? west : east, LEVEL - 1.5, z], [turn > 0 ? west : east, LEVEL - 0.05, z], [turn > 0 ? east : west, LEVEL - 0.05, z]], CREAM);
  b.quad([[east, LEVEL - 1.5, south], [east, LEVEL - 1.5, -24600], [east, LEVEL + 1, -24600], [east, LEVEL + 1, south]], CREAM); // prettier-ignore
  for (let z = -24771; z < south; z += BAY)
    for (const x of [13253, 13265.5, 13283, 13301]) b.round([[0.75, 0], [0.75, LEVEL - 1.5]], [x, 0, z], BRICK, { sides: 12 }); // prettier-ignore
  // the arrivals
  level(b, [west, east, north, south], 0.06, [0.17, 0.165, 0.155], { wall: ROAD, uvs: [[0.05, south], [10.95, south], [10.95, north], [0.05, north]] }); // prettier-ignore
  // columns up to the roof stand on the same grid
  for (let k = 0; k < 9; k++) {
    const z = -24753 + k * BAY;
    for (const x of [13265.5, 13283, 13301]) makeColumn(b, x, z, kerb, CEILING + 0.3);
    if (k == 8) continue;
    for (const [x, turn] of [
      [13274, 0],
      [13292, 1.1],
    ])
      for (let i = 0; i < 5; i++) {
        const angle = turn + i * 1.26 + k * 0.7;
        makeLantern(b, x + Math.cos(angle) * 2.3, z + BAY / 2 + Math.sin(angle) * 2.3, 0.85 + (i % 3) * 0.14, 0.3 + ((i * 2 + k) % 4) * 0.55); // prettier-ignore
      }
  }
  // boards that tell the doors
  for (let i = 0; i < 4; i++) block(b, [13282, 13284, -24735 + i * 36, -24734.6 + i * 36], LEVEL + 3.6, LEVEL + 5.4, [0.02, 0.02, 0.02], {}, false); // prettier-ignore
  for (const ramp of RAMPS) deck(b, ramp, { colour: [0.44, 0.43, 0.4], thick: 1.5, pier: { every: 30, width: 1.8 } });
};

/** The gates: brick below, glass, and a deep band of brick under the roof */
const makePier = (b, plan) => {
  block(b, grow(plan, -2.5), 0, 5, BRICK, { wall: SLATS }, false);
  block(b, grow(plan, 0.8), 4.7, 5.5, CREAM, {}, CREAM);
  block(b, plan, 5.5, 12.4, ROOM, { wall: HALL }, false);
  block(b, grow(plan, 3), 12.4, 15.8, BRICK, { wall: SLATS }, false);
  const roof = grow(plan, 3),
    [west, east, north, south] = roof;
  level(b, roof, 12.4, BAMBOO, { wall: SLATS });
  level(b, roof, 15.8, PARAPET, { wall: METAL });
  level(b, grow(roof, -4), 15.95, PARAPET, { wall: SOLAR });
  const isWide = east - west > south - north,
    long = isWide ? east - west : south - north;
  for (let at = 9; at < long; at += BAY / 2)
    for (const side of [-1, 1]) {
      const [x, z] = isWide
        ? [west + at, side > 0 ? south - 1.7 : north + 1.7]
        : [side > 0 ? east - 1.7 : west + 1.7, north + at];
      b.round([[0.42, 0], [0.42, 12.5]], [x, 0, z], CREAM, { sides: 10 }); // prettier-ignore
    }
};
/** A tower in the forest: a tall basket of bent canes around a round building */
const makeBasketTower = (b, x, z) => {
  const shape = [[5.4, 0], [4.7, 5], [4.8, 10], [6, 15], [7.7, 20], [8.5, 25], [8.1, 30], [6.7, 34]], // prettier-ignore
    look = { sides: 28, wall: CAGE, windows: 56, inMetres: METRES },
    DARK = [0.13, 0.082, 0.045];
  b.round(shape.slice(0, 5).map(([r, y]) => [r * 0.84, y]), [x, 0, z], DARK, { sides: 20 }); // prettier-ignore
  b.round([[6.6, 20], [7, 24]], [x, 0, z], DARK, { sides: 20 }); // prettier-ignore
  b.round([[7, 24], [6.8, 28.5]], [x, 0, z], [0.1, 0.12, 0.12], { sides: 20, wall: GLOW }); // prettier-ignore
  b.round([[6.8, 28.5], [5.6, 33], [0, 33.4]], [x, 0, z], DARK, { sides: 20 }); // prettier-ignore
  b.round(shape, [x, 0, z], [0.5, 0.36, 0.2], look);
  for (const [r, y] of [[4.95, 10], [7.8, 20], [8.6, 25], [8.2, 30], [6.8, 34]]) // prettier-ignore
    b.round([[r - 0.15, y - 0.2], [r + 0.2, y - 0.2], [r + 0.2, y + 0.2], [r - 0.15, y + 0.2]], [x, 0, z], CANE, { sides: 28 }); // prettier-ignore
};
/** Pavilions of woven cane under the trees */
const makePavilion = (b, x, z, size) => {
  for (let i = 0; i < 6; i++) {
    const [dx, dz] = [Math.cos((i / 3) * Math.PI), Math.sin((i / 3) * Math.PI)].map((v) => v * size * 0.75);
    strut(b, [x + dx, 0, z + dz], [x + dx, 3.7, z + dz], 0.14, 0.14, CANE, 5);
  }
  b.round([[size, 3.6], [size * 0.86, 4.6], [size * 0.5, 5.5], [0, 5.9]], [x, 0, z], BAMBOO, { sides: 16 }); // prettier-ignore
};

export const makeTerminal2 = (b) => {
  makeHall(b);
  makeForecourt(b);
  // the garden is crossed on two closed bridges as wide as houses
  for (const plan of [
    [13535, 13551, -24816, -24748],
    [13643, 13660, -24816, -24748],
  ]) {
    block(b, plan, 5.2, 11.4, ROOM, { wall: HALL }, false);
    block(b, grow(plan, 1.2), 4.6, 5.4, CREAM, {}, CREAM);
    block(b, grow(plan, 1.6), 11.4, 12.3, CREAM, {}, PARAPET);
    for (const z of [-24806, -24788, -24770])
      for (const side of [1, -1]) b.round([[0.6, 0], [0.6, 4.7]], [(plan[0] + plan[1]) / 2 + side * 5, 0, z], CREAM, { sides: 10 }); // prettier-ignore
  }
  makePier(b, [13379, 13740, -24840, -24816]);
  makePier(b, [13716, 13740, -24812, -24431]);
  // a low roof with a garden on it, between the hall and the gates to the east, and the low house to the south
  block(b, [13684, 13712, -24703, -24540], 0, 5.2, STONE, { wall: SLATS }, [0.36, 0.35, 0.32]);
  for (const z of [-24690, -24668, -24646, -24600, -24570]) block(b, [13700, 13709, z, z + 13], 5.2, 5.7, STONE, {}, PLANTS);
  block(b, [13320, 13453, -24599, -24562], 0, 6.4, CREAM, { wall: HALL }, [0.36, 0.35, 0.32]);
  block(b, [13320, 13341, -24598, -24563], 6.4, 6.9, CREAM, {}, [0.56, 0.56, 0.54]);
  block(b, [13411, 13433, -24600, -24586], 6.4, 9, CREAM, {}, [0.12, 0.05, 0.04]);
  block(b, [13455, 13574, -24564, -24557], 4.6, 5, CREAM, {}, [0.54, 0.53, 0.5]);
  for (let x = 13461; x < 13574; x += 12) b.box([0.4, 4.6, 0.4], [x, 0, -24560.5], CREAM);
  makeBasketTower(b, 13598, -24790);
  makeBasketTower(b, 13699, -24764);
  for (const [x, z, size] of [
    [13352, -24778, 5],
    [13500, -24790, 6],
    [13575, -24776, 5],
    [13680, -24790, 5],
  ])
    makePavilion(b, x, z, size);
  for (const [start] of T2_NORTH_BRIDGES) {
    corridor(b, [start[0], -24843, 5.5], [...start, 4.8], CREAM, { width: 4.2, tall: 3.4 });
    b.round([[0.8, 0], [0.8, 5.2]], [start[0], 0, -24866], CREAM, { sides: 10 }); // prettier-ignore
  }
  for (const [start] of T2_EAST_BRIDGES) {
    corridor(b, [13743, start[1], 5.5], [...start, 4.8], CREAM, { width: 4.2, tall: 3.4 });
    b.round([[0.8, 0], [0.8, 5.2]], [13760, 0, start[1]], CREAM, { sides: 10 }); // prettier-ignore
  }
  [...T2_NORTH_BRIDGES, ...T2_EAST_BRIDGES].forEach(([start, joint, door], i) =>
    makeAirBridge(b, start, joint, door, CREAM, i < 5 && i % 2 ? 3.1 : 5, 4.8),
  );
};
