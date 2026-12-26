import * as THREE from 'three';

export const newCanvas = (width, height) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return canvas.getContext('2d', { willReadFrequently: true });
};

/** Sets up a texture. isRepeated: it goes on beyond its edges */
export const prepare = (texture, { anisotropy = 1, isRepeated = true } = {}) => {
  texture.wrapS = texture.wrapT = isRepeated ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};
