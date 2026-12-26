import { ARCHES, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

const RED = [0.33, 0.085, 0.06],
  TRIM = [0.6, 0.56, 0.48],
  ROOF = [0.15, 0.06, 0.048],
  FRONT = 39.5, // metres from the middle to the porches
  COLUMN = [
    [0.72, 0],
    [0.6, 11.4],
    [0.95, 11.8],
    [0.95, 12.4],
  ];

/** The High Court: the long red building across the road from Vidhana Soudha */
export const makeHighCourt = () => {
  const { moveTo, box, tier, quad, round, finish } = makeBuilder();
  const addWing = (width, depth, x, z) => {
    const height = 14.5;
    box([width + 1, 1.6, depth + 1], [x, 0, z], TRIM);
    box([width, height - 1.6, depth], [x, 1.6, z], RED, { wall: ARCHES, bay: 4.6, storey: 6.4 });
    box([width + 1.4, 0.9, depth + 1.4], [x, height, z], TRIM);
    tier([width, depth], [Math.max(width - 9, 1), Math.max(depth - 9, 1)], 3.2, [x, height + 0.9, z], ROOF);
  };
  // white columns under a gable
  const addPorch = (x, width) => {
    const [left, right, front, back] = [x - width / 2, x + width / 2, FRONT + 8, FRONT - 6],
      [eaves, ridge] = [16.4, 21.5],
      top = [x, ridge, front],
      count = width / 4;
    box([width, 1.6, 8], [x, 0, FRONT + 4], TRIM);
    box([width, 2.4, 8], [x, 14, FRONT + 4], TRIM);
    quad([[left, eaves, front], [right, eaves, front], top, top], TRIM);
    quad([[left, eaves, front], top, [x, ridge, back], [left, eaves, back]], ROOF);
    quad([top, [right, eaves, front], [right, eaves, back], [x, ridge, back]], ROOF);
    for (let i = 0; i <= count; i++) round(COLUMN, [left + 1 + (i * (width - 2)) / count, 1.6, FRONT + 7], TRIM, { sides: 8 });
  };
  moveTo(-29.7, -242.2, Math.atan2(0.722, -0.692)); // the side with the columns looks at Vidhana Soudha
  addWing(250, 17, 0, 31);
  addWing(214, 15, 0, -31);
  for (const x of [-117, -60, 0, 60, 117]) addWing(17, 48, x, 0);
  addPorch(0, 34);
  addPorch(-108, 20);
  addPorch(108, 20);
  return finish();
};
