import * as THREE from 'three';

const SCALE = 1 / 2000; // the places are kept in half millimetres

/** The cars made in Blender, see tools/blender/train.py: { middle, round, slanted }, and with ' far' the simple ones */
export const readCars = (bytes) => {
  const { buffer, byteOffset } = bytes,
    headLength = new DataView(buffer, byteOffset).getUint32(0, true),
    cars = {};
  let at = byteOffset + 4 + headLength;
  const take = (Type, count) => {
    const numbers = new Type(buffer, at, count);
    at += numbers.byteLength;
    return numbers;
  };
  for (const [name, points, corners] of JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headLength)))) {
    const geometry = new THREE.BufferGeometry(),
      set = (key, Type, size, isShare) =>
        geometry.setAttribute(key, new THREE.BufferAttribute(take(Type, points * size), size, isShare));
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(
        Float32Array.from(take(Int16Array, points * 4), (n) => n * SCALE),
        4,
      ),
    );
    set('normal', Int8Array, 4, true);
    set('uv', Uint16Array, 2, true);
    set('aPart', Uint8Array, 4, false); // which part it is, and how much light reaches it
    geometry.setIndex(new THREE.BufferAttribute(take(Uint16Array, corners), 1));
    at += -(at - byteOffset) & 3;
    cars[name] = geometry;
  }
  return cars;
};
