import * as THREE from 'three';
import { floats, linearColour } from '../../engine/geometry.js';
import bandVertex from '../shaders/band.vert.glsl?raw';
import bandFragment from '../shaders/band.frag.glsl?raw';

export const PLAIN = 0,
  BROKEN = 1, // in pieces, for what is not built yet
  ROUTE = 2; // with light running along it

/** Lines that are as thick at any distance */
export const makeBands = ({ scene, addMesh, makeMaterial, groundPaint, softness, pixelSize }) => {
  // at a point of a line: across the way it runs there
  const acrossAt = (points, i) => {
    const before = points[Math.max(0, i - 1)],
      after = points[Math.min(points.length - 1, i + 1)],
      length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    return [-(after[1] - before[1]) / length, (after[0] - before[0]) / length];
  };
  /**
   * points: [x, z] or [x, z, height]. height: for points without their own. farPoints: the same ones where they are drawn from far away.
   * fragment: another shader than the usual one.
   */
  const add = (
    points,
    { colour = '#ffffff', height, kind = PLAIN, order = 40, farPoints = points, fragment = bandFragment, uniforms },
  ) => {
    const positions = [],
      sides = [],
      far = [],
      indices = [];
    let along = 0;
    points.forEach(([x, z, y = height], i) => {
      const [ax, az] = acrossAt(points, i),
        [farX, farZ] = acrossAt(farPoints, i);
      if (i) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
      for (const side of [-1, 1]) {
        positions.push(x, y, z);
        sides.push(ax * side, az * side, side, along);
        far.push(farPoints[i][0], farPoints[i][1], farX * side, farZ * side);
      }
      const next = i * 2;
      if (i) indices.push(next - 2, next - 1, next, next - 1, next + 1, next);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', floats(positions, 3));
    geometry.setAttribute('aSide', floats(sides, 4));
    geometry.setAttribute('aFar', floats(far, 4));
    geometry.setIndex(indices);
    const own = {
        uColour: { value: linearColour(colour) },
        uWidth: { value: 1 }, // pixels to either side
        uOpacity: { value: 1 },
        uKind: { value: kind },
        uSoftness: softness,
        uPixel: pixelSize,
        ...uniforms,
      },
      mesh = addMesh(geometry, makeMaterial(bandVertex, fragment, groundPaint, own), order);
    const draw = (width, opacity, isVisible = true) => {
      own.uWidth.value = width;
      own.uOpacity.value = opacity;
      mesh.visible = isVisible;
    };
    return { mesh, draw };
  };
  const remove = ({ mesh }) => {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  };
  return { add, remove };
};
