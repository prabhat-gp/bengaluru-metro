import * as THREE from 'three';
import { CITY } from '../../core/city.js';
import { newCanvas, prepare } from './canvas.js';

/** The name board of a station, the language of the state first as on the real ones */
export const paintSign = (name, local, colour) => {
  const context = newCanvas(1024, 128);
  context.fillStyle = '#14316b';
  context.fillRect(0, 0, 1024, 128);
  context.fillStyle = colour;
  context.fillRect(0, 112, 1024, 16);
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.font = `600 58px ${CITY.shops.font}`;
  context.fillText(local, 268, 76, 480);
  context.font = '600 54px "Anek Latin Variable",Arial,sans-serif';
  context.fillText(name, 760, 76, 480);
  return prepare(new THREE.CanvasTexture(context.canvas), { anisotropy: 4 });
};
