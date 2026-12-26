import { ARCHES, PIERS, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

export const KANTEERAVA = { x: 55, z: 668, angle: -1.757 }; // the open one
const CONCRETE = [0.5, 0.48, 0.44],
  SEATS = [
    [0.12, 0.24, 0.46],
    [0.55, 0.53, 0.48],
    [0.46, 0.2, 0.1],
  ],
  STRAIGHT = 42.2, // metres from the middle to where the bends begin
  BEND = 10; // pieces of each bend

/** The outline of a running track, some metres from its middle line. [x, z] around the middle */
export const trackOutline = (radius) =>
  [1, -1].flatMap((side) =>
    Array.from({ length: BEND + 1 }, (_, i) => {
      const angle = (i / BEND - 0.5) * Math.PI;
      return [side * (STRAIGHT + Math.cos(angle) * radius), side * Math.sin(angle) * radius];
    }),
  );

/** Sree Kanteerava: the stadium for running and football, and the round hall beside it */
export const makeKanteerava = () => {
  const { moveTo, quad, walls, box, finish } = makeBuilder();
  moveTo(KANTEERAVA.x, KANTEERAVA.z, KANTEERAVA.angle);
  const [inner, outer] = [trackOutline(51), trackOutline(74)];
  walls(trackOutline(50.8), 0, 1.6, CONCRETE, {}, null);
  inner.forEach(([x, z], i) => {
    const next = (i + 1) % inner.length,
      [toX, toZ] = inner[next],
      [farX, farZ] = outer[i],
      [farToX, farToZ] = outer[next];
    quad(
      [
        [x, 1.6, z],
        [toX, 1.6, toZ],
        [farToX, 10, farToZ],
        [farX, 10, farZ],
      ],
      SEATS[(i >> 1) % 3],
    );
  });
  walls(outer, 0, 11, CONCRETE, { wall: ARCHES, bay: 5, storey: 5.5 }, null);
  // the main stand and its roof
  box([74, 6, 14], [0, 8, 70], CONCRETE, { wall: PIERS, bay: 3, storey: 3 });
  box([82, 0.6, 26], [0, 19, 64], [0.7, 0.71, 0.7]);
  for (let x = -36; x <= 36; x += 12) box([0.6, 6, 0.6], [x, 13.4, 74], CONCRETE);
  for (const x of [-92, 92])
    for (const z of [-60, 60]) {
      box([1, 38, 1], [x, 0, z], CONCRETE);
      box([7, 5, 1.2], [x, 38, z], [0.86, 0.86, 0.82]);
    }

  // the hall: an oval drum with a ribbed shell on top
  moveTo(-176.9, 760.1, 0.17);
  const oval = (share) =>
      Array.from({ length: 40 }, (_, i) => {
        const angle = (i / 40) * 2 * Math.PI;
        return [Math.cos(angle) * 58 * share, -Math.sin(angle) * 44.5 * share];
      }),
    rings = [
      [1, 14],
      [0.93, 17.5],
      [0.78, 22],
      [0.56, 26],
      [0.3, 28.6],
      [0, 29.6],
    ];
  walls(oval(0.97), 0, 14, CONCRETE, { wall: PIERS, bay: 4, storey: 4.6 }, null);
  walls(oval(1), 12.6, 1.4, [0.64, 0.62, 0.57], {}, null);
  rings.slice(1).forEach(([share, y], n) => {
    const [below, lower] = rings[n],
      [from, to] = [oval(below), oval(share)];
    from.forEach(([x, z], i) => {
      const next = (i + 1) % from.length;
      quad(
        [
          [x, lower, z],
          [from[next][0], lower, from[next][1]],
          [to[next][0], y, to[next][1]],
          [to[i][0], y, to[i][1]],
        ],
        i % 4 ? [0.58, 0.585, 0.58] : [0.36, 0.4, 0.45],
      );
    });
  });
  return finish();
};
