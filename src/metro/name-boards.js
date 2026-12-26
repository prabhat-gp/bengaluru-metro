import * as THREE from 'three';
import { floats } from '../engine/geometry.js';
import { ORDER } from '../engine/measures.js';
import { WALL } from './tunnel-model.js';
import signVertex from './shaders/sign.vert.glsl?raw';
import signFragment from './shaders/sign.frag.glsl?raw';
import wallVertex from './shaders/wall-sign.vert.glsl?raw';
import wallFragment from './shaders/wall-sign.frag.glsl?raw';

const FARTHEST = 900, // metres
  HIGHEST = 700,
  CHECK_EVERY = 400, // milliseconds
  // on the walls of a station below the ground, in metres
  WALL_BOARD = { width: 7.4, height: 0.85, up: 2.55 },
  WALL_PLACES = [-5, -3, -1, 1, 3, 5]; // pieces of 10 m from the middle

/** As many boards as there are are given to the nearest places. A place keeps its board while it stays among them */
const makeBoards = (world, boards, putUp) => {
  const { planner, camera, textures, lineColours } = world;
  const distanceTo = ({ x, z }) => Math.hypot(x - camera.position.x, z - camera.position.z);
  return (places, reach) => {
    const near = places
      .filter((place) => distanceTo(place) < reach)
      .sort((a, b) => distanceTo(a) - distanceTo(b))
      .slice(0, boards.length);
    for (const board of boards) {
      if (!board.place || near.includes(board.place)) continue;
      board.place = null;
      board.mesh.visible = false;
      board.uniforms.uPicture.value.dispose();
    }
    for (const place of near) {
      if (boards.some((board) => board.place == place)) continue;
      const board = boards.find((other) => !other.place),
        { name, kn } = planner.stations[place.station];
      board.place = place;
      board.mesh.visible = true;
      board.uniforms.uPicture.value = textures.sign(name, kn || name, lineColours[place.line]);
      putUp(board, place);
    }
  };
};
const addBoard = ({ makeMaterial, addMesh }, geometry, shaders, options, ownUniforms, order, layer) => {
  const uniforms = { uPicture: { value: null }, ...ownUniforms },
    mesh = addMesh(geometry, makeMaterial(...shaders, options, uniforms), order, layer);
  mesh.visible = false;
  return { mesh, uniforms, place: null };
};

// one on each side of a station above the ground
const makeStationBoards = () => {
  const front = new THREE.PlaneGeometry(27, 3.1).translate(0, -3.4, 9.36),
    back = new THREE.PlaneGeometry(27, 3.1).rotateY(Math.PI).translate(0, -3.4, -9.36),
    geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'uv']) {
    const { itemSize } = front.attributes[name];
    geometry.setAttribute(name, floats([...front.attributes[name].array, ...back.attributes[name].array], itemSize));
  }
  geometry.setIndex([...front.index.array, ...[...back.index.array].map((i) => i + 4)]);
  return geometry;
};
/** The names on the nearest stations above the ground */
export function makeNameBoards(world, platforms) {
  const { camera } = world,
    model = makeStationBoards(),
    boards = [0, 1, 2].map(() =>
      addBoard(
        world,
        model,
        [signVertex, signFragment],
        {},
        { uPlace: { value: new THREE.Vector4() }, uDirection: { value: new THREE.Vector4() } },
        ORDER.BOARDS,
      ),
    );
  const share = makeBoards(world, boards, ({ uniforms }, { x, y, z, dirX, dirZ }) => {
    uniforms.uPlace.value.set(x, y, z, 0);
    uniforms.uDirection.value.set(dirX, dirZ, 0, 0);
  });
  let checkedAt = 0;
  return (now) => {
    if (now - checkedAt < CHECK_EVERY) return;
    checkedAt = now;
    share(platforms, camera.position.y > HIGHEST ? 0 : FARTHEST);
  };
}

const makeWallBoards = ({ track: { points, heights }, middle }) => {
  const { width, height, up } = WALL_BOARD,
    positions = [],
    uvs = [],
    indices = [];
  for (const side of [-1, 1])
    for (const piece of WALL_PLACES) {
      const i = middle + piece,
        [x, z] = points[i],
        [nextX, nextZ] = points[i + 1],
        length = Math.hypot(nextX - x, nextZ - z),
        [dirX, dirZ] = [(nextX - x) / length, (nextZ - z) / length],
        aside = side * (WALL - 0.06),
        first = positions.length / 3,
        corners = side < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const [right, top] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]) {
        positions.push(
          x - dirZ * aside + dirX * right * width,
          heights[i] + up + top * height,
          z + dirX * aside + dirZ * right * width,
        );
        uvs.push(0.5 - right * side, top + 0.5);
      }
      indices.push(...corners.map((corner) => first + corner));
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('uv', floats(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
};
/** The names on the walls of the nearest stations below the ground */
export const makeWallNames = (world) => {
  const boards = [0, 1].map(() =>
    addBoard(world, new THREE.BufferGeometry(), [wallVertex, wallFragment], { side: THREE.DoubleSide }, {}, 51, 1),
  );
  return makeBoards(world, boards, ({ mesh }, hall) => {
    mesh.geometry.dispose();
    mesh.geometry = makeWallBoards(hall);
  });
};
