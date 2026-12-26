import * as THREE from 'three';
import { CITY } from '../../core/city.js';
import { box, linearColour, merge } from '../geometry.js';
import { ORDER } from '../measures.js';
import standVertex from '../shaders/street-lamp.vert.glsl?raw';
import solidFragment from '../shaders/solid.frag.glsl?raw';

const MOST = 120,
  SEEN_FROM = 600, // metres
  WIDEST_STREET_AWAY = 24;

// a roof on posts, a bench, a lit poster at one end. It looks at the road along z
const makeShelter = ({ roof, frame, poster }) => {
  const [roofPaint, framePaint, posterPaint] = [roof, frame, poster].map((hex) => linearColour(hex).toArray());
  return merge([
    ...[-2.8, 0, 2.8].map((x) => [box(0.09, 2.5, 0.09, x, 1.25, -0.6), framePaint]),
    [box(6.4, 0.1, 1.9, 0, 2.55, 0), roofPaint],
    [box(6.4, 0.24, 0.06, 0, 2.5, 0.95), roofPaint],
    [box(3.6, 0.17, 0.03, -0.6, 2.5, 0.985), [0.9, 0.9, 0.86], 0.4],
    [box(4.6, 1.05, 0.04, -0.7, 1.55, -0.6), [0.03, 0.04, 0.045]],
    [box(3.9, 0.07, 0.42, -0.7, 0.5, -0.32), framePaint],
    ...[-2.4, -0.7, 1].map((x) => [box(0.07, 0.48, 0.32, x, 0.24, -0.32), framePaint]),
    [box(0.16, 1.9, 1.15, 3.05, 1.15, 0), [0.05, 0.05, 0.055]],
    ...[2.96, 3.14].map((x) => [box(0.02, 1.7, 0.98, x, 1.17, 0), posterPaint, 0.6]),
    [box(6.8, 0.14, 2.3, 0, 0.07, 0), [0.3, 0.29, 0.27]],
  ]);
};

/** The bus stops of the map, with a shelter each. Buses halt there */
export function makeBusStops({ makeMaterial, addMesh, throwShadow, camera, warm }, places = []) {
  const stops = Array.from({ length: places.length / 2 }, (_, i) => ({ x: places[i * 2], z: places[i * 2 + 1] })),
    geometry = new THREE.InstancedBufferGeometry(),
    model = makeShelter(CITY.busStop),
    stands = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
  geometry.setAttribute('aStand', stands);
  const mesh = throwShadow(addMesh(geometry, makeMaterial(standVertex, solidFragment, { side: THREE.DoubleSide }), ORDER.THINGS));
  warm.soon.push(mesh.material);
  mesh.visible = false;

  // the side of the street it is on, and the place at its kerb
  const settle = (stop, streets, nearestOn) => {
    let best = null;
    for (const street of streets) {
      if (street.rank > 5) continue;
      const point = nearestOn(street, stop.x, stop.z);
      if (point.away < (best?.away ?? WIDEST_STREET_AWAY) + (best && best.street.rank > street.rank ? 6 : 0))
        best = { ...point, street };
    }
    if (!best) return;
    const { street, dirX, dirZ, x, z, along } = best,
      isRight = (stop.x - x) * -dirZ + (stop.z - z) * dirX > 0,
      forwards = street.isOneWay || !isRight ? 1 : -1,
      [ahead, side] = [dirX * forwards, dirZ * forwards],
      aside = street.halfWidth + 0.35;
    if (along < 12 || along > street.length - 12) return;
    // to the left of those who go that way, and it looks at them
    Object.assign(stop, { street, x: x + side * aside, z: z - ahead * aside, wayX: -ahead, wayZ: -side });
    (street.stops ??= []).push({ along: along + forwards * 4, forwards });
  };
  let shown = [];
  const attach = (streets, nearestOn, focus) => {
    const close = stops.filter(({ x, z }) => Math.hypot(x - focus.x, z - focus.z) < SEEN_FROM * 2);
    for (const stop of close) if (!stop.street) settle(stop, streets, nearestOn);
    shown = close.filter(({ street, x, z }) => street && Math.hypot(x - focus.x, z - focus.z) < SEEN_FROM * 1.4).slice(0, MOST);
    shown.forEach(({ x, z, wayX, wayZ }, i) => stands.setXYZW(i, x, z, wayX, wayZ));
    geometry.instanceCount = shown.length;
    stands.needsUpdate = true;
  };
  const draw = () => {
    mesh.visible = geometry.instanceCount > 0 && camera.position.y > 0 && camera.position.y < SEEN_FROM;
  };
  return {
    attach,
    draw,
    get shown() {
      return shown;
    },
  };
}
