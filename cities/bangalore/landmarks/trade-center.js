import { CURTAIN, PIERS, makeBuilder, scaled } from '../../../src/engine/city/landmark-builder.js';

const GLASS = [0.035, 0.1, 0.13],
  BAND = [0.56, 0.56, 0.54];

// from OpenStreetMap: [x, z] from the middle
// prettier-ignore
const OUTLINE = [
  [-38.5, -35.6], [-33.7, -18.2], [-24.7, -17.6], [-44.7, 10.1], [-24.8, 11.7], [-8.2, 15.3], [6.3, 20.2], [22.9, 27.3], [35.7, 35.2],
  [45.4, 44.7], [44.6, 16.2], [40.2, 12.8], [46.9, -4], [40.8, -11.7], [26.6, -19.5], [9.4, -27], [-7.2, -31.9], [-26.8, -34.9],
];

/** The World Trade Center: a curved glass slab that you see from the whole Green Line */
export const makeTradeCenter = () => {
  const { moveTo, walls, finish } = makeBuilder(),
    outline = (by) => scaled(OUTLINE, by, 2, 0);
  moveTo(-3985, -4049);
  walls(outline(1.02), 0, 12, BAND, { wall: PIERS, bay: 5, storey: 6 });
  for (const y of [12, 38, 64, 90]) {
    walls(outline(0.98), y, 24.6, GLASS, { wall: CURTAIN, bay: 1.8, storey: 4 });
    walls(outline(1.005), y + 24.6, 1.4, BAND);
  }
  walls(outline(0.8), 116, 11, GLASS, { wall: CURTAIN, bay: 1.8, storey: 3.7 });
  walls(outline(0.83), 127, 1.2, BAND);
  return finish();
};
