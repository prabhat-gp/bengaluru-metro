import * as THREE from 'three';
import { seededRandom } from '../math.js';
import { newCanvas, prepare } from '../textures/canvas.js';

/* The painted sides of the vehicles. Each layer is a square of 1024 for one large vehicle, or for four small ones of 512 */

const SIZE = 1024;
// what a pixel is: the paint of the vehicle (the picture only darkens it), something of its own colour, or glass
export const PAINTED = 0,
  MATT = 128,
  SHINY = 255;
// where the pictures of one vehicle are, in shares of its square: x, y, width, height
const PLACES = {
    left: [0, 0, 1, 0.25],
    right: [0, 0.25, 1, 0.25],
    front: [0, 0.5, 0.375, 0.5],
    back: [0.375, 0.5, 0.375, 0.5],
    board: [0.75, 0.5, 0.25, 0.0625], // where it goes: BOARDS of them, one below the other
  },
  EDGE = 0.004;
export const BOARDS = 6;

/** Paints in metres: x to the front of the vehicle, y up, z across. The two sides mirror each other, but words can always be read */
const makePainter = (colours, kinds, [left, top, wide, high], side, { back, front, width, height }, random) => {
  const isAcross = side == 'front' || side == 'back',
    [perMetreX, perMetreY] = [wide / (isAcross ? width : front - back), high / height],
    toX = {
      right: (x) => left + (x - back) * perMetreX,
      left: (x) => left + (front - x) * perMetreX,
      front: (z) => left + (width / 2 - z) * perMetreX,
      back: (z) => left + (z + width / 2) * perMetreX,
    }[side],
    toY = (y) => top + high - y * perMetreY;
  const both = (draw, colour, kind) => {
    colours.fillStyle = colour;
    kinds.fillStyle = `rgb(${kind},${kind},${kind})`;
    for (const context of [colours, kinds]) draw(context);
  };
  const rect = (from, to, low, up, colour, kind = MATT, corner = 0) => {
    const [a, b] = [toX(from), toX(to)].sort((p, q) => p - q),
      [c, d] = [toY(up), toY(low)];
    both(
      (context) => {
        context.beginPath();
        context.roundRect(a, c, b - a, d - c, corner * perMetreY);
        context.fill();
      },
      colour,
      kind,
    );
  };
  const area = (points, colour, kind = MATT) =>
    both(
      (context) => {
        context.beginPath();
        for (const [x, y] of points) context.lineTo(toX(x), toY(y));
        context.fill();
      },
      colour,
      kind,
    );
  const disc = (x, y, radius, colour, kind = MATT) =>
    both(
      (context) => {
        context.beginPath();
        context.ellipse(toX(x), toY(y), radius * perMetreX, radius * perMetreY, 0, 0, 7);
        context.fill();
      },
      colour,
      kind,
    );
  /** words: as high as height metres, at most wide metres long */
  const text = (words, x, y, size, colour, { long = 9, font = '700', kind = MATT } = {}) =>
    both(
      (context) => {
        context.save();
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.translate(toX(x), toY(y));
        context.scale(perMetreX / perMetreY, 1);
        context.font = `${font} ${size * 1.3 * perMetreY}px "Anek Latin Variable","Anek Kannada Variable","Anek Devanagari Variable","Anek Telugu Variable",sans-serif`;
        context.fillText(words, 0, 0, long * perMetreY);
        context.restore();
      },
      colour,
      kind,
    );
  /** Darkness from one strength to another, downwards */
  const shade = (from, to, low, up, above, below) => {
    const [a, b] = [toX(from), toX(to)].sort((p, q) => p - q),
      gradient = colours.createLinearGradient(0, toY(up), 0, toY(low));
    gradient.addColorStop(0, `rgba(6,6,8,${above})`);
    gradient.addColorStop(1, `rgba(6,6,8,${below})`);
    colours.fillStyle = gradient;
    colours.fillRect(a, toY(up), b - a, toY(low) - toY(up));
  };
  const line = (x, low, up, thick = 0.012) => shade(x - thick / 2, x + thick / 2, low, up, 0.5, 0.5);
  return { side, isLeft: side == 'left', rect, area, disc, text, shade, line, random, back, front, width, height };
};

/**
 * The pictures of all vehicles. add({ size: 1024 or 512, back, front, width, height, paint }) returns the place that join() needs.
 * paint: { side(p), front(p), back(p), boards: [words] }, see makePainter
 */
export const makeSheets = (isSmall) => {
  const size = isSmall ? SIZE / 2 : SIZE,
    layers = [],
    drawings = [],
    quarters = { layer: -1, used: 4 };
  const newLayer = () => {
    const [colours, kinds] = [0, 1].map(() => newCanvas(size, size));
    for (const context of [colours, kinds]) context.scale(size / SIZE, size / SIZE);
    colours.fillStyle = '#fff';
    colours.fillRect(0, 0, SIZE, SIZE);
    kinds.fillStyle = '#000';
    kinds.fillRect(0, 0, SIZE, SIZE);
    layers.push({ colours, kinds });
    return layers.length - 1;
  };
  const add = ({ size: square = 512, paint = {}, ...measures }) => {
    let layer,
      corner = [0, 0];
    if (square == SIZE) layer = newLayer();
    else {
      if (quarters.used == 4) Object.assign(quarters, { layer: newLayer(), used: 0 });
      layer = quarters.layer;
      corner = [(quarters.used % 2) * 512, (quarters.used >> 1) * 512];
      quarters.used++;
    }
    const { colours, kinds } = layers[layer],
      random = seededRandom(layer * 7 + quarters.used + 3),
      { back, front, width, height } = measures;
    const drawAll = () => {
      for (const side of ['left', 'right', 'front', 'back']) {
        const draw = paint[side] ?? (side == 'left' || side == 'right' ? paint.side : null);
        if (!draw) continue;
        const [x, y, w, h] = PLACES[side],
          place = [corner[0] + x * square, corner[1] + y * square, w * square, h * square];
        for (const context of [colours, kinds]) {
          context.save();
          context.beginPath();
          context.rect(...place);
          context.clip();
        }
        draw(makePainter(colours, kinds, place, side, measures, random));
        for (const context of [colours, kinds]) context.restore();
      }
      paint.boards?.forEach((words, i) => {
        const [x, y, w, h] = PLACES.board.map((share) => share * square),
          top = corner[1] + y + h * i;
        colours.fillStyle = paint.boardColour ?? '#0c0a08';
        colours.fillRect(corner[0] + x, top, w, h);
        kinds.fillStyle = `rgb(${MATT},${MATT},${MATT})`;
        kinds.fillRect(corner[0] + x, top, w, h);
        colours.fillStyle = paint.boardInk ?? '#ffb02e';
        colours.textAlign = 'center';
        colours.textBaseline = 'middle';
        colours.font = `700 ${h * 0.68}px "Anek Latin Variable","Anek Kannada Variable","Anek Devanagari Variable","Anek Telugu Variable",sans-serif`;
        colours.fillText(words, corner[0] + x + w / 2, top + h * 0.56, w * 0.94);
      });
    };
    drawings.push(drawAll);
    const inside = (share) => Math.min(1 - EDGE, Math.max(EDGE, share)),
      at = ([x, y, w, h], across, up) => [
        (corner[0] + (x + inside(across) * w) * square) / SIZE,
        (corner[1] + (y + inside(1 - up) * h) * square) / SIZE,
        layer,
      ];
    /** Where a corner of the model is in the pictures. face: which way its side looks */
    const find = (sheet, [x, y, z], [ahead, up, across]) => {
      if (sheet == 'board')
        return at(
          PLACES.board,
          ahead > 0 ? 0.5 - z / find.boardWidth : 0.5 + z / find.boardWidth,
          (y - find.boardY) / find.boardHeight,
        );
      const share = y / height;
      if (Math.abs(up) > Math.max(Math.abs(ahead), Math.abs(across)) * 1.2) return [-1, 0, 0]; // roofs have no picture
      if (Math.abs(across) >= Math.abs(ahead) * 0.8)
        return across < 0
          ? at(PLACES.left, (front - x) / (front - back), share)
          : at(PLACES.right, (x - back) / (front - back), share);
      return ahead > 0 ? at(PLACES.front, (width / 2 - z) / width, share) : at(PLACES.back, (z + width / 2) / width, share);
    };
    return { find: Object.assign(find, { boardWidth: 1.7, boardHeight: 0.24, boardY: 0, ...paint.board }) };
  };
  // one pixel, until everything is painted
  const texture = prepare(new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), {
    anisotropy: isSmall ? 2 : 8,
    isRepeated: false,
  });
  /** Paints all layers of the texture, piece by piece, so the page goes on. The fourth value is what the pixel is */
  const paint = async (pause) => {
    for (const draw of drawings) {
      draw();
      await pause();
    }
    const length = size * size * 4,
      all = new Uint8Array(length * layers.length);
    for (const [layer, { colours, kinds }] of layers.entries()) {
      const [from, kind] = [colours, kinds].map((context) => context.getImageData(0, 0, size, size).data);
      all.set(from, layer * length);
      for (let i = 0; i < length; i += 4) all[layer * length + i + 3] = kind[i];
      await pause();
    }
    texture.dispose(); // another size needs new room on the graphics chip
    Object.assign(texture, { image: { data: all, width: size, height: size, depth: layers.length }, needsUpdate: true });
  };
  return { add, texture, paint };
};
