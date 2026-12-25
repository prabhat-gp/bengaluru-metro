import treesUrl from '../../pictures/trees.webp';
import { loadPicture, startPicture } from './picture.js';

const picture = startPicture(treesUrl, { isPremultiplied: true }); // so the edges of leaves do not turn bright

/** Eight trees made in Blender, see tools/blender/trees.py */
export const loadTrees = () => {
  const texture = loadPicture(picture);
  texture.anisotropy = 2;
  return texture;
};
