import * as THREE from 'three';
import { clamp, seededRandom } from '../math.js';
import { newCanvas, prepare } from './canvas.js';

const TURN = 6.283,
  // where each one is painted, how its leaves are spread, and its trunk. The palm goes into the free place at the top right
  CROWNS = [
    { x: 0, y: 0, seed: 11, middle: [128, 118], radius: [108, 100], bunches: 34, bunch: 36, trunk: 13, branches: 3 },
    { x: 256, y: 0, seed: 23, middle: [128, 108], radius: [118, 76], bunches: 34, bunch: 33, trunk: 13, branches: 5 },
    { x: 512, y: 0, seed: 31, middle: [128, 126], radius: [70, 116], bunches: 30, bunch: 30, trunk: 10, branches: 0 },
    { x: 0, y: 256, seed: 41, middle: [128, 106], radius: [114, 76], bunches: 32, bunch: 33, trunk: 12, branches: 5 },
    { x: 256, y: 256, seed: 53, middle: [128, 112], radius: [100, 88], bunches: 30, bunch: 33, trunk: 10, branches: 4 },
    { x: 512, y: 256, seed: 61, middle: [128, 188], radius: [112, 62], bunches: 20, bunch: 32, trunk: 0 },
    { x: 768, y: 256, seed: 71, middle: [128, 118], radius: [102, 104], bunches: 34, bunch: 34, trunk: 13, branches: 3 },
  ],
  PALM = { x: 896, y: 90, ground: 256 };

const stroke = (context, width, from, ...path) => {
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(...from);
  if (path.length == 1) context.lineTo(...path[0]);
  else context.quadraticCurveTo(...path.flat());
  context.stroke();
};
const ellipse = (context, x, y, radiusX, radiusY, angle = 0) => {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, angle, 0, 7);
  context.fill();
};

const paintTrunk = (context, { x, y, middle: [mx, my], radius: [rx, ry], trunk, branches }) => {
  context.strokeStyle = 'rgb(120,0,0)';
  context.lineCap = 'round';
  stroke(context, trunk, [x + 128, y + 256], [x + 128, y + my + ry * 0.3]);
  for (let i = 0; i < branches; i++) {
    const angle = -2.6 + (2.1 * i) / Math.max(1, branches - 1),
      end = [x + mx + Math.cos(angle) * rx * 0.7, y + my + Math.sin(angle) * ry * 0.3];
    stroke(context, trunk * 0.55, [x + 128, y + my + ry * 0.75], end);
  }
};
const paintCrown = (context, crown, isLarge) => {
  const { x, y, seed, middle, radius, bunches, bunch, trunk } = crown,
    random = seededRandom(seed),
    leaves = isLarge ? 230 : 84,
    leafSize = isLarge ? 0.52 : 1;
  if (trunk) paintTrunk(context, crown);
  const places = Array.from({ length: bunches }, () => {
    const angle = random() * TURN,
      out = Math.sqrt(random()) * 0.86;
    return {
      x: x + middle[0] + Math.cos(angle) * radius[0] * out,
      y: y + middle[1] + Math.sin(angle) * radius[1] * out,
      size: bunch * (0.75 + random() * 0.6),
    };
  });
  places.sort((a, b) => a.y - b.y + (random() - 0.5) * 30);
  for (const { x: bunchX, y: bunchY, size } of places) {
    context.fillStyle = 'rgb(48,255,0)';
    ellipse(context, bunchX, bunchY + size * 0.08, size * 0.8, size * 0.64);
    for (let i = 0; i < leaves; i++) {
      const angle = random() * TURN,
        out = Math.sqrt(random()) * size,
        dx = Math.cos(angle) * out,
        dy = Math.sin(angle) * out * 0.82,
        height = 0.5 - (dy / size) * 0.5,
        light = 46 + height * 138 + (random() - 0.5) * 74 - (out < size * 0.3 ? 10 : 0);
      context.fillStyle = `rgb(${Math.floor(clamp(light, 18, 255))},255,0)`;
      const [radiusX, radiusY] = [(2.2 + random() * 3.6) * leafSize, (1.5 + random() * 2.2) * leafSize];
      ellipse(context, bunchX + dx, bunchY + dy, radiusX, radiusY, random() * 3);
    }
  }
};

// a leaf rises and then hangs. It has a rib and two rows of narrow blades
const paintPalmLeaf = (context, random, { dx, dy, side, length }) => {
  const { x, y } = PALM,
    bend = [x + dx * length * 0.56, y + dy * length * 0.72 - 7 * side],
    end = [x + dx * length, y + dy * length * 0.62 + length * (0.2 + 0.34 * side)],
    on = (axis, from, t) => (1 - t) * (1 - t) * from + 2 * t * (1 - t) * bend[axis] + t * t * end[axis],
    at = (t) => [on(0, x, t), on(1, y, t)],
    light = 62 + 66 * Math.max(0, -dy) + random() * 22;
  context.lineCap = 'butt';
  context.strokeStyle = `rgb(${Math.floor(light * 0.62)},255,0)`;
  stroke(context, 5, [x, y], bend, end);
  for (let i = 0; i < 40; i++) {
    const t = 0.07 + (0.93 * i) / 40,
      from = at(t),
      [beforeX, beforeY] = at(t - 0.02),
      [afterX, afterY] = at(Math.min(1, t + 0.02)),
      step = Math.hypot(afterX - beforeX, afterY - beforeY) || 1,
      [alongX, alongY] = [(afterX - beforeX) / step, (afterY - beforeY) / step],
      width = 25 * Math.sin(Math.PI * (0.16 + 0.78 * t)) * (0.8 + random() * 0.35);
    for (const way of [-1, 1]) {
      const bladeX = alongX * 0.62 - alongY * way * 0.8,
        bladeY = alongY * 0.62 + alongX * way * 0.8 + 0.5,
        size = Math.hypot(bladeX, bladeY),
        [bx, by] = [(bladeX / size) * width, (bladeY / size) * width],
        shine = light + (bladeY / size < 0.3 ? 46 : -8) + random() * 34;
      context.strokeStyle = `rgb(${Math.floor(clamp(shine, 26, 236))},255,0)`;
      stroke(context, 1.7, from, [from[0] + bx * 0.55, from[1] + by * 0.5], [from[0] + bx * 0.86, from[1] + by + 2.5]);
    }
  }
  context.strokeStyle = `rgb(${Math.floor(Math.min(235, light + 60))},255,0)`;
  stroke(context, 1.3, [x, y], bend, end);
};
const paintPalm = (context) => {
  const random = seededRandom(5),
    { x, y: top, ground } = PALM,
    count = 24;
  // a thin bent trunk with rings
  for (let y = ground; y > top; y -= 0.5) {
    const t = (ground - y) / (ground - top),
      light = Math.floor(((y / 5) % 1 < 0.3 ? 92 : 132) + random() * 18),
      width = 8.5 - 3.6 * t;
    context.fillStyle = `rgb(${light},0,0)`;
    context.fillRect(x - 7 * (1 - t) * (1 - t) - width / 2 + 2 * Math.sin(t * 3), y, width, 0.8);
  }
  const leaves = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI * (1.17 - (1.34 * (((i * 7) % count) + random() * 0.8)) / count),
      side = Math.abs(Math.cos(angle));
    return { dx: Math.cos(angle), dy: Math.sin(angle), side, length: (62 + 40 * side) * (0.86 + random() * 0.28) };
  });
  leaves.sort((a, b) => a.dy - b.dy);
  for (const leaf of leaves) paintPalmLeaf(context, random, leaf);
  context.fillStyle = 'rgb(96,0,0)';
  for (const [dx, dy] of [
    [-6, 6],
    [0, 9],
    [6, 6],
    [-2, 3],
    [4, 2],
  ])
    ellipse(context, x + dx, top + dy, 3.6, 4.4);
};

/** Eight trees in two rows. Red says how light a pixel is, green tells leaves from wood */
export const paintTrees = (isLarge) => {
  const size = isLarge ? 512 : 128,
    context = newCanvas(size * 4, size * 2);
  context.scale(size / 256, size / 256);
  for (const crown of CROWNS) paintCrown(context, crown, isLarge);
  paintPalm(context);
  const texture = prepare(new THREE.CanvasTexture(context.canvas), { anisotropy: 2, isRepeated: false });
  texture.premultiplyAlpha = true; // so the edges of leaves do not turn bright
  return texture;
};
