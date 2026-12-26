import * as THREE from 'three';
import { clamp } from '../engine/math.js';
import { floats } from '../engine/geometry.js';
import capsuleVertex from './shaders/capsule.vert.glsl?raw';
import capsuleFragment from './shaders/capsule.frag.glsl?raw';

const MOST = 140,
  HEIGHT = 13; // metres above the ground

/**
 * Far away a train is a small capsule in the colour of its line with an arrow the way it goes, always big enough to see. The one of your
 * trip is larger, with rings going out from it.
 */
export function makeCapsules({ makeMaterial, addMesh, groundPaint, resolution, isSmall, view, shown }) {
  const geometry = new THREE.InstancedBufferGeometry(),
    fourEach = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage),
    [places, directions, colours] = [fourEach(), fourEach(), fourEach()];
  geometry.setAttribute('position', floats([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aPlace', places);
  geometry.setAttribute('aDirection', directions);
  geometry.setAttribute('aColour', colours);
  const mesh = addMesh(geometry, makeMaterial(capsuleVertex, capsuleFragment, groundPaint, { uResolution: resolution }), 46);
  let count = 0;

  return {
    HEIGHT,
    clear() {
      count = 0;
    },
    isFull: () => count >= MOST,
    // from, to: two points on the line, to know the direction. opacity: 0 to 1
    add(from, to, { track, isYours, opacity }) {
      const [dx, dz] = [to.x - from.x, to.z - from.z],
        length = Math.hypot(dx, dz) || 1,
        hasRoute = shown.route.length > 0,
        size = (isYours ? 1.3 : hasRoute ? 0.7 : 0.95) * clamp(1.3 - view.d / 95000, 0.62, 1) * (isSmall ? 1.15 : 1),
        strength = hasRoute && !isYours ? (shown.routeLines.has(track.line) ? 0.6 : 0.16) : 1,
        { r, g, b } = track.colour,
        at = count++ * 4;
      places.array.set([from.x, HEIGHT, from.z, size], at);
      directions.array.set([dx / length, dz / length, opacity * strength, isYours ? 0 : -2.4], at);
      colours.array.set([r, g, b, isYours ? 1 : 0], at);
    },
    show() {
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      places.needsUpdate = directions.needsUpdate = colours.needsUpdate = true;
    },
  };
}
