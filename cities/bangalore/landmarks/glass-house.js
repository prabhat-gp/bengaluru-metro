import { GLOW, PLAIN, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

const GLASS = [0.16, 0.23, 0.22],
  IRON = [0.62, 0.64, 0.58],
  STONE = [0.42, 0.38, 0.32],
  PANES = { wall: GLOW, bay: 1.7, storey: 2.6 },
  // from the crossing: which way, how long, how wide
  ARMS = [
    [-1, 0, 28, 17],
    [1, 0, 56, 14],
    [0, -1, 33, 17],
    [0, 1, 33, 17],
  ],
  WALL = 6.5; // metres

/** The Glass House in Lalbagh: four halls of iron and glass that meet under a stepped lantern */
export const makeGlassHouse = () => {
  const { moveTo, box, vault, round, finish } = makeBuilder();
  moveTo(-687.6, 2861.2, 0.25);
  for (const [right, front, length, width] of ARMS) {
    const isAlongZ = right == 0,
      middle = 9 + (length - 9) / 2,
      at = (y, along = middle) => [right * along, y, front * along],
      size = (across, height, along) => (isAlongZ ? [across, height, along] : [along, height, across]);
    box(size(width + 1.4, 0.7, length - 8), at(0), STONE);
    box(size(width, WALL, length - 9), at(0.7), GLASS, PANES, null);
    box(size(width + 0.8, 0.4, length - 8.6), at(WALL + 0.7), IRON, {}, null);
    vault([length - 9, width, 4.6], at(WALL + 1), GLASS, { wall: GLOW, isAlongZ });
    // ribs on the roof, and the front with its arch
    for (let along = 9; along <= length + 0.1; along += (length - 9) / 6)
      vault([0.35, width + 0.5, 4.9], at(WALL + 1, along), IRON, { wall: PLAIN, isAlongZ });
    box(size(3, 1.3, length - 12), at(WALL + 5.4), GLASS, PANES, IRON);
    for (const side of [-1, 1]) {
      const [x, , z] = at(0, length);
      box([0.9, WALL + 2.4, 0.9], [x + (isAlongZ ? (side * width) / 2 : 0), 0, z + (isAlongZ ? 0 : (side * width) / 2)], IRON);
    }
  }
  // the lantern
  box([20, 10, 20], [0, 0.7, 0], GLASS, PANES, IRON);
  box([20.8, 0.5, 20.8], [0, 10.7, 0], IRON);
  const step = (radius, from, height) => {
    const ring = [
        [radius, 0],
        [radius, height],
      ],
      edge = [
        [radius + 0.6, 0],
        [radius + 0.6, 0.4],
        [radius * 0.8, 1.5],
      ];
    round(ring, [0, from, 0], GLASS, { sides: 8, wall: GLOW, windows: 40 });
    round(edge, [0, from + height, 0], IRON, { sides: 8 });
  };
  step(9.2, 11.2, 3);
  step(6.6, 15.4, 2.6);
  step(3.8, 19.2, 2);
  round(
    [
      [3.2, 0],
      [2.4, 1.2],
      [0.5, 2.2],
      [0.12, 2.6],
      [0.08, 5],
    ],
    [0, 22.4, 0],
    IRON,
    { sides: 8 },
  );
  return finish();
};
