import { ARCHES } from '../../../src/engine/city/landmark-builder.js';

export const GRANITE = [0.56, 0.52, 0.45],
  PALE_GRANITE = [0.66, 0.625, 0.555],
  DARK_GRANITE = [0.4, 0.37, 0.32],
  ROOF = [0.38, 0.355, 0.31],
  BRASS = [0.62, 0.42, 0.08],
  BASE = 7; // metres: height of the ground floor

/** The parts the buildings of the state government are made of. storeys: height of the floors above the ground floor */
export const makeGranite = ({ box, tier, round }, storeys) => {
  const EAVES = BASE + storeys;
  // a cornice that stands out, with a low wall on top
  const addCornice = (width, depth, [x, y, z]) => {
    tier([width + 1.2, depth + 1.2], [width + 3.4, depth + 3.4], 0.7, [x, y, z], DARK_GRANITE, {}, null);
    box([width + 3.4, 0.5, depth + 3.4], [x, y + 0.7, z], PALE_GRANITE);
    box([width + 0.6, 1.5, depth + 0.6], [x, y + 1.2, z], GRANITE, {}, ROOF);
  };
  const addWing = (width, depth, x, z) => {
    box([width + 1.4, BASE - 0.6, depth + 1.4], [x, 0, z], DARK_GRANITE, { wall: ARCHES, bay: 5, storey: 6.4 });
    box([width + 2.4, 0.6, depth + 2.4], [x, BASE - 0.6, z], PALE_GRANITE);
    box([width, storeys, depth], [x, BASE, z], GRANITE, { wall: ARCHES, bay: 4.1, storey: 6.8 });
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

  return { EAVES, addCornice, addWing, addDome };
};
