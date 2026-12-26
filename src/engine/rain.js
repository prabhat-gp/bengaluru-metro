import * as THREE from 'three';
import { ORDER } from './measures.js';
import rainVertex from './shaders/rain.vert.glsl?raw';
import rainFragment from './shaders/rain.frag.glsl?raw';

const HIGHEST = 700; // metres: from further up there is only the haze

/** Drops that fall around the camera */
export function makeRain({ makeMaterial, addMesh, uniforms, camera, isSmall }) {
  const drops = isSmall ? 500 : 1100,
    geometry = new THREE.InstancedBufferGeometry(),
    seeds = Float32Array.from({ length: drops * 3 }, () => Math.random());
  geometry.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  geometry.setIndex([0, 2, 1, 2, 3, 1]);
  geometry.instanceCount = drops;
  const mesh = addMesh(
    geometry,
    makeMaterial(rainVertex, rainFragment, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    ORDER.RAIN,
  );
  mesh.visible = false;
  return {
    draw: () => (mesh.visible = uniforms.uRain.value > 0.02 && camera.position.y > 0 && camera.position.y < HIGHEST),
  };
}
