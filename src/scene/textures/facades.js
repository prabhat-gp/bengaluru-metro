import * as THREE from 'three';
import { prepare } from './canvas.js';
import { CELL, GLASS, PLAIN, SIGN, makePainter } from './painter.js';

const PLASTER = '#dcd8cf',
  KANNADA = '"Anek Kannada Variable","Noto Sans Kannada",sans-serif',
  LATIN = '"Anek Latin Variable",sans-serif',
  SHOPS = [
    ['ಬೇಕರಿ', 'BAKERY'],
    ['ಮೆಡಿಕಲ್ಸ್', 'MEDICALS'],
    ['ಹೋಟೆಲ್', 'HOTEL'],
    ['ಸಿಲ್ಕ್ಸ್', 'SILKS'],
    ['ಮೊಬೈಲ್', 'MOBILES'],
    ['ಚಾಟ್ಸ್', 'CHATS'],
    ['ಸ್ಟೋರ್ಸ್', 'STORES'],
    ['ಕಾಫಿ', 'COFFEE'],
  ],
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
// sixteen of them, at street level
const shops = (p) => {
  const { context, random } = p;
  fill(p, '#b9b4aa');
  p.eachCell((x, y, column, row) => {
    const number = column + row * 4,
      colour = SHOP_COLOURS[(number * 5 + row) % 8],
      [kannada, english] = SHOPS[(number * 3 + row) % 8],
      isClosed = number % 5 == 2;
    p.shade(x, y + 40, 128, 88, 0.5, 0.2);
    if (isClosed) {
      p.box(x + 5, y + 40, 118, 86, '#8d9296', PLAIN);
      for (let line = y + 42; line < y + 124; line += 5) p.shade(x + 5, line, 118, 3, 0.3, 0);
    } else {
      p.box(x + 5, y + 40, 118, 86, '#3a2f26', 40);
      for (const shelf of [52, 74, 96])
        for (let at = x + 9; at < x + 116; at += 7 + random() * 6) {
          const width = 5 + random() * 5,
            hue = random() * 70 + (random() < 0.3 ? 180 : 0);
          p.box(at, y + shelf, width, 14, `hsl(${hue},${14 + random() * 30}%,${30 + random() * 34}%)`, 40);
        }
      p.shade(x + 5, y + 40, 118, 30, 0.5, 0);
    }
    p.box(x + 2, y + 5, 124, 35, colour, SIGN);
    context.fillStyle = colour == YELLOW || colour == CREAM ? '#3a1512' : '#fff';
    context.textAlign = 'center';
    context.font = `600 19px ${KANNADA}`;
    context.fillText(kannada, x + 64, y + 21);
    context.font = `700 13px ${LATIN}`;
    context.fillText(english, x + 64, y + 35);
    p.shade(x + 2, y + 40, 124, 10, 0.6, 0);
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
