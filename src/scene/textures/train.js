import * as THREE from 'three';
import { newCanvas, prepare } from './canvas.js';

const FULL = 255,
  WIDTH = 2048,
  HEIGHT = 1280,
  SIDE = 256, // height of the picture of a side, and of the roof
  NOSE = 512,
  LENGTH = 20.9, // metres of a car
  DOORS = [-7.33, -2.41, 2.51, 7.43],
  LEAF = 0.7; // width of half a door

/**
 * The outside of the trains, painted after photos of the real ones. Red is the base grey, green the share of the colour of the line, blue is
 * glass. From the top: the side of the older trains (Purple, Green), the side of the newer ones (Yellow, Pink), the roof, the three fronts.
 */
export const paintTrain = (isLarge) => {
  const context = newCanvas(isLarge ? WIDTH : WIDTH / 2, isLarge ? HEIGHT : HEIGHT / 2);
  if (!isLarge) context.scale(0.5, 0.5);
  const paint = (grey, line = 0, glass = 0) => (context.fillStyle = `rgb(${grey},${line},${glass})`);
  const paintAt = (x, y, draw) => {
    context.save();
    context.translate(x, y);
    draw();
    context.restore();
  };

  // on a side, in metres: x from the middle of the car, y above the rails
  const across = (x) => ((x + LENGTH / 2) / LENGTH) * WIDTH,
    up = (y) => SIDE - ((y - 0.3) / 2.78) * SIDE;
  const fill = (from, to, low, high, ...colour) => {
    paint(...colour);
    context.fillRect(across(from), up(high), across(to) - across(from), up(low) - up(high));
  };
  const pane = (from, to, low, high, radius = 7) => {
    const [left, top, width, height] = [across(from), up(high), across(to) - across(from), up(low) - up(high)];
    paint(12);
    context.beginPath();
    context.roundRect(left - 3, top - 3, width + 6, height + 6, radius + 2);
    context.fill();
    paint(24, 0, FULL);
    context.beginPath();
    context.roundRect(left, top, width, height, radius);
    context.fill();
  };
  const between = DOORS.slice(1).map((door, i) => [DOORS[i] + LEAF + 0.12, door - LEAF - 0.12]);

  const paintOldSide = () => {
    fill(-10.45, 10.45, 0.3, 3.08, 196);
    for (let y = 0.42; y < 1.16; y += 0.085) fill(-10.45, 10.45, y, y + 0.022, 160); // pressed steel
    fill(-10.45, 10.45, 0.3, 0.4, 70);
    fill(-10.45, 10.45, 2.86, 3.08, 214);
    fill(-10.45, 10.45, 1.42, 2.78, 62); // the dark band with the windows
    fill(-10.45, 10.45, 1.17, 1.34, 120, FULL);
    for (const [from, to] of between) {
      const middle = (from + to) / 2;
      pane(from + 0.16, middle - 0.09, 1.55, 2.6);
      pane(middle + 0.09, to - 0.16, 1.55, 2.6);
    }
    pane(-10.2, -8.35, 1.55, 2.6);
    fill(8.35, 10.45, 0.3, 3.08, 196);
    for (const door of DOORS) {
      fill(door - LEAF - 0.09, door + LEAF + 0.09, 0.42, 2.8, 44);
      for (const side of [-1, 1]) {
        const [from, to] = side < 0 ? [door - LEAF, door - 0.012] : [door + 0.012, door + LEAF];
        fill(from, to, 0.46, 2.72, 186);
        fill(from, to, 1.17, 1.34, 120, FULL);
        pane(from + 0.13, to - 0.13, 1.42, 2.56, 9);
      }
    }
    // the door of the driver, and the small lights over the doors
    fill(8.62, 9.42, 0.5, 2.78, 60);
    fill(8.66, 9.38, 0.54, 2.74, 190);
    pane(8.8, 9.24, 1.6, 2.55);
    for (const door of DOORS) fill(door - 0.07, door + 0.07, 2.9, 2.96, 150, 90);
  };
  const paintNewSide = () => {
    fill(-10.45, 10.45, 0.3, 3.08, 226);
    fill(-10.45, 10.45, 0.3, 0.42, 60);
    fill(-10.45, 10.45, 0.62, 0.86, 130, FULL);
    fill(-10.45, 10.45, 1.36, 2.82, 30, 0, 70); // one black band of glass from end to end
    fill(-10.45, 10.45, 2.82, 2.9, 130, FULL);
    for (const [from, to] of between) {
      const middle = (from + to) / 2;
      pane(from + 0.12, middle - 0.05, 1.5, 2.66, 5);
      pane(middle + 0.05, to - 0.12, 1.5, 2.66, 5);
    }
    pane(-10.2, -8.35, 1.5, 2.66, 5);
    for (const door of DOORS) {
      fill(door - LEAF - 0.06, door + LEAF + 0.06, 0.42, 2.84, 24);
      for (const side of [-1, 1]) {
        const [from, to] = side < 0 ? [door - LEAF, door - 0.012] : [door + 0.012, door + LEAF];
        fill(from, to, 0.46, 2.76, 222);
        fill(from, to, 0.62, 0.86, 130, FULL);
        fill(from + 0.03, to - 0.03, 1.22, 2.72, 26, 0, 60);
        pane(from + 0.1, to - 0.1, 1.34, 2.6, 8);
      }
    }
    fill(8.5, 10.45, 1.36, 2.82, 28, 0, 70);
  };

  // on the front: z to the side and y above the rails, in metres
  const right = (z) => ((z + 1.6) / 3.2) * NOSE,
    above = (y) => NOSE - ((y - 0.2) / 3.6) * NOSE;
  // a closed shape that is the same on both sides, from points of its right half and how round each corner is
  const shape = (points, ...colour) => {
    const all = [...points, ...points.toReversed().map(([z, y, round]) => [-z, y, round])],
      last = all.at(-1);
    paint(...colour);
    context.beginPath();
    context.moveTo((right(last[0]) + right(all[0][0])) / 2, (above(last[1]) + above(all[0][1])) / 2);
    all.forEach(([z, y, round = 0.2], i) => {
      const next = all[(i + 1) % all.length];
      context.arcTo(right(z), above(y), right(next[0]), above(next[1]), round * (NOSE / 3.4));
    });
    context.closePath();
    context.fill();
  };
  const spot = (z, y, size, ...colour) => {
    paint(...colour);
    context.beginPath();
    context.arc(right(z), above(y), size * (NOSE / 3.4), 0, 7);
    context.fill();
  };
  const plate = (z, y, wide, high, ...colour) => {
    paint(...colour);
    context.fillRect(right(z - wide / 2), above(y + high / 2), (wide / 3.2) * NOSE, (high / 3.6) * NOSE);
  };
  // where the train goes, in lit dots. Red and blue at their most with some green means amber
  const display = (y, wide) => {
    plate(0, y, wide, 0.2, 8);
    for (let i = 0; i < 9; i++) if (i != 5) plate((i - 4) * (wide / 10), y, wide / 15, 0.1, FULL, 190, FULL);
  };
  const swirl = (y, size) => {
    context.strokeStyle = `rgb(130,${FULL},0)`;
    context.lineWidth = 3;
    for (const [dz, dy] of [
      [-0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
      [0.5, -0.5],
    ]) {
      context.beginPath();
      context.arc(right(dz * size), above(y + dy * size), size * 62, 0, 5);
      context.stroke();
    }
  };
  const paintRoundFront = () => {
    paint(200);
    context.fillRect(0, 0, NOSE, NOSE);
    const [frame, mask] = [
      [
        [1.6, 3.8, 0.5],
        [1.6, 0.98, 0.4],
        [1.3, 0.72, 0.3],
      ],
      [
        [1.18, 3.3, 0.5],
        [1.24, 1.02, 0.26],
      ],
    ];
    shape(frame, 135, FULL);
    shape(mask, 22, 0, 50);
    shape(
      [
        [1.04, 2.82, 0.2],
        [1.12, 1.7, 0.22],
      ],
      18,
      0,
      150,
    );
    display(3.02, 1.0);
    plate(0, 3.42, 0.3, 0.1, 90, 40);
    for (const z of [-1, 1]) {
      spot(z * 1.0, 1.32, 0.13, 70);
      spot(z * 0.72, 1.36, 0.095, 70);
      spot(z * 1.0, 1.32, 0.105, FULL, 0, FULL);
      spot(z * 0.72, 1.36, 0.07, 236, 0, 236);
    }
    swirl(1.36, 0.17);
    plate(0, 0.42, 3.2, 0.44, 120);
  };
  const paintShieldFront = () => {
    paint(222);
    context.fillRect(0, 0, NOSE, NOSE);
    const shield = (grown, ...colour) =>
      shape(
        [
          [1.12 + grown, 3.46 + grown * 0.3, 0.3],
          [1.13 + grown, 2.1, 0.8],
          [0.74 + grown, 1.0 - grown, 0.42],
        ],
        ...colour,
      );
    shield(0.1, 150, FULL);
    shield(0, 18, 0, 60);
    shape(
      [
        [0.94, 2.98, 0.2],
        [0.92, 1.95, 0.5],
        [0.72, 1.66, 0.25],
      ],
      16,
      0,
      150,
    );
    display(3.2, 1.05);
    for (const side of [-1, 1]) {
      context.beginPath();
      paint(24, 0, 60);
      for (const [z, y] of [
        [0.94, 1.12],
        [1.42, 1.62],
        [1.4, 1.34],
        [1.0, 0.94],
      ])
        context.lineTo(right(z * side), above(y));
      context.fill();
      spot(side * 1.08, 1.17, 0.085, FULL, 0, FULL);
      spot(side * 1.26, 1.34, 0.07, FULL, 0, FULL);
    }
    plate(0, 0.45, 3.2, 0.5, 66);
  };
  const paintSmileFront = () => {
    paint(236);
    context.fillRect(0, 0, NOSE, NOSE);
    const mask = (grown, ...colour) =>
      shape(
        [
          [1.2 + grown, 3.5, 0.4],
          [1.34 + grown, 2.1, 0.7],
          [1.02 + grown, 1.12 - grown, 0.6],
        ],
        ...colour,
      );
    mask(0.12, 140, FULL);
    mask(0, 18, 0, 60);
    shape(
      [
        [1.0, 2.98, 0.25],
        [1.08, 1.78, 0.35],
      ],
      16,
      0,
      150,
    );
    display(3.22, 1.0);
    context.strokeStyle = `rgb(${FULL},0,${FULL})`; // a thin curve of light
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(right(-1.14), above(1.56));
    context.quadraticCurveTo(right(-0.95), above(1.22), right(-0.6), above(1.2));
    context.moveTo(right(1.14), above(1.56));
    context.quadraticCurveTo(right(0.95), above(1.22), right(0.6), above(1.2));
    context.stroke();
    swirl(1.42, 0.14);
    plate(0, 0.45, 3.2, 0.5, 70);
  };
  const paintRoof = () => {
    paint(206);
    context.fillRect(0, 0, WIDTH, SIDE);
    paint(178);
    for (let x = 0; x < WIDTH; x += 32) context.fillRect(x, 0, 3, SIDE);
    paint(150);
    for (const y of [30, SIDE - 34]) context.fillRect(0, y, WIDTH, 4);
    // rain and dust leave traces
    for (let i = 0; i < 240; i++) {
      context.fillStyle = `rgba(120,0,0,${0.03 + 0.05 * ((i * 37) % 10) * 0.1})`;
      context.fillRect((i * 733) % WIDTH, (i * 57) % SIDE, 30 + ((i * 91) % 190), 5 + ((i * 13) % 22));
    }
  };

  paintAt(0, 0, paintOldSide);
  paintAt(0, SIDE, paintNewSide);
  paintAt(0, 2 * SIDE, paintRoof);
  [paintRoundFront, paintShieldFront, paintSmileFront].forEach((draw, i) =>
    paintAt(i * NOSE, 3 * SIDE, () => {
      context.beginPath();
      context.rect(0, 0, NOSE, NOSE);
      context.clip();
      draw();
    }),
  );
  return prepare(new THREE.CanvasTexture(context.canvas), { anisotropy: isLarge ? 8 : 4, isRepeated: false });
};
