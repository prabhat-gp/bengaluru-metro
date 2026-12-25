import { ARCHES, PIERS, makeBuilder } from './builder.js';
import { VIDHANA_SOUDHA } from './places.js';

const GRANITE = [0.56, 0.52, 0.45],
  PALE_GRANITE = [0.66, 0.625, 0.555],
  DARK_GRANITE = [0.4, 0.37, 0.32],
  ROOF = [0.38, 0.355, 0.31],
  LAWN = [0.072, 0.1, 0.032],
  BRASS = [0.62, 0.42, 0.08],
  BASE = 7, // metres: height of the ground floor, which the great stairs climb
  STOREYS = 13.6, // of the two floors above it
  EAVES = BASE + STOREYS,
  STEPS = 14,
  COLUMN = [
    [1.45, 0],
    [1.45, 0.7],
    [1.05, 1.1],
    [0.98, 11.2],
    [1.25, 11.6],
    [1.7, 12.6],
    [1.7, 13.4],
  ];

/** The seat of the state government: granite wings around two courts, a wide flight of stairs, twelve tall columns and the domes */
export const makeVidhanaSoudha = () => {
  const { moveTo, box, tier, round, finish } = makeBuilder();
  // a cornice that stands out, with a low wall on top
  const addCornice = (width, depth, [x, y, z]) => {
    tier([width + 1.2, depth + 1.2], [width + 3.4, depth + 3.4], 0.7, [x, y, z], DARK_GRANITE, {}, null);
    box([width + 3.4, 0.5, depth + 3.4], [x, y + 0.7, z], PALE_GRANITE);
    box([width + 0.6, 1.5, depth + 0.6], [x, y + 1.2, z], GRANITE, {}, ROOF);
  };
  const addWing = (width, depth, x, z) => {
    box([width + 1.4, BASE - 0.6, depth + 1.4], [x, 0, z], DARK_GRANITE, { wall: ARCHES, bay: 5, storey: 6.4 });
    box([width + 2.4, 0.6, depth + 2.4], [x, BASE - 0.6, z], PALE_GRANITE);
    box([width, STOREYS, depth], [x, BASE, z], GRANITE, { wall: ARCHES, bay: 4.1, storey: STOREYS / 2 });
    addCornice(width, depth, [x, EAVES, z]);
  };
  // on a drum with openings, a bit wider in the middle like a lotus, with a brass top
  const addDome = (radius, [x, y, z]) => {
    const inRadii = (profile) => profile.map(([r, h]) => [r * radius, h * radius]),
      sides = radius > 6 ? 24 : 14;
    round(
      inRadii([
        [1.16, 0],
        [1.16, 0.12],
        [0.98, 0.2],
      ]),
      [x, y, z],
      PALE_GRANITE,
      { sides },
    );
    round(
      inRadii([
        [0.94, 0],
        [0.94, 0.62],
      ]),
      [x, y + radius * 0.2, z],
      GRANITE,
      { sides, wall: ARCHES, windows: sides },
    );
    round(
      inRadii([
        [0.94, 0],
        [1.14, 0.08],
        [1.14, 0.16],
        [0.97, 0.24],
      ]),
      [x, y + radius * 0.82, z],
      PALE_GRANITE,
      { sides },
    );
    round(
      inRadii([
        [0.97, 0],
        [1.03, 0.2],
        [1.01, 0.42],
        [0.9, 0.67],
        [0.7, 0.88],
        [0.42, 1.03],
        [0.2, 1.1],
        [0.16, 1.18],
      ]),
      [x, y + radius * 1.06, z],
      GRANITE,
      { sides },
    );
    round(
      inRadii([
        [0.2, 0],
        [0.24, 0.06],
        [0.1, 0.14],
        [0.13, 0.24],
        [0.05, 0.34],
        [0, 0.62],
      ]),
      [x, y + radius * 2.24, z],
      BRASS,
      { sides: 8 },
    );
  };

  moveTo(VIDHANA_SOUDHA.x, VIDHANA_SOUDHA.z, VIDHANA_SOUDHA.angle);
  for (const z of [-50, 48]) addWing(182, 22, 0, z);
  for (const x of [-98, 98]) addWing(20, 78, x, -1);
  // the corners stand out a little and carry a dome each
  for (const x of [-96, 96])
    for (const z of [-49, 47]) {
      addWing(27, 27, x, z);
      box([19, 3.4, 19], [x, EAVES + 2.7, z], GRANITE, { wall: PIERS, bay: 2.4, storey: 3.4 }, ROOF);
      addDome(6.6, [x, EAVES + 6.1, z]);
    }
  // the middle: a storey higher, and stepped up to the great dome
  addWing(62, 112, 0, 0);
  box([54, 6.4, 100], [0, EAVES + 2.7, 1], GRANITE, { wall: ARCHES, bay: 4.2, storey: 6.4 }, ROOF);
  addCornice(54, 100, [0, EAVES + 9.1, 1]);
  box([31, 6, 31], [0, EAVES + 11.8, 34], GRANITE, { wall: PIERS, bay: 2.8, storey: 6 }, ROOF);
  addCornice(31, 31, [0, EAVES + 17.8, 34]);
  addDome(10.4, [0, EAVES + 20.4, 34]);
  for (const x of [-22, 22]) for (const z of [15, 46]) addDome(3.4, [x, EAVES + 11.8, z]);

  // the porch: twelve columns above the stairs
  const front = 58,
    depth = 13;
  box([66, BASE, depth + 3], [0, 0, front + depth / 2], DARK_GRANITE, {}, PALE_GRANITE);
  for (let i = 0; i < 12; i++) round(COLUMN, [-29.7 + i * 5.4, BASE, front + depth - 1.6], PALE_GRANITE, { sides: 12 });
  box([66, 3.4, depth], [0, BASE + 13.4, front + depth / 2], GRANITE, {}, ROOF);
  addCornice(66, depth, [0, BASE + 16.8, front + depth / 2]);
  box([26, 3.6, 5], [0, BASE + 19.5, front + depth - 3], GRANITE, { wall: PIERS, bay: 2.6, storey: 3.6 }, ROOF);
  addDome(2.6, [0, BASE + 23.1, front + depth - 3]);
  for (let i = 0; i < STEPS; i++) {
    const down = (i + 1) / (STEPS + 1);
    box([62, BASE * (1 - down), 1.25], [0, 0, front + depth + 2 + i * 1.2], PALE_GRANITE);
  }
  for (const x of [-33, 33])
    box([3, BASE * 0.62, STEPS * 1.2], [x, 0, front + depth + 1.5 + STEPS * 0.6], GRANITE, {}, PALE_GRANITE);
  for (const x of [-68, 68]) box([64, 0.3, 26], [x, 0, front + 18], LAWN);
  return finish();
};
