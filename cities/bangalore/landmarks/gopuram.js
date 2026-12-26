import { NICHES } from '../../../src/engine/city/landmark-builder.js';

/** Temple towers full of figures, in steps, with golden pots on top. addTower(x, z, width, steps, height of a step, y) */
export const makeGopurams = ({ box, tier, round, vault }, { WHITE, CREAM, GOLD }) => {
  const addPot = (at, r) => {
    const profile = [
      [0.5, 0],
      [1, 0.8],
      [0.7, 1.6],
      [0.25, 2],
      [0.35, 2.5],
      [0, 4],
    ];
    round(
      profile.map(([radius, y]) => [radius * r, y * r]),
      at,
      GOLD,
      { sides: 8 },
    );
  };
  const addTower = (x, z, width, steps, step, y) => {
    const widthAt = (i) => width * (1 - (i / steps) * 0.56);
    for (let i = 0; i < steps; i++) {
      const [foot, top] = [widthAt(i), widthAt(i + 0.8)];
      tier([foot, foot], [top, top], step * 0.86, [x, y + i * step, z], WHITE, { wall: NICHES, bay: 1.5, storey: step });
      box([foot + 0.5, step * 0.14, foot + 0.5], [x, y + (i + 0.86) * step, z], CREAM);
    }
    const top = width * 0.44,
      topAt = y + steps * step;
    vault([top * 1.15, top * 0.9, top * 0.62], [x, topAt, z], CREAM, { wall: NICHES });
    for (const side of [-1, 0, 1]) addPot([x + side * top * 0.42, topAt + top * 0.6, z], top * 0.085);
  };
  return { addPot, addTower };
};
