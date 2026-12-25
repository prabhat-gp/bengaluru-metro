import * as THREE from 'three';
import { ORDER } from '../measures.js';
import { clamp, seededRandom } from '../math.js';
import { merge } from '../geometry.js';
import vehicleVertex from '../shaders/vehicle.vert.glsl?raw';
import vehicleFragment from '../shaders/vehicle.frag.glsl?raw';

const CAR = 0,
  RICKSHAW = 1,
  BUS = 2,
  SCOOTER = 3,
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
  // of scooters, and of the clothes of who rides them
  SCOOTER_PAINTS = ['#23262b', '#7c1f1f', '#2c4a7a', '#c9cbcc', '#a8752a'].map((paint) => new THREE.Color(paint)),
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
  ...[z, -z].map((side) => part([0.08, 0.2, 0.34], [x, y, side], WHITE_LIGHT, { glow: 1 })),
  ...[z, -z].map((side) => part([0.08, 0.2, 0.3], [-x, y, side], RED_LIGHT, { glow: 0.5 })),
];
const wheels = (places, side, radius, width = 0.22) =>
  places.flatMap((x) =>
    [side, -side].map((z) => [
      new THREE.CylinderGeometry(radius, radius, width, 12).rotateX(Math.PI / 2).translate(x, radius, z),
      BLACK,
    ]),
  );
// a shape seen from the side, [x, y] all around, this wide, narrower above a height
const profile = (points, width, colour, { from = 99, top = 1 } = {}) => {
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
      depth: width,
      bevelEnabled: false,
    }).translate(0, 0, -width / 2),
    { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > from) position.setZ(i, position.getZ(i) * top);
  geometry.computeVertexNormals();
  return [geometry, colour];
};
const YELLOW = [0.85, 0.55, 0.02],
  GREEN = [0.02, 0.2, 0.07];
const makeModels = () => [
  // a small car, as most are here
  merge([
    profile(
      [
        [-1.95, 0.32],
        [1.95, 0.32],
        [2, 0.62],
        [1.85, 0.84],
        [0.95, 0.98],
        [-1.75, 1],
        [-1.98, 0.8],
      ],
      1.66,
      PAINT,
    ),
    profile(
      [
        [0.98, 0.96],
        [0.3, 1.46],
        [-1.35, 1.48],
        [-1.8, 0.98],
      ],
      1.5,
      GLASS,
      { from: 1.2, top: 0.84 },
    ),
    profile(
      [
        [0.32, 1.45],
        [0.2, 1.53],
        [-1.25, 1.55],
        [-1.38, 1.46],
      ],
      1.3,
      PAINT,
      { from: 1.5, top: 0.94 },
    ),
    part([0.09, 0.52, 1.36], [-0.5, 1.22, 0], PAINT, { top: 0.9 }),
    ...wheels([-1.25, 1.25], 0.76, 0.31),
    ...lights(1.95, 0.7, 0.6),
  ]),
  // an auto rickshaw: green below, yellow above
  merge([
    profile(
      [
        [-1.25, 0.32],
        [0.85, 0.3],
        [1.3, 0.55],
        [1.28, 0.95],
        [0.95, 1.05],
        [0.72, 0.62],
        [-0.05, 0.6],
        [-0.1, 1],
        [-1.3, 1],
      ],
      1.26,
      GREEN,
    ),
    profile(
      [
        [1.02, 1.04],
        [0.72, 1.68],
        [0.66, 1.68],
        [0.94, 1.04],
      ],
      1.1,
      GLASS,
    ),
    profile(
      [
        [0.86, 1.62],
        [0.72, 1.82],
        [-0.95, 1.86],
        [-1.3, 1.6],
        [-1.36, 1],
        [-1.26, 1],
        [-1.2, 1.52],
        [-0.9, 1.7],
        [0.7, 1.68],
      ],
      1.32,
      YELLOW,
    ),
    part([0.5, 0.42, 1.1], [-0.75, 0.86, 0], BLACK),
    part([0.34, 1, 0.42], [0.25, 1.1, 0], [0.42, 0.3, 0.16]), // the driver, in khaki
    part([0.24, 0.26, 0.24], [0.27, 1.5, 0], [0.13, 0.07, 0.045]),
    ...wheels([-0.85], 0.55, 0.24, 0.14),
    ...wheels([1.02], 0.02, 0.24, 0.12),
    ...lights(1.3, 0.76, 0.24),
  ]),
  // a city bus: a band of windows, a white roof
  merge([
    part([11, 0.95, 2.5], [0, 0.95, 0], PAINT),
    part([10.96, 1.08, 2.44], [0, 1.96, 0], GLASS),
    ...[-4.6, -3, -1.4, 0.2, 1.8, 3.4].map((x) => part([0.12, 1.08, 2.49], [x, 1.96, 0], PAINT)),
    part([11, 0.34, 2.5], [0, 2.66, 0], PAINT),
    part([10.7, 0.14, 2.3], [0, 2.9, 0], [0.6, 0.6, 0.58], { top: 0.98 }),
    part([0.06, 0.26, 1.7], [5.5, 2.62, 0], [1, 0.5, 0.06], { glow: 0.5 }), // where it goes
    ...wheels([-3.4, 3.5], 1.08, 0.48, 0.3),
    ...lights(5.5, 0.85, 0.95),
  ]),
  // a scooter with its rider
  merge([
    part([0.95, 0.3, 0.3], [-0.32, 0.6, 0], PAINT),
    part([0.7, 0.1, 0.28], [-0.35, 0.8, 0], BLACK),
    part([0.12, 0.72, 0.42], [0.5, 0.62, 0], PAINT),
    part([0.62, 0.08, 0.3], [0.18, 0.32, 0], BLACK),
    part([0.08, 0.06, 0.66], [0.47, 1.06, 0], BLACK),
    ...wheels([-0.6, 0.66], 0, 0.25, 0.1),
    part([0.28, 0.62, 0.42], [-0.28, 1.16, 0], PAINT, { top: 0.86 }), // body
    part([0.55, 0.16, 0.36], [0, 0.88, 0], [0.05, 0.055, 0.075]), // legs
    part([0.14, 0.44, 0.32], [0.24, 0.62, 0], [0.05, 0.055, 0.075]),
    ...[-0.22, 0.22].map((z) => part([0.56, 0.1, 0.1], [0.08, 1.24, z], PAINT)), // arms
    [new THREE.IcosahedronGeometry(0.155, 1).translate(-0.24, 1.62, 0), [0.05, 0.05, 0.055]], // helmet
    part([0.05, 0.14, 0.16], [0.58, 0.92, 0], WHITE_LIGHT, { glow: 1 }),
    part([0.05, 0.1, 0.16], [-0.82, 0.68, 0], RED_LIGHT, { glow: 0.5 }),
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
export function makeTraffic({ scene, camera, focus, view, quality, makeMaterial, throwShadow }, squares) {
  const material = makeMaterial(vehicleVertex, vehicleFragment),
    random = seededRandom(91),
    oneOf = (list) => list[Math.floor(random() * list.length)],
    vehicles = [];
  const meshes = makeModels().map((model) => {
    const mesh = new THREE.InstancedMesh(model, material, MOST);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.VEHICLES;
    mesh.count = 0;
    scene.add(throwShadow(mesh));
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
  const kindFor = (rank) => {
    const r = random();
    if (r < 0.4) return SCOOTER;
    if (r < 0.74) return CAR;
    return r < 0.95 || rank > 3 ? RICKSHAW : BUS;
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
      kind = kindFor(rank),
      speed = (kind == BUS ? 6 : 7) + random() * 5 - rank * 0.5;
    let aside = 1; // metres to the left of the middle
    if (rank <= 4 && isOneWay) aside = half - 1 - Math.floor(random() * lanes) * ((2 * half) / lanes);
    else if (rank <= 4) aside = 1.6 + Math.floor(random() * lanes) * 3;
    if (kind == SCOOTER) aside += random() * 1.6 - 0.4; // between the lanes
    const paint =
      kind == BUS
        ? oneOf(BUS_PAINTS)
        : kind == SCOOTER
          ? oneOf(SCOOTER_PAINTS)
          : CAR_PAINTS.find(([, share]) => random() <= share)[0];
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
