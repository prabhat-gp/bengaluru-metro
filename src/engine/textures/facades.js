import * as THREE from 'three';
import { CITY } from '../../core/city.js';
import { prepare } from './canvas.js';
import { CELL, GLASS, PLAIN, SIGN, makePainter } from './painter.js';

const PLASTER = '#dcd8cf',
  LATIN = '"Anek Latin Variable",sans-serif',
  { font: LOCAL, words: SHOPS } = CITY.shops,
  YELLOW = '#e6b616',
  CREAM = '#f0ede6',
  SHOP_COLOURS = ['#b3221f', '#14508f', YELLOW, '#14713f', '#c8551b', CREAM, '#741d56', '#0d6e78'];

const fill = ({ box }, colour, kind) => box(0, 0, 512, 512, colour, kind);

// hooded windows, a bathroom vent, pipes
const plainHouse = (p) => {
  fill(p, PLASTER);
  p.grit(900, 0.05);
  p.stains(46, 0.22);
  p.eachCell((x, y, column, row) => {
    if ((column + row * 3) % 5 == 3) {
      p.glass(x + 48, y + 40, 26, 24, { panes: 1, frame: '#b9b4aa' });
      p.sill(x + 48, y + 64, 26);
      return;
    }
    p.glass(x + 34, y + 38, 60, 56, { hasBars: true, frame: column % 2 ? '#6b4a34' : '#e6e2d8' });
    p.hood(x + 34, y + 38, 60);
    p.sill(x + 34, y + 94, 60);
    if (p.random() < 0.3) p.airConditioner(x + 98, y + 66);
  });
  for (const x of [130, 387]) {
    p.box(x, 0, 5, 512, '#c9c5bc', PLAIN);
    p.shade(x + 5, 0, 5, 512, 0.25, 0, true);
  }
  p.eachStorey((y) => p.slab(y));
};
const houseWithBalconies = (p) => {
  fill(p, PLASTER);
  p.grit(900, 0.05);
  p.stains(30, 0.2);
  p.eachCell((x, y, column) => {
    if (column == 0 || column == 3) {
      p.glass(x + 32, y + 36, 64, 56, { panes: 3, hasBars: p.random() < 0.5, frame: '#e9e6de' });
      p.hood(x + 32, y + 36, 64);
      p.sill(x + 32, y + 92, 64);
      return;
    }
    const isLeft = column == 1;
    p.box(x + (isLeft ? 8 : 0), y + 8, 120, 116, '#8f8a82');
    p.shade(x, y + 8, 128, 116, 0.62, 0.35);
    p.glass(x + (isLeft ? 26 : 30), y + 32, 44, 84, { frame: '#5a3f2e' });
    if (p.random() < 0.55) p.laundry(x + 12, y + 44, 100);
    p.box(x + (isLeft ? 6 : 0), y + 84, 122, 7, '#eeeae2');
    p.railing(x + (isLeft ? 6 : 0), y + 88, 122, 36);
  });
  p.eachStorey((y) => p.slab(y, 0.34));
};
// stained plaster and small windows with shutters
const olderHouse = (p) => {
  fill(p, '#d3cbbb');
  p.grit(1700, 0.09);
  p.stains(120, 0.34);
  for (let i = 0; i < 9; i++) {
    const colour = `rgba(120,112,98,${0.1 + p.random() * 0.14})`;
    p.patch(p.random() * 512, p.random() * 512, 20 + p.random() * 46, 12 + p.random() * 30, p.random() * 3, colour);
  }
  p.eachCell((x, y) => {
    const width = 40 + p.random() * 18,
      left = x + 64 - width / 2;
    p.glass(left, y + 42, width, 54, { hasBars: true, frame: p.random() < 0.5 ? '#4c6a52' : '#5b3b2a', curtains: 0.2 });
    if (p.random() < 0.7) p.hood(left, y + 42, width);
    p.sill(left, y + 96, width);
  });
  p.eachStorey((y) => p.slab(y, 0.22));
};
// a strip of stone and wide windows
const newerHouse = (p) => {
  const frame = '#2d2f31';
  fill(p, '#e6e4de');
  p.grit(500, 0.035);
  p.box(0, 0, 118, 512, '#7d6350', PLAIN);
  for (let y = 0; y < 512; y += 11)
    for (let x = 0; x < 118; x += 22) {
      const light = Math.floor(92 + p.random() * 44);
      p.box(x + (y % 22 ? 0 : -9), y, 21, 10, `rgb(${light + 18},${light - 6},${light - 28})`, PLAIN);
    }
  p.eachCell((x, y, column) => {
    if (column == 0) p.glass(x + 38, y + 34, 44, 66, { panes: 1, frame });
    else if (column < 3) p.glass(x + (column == 1 ? 24 : 0), y + 30, 104, 78, { panes: 3, frame, colour: '#39464d' });
    else {
      p.shade(x + 6, y + 8, 116, 114, 0.55, 0.4);
      p.glass(x + 22, y + 30, 80, 88, { frame });
      p.box(x + 4, y + 84, 120, 40, '#8fa6ab', 60);
    }
  });
  p.eachStorey((y) => {
    p.box(0, y, 512, 9, '#f4f3ef');
    p.shade(118, y + 9, 394, 12, 0.3, 0);
  });
};
// window, balcony, window, balcony, in beige and brown
const flats = (p) => {
  fill(p, '#dad3c4');
  p.grit(500, 0.04);
  p.stains(40, 0.16);
  for (const x of [128, 384]) p.box(x, 0, 14, 512, '#96755a', PLAIN);
  p.eachCell((x, y, column) => {
    if (column % 2 == 0) {
      p.glass(x + 30, y + 38, 66, 52, { panes: 3, frame: '#dcd8ce' });
      p.hood(x + 30, y + 38, 66);
      if (p.random() < 0.55) p.airConditioner(x + 48, y + 98);
      return;
    }
    p.box(x + 14, y + 6, 112, 120, '#7d776d');
    p.shade(x + 14, y + 6, 112, 120, 0.7, 0.4);
    p.glass(x + 32, y + 36, 62, 86, { frame: '#cfcac0' });
    if (p.random() < 0.5) p.laundry(x + 24, y + 48, 90);
    p.box(x + 12, y + 92, 116, 32, '#cfc6b4');
    p.shade(x + 12, y + 92, 116, 5, 0.3, 0);
  });
  p.eachStorey((y) => p.slab(y, 0.3));
};
// deep balconies between white frames
const towerOfFlats = (p) => {
  const white = '#f6f5f1';
  fill(p, '#e9e7e1');
  p.grit(300, 0.03);
  p.eachCell((x, y, column) => {
    if (column == 0 || column == 3) {
      p.glass(x + 26, y + 30, 76, 66, { frame: '#f1efe9' });
      if (p.random() < 0.3) p.airConditioner(x + 52, y + 102);
      return;
    }
    p.shade(x, y + 10, 128, 114, 0.74, 0.5);
    p.glass(x + 12, y + 28, 100, 94, { panes: 3, frame: '#d9d6cf' });
    p.box(x, y + 88, 128, 36, '#a7b7ba', 70);
    p.railing(x, y + 86, 128, 38);
  });
  for (const [x, width] of [
    [118, 12],
    [382, 12],
    [250, 10],
  ])
    p.box(x, 0, width, 512, white);
  p.eachStorey((y) => {
    p.box(0, y, 512, 9, white);
    p.shade(0, y + 9, 512, 12, 0.34, 0);
  });
};
// long strips of window
const office = (p) => {
  fill(p, '#dfe0de');
  p.grit(260, 0.03);
  p.eachStorey((y) => {
    p.shade(0, y + 30, 512, 8, 0.5, 0.2);
    for (let x = 0; x < 512; x += 43) {
      const light = Math.floor(38 + p.random() * 34);
      p.box(x, y + 36, 41, 72, `rgb(${light},${light + 15},${light + 22})`, GLASS);
      if (p.random() >= 0.3) continue;
      p.context.fillStyle = '#c9c6bb66';
      p.context.fillRect(x, y + 36, 41, 20 + p.random() * 40);
    }
    p.box(0, y + 104, 512, 4, '#a9acab', PLAIN);
    p.box(0, y, 512, 2, '#b3b5b3');
    p.shade(0, y + 108, 512, 20, 0.14, 0);
  });
};
const glassTower = (base, hasFins) => (p) => {
  fill(p, '#8d9698', PLAIN);
  p.eachStorey((y) => {
    for (let x = 0; x < 512; x += 64) {
      const more = Math.floor(p.random() * 22),
        colour = base.map((value) => value + more);
      p.box(x + 2, y + 2, 60, 92, `rgb(${colour})`, GLASS);
      p.box(x + 2, y + 96, 60, 30, `rgb(${colour.map((value) => Math.floor(value * 0.72))})`, 34);
    }
  });
  for (let x = 0; hasFins && x < 512; x += 32) {
    p.box(x, 0, 6, 512, '#c4c2bb', PLAIN);
    p.shade(x + 6, 0, 8, 512, 0.4, 0, true);
  }
};
// What is to be seen inside a shop, in a room of 118 × 86. Numbered like SHOPS
const pick = (p, list) => list[Math.floor(p.random() * list.length)];
const shelves = (p, x, y, rows, [least, most], height, colourOf) => {
  for (const row of rows) {
    p.box(x + 2, y + row + height, 114, 2, '#8a6a48', 30);
    for (let at = x + 5; at < x + 110;) {
      const width = least + p.random() * (most - least),
        tall = height * (0.6 + p.random() * 0.4);
      p.box(at, y + row + height - tall, width, tall, colourOf(), 40);
      at += width + 1 + p.random() * 2;
    }
  }
};
const counter = (p, x, y, colour, top = '#d9d5cc') => {
  p.box(x + 4, y + 56, 78, 30, colour, 40);
  p.box(x + 2, y + 53, 82, 4, top, 60);
};
const INSIDES = [
  // bakery: a lit glass case full of cakes
  (p, x, y) => {
    p.box(x, y, 118, 86, '#8a5a30', 30);
    shelves(p, x, y, [8, 24], [9, 15], 12, () => pick(p, ['#d49a52', '#b87434', '#e8c98c', '#9b5a2a']));
    p.box(x + 4, y + 44, 84, 42, '#f2e4c4', 70);
    for (const row of [47, 60, 73])
      for (let at = x + 8; at < x + 82; at += 10)
        p.box(at, y + row, 7, 7, pick(p, ['#c2452f', '#f0b9c0', '#7a4424', '#e9d08a', '#fff4e2']), 50);
  },
  // medicines: small boxes up to the ceiling
  (p, x, y) => {
    p.box(x, y, 118, 86, '#dfe9e4', 30);
    shelves(p, x, y, [4, 16, 28, 40], [3, 7], 9, () =>
      pick(p, ['#ffffff', '#5fa98a', '#4d8fc4', '#e7e2d2', '#d8685a', '#a6cfe0']),
    );
    counter(p, x, y, '#f4f7f5', '#4f9d80');
  },
  // where people eat: tiles, tables and a board with the prices
  (p, x, y) => {
    p.box(x, y, 118, 50, '#e9dfc6', 30);
    p.box(x, y + 50, 118, 36, '#8a4a34', 30);
    p.box(x + 60, y + 8, 46, 24, '#1d2b22', 20);
    for (let line = 0; line < 5; line++) p.box(x + 64, y + 11 + line * 4, 22 + p.random() * 14, 1.6, '#e8e4d0', 20);
    for (const at of [10, 48, 84]) {
      p.box(x + at, y + 58, 24, 3, '#c9ced0', 90);
      p.box(x + at + 10, y + 61, 3, 20, '#5a5d60', 50);
      for (const side of [-4, 23]) p.box(x + at + side, y + 62, 5, 18, '#a3341f', 40);
    }
  },
  // silk: folded in heaps, and hung up
  (p, x, y) => {
    const cloth = () => `hsl(${Math.floor(p.random() * 360)},${50 + p.random() * 25}%,${32 + p.random() * 22}%)`;
    p.box(x, y, 118, 86, '#f1e6d2', 30);
    for (let at = x + 4; at < x + 74; at += 10) {
      p.box(at, y + 4, 9, 46, cloth(), 40);
      p.box(at, y + 40, 9, 5, '#d9a838', 60);
    }
    for (let row = 0; row < 15; row++) p.box(x + 80, y + 6 + row * 5, 32, 4, cloth(), 40);
    counter(p, x, y, '#7a5230');
  },
  // phones: bright posters
  (p, x, y) => {
    p.box(x, y, 118, 86, '#eef3f8', 40);
    for (const [at, colour] of [
      [4, '#2168c9'],
      [42, '#e2572b'],
      [80, '#1ba47c'],
    ]) {
      p.box(x + at, y + 5, 34, 40, colour, 50);
      p.box(x + at + 11, y + 10, 12, 24, '#10151c', 90);
      p.box(x + at + 12.5, y + 12, 9, 19, '#a9d4f2', 90);
    }
    counter(p, x, y, '#cfe0ee', '#ffffff');
  },
  // snacks: steel pots and a flame behind a steel counter
  (p, x, y) => {
    p.box(x, y, 118, 86, '#c98a3a', 30);
    for (let at = x; at < x + 118; at += 12) p.box(at, y, 6, 12, '#b3221f', 20);
    for (const at of [10, 34, 60]) p.box(x + at, y + 38, 18, 15, '#b9bec2', 110);
    p.box(x + 2, y + 53, 100, 33, '#aeb4b8', 110);
    for (let at = x + 12; at < x + 100; at += 11) p.box(at, y + 48, 6, 5, pick(p, ['#d8a24a', '#c4562c', '#8a9b3a']), 30);
  },
  // the general store: jars, packets on strings
  (p, x, y) => {
    p.box(x, y, 118, 86, '#6e5236', 30);
    shelves(p, x, y, [18, 34], [5, 10], 13, () => `hsl(${Math.floor(p.random() * 360)},55%,48%)`);
    for (let at = x + 4; at < x + 112; at += 9)
      for (let down = 0; down < 3; down++) p.box(at, y + 1 + down * 6, 7, 5, `hsl(${Math.floor(p.random() * 360)},65%,52%)`, 60);
    counter(p, x, y, '#8a6844');
    for (let at = x + 6; at < x + 78; at += 10)
      p.box(at, y + 45, 8, 9, pick(p, ['#d9c08a', '#b5502e', '#e8e2cf', '#7f9a4a']), 90);
  },
  // coffee: dark wood and warm lamps
  (p, x, y) => {
    p.box(x, y, 118, 86, '#3b2417', 40);
    for (const at of [20, 56, 92]) {
      p.box(x + at, y, 1.5, 12, '#1c120c', 20);
      p.box(x + at - 4, y + 12, 9, 6, '#ffd48a', 30);
    }
    p.box(x + 8, y + 26, 62, 18, '#5d3b25', 30);
    p.box(x + 14, y + 30, 36, 2, '#e9dcc4', 20);
    p.box(x + 14, y + 35, 44, 2, '#e9dcc4', 20);
    counter(p, x, y, '#6d4529', '#c08a54');
    p.box(x + 58, y + 43, 14, 11, '#b7bcc0', 110);
  },
];
// sixteen of them, at street level
const shops = (p) => {
  const { context } = p;
  fill(p, '#b9b4aa');
  p.eachCell((x, y, column, row) => {
    const number = column + row * 4,
      kind = (number * 3 + row) % 8,
      colour = SHOP_COLOURS[(number * 5 + row) % 8],
      [local, english] = SHOPS[kind];
    if (number % 5 == 2) {
      p.box(x + 5, y + 40, 118, 86, pick(p, ['#8d9296', '#5c7f93', '#8b8468']), PLAIN);
      for (let line = y + 42; line < y + 124; line += 5) p.shade(x + 5, line, 118, 3, 0.3, 0);
    } else {
      INSIDES[kind](p, x + 5, y + 40);
      p.shade(x + 5, y + 40, 118, 24, 0.55, 0); // the ceiling is dark, and one side is in the shade
      p.shade(x + 5, y + 40, 22, 86, 0.4, 0, true);
      p.box(x + 5, y + 122, 118, 6, '#8f8a80', PLAIN); // a step
    }
    for (const side of [0, 122]) p.box(x + side, y + 38, 6, 90, '#a7a197', PLAIN);
    p.box(x + 2, y + 5, 124, 35, colour, SIGN);
    p.box(x + 2, y + 5, 124, 2, '#ffffff55', SIGN);
    context.fillStyle = colour == YELLOW || colour == CREAM ? '#3a1512' : '#fff';
    context.textAlign = 'center';
    context.font = `600 19px ${LOCAL}`;
    context.fillText(local, x + 64, y + 21);
    context.font = `700 13px ${LATIN}`;
    context.fillText(english, x + 64, y + 35);
    p.shade(x + 2, y + 40, 124, 8, 0.6, 0);
  });
};
// ribbed sheet
const workshop = (p) => {
  fill(p, '#c3c9cb');
  for (let x = 0; x < 512; x += 12) p.shade(x, 0, 6, 512, 0.2, 0, true);
  p.stains(70, 0.3);
  for (const y of [0, 2 * CELL])
    for (let x = 20; x < 512; x += CELL) p.glass(x, y + 24, 88, 34, { panes: 4, frame: '#8a8f90', curtains: 0 });
};
const concreteRoof = (p) => {
  const { context, random } = p;
  fill(p, '#bfb9ad');
  p.grit(2600, 0.1);
  for (let i = 0; i < 420; i++) {
    const light = random() < 0.55 ? 40 : 240,
      colour = `rgba(${light},${light},${Math.floor(light * 0.95)},${0.015 + random() * 0.04})`;
    p.patch(random() * 512, random() * 512, 5 + random() * 34, 4 + random() * 22, random() * 3, colour);
  }
  context.strokeStyle = '#6d675d55';
  context.lineWidth = 2;
  for (let at = 0; at < 512; at += CELL) {
    context.strokeRect(at, -4, 0.1, 520);
    context.strokeRect(-4, at, 520, 0.1);
  }
};
const metalRoof = (p) => {
  fill(p, '#cfcfcb');
  for (let x = 0; x < 512; x += 16) p.shade(x, 0, 9, 512, 0.3, 0.02, true);
  p.stains(90, 0.26);
  for (let y = 0; y < 512; y += 171) p.shade(0, y, 512, 8, 0.28, 0);
};

// the order counts: building.vert.glsl and building.frag.glsl use the numbers. The first value makes every picture random in its own way
const FACADES = [
  [3, plainHouse],
  [5, houseWithBalconies],
  [9, olderHouse],
  [13, newerHouse],
  [17, flats],
  [21, towerOfFlats],
  [25, office],
  [29, glassTower([58, 84, 100], false)],
  [31, glassTower([56, 66, 66], true)],
  [37, shops],
  [41, workshop],
  [43, concreteRoof],
  [47, metalRoof],
];
/** size: of one picture, in pixels */
export const paintFacades = (size) => {
  const length = size * size * 4,
    all = new Uint8Array(length * FACADES.length);
  FACADES.forEach(([seed, paint], i) => {
    const painter = makePainter(size, seed);
    paint(painter);
    all.set(painter.pixels(), i * length);
  });
  return prepare(new THREE.DataArrayTexture(all, size, size, FACADES.length), { anisotropy: size > 256 ? 8 : 2 });
};
