import * as THREE from 'three';
import { newCanvas, prepare } from './canvas.js';

const FULL = 255;

/**
 * The outside of a train. Red is the base grey, green the share of the colour of the line, blue is glass.
 * The upper half is the side of a coach, at the bottom left is the nose, at the bottom right the roof.
 */
export const paintTrain = () => {
  const context = newCanvas(1024, 512);
  const fill = (x, y, width, height, grey, line = 0, glass = 0) => {
    context.fillStyle = `rgb(${grey},${line},${glass})`;
    context.fillRect(x, y, width, height);
  };
  const paintAt = (x, y, paint) => {
    context.save();
    context.translate(x, y);
    paint();
    context.restore();
  };

  const paintDoors = (x) => {
    fill(x - 4, 24, 128, 214, 74);
    for (const wing of [x, x + 61]) {
      fill(wing, 28, 59, 206, 192);
      fill(wing, 38, 59, 122, 34, 0, 30);
      fill(wing, 170, 59, 17, 120, FULL);
      fill(wing + 12, 46, 35, 102, 26, 0, FULL);
    }
    fill(x + 58, 28, 4, 206, 70);
  };
  const paintSide = () => {
    fill(0, 0, 1024, 256, 205);
    for (let y = 196; y < 238; y += 6) fill(0, y, 1024, 2, 172);
    fill(0, 0, 1024, 14, 150);
    fill(0, 14, 1024, 5, 210, 200);
    fill(0, 38, 1024, 122, 34, 0, 30);
    fill(0, 170, 1024, 17, 120, FULL);
    fill(0, 238, 1024, 18, 46);
    for (const x of [92, 332, 572, 812]) paintDoors(x);
    for (const x of [228, 468, 708]) {
      fill(x, 50, 94, 86, 22, 0, FULL);
      fill(x + 45, 50, 3, 86, 60);
    }
    fill(14, 50, 64, 86, 22, 0, FULL);
    fill(948, 50, 62, 86, 22, 0, FULL);
  };
  const paintNose = () => {
    const paintMask = (inset, colour) => {
      const [left, right, top, bottom] = [26 + inset, 230 - inset, 22 + inset, 208 - inset];
      context.fillStyle = colour;
      context.beginPath();
      context.moveTo(left, top);
      context.lineTo(right, top);
      context.quadraticCurveTo(right + 8, 130, right - 24, bottom);
      context.lineTo(left + 24, bottom);
      context.quadraticCurveTo(left - 8, 130, left, top);
      context.fill();
    };
    fill(0, 0, 256, 256, 205);
    paintMask(0, 'rgb(130,255,0)');
    paintMask(12, 'rgb(20,0,60)');
    fill(48, 62, 160, 92, 16, 0, 150);
    fill(76, 40, 104, 18, 255, 0, FULL);
    for (const x of [34, 190]) fill(x, 176, 32, 16, 255, 0, FULL);
    fill(98, 214, 60, 24, 60);
  };
  const paintRoof = () => {
    fill(0, 0, 768, 256, 150);
    for (let x = 0; x < 768; x += 32) fill(x, 0, 2, 256, 132);
    for (const x of [120, 470]) {
      fill(x, 62, 180, 132, 176);
      fill(x + 8, 70, 164, 116, 118);
      for (const fan of [x + 46, x + 132]) {
        context.fillStyle = 'rgb(54,0,0)';
        context.beginPath();
        context.arc(fan, 128, 32, 0, 7);
        context.fill();
      }
    }
  };
  paintSide();
  paintAt(0, 256, paintNose);
  paintAt(256, 256, paintRoof);
  return prepare(new THREE.CanvasTexture(context.canvas), { anisotropy: 4, isRepeated: false });
};
