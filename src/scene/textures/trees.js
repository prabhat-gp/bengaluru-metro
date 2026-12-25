import * as THREE from 'three';
import treesUrl from '../../pictures/trees.webp';

/** Eight trees made in Blender, see tools/blender/trees.py */
export const loadTrees = () => {
  const texture = new THREE.TextureLoader().load(treesUrl);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 2;
  texture.premultiplyAlpha = true; // so the edges of leaves do not turn bright
  return texture;
};
