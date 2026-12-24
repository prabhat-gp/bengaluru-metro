import { ARCHES, GLOW, NICHES, makeBuilder } from './builder.js';

const WHITE = [0.6, 0.57, 0.5],
  CREAM = [0.5, 0.45, 0.35],
  GOLD = [0.72, 0.44, 0.07],
  GLASS = [0.055, 0.15, 0.19],
  TERRACE = [0.36, 0.34, 0.29];

/** The ISKCON temple on its hill: a stepped white building, towers full of figures, and arched glass between them */
export const makeTemple = () => {
  const { moveTo, box, tier, round, vault, finish } = makeBuilder();
  moveTo(-4532.8, -3771.2);
  box([52, 8, 72], [0, 0, 0], CREAM, { wall: ARCHES, bay: 5, storey: 8 });
  box([53, 0.9, 73], [0, 8, 0], WHITE, {}, TERRACE);
  box([45, 7, 63], [0, 8.9, 1], WHITE, { wall: NICHES, bay: 3, storey: 7 });
  box([46, 0.8, 64], [0, 15.9, 1], CREAM, {}, TERRACE);
  box([35, 8, 50], [0, 16.7, 2], WHITE, { wall: NICHES, bay: 2.6, storey: 8 });
  vault([30, 19, 9.5], [0, 18.7, 2], GLASS, { wall: GLOW });
  vault([50.6, 19, 9.5], [0, 18.7, 2], GLASS, { wall: GLOW, isAlongZ: true });
  for (const side of [-1, 1]) {
    const windows = { wall: GLOW, bay: 1.8, storey: 3.2 };
    box([1, 6.4, 20], [side * 17.7, 17, 2], GLASS, windows);
    box([20, 6.4, 1], [0, 17, 2 + side * 25.2], GLASS, windows);
  }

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
  for (const x of [-14.2, 14.2]) for (const z of [-19.5, 23.5]) addTower(x, z, 9, 5, 3.4, 24.7);
  addTower(0, 2, 15, 7, 3.3, 26.5);
  // the golden post in front of the door, at the top of the stairs
  const post = [
    [0.55, 0],
    [0.4, 15],
    [0.9, 15.2],
    [0, 17],
  ];
  round(post, [0, 8.9, -33.5], GOLD, { sides: 8 });
  for (let i = 0; i < 8; i++) box([14, 1, 1.4], [0, i, -47.4 + i * 1.4], CREAM);
  return finish();
};
