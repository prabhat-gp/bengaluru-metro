import * as THREE from 'three';
import { newCanvas, prepare } from './canvas.js';

/** The name board of a station, Kannada first as on the real ones */
export const paintSign = (name, kannada, colour) => {
  const context = newCanvas(1024, 128);
  context.fillStyle = '#14316b';
  context.fillRect(0, 0, 1024, 128);
  context.fillStyle = colour;
  context.fillRect(0, 112, 1024, 16);
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.font = '600 58px "Anek Kannada Variable","Noto Sans Kannada",sans-serif';
  context.fillText(kannada, 268, 76, 480);
  context.font = '600 54px "Anek Latin Variable",Arial,sans-serif';
  context.fillText(name, 760, 76, 480);
  return prepare(new THREE.CanvasTexture(context.canvas), { anisotropy: 4 });
};
