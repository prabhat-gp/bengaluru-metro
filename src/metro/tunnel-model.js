import * as THREE from 'three';
import { LINE_COLOUR, box, merge } from '../engine/geometry.js';
import { ISLAND, LANE } from '../engine/measures.js';
import { makeSection } from './pieces.js';

// What a surface is made of. The shader gets the same names
const SURFACES = [
    'LINING',
    'BED',
    'LAMP',
    'STEEL',
    'PLAIN',
    'FLOOR',
    'PANEL',
    'CEILING',
    'STRIP',
    'BAND',
    'STEPS',
    'HOLE',
    'HOOD',
  ],
  [LINING, BED, LAMP, STEEL, PLAIN, FLOOR, PANEL, CEILING, STRIP, BAND, STEPS, HOLE, HOOD] = SURFACES.keys();
export const SURFACE_NUMBERS = Object.fromEntries(SURFACES.map((name, i) => [name, i]));

// metres, up from the track and aside from the middle
const EDGE = 3.62, // of a platform
  CEILING_AT = 4.9,
  FLOOR_AT = 1.05,
  HALF_ISLAND = 2 * LANE + ISLAND - EDGE, // half the width of a platform between the tracks
  NEAR_CEILING = CEILING_AT - 0.03;
export const WALL = 9.6;

const LINING_GREY = [0.4, 0.395, 0.375],
  BALLAST = [0.15, 0.147, 0.14],
  RAIL = [0.5, 0.51, 0.53],
  RAIL_FOOT = [0.12, 0.1, 0.09],
  THIRD_RAIL = [0.62, 0.47, 0.06],
  LEDGE = [0.34, 0.335, 0.32],
  CABLE = [0.03, 0.03, 0.035],
  STONE = [0.34, 0.33, 0.31],
  PLATFORM_FRONT = [0.1, 0.1, 0.1],
  EDGE_LINE = [0.8, 0.8, 0.78],
  TACTILE = [0.7, 0.5, 0.04],
  WALL_COLOUR = [0.5, 0.49, 0.46],
  CEILING_COLOUR = [0.42, 0.42, 0.41],
  WHITE = [1, 1, 1],
  BENCH = [0.42, 0.43, 0.45],
  BENCH_LEG = [0.2, 0.2, 0.21],
  COLUMN = [0.55, 0.54, 0.51],
  COLUMN_FOOT = [0.2, 0.2, 0.2],
  STEP_COLOUR = [0.36, 0.355, 0.34],
  STAIR_SIDE = [0.2, 0.23, 0.25],
  END_WALL = [0.38, 0.375, 0.355],
  PLATFORM_END = [0.3, 0.295, 0.28],
  LINTEL = [0.17, 0.167, 0.158];

const mirrored = (parts) => parts.map(([z0, y0, z1, y1, ...rest]) => [-z1, y1, -z0, y0, ...rest]);
const onBothSides = (parts) => [...parts, ...mirrored(parts)];
// what is on the right side of a platform between the tracks: moved outwards
const moveOut = (parts) => parts.map(([z0, y0, z1, y1, ...rest]) => [z0 + ISLAND, y0, z1 + ISLAND, y1, ...rest]);

const RAILS = [
    [1.29, 0, 1.29, 0.2, RAIL_FOOT, PLAIN],
    [1.29, 0.2, 1.43, 0.2, RAIL, STEEL],
    [2.72, 0, 2.72, 0.2, RAIL_FOOT, PLAIN],
    [2.72, 0.2, 2.86, 0.2, RAIL, STEEL],
  ],
  POWER_RAIL = [
    [3.3, 0.5, 3.58, 0.5, THIRD_RAIL, HOOD],
    [3.3, 0.28, 3.3, 0.5, THIRD_RAIL, HOOD],
  ],
  CEILING_LIGHTS = [
    [8.62, NEAR_CEILING, 8.28, NEAR_CEILING, WHITE, STRIP],
    [5.12, NEAR_CEILING, 4.78, NEAR_CEILING, WHITE, STRIP],
  ],
  WALL_BAND = [WALL - 0.03, 3.72, WALL - 0.03, 4.02, LINE_COLOUR, BAND];

// the round lining of a tunnel, from the ledge on one side over the top to the other: [z, y]
const ARCH = Array.from({ length: 17 }, (_, i) => {
    const start = -0.17,
      angle = start + ((Math.PI - 2 * start) * i) / 16;
    return [5.4 * Math.cos(angle), 1.7 + 4.5 * Math.sin(angle)];
  }),
  ARCH_PARTS = ARCH.slice(1).map((point, i) => [...ARCH[i], ...point, LINING_GREY, LINING]);

export const bore = makeSection([
    [-1.25, 0, 1.25, 0, BALLAST, BED],
    ...onBothSides([
      [1.25, 0, 4, 0, BALLAST, BED],
      [4, 0, 4, 0.95, LINING_GREY, PLAIN],
      [4, 0.95, 5.32, 0.95, LEDGE, PLAIN],
      [4.02, 0.962, 4.16, 0.962, [0.75, 0.56, 0.05], PLAIN],
      [4.72, 3.62, 4.72, 3.8, WHITE, LAMP],
      [5.14, 1.95, 5.14, 2.02, RAIL, STEEL],
      [5.2, 2.3, 5.2, 2.38, CABLE, PLAIN],
      [5.19, 2.46, 5.19, 2.54, CABLE, PLAIN],
      [5.17, 2.62, 5.17, 2.72, [0.16, 0.07, 0.02], PLAIN],
      ...RAILS,
      ...POWER_RAIL,
    ]),
    ...ARCH_PARTS,
  ]),
  hall = makeSection([
    [-EDGE, 0, EDGE, 0, BALLAST, BED],
    ...onBothSides([
      [EDGE, 0, EDGE, 0.85, PLATFORM_FRONT, PLAIN],
      [EDGE - 0.06, 0.85, EDGE - 0.06, FLOOR_AT, LINE_COLOUR, BAND],
      [EDGE - 0.06, FLOOR_AT, WALL, FLOOR_AT, STONE, FLOOR],
      [EDGE, 1.056, EDGE + 0.16, 1.056, EDGE_LINE, PLAIN],
      [EDGE + 0.62, 1.056, EDGE + 1.02, 1.056, TACTILE, PLAIN],
      [WALL, FLOOR_AT, WALL, CEILING_AT, WALL_COLOUR, PANEL],
      WALL_BAND,
      [WALL, CEILING_AT, 3.9, CEILING_AT, CEILING_COLOUR, CEILING],
      ...CEILING_LIGHTS,
      [3.9, CEILING_AT, 3.9, 6.3, [0.16, 0.165, 0.17], CEILING],
      [3.86, CEILING_AT, 3.86, 5.2, LINE_COLOUR, BAND],
      [3.9, 6.3, 0, 6.3, [0.09, 0.092, 0.096], CEILING],
      ...RAILS,
      ...POWER_RAIL,
    ]),
  ]),
  hallWithIsland = makeSection([
    [-HALF_ISLAND, FLOOR_AT, HALF_ISLAND, FLOOR_AT, STONE, FLOOR],
    [WALL, CEILING_AT, -WALL, CEILING_AT, CEILING_COLOUR, CEILING],
    ...onBothSides([
      [HALF_ISLAND, FLOOR_AT, HALF_ISLAND, 0.85, LINE_COLOUR, BAND],
      [HALF_ISLAND, 0.85, HALF_ISLAND, 0, PLATFORM_FRONT, PLAIN],
      [HALF_ISLAND - 0.16, 1.056, HALF_ISLAND, 1.056, EDGE_LINE, PLAIN],
      [HALF_ISLAND - 1.02, 1.056, HALF_ISLAND - 0.62, 1.056, TACTILE, PLAIN],
      [HALF_ISLAND, 0, 4 + ISLAND, 0, BALLAST, BED],
      [4 + ISLAND, 0, 4 + ISLAND, 0.95, LINING_GREY, PLAIN],
      [4 + ISLAND, 0.95, WALL, 0.95, LEDGE, PLAIN],
      [WALL, 0.95, WALL, CEILING_AT, WALL_COLOUR, PANEL],
      WALL_BAND,
      ...CEILING_LIGHTS,
      ...moveOut(RAILS),
    ]),
  ]);

const makeColumn = (z) => [
  [box(0.78, 3.84, 0.78, 0, 2.97, z), COLUMN, PLAIN],
  [box(0.84, 0.34, 0.84, 0, 1.22, z), COLUMN_FOOT, PLAIN],
  [box(0.84, 0.1, 0.84, 0, 3.86, z), LINE_COLOUR, BAND],
];
const makeBenchLegs = (z, depth) => [4.2, 5.8].map((x) => [box(0.08, 0.42, depth, x, 1.26, z), BENCH_LEG, PLAIN]);
const makeSeat = (z) => [box(2.1, 0.07, 0.5, 5, 1.5, z), BENCH, PLAIN];
// facing: 1 or -1, the side of the stairs that is seen
const makeStairs = (z, facing) => {
  const steps = Array.from({ length: 22 }, (_, i) => [box(0.3, 0.17, 1.8, i * 0.3, 1.135 + i * 0.17, z), STEP_COLOUR, STEPS]);
  const sides = [z - 0.9, z + 0.9].map((aside) => {
    const side = new THREE.PlaneGeometry(1, 1),
      { position, normal } = side.attributes;
    [
      [-0.3, 2.05],
      [6.6, 5.9],
      [-0.3, 1.05],
      [6.6, 4.9],
    ].forEach(([x, y], i) => {
      position.setXYZ(i, x, y, aside);
      normal.setXYZ(i, 0, 0, -facing);
    });
    return [side, STAIR_SIDE, PLAIN];
  });
  // where they go through the ceiling
  const opening = new THREE.PlaneGeometry(5.6, 1.86).rotateX(Math.PI / 2).translate(3.9, CEILING_AT - 0.012, z);
  return [[opening, [0.01, 0.01, 0.01], HOLE], ...steps, ...sides];
};

// the outline of the tunnel in the wall at the end of a station. Around an island it is wider, and only its middle stays where it is
const moveOutward = (z) => z + ISLAND * Math.max(-1, Math.min(1, z / 1.25));
const faceAlong = (geometry, x) => {
  const { normal } = geometry.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, x, 0, 0);
  return geometry;
};
const drawOutline = (path, points) => points.forEach(([z, y], i) => (i ? path.lineTo(z, y) : path.moveTo(z, y)));
// the piece of wall between the flat ceiling and the round top of the tunnel, as you see it from the tunnel
const makeLintel = () => {
  const bottom = CEILING_AT - 0.05,
    points = [],
    arch = ARCH.map(([z, y]) => [moveOutward(z), y]);
  arch.slice(1).forEach(([z1, y1], i) => {
    const [z0, y0] = arch[i];
    if (y0 > bottom) points.push([z0, y0]);
    if (y0 > bottom != y1 > bottom) points.push([z0 + ((z1 - z0) * (bottom - y0)) / (y1 - y0), bottom]);
  });
  const shape = new THREE.Shape();
  drawOutline(shape, points);
  return faceAlong(new THREE.ShapeGeometry(shape).rotateY(-Math.PI / 2).translate(-0.03, 0, 0), -1);
};
const makeEndWall = (hasIsland) => {
  const wall = new THREE.Shape(),
    opening = new THREE.Path(),
    out = hasIsland ? moveOutward : (z) => z,
    top = hasIsland ? CEILING_AT - 0.02 : Infinity;
  drawOutline(wall, [
    [-WALL, -0.2],
    [WALL, -0.2],
    [WALL, 6.4],
    [-WALL, 6.4],
  ]);
  drawOutline(opening, [
    [out(-4), -0.1],
    [out(4), -0.1],
    [out(4), 0.95],
    ...ARCH.map(([z, y]) => [out(z), Math.min(y, top)]),
    [out(-4), 0.95],
  ]);
  wall.holes.push(opening);
  // the ends of the platforms
  const platformEnd = (width, z) => [
    new THREE.PlaneGeometry(width, FLOOR_AT).rotateY(-Math.PI / 2).translate(-0.01, 0.525, z),
    PLATFORM_END,
    PLAIN,
  ];
  return merge([
    [faceAlong(new THREE.ShapeGeometry(wall).rotateY(-Math.PI / 2), 1), END_WALL, PANEL],
    ...(hasIsland
      ? [platformEnd(HALF_ISLAND * 2, 0), [makeLintel(), LINTEL, PANEL]]
      : [-1, 1].map((side) => platformEnd(5.56 - EDGE, (side * (5.44 + EDGE)) / 2))),
  ]);
};

/** Columns and benches for every 10 m, stairs, and the wall at each end with the tunnel in it */
export const sideThings = {
    bay: merge([-1, 1].flatMap((side) => [...makeColumn(side * 6.75), makeSeat(side * 9.1), ...makeBenchLegs(side * 9.1, 0.44)])),
    stairs: merge([...makeStairs(-8.4, -1), ...makeStairs(8.4, 1)]),
    endWall: makeEndWall(false),
  },
  islandThings = {
    bay: merge([
      ...makeColumn(0),
      ...[-0.42, 0.42].map(makeSeat),
      [box(2.1, 0.5, 0.06, 5, 1.8, 0), BENCH, PLAIN],
      ...makeBenchLegs(0, 1.2),
    ]),
    stairs: merge(makeStairs(0, 1)),
    endWall: makeEndWall(true),
  };

/** The opening of a tunnel, to fill with daylight */
export const makeTunnelEnd = () => {
  const shape = new THREE.Shape();
  drawOutline(shape, [[-4, 0], [4, 0], [4, 0.95], ...ARCH, [-4, 0.95]]);
  return new THREE.ShapeGeometry(shape).rotateY(-Math.PI / 2);
};
