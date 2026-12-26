import { ARCHES, CURTAIN, NICHES, PIERS, makeBuilder, scaled } from '../../../src/engine/city/landmark-builder.js';

const X = 340,
  Z = 430,
  STONE = [0.47, 0.39, 0.28],
  PALE = [0.56, 0.5, 0.4],
  BLUE_GLASS = [0.03, 0.075, 0.13];

// outlines from OpenStreetMap: [x, z] from the middle
// prettier-ignore
const TOWER = [
    [-26.3, -15.3], [-15.9, -10.6], [-21.1, 1.3], [-19.4, 5.9], [-23.8, 6.9], [-23, 17.9], [-32.6, 13.1], [-45.4, 17.8], [-50.5, 6.7],
    [-62.6, 1.4], [-60, -4.3], [-61.8, -5.1], [-54.3, -21.8], [-51, -20.3], [-48.6, -25.4], [-32.5, -18.2], [-27.9, -19.2],
  ],
  CANBERRA = [
    [42.3, 3.1], [56.8, 9.6], [51.6, 21.3], [67.5, 30.1], [62.4, 51.6], [34.9, 39.2], [31.2, 47.4], [-6.6, 30.6], [6.3, 1.4], [37.1, 14.8],
  ],
  CONCORDE = [
    [62.1, -2.1], [39.5, -12.1], [44.7, -23.7], [7.7, -40.1], [17.1, -61], [59.6, -42.5], [60.9, -39.8], [65.1, -40.2], [69.1, -39],
    [72.4, -36.4], [74.3, -32.7], [74.8, -28.6], [73.6, -24.6], [70.9, -21.4], [64.3, -19.1], [68.8, -17.1],
  ],
  LINKS = [
    [[6.3, 1.4], [-2.8, 22.4], [-22.7, 13.8], [-13.6, -7.1]],
    [[62.1, -2.1], [56.8, 9.6], [42.3, 3.1], [47.5, -8.5]],
  ];

/** UB City: a stone tower with a stepped crown, next to it two lower blocks and the round Comet */
export const makeUbCity = () => {
  const { moveTo, walls, tier, round, finish } = makeBuilder();
  const middle = [-38.5, -2.5],
    tower = (by) => scaled(TOWER, by, ...middle);
  moveTo(X, Z);
  walls(TOWER, 0, 14, PALE, { wall: ARCHES, bay: 5, storey: 7 });
  walls(tower(0.95), 14, 66, STONE, { wall: PIERS, bay: 3.2, storey: 3.9 });
  walls(tower(0.98), 80, 1.4, PALE);
  walls(tower(0.78), 81.4, 14, STONE, { wall: PIERS, bay: 3, storey: 3.9 });
  walls(tower(0.81), 95.4, 1.2, PALE);
  walls(tower(0.56), 96.6, 9, STONE, { wall: PIERS, bay: 2.6, storey: 4.5 });
  walls(tower(0.59), 105.6, 1, PALE);
  moveTo(X + middle[0], Z + middle[1], 0.42);
  tier([13, 13], [9, 9], 6, [0, 106.6, 0], PALE, { wall: NICHES, bay: 2, storey: 6 });
  tier([8, 8], [4, 4], 4, [0, 112.6, 0], STONE);
  const spire = [
    [1.5, 0],
    [0.7, 3],
    [1.3, 4.6],
    [0.5, 6],
    [0, 11],
  ];
  round(spire, [0, 116.6, 0], [0.7, 0.44, 0.1], { sides: 8 });

  moveTo(X, Z);
  walls(CANBERRA, 0, 16, PALE, { wall: ARCHES, bay: 5, storey: 8 });
  walls(scaled(CANBERRA, 0.96, 34, 26), 16, 52, STONE, { wall: PIERS, bay: 3.2, storey: 3.9 });
  walls(scaled(CANBERRA, 0.99, 34, 26), 68, 1.2, PALE);
  walls(scaled(CANBERRA, 0.6, 34, 26), 69.2, 5, STONE, { wall: PIERS, bay: 3, storey: 5 });
  walls(CONCORDE, 0, 16, PALE, { wall: ARCHES, bay: 5, storey: 8 });
  walls(scaled(CONCORDE, 0.97, 45, -30), 16, 32, BLUE_GLASS, { wall: CURTAIN, bay: 1.8, storey: 3.9 });
  walls(CONCORDE, 48, 1.6, PALE);
  for (const link of LINKS) walls(link, 0, 18, BLUE_GLASS, { wall: CURTAIN, bay: 2.4, storey: 4.5 });

  const comet = [-18.4, 0, -121.8],
    dome = [
      [31, 0],
      [31, 1],
      [27, 1.2],
      [18, 4.4],
      [8, 6],
      [0, 6.4],
    ];
  round(
    [
      [30, 0],
      [30, 9],
    ],
    comet,
    PALE,
    { sides: 28, wall: ARCHES },
  );
  round(dome, [comet[0], 9, comet[2]], [0.3, 0.33, 0.35], { sides: 28 });
  return finish();
};
