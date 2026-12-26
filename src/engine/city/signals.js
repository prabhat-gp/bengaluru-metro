import * as THREE from 'three';
import { box, merge } from '../geometry.js';
import { ORDER } from '../measures.js';
import signalVertex from '../shaders/signal.vert.glsl?raw';
import solidFragment from '../shaders/solid.frag.glsl?raw';

export const GREEN = 26, // seconds. The other way has red as long, and both a little longer
  AMBER = 3,
  PAUSE = 2;
const ROUND = 2 * (GREEN + AMBER + PAUSE),
  ONE_JUNCTION = 46, // metres: signals this close belong together
  NEAR_STREET = 16,
  MOST = 160,
  SEEN_FROM = 700,
  POST = [0.2, 0.21, 0.21],
  CASE = [0.02, 0.022, 0.022];

// a post at the kerb with an arm over the road. The lamps look back at those who come
const makeSignal = () => {
  const head = (x, y, z) => [
    [box(0.24, 1.02, 0.34, x, y, z), CASE],
    ...[0.31, 0, -0.31].map((up, i) => [
      new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12).rotateZ(Math.PI / 2).translate(x - 0.14, y + up, z),
      [1, 1, 1],
      2 + i, // red, amber, green: see signal.vert.glsl
    ]),
    ...[0.31, 0, -0.31].map((up) => [box(0.16, 0.03, 0.27, x - 0.18, y + up + 0.13, z), CASE]),
  ];
  return merge([
    [new THREE.CylinderGeometry(0.075, 0.1, 5.9, 8, 1, true).translate(0, 2.95, 0), POST],
    [box(0.09, 0.09, 4.1, 0, 5.75, 2), POST],
    ...head(-0.05, 5.55, 3.9),
    ...head(-0.05, 2.9, 0),
    [box(0.44, 0.9, 0.34, 0.1, 0.45, -0.5), [0.36, 0.37, 0.36]], // the box that runs it
  ]);
};

/** The traffic signals of the map. Each junction has two phases: one way goes, the other waits */
export function makeSignals({ makeMaterial, addMesh, throwShadow, camera, uniforms, warm }, places = []) {
  const junctions = [];
  for (let i = 0; i < places.length; i += 2) {
    const [x, z] = [places[i], places[i + 1]],
      near = junctions.find((one) => Math.hypot(one.x - x, one.z - z) < ONE_JUNCTION);
    if (!near) junctions.push({ x, z, count: 1, axis: null, shift: ((i * 7919) % 97) / 97 });
    else {
      near.count++;
      near.x += (x - near.x) / near.count;
      near.z += (z - near.z) / near.count;
    }
  }
  const geometry = new THREE.InstancedBufferGeometry(),
    model = makeSignal(),
    stands = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4),
    phases = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
  geometry.setAttribute('aStand', stands);
  geometry.setAttribute('aPhase', phases);
  const mesh = throwShadow(
    addMesh(
      geometry,
      makeMaterial(signalVertex, solidFragment, {
        side: THREE.DoubleSide,
        defines: { GREEN: GREEN.toFixed(1), AMBER: AMBER.toFixed(1), ROUND: ROUND.toFixed(1) },
      }),
      ORDER.THINGS,
    ),
  );
  mesh.visible = false;
  warm.soon.push(mesh.material);

  const phaseOf = (junction, dirX, dirZ) => {
    junction.axis ??= [dirX, dirZ];
    const along = Math.abs(dirX * junction.axis[0] + dirZ * junction.axis[1]) > 0.72;
    return junction.shift + (along ? 0 : 0.5);
  };
  /** Whether one who comes may drive on. phase: from the stops of a street */
  const isOpen = (phase) => ((uniforms.uTime.value / ROUND + phase) % 1) * ROUND < GREEN;

  /**
   * Finds out where vehicles stop in the streets near by, and puts up the signals there. Each street gets signals: [{ along, forwards,
   * phase }], where along is the line to stop at
   */
  const attach = (streets, nearestOn, placeOn, focus) => {
    const close = junctions.filter(({ x, z }) => Math.hypot(x - focus.x, z - focus.z) < SEEN_FROM * 2.4);
    let count = 0;
    for (const street of streets) {
      if (street.signals || street.rank > 4) continue;
      street.signals = [];
      for (const junction of close) {
        const { away, along, dirX, dirZ } = nearestOn(street, junction.x, junction.z);
        if (away > NEAR_STREET) continue;
        const back = 9 + street.halfWidth * 0.7;
        for (const forwards of street.isOneWay ? [1] : [1, -1]) {
          const at = along - forwards * back;
          if (at < 6 || at > street.length - 6) continue;
          street.signals.push({ along: at, forwards, phase: phaseOf(junction, dirX, dirZ) });
        }
      }
    }
    for (const street of streets)
      for (const { along, forwards, phase } of street.signals ?? []) {
        if (count == MOST) break;
        const { x, z, dirX, dirZ } = placeOn(street, along),
          [ahead, side] = [dirX * forwards, dirZ * forwards];
        if (Math.hypot(x - focus.x, z - focus.z) > SEEN_FROM * 1.6) continue;
        const kerb = street.halfWidth - 0.9;
        stands.setXYZW(count, x + (side + 0) * kerb + ahead * 2.4, z - ahead * kerb + side * 2.4, ahead, side);
        phases.setX(count, phase);
        count++;
      }
    geometry.instanceCount = count;
    stands.needsUpdate = phases.needsUpdate = true;
  };
  const draw = () => {
    mesh.visible = geometry.instanceCount > 0 && camera.position.y > 0 && camera.position.y < SEEN_FROM;
  };
  return { attach, draw, isOpen, junctions };
}
