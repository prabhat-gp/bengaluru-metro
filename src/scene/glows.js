import * as THREE from 'three';
import glowVertex from './shaders/glow.vert.glsl?raw';
import glowFragment from './shaders/glow.frag.glsl?raw';

const MOST = 700,
  ROUND = -10; // no direction: a round glow

/** The light around lamps: of trains and streets. Others add to them while a picture is made */
export function makeGlows(world) {
  const { makeMaterial, addMesh, uniforms } = world,
    geometry = new THREE.InstancedBufferGeometry(),
    fourEach = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage),
    [lamps, looks] = [fourEach(), fourEach()];
  geometry.setAttribute('position', new THREE.PlaneGeometry(2, 2).attributes.position);
  geometry.setIndex([0, 2, 1, 2, 3, 1]);
  geometry.setAttribute('aLamp', lamps);
  geometry.setAttribute('aLook', looks);
  const mesh = addMesh(
    geometry,
    makeMaterial(glowVertex, glowFragment, {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
    60,
  );
  let count = 0;
  /** size: metres. direction: of a light on the ground, in radians */
  world.addGlow = (x, y, z, size, [r, g, b], direction = ROUND) => {
    if (count >= MOST) return;
    lamps.setXYZW(count, x, y, z, size);
    looks.setXYZW(count, r, g, b, direction);
    count++;
  };
  return {
    clear: () => (count = 0),
    show() {
      mesh.visible = count > 0 && uniforms.uMap.value < 0.5;
      geometry.instanceCount = count;
      lamps.needsUpdate = looks.needsUpdate = true;
    },
  };
}
