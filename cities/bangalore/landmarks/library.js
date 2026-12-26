import { ARCHES, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

const RED = [0.36, 0.075, 0.05],
  WHITE = [0.62, 0.58, 0.5],
  TILES = [0.24, 0.07, 0.045];
// from OpenStreetMap: [x, z] from the middle
// prettier-ignore
const OUTLINE = [
  [-9.2, -13.6], [-10.2, -9.4], [-14.9, -10.7], [-19.4, 10], [-22.2, 15.9], [-15.9, 17.5], [-13.7, 9.6], [-7, 11.4], [-4.5, 14.8],
  [-1.2, 14.7], [-0.2, 13.2], [7.2, 15.2], [3.2, 23], [10, 24.8], [18.3, -1.4], [13.6, -2.7], [14.8, -8.4], [13.8, -14.2], [8.6, -19.4],
  [1.3, -21.2], [-5.1, -19.2],
];

/** The State Central Library in Cubbon Park: red walls, white frames, tiled roofs and a round tower */
export const makeLibrary = () => {
  const { moveTo, box, tier, walls, round, finish } = makeBuilder();
  moveTo(-250.5, 147.9);
  walls(OUTLINE, 0, 1, WHITE, {}, null);
  walls(OUTLINE, 1, 8.4, RED, { wall: ARCHES, bay: 3.2, storey: 8.4 }, null);
  walls(OUTLINE, 9.4, 0.8, WHITE, {}, TILES);
  moveTo(-250.5, 147.9, 0.27);
  tier([26, 14], [15, 1], 6, [0, 10.2, 1], TILES);
  const tower = (x, z, radius, height) => {
    const ring = [
      [radius, 0],
      [radius, height],
    ];
    round(ring, [x, 0, z], RED, { sides: 16, wall: ARCHES, windows: 8 });
    round(
      [
        [radius + 0.5, 0],
        [radius + 0.5, 0.6],
      ],
      [x, height, z],
      WHITE,
      { sides: 16 },
    );
    round(
      [
        [radius + 0.3, 0],
        [0.1, radius * 1.5],
        [0.05, radius * 1.5 + 2],
      ],
      [x, height + 0.6, z],
      TILES,
      { sides: 16 },
    );
  };
  tower(0, -12, 7.4, 11);
  tower(-3, 14, 3, 13);
  box([5, 6, 4], [-3, 0, 17], WHITE, { wall: ARCHES, bay: 5, storey: 6 }, TILES);
  return finish();
};
