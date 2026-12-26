import * as THREE from 'three';
import { box, merge } from '../geometry.js';
import { CITY } from '../../core/city.js';
import { ORDER } from '../measures.js';
import lampVertex from '../shaders/street-lamp.vert.glsl?raw';
import solidFragment from '../shaders/solid.frag.glsl?raw';

const HIGH = 8.6,
  ARM = 2.1,
  WARM = [0.62, 0.4, 0.17],
  GLOWS_FROM = 420; // metres

const makeLamp = () =>
  merge([
    [new THREE.CylinderGeometry(0.055, 0.1, HIGH, 6, 1, true).translate(0, HIGH / 2, 0), [0.3, 0.31, 0.32]],
    [box(ARM, 0.07, 0.07, ARM / 2, HIGH, 0), [0.3, 0.31, 0.32]],
    [box(0.62, 0.1, 0.24, ARM, HIGH - 0.04, 0), [0.16, 0.16, 0.17]],
    [box(0.5, 0.03, 0.18, ARM, HIGH - 0.11, 0), [1, 0.8, 0.52], 1],
  ]);

/** Lamps along the main roads */
export function makeStreetLamps(world) {
  const { makeMaterial, addMesh, uniforms, camera, throwShadow } = world,
    model = makeLamp(),
    material = makeMaterial(lampVertex, solidFragment, { side: THREE.DoubleSide });
  world.warm.soon.push(material);
  // rows of lamps a city is known for: seen from far away
  const known = (CITY.lamps ?? []).flatMap(({ points, every, colour }) => {
    const places = [];
    let left = 0;
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]],
        length = Math.hypot(bx - ax, bz - az);
      for (; left < length; left += every)
        places.push({ x: ax + ((bx - ax) * left) / length, z: az + ((bz - az) * left) / length, colour });
      left -= length;
    }
    return places;
  });
  return {
    glowFar() {
      if (uniforms.uNight.value < 0.2) return;
      for (const { x, z, colour } of known) {
        const away = Math.hypot(x - camera.position.x, z - camera.position.z);
        if (away > 9000) continue;
        const clearer = Math.exp(away / 2600) / (1 + away / 1500); // the haze must not swallow them
        world.addGlow(x, HIGH + 3, z, 2.6 + away / 150, colour.map((part) => part * clearer)); // prettier-ignore
      }
    },
    /** One mesh for the lamps of a square */
    add(lamps) {
      const geometry = new THREE.InstancedBufferGeometry();
      for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
      geometry.setAttribute('aStand', new THREE.InstancedBufferAttribute(Float32Array.from(lamps.flat()), 4));
      geometry.instanceCount = lamps.length;
      const mesh = throwShadow(addMesh(geometry, material, ORDER.THINGS));
      mesh.visible = false;
      return mesh;
    },
    glow(lamps) {
      if (uniforms.uNight.value < 0.2) return;
      const { x: cameraX, z: cameraZ } = camera.position;
      for (const [x, z, wayX, wayZ] of lamps)
        if (Math.hypot(x - cameraX, z - cameraZ) < GLOWS_FROM)
          world.addGlow(x + wayX * ARM, HIGH - 0.2, z + wayZ * ARM, 2.4, WARM);
    },
  };
}
