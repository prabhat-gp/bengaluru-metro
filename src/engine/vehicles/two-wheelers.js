import { BLACK, GREY, PAINT, RED_LIGHT, STEEL, WHITE_LIGHT, ball, body, box, limb, wheels } from './parts.js';

const SKIN = [0.19, 0.1, 0.06],
  JEANS = [
    [0.045, 0.06, 0.1],
    [0.09, 0.08, 0.065],
    [0.03, 0.03, 0.035],
  ];

/** Somebody who sits at x, leaning a little. The arms reach to the handlebar at gripX */
const rider = ({ x, seat, gripX, shirt = PAINT, trousers, helmet, feetX }) => {
  const shoulder = seat + 0.52,
    reach = gripX - x - 0.08;
  return [
    limb(0.15, 0.2, 0.56, [x + 0.05, seat + 0.27, 0], shirt, { flat: 0.68, tilt: 0.12 }),
    ball(0.2, [x + 0.08, shoulder, 0], shirt, [0.62, 0.42, 1.02], 8),
    limb(0.05, 0.05, 0.1, [x + 0.1, shoulder + 0.09, 0], SKIN, { sides: 6 }),
    ball(0.105, [x + 0.13, shoulder + 0.21, 0], SKIN, [1, 1.15, 0.92]),
    ...(helmet
      ? [
          ball(0.145, [x + 0.11, shoulder + 0.24, 0], helmet, [1.08, 1, 1]),
          box([0.05, 0.09, 0.2], [x + 0.245, shoulder + 0.22, 0], BLACK),
        ]
      : [ball(0.115, [x + 0.115, shoulder + 0.235, 0], [0.02, 0.017, 0.016])]),
    ...[1, -1].flatMap((side) => [
      limb(0.036, 0.052, Math.hypot(reach, 0.22), [x + 0.08 + reach / 2, shoulder - 0.13, side * 0.24], shirt, {
        tilt: Math.PI / 2 + 0.36,
        sides: 6,
      }),
      limb(0.07, 0.085, 0.48, [x + 0.24, seat + 0.04, side * 0.14], trousers, { tilt: 1.42, sides: 6 }),
      limb(0.05, 0.062, 0.46, [(x + 0.46 + feetX) / 2, seat - 0.2, side * 0.16], trousers, {
        tilt: (x + 0.46 - feetX) * 1.3,
        sides: 6,
      }),
      box([0.24, 0.07, 0.09], [feetX + 0.05, seat - 0.44, side * 0.16], [0.03, 0.025, 0.02]),
    ]),
  ];
};

/** A scooter: a flat floor, a shield in front of the legs */
export const makeScooter = ({ hasPassenger = false } = {}) => ({
  parts: [
    body(
      [
        [-0.86, 0.5],
        [-0.2, 0.42],
        [-0.12, 0.72],
        [-0.9, 0.8],
      ],
      0.34,
      PAINT,
      { round: 0.06, sheet: false },
    ),
    body(
      [
        [0.42, 0.34],
        [0.62, 0.4],
        [0.5, 1.02],
        [0.38, 1.04],
      ],
      0.42,
      PAINT,
      { round: 0.05, sheet: false },
    ),
    box([0.62, 0.06, 0.3], [0.14, 0.33, 0], BLACK),
    body(
      [
        [-0.84, 0.8],
        [-0.12, 0.74],
        [-0.14, 0.83],
        [-0.84, 0.88],
      ],
      0.28,
      BLACK,
      { round: 0.03, sheet: false },
    ),
    box([0.05, 0.05, 0.66], [0.42, 1.08, 0], BLACK),
    box([0.1, 0.14, 0.2], [0.52, 1.05, 0], PAINT),
    ...[0.3, -0.3].flatMap((z) => [
      limb(0.008, 0.008, 0.2, [0.4, 1.18, z], BLACK, { sides: 4 }),
      ball(0.05, [0.4, 1.28, z], BLACK, [0.4, 0.8, 1.2], 6),
    ]),
    limb(0.03, 0.03, 0.5, [-0.72, 0.36, -0.2], STEEL, { tilt: 1.5, sides: 6 }),
    ...wheels([-0.62, 0.66], 0, 0.235, { width: 0.1 }),
    box([0.03, 0.1, 0.14], [0.58, 1.05, 0], WHITE_LIGHT, { glow: 1 }),
    box([0.03, 0.08, 0.14], [-0.92, 0.7, 0], RED_LIGHT, { glow: 0.5 }),
    box([0.02, 0.1, 0.2], [-0.93, 0.52, 0], [0.8, 0.78, 0.7]),
    ...rider({ x: -0.32, seat: 0.88, gripX: 0.42, trousers: JEANS[0], helmet: [0.05, 0.05, 0.055], feetX: 0.2 }),
    ...(hasPassenger
      ? rider({ x: -0.72, seat: 0.9, gripX: -0.36, shirt: [0.42, 0.07, 0.13], trousers: [0.42, 0.07, 0.13], feetX: -0.4 })
      : []),
  ],
});

/** A motorbike with its tank, engine and spoked wheels */
export const makeMotorbike = ({ hasPassenger = false, helmet = [0.35, 0.03, 0.03] } = {}) => ({
  parts: [
    ...wheels([-0.66, 0.66], 0, 0.3, { width: 0.09, hub: [0.16, 0.16, 0.17] }),
    body(
      [
        [-0.02, 0.68],
        [0.34, 0.74],
        [0.36, 0.9],
        [0.12, 0.95],
        [-0.04, 0.84],
      ],
      0.26,
      PAINT,
      { round: 0.06, sheet: false },
    ),
    body(
      [
        [-0.82, 0.8],
        [0, 0.76],
        [-0.02, 0.84],
        [-0.84, 0.9],
      ],
      0.24,
      BLACK,
      { round: 0.03, sheet: false },
    ),
    box([0.3, 0.26, 0.22], [0.08, 0.48, 0], GREY),
    box([0.3, 0.2, 0.2], [-0.3, 0.6, 0], PAINT),
    limb(0.04, 0.045, 0.8, [-0.4, 0.36, 0.15], STEEL, { tilt: 1.52, sides: 6 }),
    ...[0.07, -0.07].map((z) => limb(0.02, 0.025, 0.7, [0.55, 0.62, z], STEEL, { tilt: -0.35, sides: 5 })),
    box([0.05, 0.04, 0.72], [0.38, 1.02, 0], BLACK),
    box([0.34, 0.03, 0.12], [0.66, 0.62, 0], PAINT),
    box([0.3, 0.03, 0.12], [-0.78, 0.66, 0], BLACK),
    ...[0.32, -0.32].map((z) => ball(0.05, [0.36, 1.2, z], BLACK, [0.4, 0.8, 1.2], 6)),
    ball(0.1, [0.52, 0.94, 0], BLACK, [0.8, 1, 1], 8),
    box([0.03, 0.13, 0.13], [0.6, 0.94, 0], WHITE_LIGHT, { glow: 1 }),
    box([0.03, 0.07, 0.12], [-0.9, 0.78, 0], RED_LIGHT, { glow: 0.5 }),
    box([0.02, 0.1, 0.2], [-0.93, 0.58, 0], [0.8, 0.78, 0.7]),
    ...rider({ x: -0.26, seat: 0.9, gripX: 0.38, trousers: JEANS[1], helmet, feetX: 0.02 }),
    ...(hasPassenger
      ? rider({ x: -0.66, seat: 0.94, gripX: -0.3, shirt: [0.08, 0.2, 0.22], trousers: JEANS[2], feetX: -0.36 })
      : []),
  ],
});
