import { seededRandom } from '../math.js';
import { CURTAIN, HOMES, PIERS } from './landmark-builder.js';

/* The highest towers of a city, from cities/NAME/towers.json (tools/build_towers.py). Each has one of a few looks */

const LOOKS = [
  { colour: [0.52, 0.51, 0.49], glass: [0.05, 0.075, 0.095], wall: CURTAIN, bay: 3.2 },
  { colour: [0.58, 0.56, 0.51], wall: HOMES, bay: 3.8 },
  { colour: [0.52, 0.5, 0.45], wall: HOMES, bay: 3.4 },
  { colour: [0.46, 0.48, 0.5], glass: [0.035, 0.06, 0.09], wall: CURTAIN, bay: 2.6 },
  { colour: [0.42, 0.35, 0.26], wall: HOMES, bay: 4.2 },
  { colour: [0.56, 0.56, 0.54], glass: [0.07, 0.085, 0.085], wall: CURTAIN, bay: 4 },
];
const toPairs = (numbers) => Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[i * 2], numbers[i * 2 + 1]]);

/** For landmarkSet in landmark-parts.js. styles: { name: { look: number in LOOKS, spire, narrower } } for single ones. homes: the share with flats */
export const highTowers = (towers, styles = {}, homes = 0.5) =>
  towers.map(([name, height, x, z, numbers], i) => {
    const outline = toPairs(numbers),
      random = seededRandom(Math.abs(x * 31 + z) + 7),
      kind = random() < homes ? HOMES : CURTAIN,
      fitting = LOOKS.filter(({ wall }) => wall == kind),
      chosen = LOOKS.indexOf(fitting[Math.floor(random() * fitting.length)]),
      {
        look = chosen,
        spire = random() < 0.25 ? 12 + random() * 14 : 0,
        narrower = random() < 0.4 ? 0.8 : 1,
      } = styles[name] ?? {},
      { colour, glass, wall, bay } = LOOKS[look],
      [width, depth] = [0, 1].map((k) => Math.max(...outline.map((p) => p[k])) - Math.min(...outline.map((p) => p[k]))),
      scaled = (by) => outline.map(([px, pz]) => [px * by, pz * by]);
    return {
      x,
      z,
      room: [width + 6, depth + 6],
      boxes: [[0, 0, width * 0.8, depth * 0.8, Math.min(height, 200)]],
      make(b) {
        const shoulder = height * (narrower < 1 ? 0.72 + (i % 3) * 0.06 : 1);
        b.walls(scaled(1.06), 0, 9, colour, { wall: PIERS, bay: 5, storey: 9 });
        b.walls(outline, 9, shoulder - 9, wall == CURTAIN ? glass : colour, { wall, bay, storey: 3.7 });
        // a floor without flats now and then
        for (let up = 9 + shoulder * 0.33; up < shoulder - 20; up += shoulder * 0.33) b.walls(scaled(1.012), up, 3.4, colour);
        if (narrower < 1)
          b.walls(scaled(narrower), shoulder, height - shoulder, wall == CURTAIN ? glass : colour, { wall, bay, storey: 3.7 });
        b.walls(scaled(narrower * 1.02), height, 3.2, colour);
        b.box([Math.min(9, width * 0.3), 5, Math.min(7, depth * 0.3)], [0, height + 3, 0], colour);
        if (spire) b.round([[0.7, 0], [0.35, spire * 0.6], [0, spire]], [0, height + 8, 0], [0.6, 0.6, 0.62], { sides: 6 }); // prettier-ignore
      },
    };
  });
