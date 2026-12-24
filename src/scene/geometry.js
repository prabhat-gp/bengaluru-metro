import * as THREE from 'three';

// Colours of solid things. One with red below 0 means the colour of the line
export const CONCRETE = [0.44, 0.43, 0.405],
  PALE = [0.6, 0.585, 0.55],
  DARK = [0.1, 0.098, 0.095],
  STEEL = [0.52, 0.54, 0.57],
  GLASS = [0.03, 0.042, 0.05],
  LINE_COLOUR = [-1, 0, 0];

export const linearColour = (hex) => new THREE.Color(hex);
export const floats = (numbers, size) => new THREE.Float32BufferAttribute(numbers, size);
export const box = (width, height, depth, x, y, z) => new THREE.BoxGeometry(width, height, depth).translate(x, y, z);

/** One geometry from parts [geometry, colour, extra]. extra: how much the part glows, or in tunnels what it is made of */
export const merge = (parts) => {
  const positions = [],
    normals = [],
    colours = [];
  for (const [part, colour, extra = 0] of parts) {
    const { position, normal } = (part.index ? part.toNonIndexed() : part).attributes;
    for (const value of position.array) positions.push(value);
    for (const value of normal.array) normals.push(value);
    for (let i = 0; i < position.count; i++) colours.push(...colour, extra);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('normal', floats(normals, 3));
  geometry.setAttribute('aColour', floats(colours, 4));
  return geometry;
};
