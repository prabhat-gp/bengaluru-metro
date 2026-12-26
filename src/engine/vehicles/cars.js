import { AMBER_LIGHT, BLACK, GLASS, PAINT, STEEL, body, box, lamps, wheels, withArches } from './parts.js';
import { PAINTED, SHINY } from './sheets.js';
import { numberPlate } from './buses.js';

const PANE = '#1b2327',
  SEAM = 0.014;

const paintCar = ({ back, front, axles, belt, top, panes, plate, plateColour, isTaxi, hasLadder }) => ({
  side: (p) => {
    // dark skirts and arches, doors, handles, and the side windows with who is inside
    p.shade(back, front, 0.12, 0.34, 0.55, 0.8);
    for (const x of axles) p.disc(x, 0.31, 0.42, '#0b0c0d', SHINY);
    for (const { from, to, upFrom, upTo } of panes) {
      p.area(
        [
          [from, belt],
          [to, belt],
          [upTo, top],
          [upFrom, top],
        ],
        PANE,
        SHINY,
      );
      if (p.random() < 0.8) p.disc((from + to) / 2, belt + 0.13, 0.11, '#2b1b13', SHINY);
    }
    const doors = [panes[0].from, (panes[0].to + panes[1].from) / 2, panes[1].to];
    for (const x of doors) p.line(x, 0.36, belt, SEAM);
    p.shade(doors[0], doors.at(-1), 0.36, 0.372, 0.5, 0.5);
    for (const x of doors.slice(0, 2)) p.rect(x + 0.09, x + 0.25, belt - 0.13, belt - 0.09, '#8d9091', SHINY, 0.01);
    p.shade(back, front, belt - 0.2, belt - 0.19, 0.22, 0.22);
    if (hasLadder) p.rect(back + 0.3, front - 1.1, belt - 0.42, belt - 0.32, '#e3b413', PAINTED);
  },
  front: (p) => {
    const half = p.width / 2;
    p.rect(-half + 0.1, half - 0.1, 0.18, 0.36, '#121314', SHINY, 0.05);
    p.rect(-half + 0.42, half - 0.42, 0.46, 0.64, '#17191a', SHINY, 0.05);
    p.rect(-half + 0.46, half - 0.46, 0.54, 0.56, '#b9bdbe', SHINY);
    for (const side of [-1, 1]) p.rect(side * (half - 0.38), side * (half - 0.08), 0.54, 0.7, '#cfd8dc', SHINY, 0.05);
    p.line(0, 0.72, 0.8, half);
    numberPlate(p, 0.37, plate, { colour: plateColour, width: 0.46 });
  },
  back: (p) => {
    const half = p.width / 2;
    p.rect(-half + 0.08, half - 0.08, 0.2, 0.42, '#17191a', SHINY, 0.05);
    p.rect(-half + 0.24, half - 0.24, belt + 0.03, top - 0.03, PANE, SHINY, 0.08);
    for (const side of [-1, 1]) p.rect(side * (half - 0.3), side * (half - 0.05), 0.6, 0.86, '#8f1310', SHINY, 0.05);
    p.shade(-half + 0.2, half - 0.2, 0.62, 0.64, 0.4, 0.4);
    numberPlate(p, 0.55, plate, { colour: plateColour, width: 0.46 });
    if (isTaxi) p.text('TAXI', 0, 0.75, 0.1, '#e9e6da', { long: 0.8 });
  },
});

/**
 * A car from its outline: bonnet, windscreen, roof and boot. shape: 'hatchback', 'sedan', 'suv' or 'classic'. roof: another colour for
 * the roof, as on a taxi
 */
const SHAPES = {
  hatchback: {
    ...{ back: -1.84, front: 1.84, width: 1.66, height: 1.5, belt: 0.93, top: 1.4, axles: [-1.18, 1.2] },
    bonnet: [
      [1.84, 0.62],
      [1.72, 0.78],
      [0.95, 0.96],
    ],
    tail: [
      [-1.8, 0.94],
      [-1.84, 0.6],
    ],
    cabin: [
      [1.02, 0.94],
      [0.28, 1.46],
      [-1.2, 1.5],
      [-1.62, 1.36],
      [-1.8, 0.94],
    ],
    panes: [
      { from: -1.5, to: -0.42, upFrom: -1.28, upTo: -0.42 },
      { from: -0.34, to: 0.72, upFrom: -0.34, upTo: 0.2 },
    ],
  },
  sedan: {
    ...{ back: -2.12, front: 2.12, width: 1.72, height: 1.47, belt: 0.92, top: 1.37, axles: [-1.32, 1.34] },
    bonnet: [
      [2.12, 0.62],
      [2, 0.76],
      [1.02, 0.95],
    ],
    tail: [
      [-1.5, 0.98],
      [-2.04, 0.94],
      [-2.12, 0.62],
    ],
    cabin: [
      [1.08, 0.93],
      [0.32, 1.43],
      [-0.86, 1.47],
      [-1.6, 0.96],
    ],
    panes: [
      { from: -1.2, to: -0.34, upFrom: -0.8, upTo: -0.34 },
      { from: -0.26, to: 0.78, upFrom: -0.26, upTo: 0.24 },
    ],
  },
  suv: {
    ...{ back: -2, front: 2, width: 1.78, height: 1.68, belt: 1.05, top: 1.56, axles: [-1.28, 1.3] },
    bonnet: [
      [2, 0.66],
      [1.94, 0.94],
      [1.04, 1.08],
    ],
    tail: [
      [-1.96, 1.06],
      [-2, 0.6],
    ],
    cabin: [
      [1.08, 1.06],
      [0.46, 1.62],
      [-1.62, 1.68],
      [-1.9, 1.5],
      [-1.96, 1.06],
    ],
    panes: [
      { from: -1.72, to: -0.4, upFrom: -1.6, upTo: -0.4 },
      { from: -0.32, to: 0.84, upFrom: -0.32, upTo: 0.38 },
    ],
  },
  // upright, with round lamps: the black taxi of old Bombay, and the Ambassador of Delhi
  classic: {
    ...{ back: -2.05, front: 2.05, width: 1.62, height: 1.5, belt: 0.95, top: 1.4, axles: [-1.25, 1.22] },
    bonnet: [
      [2.05, 0.6],
      [1.98, 0.88],
      [0.9, 0.98],
    ],
    tail: [
      [-1.36, 0.98],
      [-1.98, 0.9],
      [-2.05, 0.6],
    ],
    cabin: [
      [0.94, 0.96],
      [0.5, 1.46],
      [-0.94, 1.5],
      [-1.44, 0.98],
    ],
    panes: [
      { from: -1.14, to: -0.28, upFrom: -0.9, upTo: -0.28 },
      { from: -0.2, to: 0.7, upFrom: -0.2, upTo: 0.42 },
    ],
  },
};
export const makeCar = (
  kind,
  { roof = PAINT, plate = 'KA 05 MK 4178', plateColour = '#f2f1ea', isTaxi = false, hasLadder = false } = {},
) => {
  const shape = SHAPES[kind],
    { back, front, width, height, axles, bonnet, tail, cabin, belt } = shape,
    [screenFoot, screenTop] = cabin,
    glassAhead = [
      [screenFoot[0] + 0.03, screenFoot[1] + 0.02],
      [screenTop[0] + 0.05, screenTop[1] - 0.05],
      [screenTop[0] - 0.02, screenTop[1] - 0.05],
      [screenFoot[0] - 0.06, screenFoot[1]],
    ];
  return {
    size: 512,
    measures: { back, front, width, height },
    paint: paintCar({ ...shape, plate, plateColour, isTaxi, hasLadder }),
    parts: [
      body(withArches({ back, front, low: 0.24, axles, arch: 0.39, wheelY: 0.31 }, [...bonnet, ...tail]), width, PAINT, {
        round: 0.1,
        steps: 2,
      }),
      body(cabin, width - 0.12, roof, { round: 0.07, steps: 2, from: belt, lean: 0.24 }),
      body(glassAhead, width - 0.3, GLASS, { round: 0, from: belt, lean: 0.2, sheet: false }),
      box([(front - back) * 0.86, 0.4, width - 0.34], [0, 0.42, 0], BLACK),
      ...wheels(axles, width / 2 - 0.1, 0.31, { width: 0.19, hub: [0.26, 0.265, 0.27] }),
      ...lamps({
        front: front - 0.01,
        back: back + 0.01,
        y: 0.62,
        z: width / 2 - 0.23,
        size: [0.12, 0.26],
        backY: 0.73,
        backSize: [0.2, 0.18],
      }),
      ...[1, -1].map((side) => box([0.12, 0.11, 0.2], [screenFoot[0] - 0.16, belt + 0.1, side * (width / 2 + 0.05)], BLACK)),
      ...(isTaxi
        ? [box([0.12, 0.12, 0.5], [0, height + 0.05, 0], [0.85, 0.8, 0.6], { glow: 0.5 })]
        : [box([0.02, 0.12, 0.02], [back + 0.55, height + 0.02, 0], BLACK)]),
      ...(hasLadder
        ? [0.5, -0.5]
            .flatMap((z) => [box([1.3, 0.03, 0.03], [-0.35, height + 0.09, z], STEEL)])
            .concat([-0.95, -0.55, -0.15, 0.25].map((x) => box([0.03, 0.03, 1.05], [x, height + 0.09, 0], STEEL)))
        : []),
      box([0.02, 0.05, 0.1], [front, 0.44, width / 2 - 0.12], AMBER_LIGHT, { glow: 0.3 }),
    ],
  };
};

/** A small lorry with an open or a closed back */
export const makeVan = ({ load = [0.62, 0.63, 0.62], plate = 'KA 51 C 7702', words = '' } = {}) => {
  const [back, front, width, height] = [-1.95, 1.95, 1.58, 1.95];
  return {
    size: 512,
    measures: { back, front, width, height },
    paint: {
      side: (p) => {
        p.area(
          [
            [0.95, 1.05],
            [1.62, 1.05],
            [1.5, 1.62],
            [0.95, 1.62],
          ],
          PANE,
          SHINY,
        );
        p.line(0.88, 0.4, 1.7);
        p.rect(1, 1.18, 0.9, 0.94, '#1c1d1e');
        if (words) p.text(words, -0.65, 1.25, 0.2, '#274a86', { long: 2 });
        for (let x = back + 0.3; x < 0.6; x += 0.32) p.line(x, 0.75, 1.85, 0.018);
        p.shade(back, front, 0.2, 0.7, 0, 0.45);
      },
      front: (p) => {
        p.rect(-0.66, 0.66, 1.02, 1.62, PANE, SHINY, 0.08);
        p.rect(-0.45, 0.45, 0.6, 0.78, '#17191a', SHINY, 0.04);
        for (const z of [0.6, -0.6]) p.rect(z - 0.12, z + 0.12, 0.62, 0.82, '#d6dcdd', SHINY, 0.04);
        numberPlate(p, 0.44, plate, { width: 0.46 });
      },
      back: (p) => {
        p.line(0, 0.6, 1.85, 0.03);
        p.text('HORN OK PLEASE', 0, 0.66, 0.1, '#b3261c', { long: 1.3 });
        for (const z of [0.68, -0.68]) p.rect(z - 0.07, z + 0.07, 0.5, 0.68, '#99130f', SHINY);
        numberPlate(p, 0.45, plate, { width: 0.46 });
      },
    },
    parts: [
      body(
        withArches({ back: 0.72, front, low: 0.32, axles: [1.3], arch: 0.34, wheelY: 0.27 }, [
          [front, 0.95],
          [1.5, 1.68],
          [0.75, 1.72],
        ]),
        width - 0.06,
        PAINT,
        { round: 0.07 },
      ),
      body(
        [
          [back, 0.62],
          [0.66, 0.62],
          [0.66, 1.92],
          [back, 1.92],
        ],
        width,
        load,
        { round: 0.02, steps: 1 },
      ),
      box([3.4, 0.28, 1.1], [-0.1, 0.5, 0], BLACK),
      ...wheels([-1.2, 1.3], 0.64, 0.27, { width: 0.18 }),
      ...lamps({
        front: front + 0.005,
        back: back - 0.005,
        y: 0.72,
        z: 0.6,
        size: [0.13, 0.2],
        backY: 0.58,
        backSize: [0.16, 0.12],
      }),
      ...[1, -1].map((side) => box([0.06, 0.24, 0.14], [1.78, 1.25, side * 0.84], BLACK)),
    ],
  };
};
