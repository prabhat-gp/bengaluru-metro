import * as THREE from 'three';
import { DARK, STEEL, box, floats, merge } from '../geometry.js';

const WHITE = [0.62, 0.62, 0.61],
  GREY = [0.36, 0.37, 0.39],
  TYRE = [0.03, 0.03, 0.03],
  // the fuselage from the tail to the nose: metres along, radius, height of its middle
  FUSELAGE = [[-18.7, 0.25, 4.9], [-16.5, 0.75, 4.75], [-13, 1.4, 4.3], [-9, 1.9, 3.95], [-6, 2, 3.85], [13, 2, 3.85], [15.4, 1.85, 3.78], [17.2, 1.4, 3.6], [18.3, 0.8, 3.45], [18.8, 0.2, 3.38]], // prettier-ignore
  SIDES = 14;

/** A thin body between two outlines of 4 points [x, y, z] each */
const slab = (lower, upper) => {
  const faces = [
      [...lower].reverse(),
      upper,
      ...[0, 1, 2, 3].map((i) => [lower[i], lower[(i + 1) % 4], upper[(i + 1) % 4], upper[i]]),
    ],
    geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]).flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
};
const wing = ({ root, tip, z, y, thick }) =>
  [1, -1].map((side) => {
    const at = (up, thin) => [
      [root[0], y[0] + up * thick, side * z[0]],
      [root[1], y[0] + up * thick, side * z[0]],
      [tip[1], y[1] + up * thick * thin, side * z[1]],
      [tip[0], y[1] + up * thick * thin, side * z[1]],
    ];
    return slab(at(-0.5, 0.3), at(0.5, 0.3));
  });
const fuselage = () => {
  const [positions, normals, indices] = [[], [], []];
  FUSELAGE.forEach(([x, radius, y], row) => {
    for (let i = 0; i <= SIDES; i++) {
      const angle = (i / SIDES) * 2 * Math.PI,
        [up, aside] = [Math.cos(angle), Math.sin(angle)];
      positions.push(x, y + up * radius * 1.03, aside * radius);
      normals.push(row > 6 ? 0.5 : row < 3 ? -0.15 : 0, up, aside);
      const n = row * (SIDES + 1) + i;
      if (row && i) indices.push(n - 1, n - SIDES - 1, n, n - 1, n - SIDES - 2, n - SIDES - 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('normal', floats(normals, 3));
  geometry.setIndex(indices);
  return geometry;
};
const along = (from, to, radius, back, y, z, sides = 12) =>
  new THREE.CylinderGeometry(radius, back, to - from, sides).rotateZ(-Math.PI / 2).translate((from + to) / 2, y, z);

/** An airliner for short routes, 37.5 m long, with the nose to +x. colour: of its tail. pitch: how far the nose is up, in radians. size: 1.6 for long ones */
export const makePlane = (colour, { pitch = 0, hasWheels = true, size = 1 } = {}) => {
  const fin = slab(
      [[-18.4, 5, -0.18], [-11.6, 5.6, -0.18], [-11.6, 5.6, 0.18], [-18.4, 5, 0.18]],
      [[-19.2, 11.8, -0.08], [-17.2, 11.8, -0.08], [-17.2, 11.8, 0.08], [-19.2, 11.8, 0.08]],
    ), // prettier-ignore
    engines = [1, -1].flatMap((side) => [
      [along(1.4, 5.6, 1.12, 0.8, 1.75, side * 5.75), colour],
      [along(5.55, 5.75, 1.16, 1.16, 1.75, side * 5.75), STEEL],
      [along(5.7, 5.8, 0.95, 0.95, 1.75, side * 5.75), TYRE],
      [box(3, 0.9, 0.2, 2.2, 2.8, side * 5.75), WHITE],
      // the row of windows, and the door
      [box(25, 0.36, 0.06, 0.8, 4.35, side * 1.96), DARK],
      [box(0.9, 1.9, 0.06, 14.1, 4.1, side * 1.9), GREY],
    ]),
    wheels = [
      [14, 0],
      [-1.2, 3.8],
      [-1.2, -3.8],
    ].flatMap(([x, z]) => [
      [new THREE.CylinderGeometry(0.55, 0.55, 0.9, 10).rotateX(Math.PI / 2).translate(x, 0.55, z), TYRE],
      [box(0.22, 1.7, 0.22, x, 1.4, z), GREY],
    ]);
  const model = merge([
    [fuselage(), WHITE],
    ...wing({ root: [-3.6, 4.2], tip: [-6.4, -4.8], z: [1.6, 17], y: [2.75, 4.1], thick: 0.7 }).map((part) => [part, GREY]),
    ...wing({ root: [-17.6, -13.8], tip: [-18.2, -16.6], z: [0.6, 6.2], y: [5, 5.5], thick: 0.3 }).map((part) => [part, GREY]),
    [fin, colour],
    [box(0.9, 0.5, 2.5, 16.6, 4.45, 0), DARK],
    ...engines,
    ...(hasWheels ? wheels : []),
  ]);
  if (size != 1) model.scale(size, size, size);
  return pitch ? model.rotateZ(pitch) : model;
};
/** The covered way from the hall to the door of a plane that stands 29 metres from the wall */
export const makeAirBridge = () => {
  const at = (y) => [[29, y, -9.5], [29, y, -12.3], [12.8, y, -4.6], [15.2, y, -2.2]]; // prettier-ignore
  return merge([
    [slab(at(2.9), at(5.7)), [0.5, 0.5, 0.49]],
    [box(0.7, 3, 0.7, 17, 1.5, -5), STEEL],
    [box(1.6, 5.6, 1.6, 28, 2.8, -11), GREY],
  ]);
};
/** What stands around a plane at its place: carts with bags, a belt, a tanker and a tug */
export const makeLoaders = (size) => {
  const [BLUE, ORANGE, YELLOW] = [[0.03, 0.09, 0.3], [0.5, 0.14, 0.02], [0.5, 0.33, 0.03]], // prettier-ignore
    right = 5.5 * size,
    wheels = (x, z, long) => [-1, 1].map((side) => [box(0.6, 0.6, 1.7, x + side * long * 0.32, 0.3, z), TYRE]);
  return merge([
    ...[0, 1, 2].flatMap((i) => {
      const x = 9 * size - i * 3.6;
      return [[box(2.9, 1.3, 1.5, x, 1.25, right + 4), i % 2 ? WHITE : BLUE], [box(3, 0.12, 1.6, x, 1.96, right + 4), GREY], ...wheels(x, right + 4, 2.8)]; // prettier-ignore
    }),
    [box(2.6, 1, 1.5, 9 * size + 3.8, 0.85, right + 4), ORANGE],
    [box(1, 0.8, 1.4, 9 * size + 3.3, 1.7, right + 4), DARK],
    ...wheels(9 * size + 3.8, right + 4, 2.4),
    // the belt up to the hold
    [
      box(1, 0.2, 6.4 * size, 0, 0, 0)
        .rotateX(0.32)
        .translate(6.5 * size, 1.9 * size, 4.4 * size),
      DARK,
    ],
    [box(1.8, 0.9, 4, 6.5 * size, 0.8, 4.8 * size), YELLOW],
    // the tanker under the wing
    [box(6.4, 1.9, 2.3, -1, 1.95, 11 * size), WHITE],
    [box(2, 2, 2.3, 3.4, 1.5, 11 * size), ORANGE],
    [box(0.1, 0.8, 2, 4.42, 1.95, 11 * size), DARK],
    ...wheels(0, 11 * size, 8),
    // the tug at the nose
    [box(4, 1, 2.3, 19 * size + 5, 0.8, 0), YELLOW],
    [box(4, 0.12, 0.2, 19 * size + 1.6, 0.6, 0), GREY],
    ...wheels(19 * size + 5, 0, 4),
  ]);
};
