import * as THREE from 'three';
import { linearColour } from './geometry.js';
import { ORDER } from './measures.js';
import placedVertex from './shaders/placed.vert.glsl?raw';
import solidFragment from './shaders/solid.frag.glsl?raw';
import shadowFragment from './shaders/shadow.frag.glsl?raw';

const RADIUS = 80; // metres around a copy, to find out whether it is in sight

/** Building blocks for solid things: concrete, steel, stations, landmarks */
export function makeSolids(world) {
  const { network, lineColours, makeMaterial, addMesh, onGround, camera, frustum, sphere } = world,
    lineIds = Object.keys(network.lines),
    uLineColours = { value: lineIds.map((line) => linearColour(lineColours[line])) };

  /** A material for copies of a model (see placeCopies) */
  const makePlacedMaterial = (defines, uniforms) =>
    makeMaterial(
      placedVertex,
      solidFragment,
      { side: THREE.DoubleSide, defines: { LINES: lineIds.length, ...defines } },
      { uLineColours, ...uniforms },
    );
  const placedMaterial = makePlacedMaterial();
  /**
   * Copies of a model at places { x, y, z, dirX, dirZ, lineIndex, openSide }. Returns a function that sends those within reach and in
   * sight to the graphics chip.
   */
  const placeCopies = (model, places, reach, material = placedMaterial) => {
    const geometry = new THREE.InstancedBufferGeometry(),
      fourEach = () =>
        new THREE.InstancedBufferAttribute(new Float32Array(places.length * 4), 4).setUsage(THREE.DynamicDrawUsage),
      [placed, directions] = [fourEach(), fourEach()];
    for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
    if (model.index) geometry.setIndex(model.index);
    geometry.setAttribute('aPlace', placed);
    geometry.setAttribute('aDirection', directions);
    const mesh = world.throwShadow(addMesh(geometry, material, ORDER.THINGS));
    const isInSight = ({ x, y, z }) => {
      if (Math.hypot(x - camera.position.x, z - camera.position.z) > reach) return false;
      sphere.center.set(x, y, z);
      sphere.radius = RADIUS;
      return frustum.intersectsSphere(sphere);
    };
    return () => {
      const near = camera.position.y < reach ? places.filter(isInSight) : [];
      near.forEach(({ x, y, z, dirX, dirZ, lineIndex, openSide = 0 }, i) => {
        placed.array.set([x, y, z, openSide], i * 4);
        directions.array.set([dirX, dirZ, lineIndex, 0], i * 4);
      });
      geometry.instanceCount = near.length;
      mesh.visible = near.length > 0;
      placed.needsUpdate = directions.needsUpdate = true;
    };
  };

  // shadows on the ground, all in one tone even where they overlap
  const shadowOptions = {
    ...onGround,
    stencilRef: 0,
    stencilFuncMask: 0xff, // neither an opening nor a shadow is there yet
    stencilFunc: THREE.EqualStencilFunc,
    stencilZPass: THREE.IncrementStencilOp,
  };
  const makeShadowMaterial = (vertexShader, uniforms, defines = {}) =>
    makeMaterial(vertexShader, shadowFragment, { ...shadowOptions, defines }, uniforms);
  Object.assign(world, { lineIds, makePlacedMaterial, placeCopies, makeShadowMaterial });
}
