import * as THREE from 'three';
import { clamp, seededRandom } from '../math.js';
import { merge } from '../geometry.js';
import vehicleVertex from '../shaders/vehicle.vert.glsl?raw';
import vehicleFragment from '../shaders/vehicle.frag.glsl?raw';

const CAR = 0,
  RICKSHAW = 1,
  BUS = 2,
  MOST = 320, // of each kind
  HIGHEST = 900, // metres: from further up they are too small to see
  UP = new THREE.Vector3(0, 1, 0);

const PAINT = [-1, 0, 0], // each vehicle has its own
  GLASS = [0.02, 0.025, 0.03],
  BLACK = [0.015, 0.015, 0.016],
  WHITE_LIGHT = [1, 0.95, 0.8],
  RED_LIGHT = [0.8, 0.03, 0.02];
// how often each paint is taken when none of those before it was
const CAR_PAINTS = [
    ['#f2f2ee', 0.42],
    ['#b9bcbe', 0.62],
    ['#5d6063', 0.76],
    ['#16181b', 0.85],
    ['#8f1d1a', 0.92],
    ['#1f3f74', 1],
  ].map(([paint, share]) => [new THREE.Color(paint), share]),
  BUS_PAINTS = ['#1d4f9c', '#2f74bd', '#d9dde0', '#a52a22'].map((paint) => new THREE.Color(paint));

// a box around x, y, z. top: how much shorter it is at the top
const part = ([width, height, depth], [x, y, z], colour, { top = 1, glow = 0 } = {}) => {
  const geometry = new THREE.BoxGeometry(width, height, depth),
    { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0) continue;
    position.setX(i, position.getX(i) * top);
    position.setZ(i, position.getZ(i) * (top < 1 ? 0.86 : 1));
  }
  return [geometry.translate(x, y, z), colour, glow];
};
const lights = (x, y, z) => [
  ...[z, -z].map((side) => part([0.08, 0.22, 0.34], [x, y, side], WHITE_LIGHT, { glow: 1 })),
  ...[z, -z].map((side) => part([0.08, 0.2, 0.3], [-x, y, side], RED_LIGHT, { glow: 0.5 })),
];
const makeModels = () => [
  merge([
    part([4.1, 0.72, 1.7], [0, 0.72, 0], PAINT),
    part([2.5, 0.62, 1.56], [-0.2, 1.36, 0], GLASS, { top: 0.74 }),
    part([1.75, 0.07, 1.28], [-0.2, 1.68, 0], PAINT),
    part([3.4, 0.34, 1.74], [0, 0.3, 0], BLACK),
    ...lights(2.05, 0.78, 0.58),
  ]),
  merge([
    part([2.5, 0.75, 1.28], [-0.05, 0.68, 0], [0.03, 0.16, 0.06]),
    part([2, 0.72, 1.24], [-0.2, 1.32, 0], GLASS),
    part([2.25, 0.2, 1.34], [-0.2, 1.74, 0], [0.8, 0.5, 0.02], { top: 0.9 }),
    part([0.5, 0.8, 0.9], [1.05, 0.8, 0], [0.75, 0.47, 0.02], { top: 0.8 }),
    part([2.2, 0.3, 1.2], [0, 0.24, 0], BLACK),
    ...lights(1.32, 0.8, 0.2),
  ]),
  merge([
    part([11, 1.25, 2.5], [0, 1.05, 0], PAINT),
    part([10.9, 1, 2.46], [0, 2.15, 0], GLASS),
    part([11, 0.35, 2.5], [0, 2.8, 0], PAINT),
    part([10.6, 0.4, 2.44], [0, 0.3, 0], BLACK),
    ...lights(5.5, 0.9, 0.95),
  ]),
];

// how many times a street counts when one is picked at random: long and wide ones more often
const weightOf = ({ rank, length }) => {
  if (rank > 4) return length > 160 ? 1 : 0;
  return Math.min(9, Math.ceil((length / 90) * (5.4 - rank) * 0.5));
};
/** The place and direction some metres along a street */
const placeOn = ({ points }, metres) => {
  let left = metres;
  for (let i = 0; ; i += 2) {
    const [dx, dz] = [points[i + 2] - points[i], points[i + 3] - points[i + 1]],
      length = Math.hypot(dx, dz) || 1;
    if (left <= length || i == points.length - 4)
      return {
        x: points[i] + (dx / length) * left,
        z: points[i + 1] + (dz / length) * left,
        dirX: dx / length,
        dirZ: dz / length,
      };
    left -= length;
  }
};

/** Cars, auto rickshaws and buses on the streets near by. squares: those of the city that are loaded, with their streets */
export function makeTraffic({ scene, camera, focus, view, quality, makeMaterial }, squares) {
  const material = makeMaterial(vehicleVertex, vehicleFragment),
    random = seededRandom(91),
    oneOf = (list) => list[Math.floor(random() * list.length)],
    vehicles = [];
  const meshes = makeModels().map((model) => {
    const mesh = new THREE.InstancedMesh(model, material, MOST);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.renderOrder = 23;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });

  let streets = [], // near by, each as often as it weighs
    lookedAt = '';
  const findStreets = (reach) => {
    const near = [...squares.values()].filter(({ x, z }) => Math.hypot(x - focus.x, z - focus.z) < reach + 720),
      at = [near.length, Math.round(focus.x / 160), Math.round(focus.z / 160), Math.round(reach / 200)].join();
    if (at == lookedAt) return;
    lookedAt = at;
    const isNear = ({ points }) => {
      const middle = (points.length >> 2) * 2;
      return Math.hypot(points[middle] - focus.x, points[middle + 1] - focus.z) < reach;
    };
    streets = near.flatMap((square) => square.streets.filter(isNear).flatMap((street) => Array(weightOf(street)).fill(street)));
  };
  // anywhere: also in the middle of the street, not only at its start. Returns whether there is a street
  const send = (vehicle, anywhere) => {
    const street = oneOf(streets);
    if (!street) return false;
    const { rank, isOneWay, halfWidth, length } = street,
      half = halfWidth - 3,
      lanes = Math.max(1, Math.floor((half / 3) * (isOneWay ? 2 : 1))),
      direction = isOneWay || random() < 0.5 ? 1 : -1,
      along = anywhere ? random() * length : 0,
      kind = random() < 0.56 ? CAR : random() < 0.84 || rank > 3 ? RICKSHAW : BUS,
      speed = (kind == BUS ? 6 : 7) + random() * 5 - rank * 0.5;
    let aside = 1; // metres to the left of the middle
    if (rank <= 4 && isOneWay) aside = half - 1 - Math.floor(random() * lanes) * ((2 * half) / lanes);
    else if (rank <= 4) aside = 1.6 + Math.floor(random() * lanes) * 3;
    const paint = kind == BUS ? oneOf(BUS_PAINTS) : CAR_PAINTS.find(([, share]) => random() <= share)[0];
    Object.assign(vehicle, { street, direction, along, kind, speed, aside, paint });
    return true;
  };

  const matrix = new THREE.Matrix4(),
    turned = new THREE.Quaternion(),
    place = new THREE.Vector3(),
    size = new THREE.Vector3();
  const drawVehicle = ({ street, direction, along, kind, aside, paint }) => {
    const mesh = meshes[kind],
      scale = Math.min(1, along / 8, (street.length - along) / 8); // they grow and shrink at the ends of a street
    if (mesh.count >= MOST || scale <= 0.02) return;
    const { x, z, dirX, dirZ } = placeOn(street, direction > 0 ? along : street.length - along),
      [ahead, side] = [dirX * direction, dirZ * direction];
    place.set(x + side * aside, 0.02, z - ahead * aside);
    turned.setFromAxisAngle(UP, Math.atan2(-side, ahead));
    mesh.setMatrixAt(mesh.count, matrix.compose(place, turned, size.setScalar(scale)));
    mesh.setColorAt(mesh.count, paint);
    mesh.count++;
  };
  return (dt) => {
    const reach = clamp(view.d * 1.1, 520, 1500),
      isLow = camera.position.y < HIGHEST;
    if (isLow) findStreets(reach);
    const wanted = isLow ? Math.min(quality.cars, streets.length * 2) : 0;
    while (vehicles.length < wanted) {
      const vehicle = {};
      if (!send(vehicle, true)) break;
      vehicles.push(vehicle);
    }
    vehicles.length = Math.min(vehicles.length, wanted);

    for (const mesh of meshes) mesh.count = 0;
    for (const vehicle of vehicles) {
      const { street, speed } = vehicle,
        [startX, startZ] = street.points;
      vehicle.along += speed * dt;
      const isThrough = vehicle.along > street.length,
        isFar = Math.hypot(startX - focus.x, startZ - focus.z) > reach + 1100;
      if ((isThrough || isFar) && !send(vehicle, !isThrough)) continue;
      drawVehicle(vehicle);
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  };
}
