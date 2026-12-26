import { PAINT, ball, box, limb } from './parts.js';

// legs swing while they walk: see vehicle.vert.glsl
const LEFT_LEG = -1,
  RIGHT_LEG = -2,
  SKIN = [0.2, 0.105, 0.06],
  HAIR = [0.02, 0.017, 0.016];

/** Somebody on foot. In long clothes: a sari or kurta, and hair in a plait */
export const makePerson = ({ hasLongClothes = false, trousers = [0.05, 0.06, 0.09], bag } = {}) => {
  const cloth = hasLongClothes ? PAINT : trousers;
  return {
    parts: [
      ...[
        [0.09, LEFT_LEG],
        [-0.09, RIGHT_LEG],
      ].flatMap(([z, glow]) => [
        limb(0.055, 0.085, 0.78, [0, 0.47, z], cloth, { glow }),
        box([0.24, 0.07, 0.1], [0.04, 0.045, z], [0.03, 0.025, 0.02], { glow }),
      ]),
      ...(hasLongClothes ? [limb(0.22, 0.16, 0.6, [0, 0.62, 0], PAINT, { flat: 0.8 })] : []),
      limb(0.16, 0.2, 0.56, [0, 1.13, 0], PAINT, { flat: 0.62 }),
      ball(0.2, [0, 1.4, 0], PAINT, [0.62, 0.42, 1.2], 8),
      ...[1, -1].flatMap((side) => [
        limb(0.045, 0.058, 0.3, [0, 1.27, side * 0.215], PAINT, { aside: side * -0.08 }),
        limb(0.03, 0.041, 0.3, [0.035, 0.99, side * 0.232], SKIN, { tilt: -0.22 }),
        ball(0.042, [0.07, 0.83, side * 0.232], SKIN, [1, 1.3, 0.7], 6),
      ]),
      limb(0.05, 0.05, 0.1, [0, 1.5, 0], SKIN),
      ball(0.105, [0.012, 1.63, 0], SKIN, [1, 1.18, 0.92]),
      ball(0.113, [-0.012, 1.66, 0], HAIR, [1, 1.05, 1]),
      ...(hasLongClothes ? [limb(0.02, 0.05, 0.42, [-0.13, 1.42, 0], HAIR)] : []),
      ...(bag ? [box([0.16, 0.42, 0.3], [-0.2, 1.18, 0], bag)] : []),
    ],
  };
};
