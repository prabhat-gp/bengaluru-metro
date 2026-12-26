import { BUS_STAND } from './landmarks/majestic.js';
import { VIDHANA_SOUDHA } from './landmarks/places.js';
import { KANTEERAVA, trackOutline } from './landmarks/kanteerava.js';

/* What is on the ground around the landmarks, where the map data only knows that it is open. Metres, z is south */

const round = (x, z, width, depth = width, corners = 28) =>
  Array.from({ length: corners }, (_, i) => {
    const angle = (i / corners) * 2 * Math.PI;
    return [x + (Math.cos(angle) * width) / 2, z + (Math.sin(angle) * depth) / 2];
  });
/** A rectangle turned around its middle, clockwise seen from above, in radians */
const block = (x, z, width, depth, angle = 0) => {
  const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => {
    const [px, pz] = [(a * width) / 2, (b * depth) / 2];
    return [x + px * cosine - pz * sine, z + px * sine + pz * cosine];
  });
};

const turned = (outline, { x, z, angle }) =>
  outline.map(([px, pz]) => [x + px * Math.cos(angle) - pz * Math.sin(angle), z + px * Math.sin(angle) + pz * Math.cos(angle)]);

/** A rectangle some metres beside and in front of a building */
const beside = ({ x, z, angle }, right, front, width, depth) =>
  block(
    x + right * Math.cos(angle) - front * Math.sin(angle),
    z + right * Math.sin(angle) + front * Math.cos(angle),
    width,
    depth,
    angle,
  );

/** kinds: see src/engine/city/surfaces.js. The later ones lie on top */
export const AREAS = [
  // Majestic: the two bus stands, and the square in front of the railway station
  {
    kind: 'asphalt',
    // prettier-ignore
    points: [
      [-2384, -455], [-2362, -500], [-2318, -492], [-2262, -412], [-2180, -322], [-2085, -226], [-2018, -168], [-1994, -90], [-1990, 30],
      [-2004, 108], [-2368, 116], [-2378, 60], [-2382, -120],
    ],
  },
  // the places of the buses to other towns
  { kind: 'bays', points: block(-2292, 26, 160, 130) },
  { kind: 'bays', points: block(-2090, -110, 84, 100) },
  { kind: 'bays', points: block(-2060, 30, 100, 104) },
  { kind: 'paving', points: block(-2218, -40, 26, 128) },
  { kind: 'lawn', points: block(-2218, -62, 9, 50), hasKerb: true },
  { kind: 'lawn', points: block(-2292, 97, 120, 6), hasKerb: true },
  { kind: 'lawn', points: round(-2256, -420, 66, 46), hasKerb: true },
  { kind: 'lawn', points: round(-2178, 12, 76, 70), hasKerb: true },
  { kind: 'flowers', points: round(-2178, 12, 30), hasKerb: true },
  { kind: 'lawn', points: block(-2376, -40, 8, 220, -0.03), hasKerb: true },
  {
    kind: 'asphalt',
    // prettier-ignore
    points: [[-2512, -395], [-2400, -395], [-2398, -140], [-2402, 90], [-2476, 84], [-2508, -60], [-2524, -180]],
  },
  { kind: 'lawn', points: block(-2440, -286, 74, 14, 0.06), hasKerb: true },
  // around Vidhana Soudha and Vikasa Soudha
  { kind: 'paving', points: block(-238, -443, 246, 176, -0.807) },
  { kind: 'paving', points: beside(VIDHANA_SOUDHA, 0, 108, 236, 62) },
  { kind: 'asphalt', points: beside(VIDHANA_SOUDHA, 0, 95, 236, 11) },
  ...[-68, 68].flatMap((x) => [
    { kind: 'lawn', points: beside(VIDHANA_SOUDHA, x, 121, 98, 32), hasKerb: true },
    { kind: 'flowers', points: beside(VIDHANA_SOUDHA, x, 121, 76, 8), hasKerb: true },
  ]),
  { kind: 'paving', points: block(-386.3, -292.7, 146, 112, 0.724) },
  // the stadiums
  { kind: 'asphalt', points: round(725, -348, 256) },
  { kind: 'asphalt', points: round(-176.9, 760, 150, 122) },
  { kind: 'track', points: turned(trackOutline(50), KANTEERAVA) },
  { kind: 'lawn', points: turned(trackOutline(37), KANTEERAVA) },
  // Bangalore Palace: gravel in front and the garden with its beds
  { kind: 'sand', points: block(-90, -2526, 150, 130, 0.73) },
  { kind: 'lawn', points: block(-46, -2486, 86, 72, 0.73), hasKerb: true },
  { kind: 'flowers', points: round(-46, -2486, 26), hasKerb: true },
  // Lalbagh: the Glass House, its lawns and beds
  { kind: 'lawn', points: round(-683, 2862, 132, 108), hasKerb: true },
  { kind: 'paving', points: block(-677, 2866, 92, 30, 0.25) },
  { kind: 'paving', points: block(-687.6, 2861, 30, 78, 0.25) },
  { kind: 'flowers', points: round(-662, 2888, 28, 14), hasKerb: true },
  { kind: 'flowers', points: round(-648, 2846, 28, 14), hasKerb: true },
  { kind: 'flowers', points: round(-875, 2658, 26), hasKerb: true },
  { kind: 'flowers', points: round(-958, 2792, 70, 40), hasKerb: true },
  { kind: 'lawn', points: round(-1065, 2768, 38), hasKerb: true },
  // Cubbon Park
  { kind: 'flowers', points: round(-248, 186, 44, 16), hasKerb: true },
  { kind: 'lawn', points: round(109, -111, 46), hasKerb: true },
  { kind: 'paving', points: round(109, -111, 20) },
  { kind: 'paving', points: block(-2707, 3744, 74, 54, -0.884) },
];

/** A row of vehicles side by side: from x, z on, so many, metres from one to the next. angle: where they look, along: where the row goes */
const row = (kind, x, z, count, gap, angle, along) =>
  Array.from({ length: count }, (_, i) => ({ kind, x: x + Math.cos(along) * gap * i, z: z + Math.sin(along) * gap * i, angle }));
// between the curved platforms of the city bus stand
const arc = (radius, gap) => {
  const count = Math.floor((Math.PI * radius - 24) / gap);
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.PI + 12 / radius + (i * gap) / radius;
    return {
      kind: 'bus',
      x: BUS_STAND.x + Math.cos(angle) * radius,
      z: BUS_STAND.z + Math.sin(angle) * radius,
      angle: angle + Math.PI / 2,
    };
  });
};
export const PARKED = [
  ...[49, 66, 85, 91, 111].flatMap((radius) => arc(radius, 17)),
  // red buses to other towns in their places, a few places empty
  ...[-20, 6, 32, 58].flatMap((z, i) =>
    row('coach', -2366, z, 36, 4, i % 2 ? 1.57 : -1.57, 0).filter((_, k) => (k * 7 + i * 3) % 5 > 1),
  ),
  ...[6, 32, 58].flatMap((z, i) => row('coach', -2106, z, 24, 4, i % 2 ? 1.57 : -1.57, 0).filter((_, k) => (k * 5 + i) % 4 > 1)),
  ...row('coach', -2306, -76, 24, 4.1, 1.57, 0),
  ...row('bus', -2036, -152, 1, 4, 1.57, 0),
  ...row('bus', -2138, -153, 20, 4.3, 1.57, 0),
  ...row('bus', -2124, -132, 18, 4.4, 0, 1.57),
  ...row('rickshaw', -2478, -330, 18, 3, 1.62, 0.06),
  ...row('car', -2470, -255, 22, 2.7, 1.62, 0.06),
  ...row('car', -2470, -243, 22, 2.7, 1.62, 0.06),
  ...row('car', 650, -462, 26, 2.8, 1.2, -0.12),
  ...row('car', -130, -2600, 14, 2.8, 0.73, 2.3),
];
