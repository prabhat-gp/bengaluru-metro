import { ARCHES, BATTLEMENTS, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

const X = -96,
  Z = -2534,
  WALL = [0.42, 0.35, 0.25],
  RED = [0.3, 0.11, 0.075],
  STONE = [0.44, 0.4, 0.33];

// from OpenStreetMap: [x, z] from the middle
// prettier-ignore
const OUTLINE = [
  [-2.7, 16.5], [1.5, 19.1], [7.7, 19.4], [13.3, 15.4], [14.9, 7.8], [11.5, 2.2], [14.3, -0.7], [19.5, 4.5], [24.6, -0.5], [21.1, -3.7],
  [25.2, -3.8], [25.3, -7.1], [39.6, -24.4], [17.3, -42.8], [13.4, -42.6], [-1.7, -25.8], [-6.8, -29.9], [-11.9, -24.5], [-18, -30],
  [-24.9, -22.7], [-18.6, -17.2], [-23.5, -12], [-22, -6.8], [-20, -4.2], [-12.7, -0.7], [-16.6, 3.4], [-11.9, 7.7], [-22.6, 18.7],
  [-29.5, 12], [-45.6, 28.7], [-39.6, 34.5], [-43.6, 38.9], [-35.8, 45.9], [-31.4, 40.9], [-27.9, 44.1], [-14.1, 30.2], [-10.6, 30.7],
  [-9.6, 28.5], [-10.7, 25.9], [-6.3, 20.8], [-3.5, 20.5],
];
// x, z, radius, height
const TURRETS = [
  [4.6, 9.8, 7.6, 14],
  [16, -45.4, 2.4, 18],
  [24, -5, 2.6, 19],
  [13, 1, 2.6, 21],
  [-19.8, -8.6, 4.6, 16],
  [39, -24.4, 2.2, 17],
  [-11.4, 4, 2.4, 19],
  [-10.4, 29, 2.2, 17],
  [-45, 29, 2, 16],
];

/** Bangalore Palace: a small castle with towers and battlements */
export const makePalace = () => {
  const { moveTo, box, walls, round, finish } = makeBuilder(),
    gaps = { wall: BATTLEMENTS, bay: 1.7, storey: 1.6 };
  const addTurret = (x, z, radius, height) => {
    const ring = (wide, from, to) => [
      [radius * wide, from],
      [radius * wide, to],
    ];
    round(ring(1, 0, height), [x, 0, z], STONE, { sides: 10, wall: ARCHES, windows: Math.max(4, Math.round(radius * 1.6)) });
    round(ring(1.12, height - 0.5, height), [x, 0, z], RED, { sides: 10 });
    round(ring(1.1, 0, 1.6), [x, height, z], STONE, { sides: 10, wall: BATTLEMENTS, windows: Math.round(radius * 3.6) });
    const roof = [
      [radius, height],
      [0, height],
    ];
    round(roof, [x, 0, z], [0.2, 0.19, 0.175], { sides: 10 });
  };
  moveTo(X, Z);
  walls(OUTLINE, 0, 11, WALL, { wall: ARCHES, bay: 3.6, storey: 5.5 }, [0.19, 0.18, 0.16]);
  walls(OUTLINE, 11, 0.5, RED, {}, null);
  walls(OUTLINE, 11.5, 1.6, STONE, gaps, null);
  for (const turret of TURRETS) addTurret(...turret);
  // the square keep
  moveTo(X, Z, 0.73);
  box([12, 17, 12], [-5.5, 0, -10], WALL, { wall: ARCHES, bay: 4, storey: 5.6 });
  for (const z of [-16, -4]) box([12, 1.6, 0.3], [-5.5, 17, z], STONE, gaps, null);
  for (const x of [-11.5, 0.5]) box([0.3, 1.6, 12], [x, 17, -10], STONE, gaps, null);
  return finish();
};
