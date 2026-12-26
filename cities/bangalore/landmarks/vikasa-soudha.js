import { ARCHES, PIERS, makeBuilder } from '../../../src/engine/city/landmark-builder.js';
import { GRANITE, ROOF, makeGranite } from './granite.js';

/** Vikasa Soudha: the younger sister of Vidhana Soudha, right beside it: a square of wings with a dome on every corner */
export const makeVikasaSoudha = () => {
  const builder = makeBuilder(),
    { moveTo, box, finish } = builder,
    { EAVES, addCornice, addWing, addDome } = makeGranite(builder, 13.6);
  moveTo(-386.3, -292.7, 0.724);
  for (const z of [-32, 32]) addWing(96, 18, 0, z);
  for (const x of [-49, 49]) addWing(18, 52, x, 0);
  for (const x of [-48, 48])
    for (const z of [-31, 31]) {
      addWing(23, 23, x, z);
      box([15, 3.2, 15], [x, EAVES + 2.7, z], GRANITE, { wall: PIERS, bay: 2.4, storey: 3.2 }, ROOF);
      addDome(5.2, [x, EAVES + 5.9, z]);
    }
  // the middle, across the court, with the large dome
  addWing(30, 84, 0, 0);
  box([26, 6, 76], [0, EAVES + 2.7, 0], GRANITE, { wall: ARCHES, bay: 4.2, storey: 6 }, ROOF);
  addCornice(26, 76, [0, EAVES + 8.7, 0]);
  box([20, 4, 20], [0, EAVES + 11.4, -24], GRANITE, { wall: PIERS, bay: 2.6, storey: 4 }, ROOF);
  addDome(7.6, [0, EAVES + 15.4, -24]);
  return finish();
};
