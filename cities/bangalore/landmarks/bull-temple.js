import { ARCHES, NICHES, makeBuilder } from '../../../src/engine/city/landmark-builder.js';
import { makeGopurams } from './gopuram.js';

const STONE = [0.4, 0.37, 0.32],
  PAINTS = { WHITE: [0.62, 0.53, 0.36], CREAM: [0.55, 0.3, 0.16], GOLD: [0.72, 0.44, 0.07] },
  BULL = [0.07, 0.065, 0.06];

/** The Bull Temple in Basavanagudi: a stone hall with a tower over the door, and the great bull inside */
export const makeBullTemple = () => {
  const builder = makeBuilder(),
    { moveTo, box, round, finish } = builder,
    { addTower } = makeGopurams(builder, PAINTS);
  moveTo(-2707.2, 3744.3, -0.884);
  box([58, 1.2, 36.7], [0, 0, 0], STONE);
  box([38, 6, 22], [-7, 1.2, 0], STONE, { wall: NICHES, bay: 2.4, storey: 6 });
  box([40, 0.8, 24], [-7, 7.2, 0], PAINTS.WHITE);
  // an open hall of pillars in front
  for (const x of [14, 18.5, 23]) for (const z of [-7, -2.4, 2.4, 7]) box([0.8, 5, 0.8], [x, 1.2, z], STONE);
  box([14, 0.8, 18], [18.5, 6.2, 0], STONE);
  addTower(18.5, 0, 9, 4, 2.4, 7);
  addTower(-19, 0, 8, 4, 2.2, 8);
  box([9, 4, 9], [-3, 8, 0], PAINTS.WHITE, { wall: ARCHES, bay: 3, storey: 4 });
  // a bull that rests on the wall, as on the real one
  for (const x of [-23, 9]) {
    box([3, 1.3, 1.5], [x, 8, 9], BULL);
    round(
      [
        [0.7, 0],
        [0.6, 0.9],
        [0, 1.3],
      ],
      [x + 1.5, 8.6, 9],
      BULL,
      { sides: 8 },
    );
  }
  return finish();
};
