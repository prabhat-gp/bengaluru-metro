import * as THREE from 'three';
import { clamp } from '../math.js';

const VIEW_ANGLE = 42, // degrees, of the camera in the open air
  HALF_ANGLE = ((VIEW_ANGLE / 2) * Math.PI) / 180,
  ROUNDS = 9;

const boundsOf = (points) => {
  const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const [x, y] of points) {
    bounds.left = Math.min(bounds.left, x);
    bounds.right = Math.max(bounds.right, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.bottom = Math.max(bounds.bottom, y);
  }
  return bounds;
};

/**
 * The view that shows all points [x, z] on the ground. It starts from a guess, measures where the points land on the screen, and corrects.
 * p: tilt, a: direction, min: the least distance, free: the open part of the screen in pixels { left, right, top, bottom }.
 */
export const makeFraming = ({ screen, rig }) => {
  const camera = new THREE.PerspectiveCamera(VIEW_ANGLE, 1.6, 1, 1e6),
    projected = new THREE.Vector3();

  const guess = (points, { p, a, min }) => {
    const { left, right, top, bottom } = boundsOf(points),
      [width, height] = [right - left, bottom - top],
      [cosine, sine] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))],
      across = width * cosine + height * sine,
      deep = width * sine + height * cosine,
      span = 2 * Math.tan(HALF_ANGLE),
      distance = Math.max(
        across / ((span * screen.width) / screen.height),
        (deep * Math.sin(p)) / span + deep * Math.cos(p) * 0.45,
      );
    return { x: (left + right) / 2, z: (top + bottom) / 2, p, a, d: Math.max(min, distance * 1.2) };
  };
  const onScreen = ([x, z]) => {
    projected.set(x, 0, z).project(camera);
    return [((projected.x + 1) / 2 + rig.shiftX) * screen.width, ((1 - projected.y) / 2 - rig.shiftY) * screen.height];
  };

  return (points, { p = 1, a = 0, min = 250, free }) => {
    const view = guess(points, { p, a, min }),
      metresPerPixel = (2 * Math.tan(HALF_ANGLE)) / screen.height, // for each metre away
      steep = 1 / Math.max(0.34, Math.sin(p));
    camera.aspect = screen.width / screen.height;
    camera.updateProjectionMatrix();
    for (let round = 0; round < ROUNDS; round++) {
      const { x, z, d } = view;
      camera.position.set(x + d * Math.sin(a) * Math.cos(p), d * Math.sin(p), z + d * Math.cos(a) * Math.cos(p));
      camera.lookAt(x, 0, z);
      camera.updateMatrixWorld();
      const { left, right, top, bottom } = boundsOf(points.map(onScreen)),
        size = Math.max(
          (right - left) / Math.max(60, free.right - free.left),
          (bottom - top) / Math.max(60, free.bottom - free.top),
        ),
        offX = (left + right - (free.left + free.right)) / 2,
        offY = (top + bottom - (free.top + free.bottom)) / 2,
        scale = d * metresPerPixel;
      view.x += (offX * Math.cos(a) + offY * Math.sin(a) * steep) * scale;
      view.z += (-offX * Math.sin(a) + offY * Math.cos(a) * steep) * scale;
      view.d = clamp(d * Math.max(0.4, size), min, 300000);
    }
    rig.maxDistance = Math.max(rig.maxDistance, view.d * 1.04);
    return view;
  };
};
