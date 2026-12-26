import * as THREE from 'three';
import { CITY } from '../../core/city.js';
import { floats } from '../geometry.js';
import { ORDER } from '../measures.js';
import { makeRoads } from './road-mesh.js';
import roadVertex from '../shaders/road.vert.glsl?raw';
import roadFragment from '../shaders/road.frag.glsl?raw';
import { buildingColours, groundColours, tiledShare } from './look.js';
import { buildOutlined, placeSquare } from './outlined-houses.js';
import buildingPaint from '../shaders/building-look.glsl?raw';
import outlinedVertex from '../shaders/outlined.vert.glsl?raw';
import outlinedShadowVertex from '../shaders/outlined-shadow.vert.glsl?raw';
import buildingShape from '../shaders/building-size.glsl?raw';
import buildingVertex from '../shaders/building.vert.glsl?raw';
import buildingFragment from '../shaders/building.frag.glsl?raw';
import buildingShadowVertex from '../shaders/building-shadow.vert.glsl?raw';
import footVertex from '../shaders/building-foot.vert.glsl?raw';
import footFragment from '../shaders/building-foot.frag.glsl?raw';
import onRoofVertex from '../shaders/on-roof.vert.glsl?raw';
import onRoofFragment from '../shaders/on-roof.frag.glsl?raw';
import treeSize from '../shaders/tree-size.glsl?raw';
import treeVertex from '../shaders/tree.vert.glsl?raw';
import treeColours from '../shaders/tree.frag.glsl?raw';
import treeDepthFragment from '../shaders/tree-depth.frag.glsl?raw';
import treeShadowVertex from '../shaders/tree-shadow.vert.glsl?raw';
import treeShadowFragment from '../shaders/tree-shadow.frag.glsl?raw';

const buildingSize = tiledShare + buildingShape,
  buildingLook = buildingColours + buildingPaint,
  treeFragment = groundColours + treeColours;
const [FIRST_X, FIRST_Z, SQUARES_X, SQUARES_Z] = CITY.squares,
  TREES = { UMBRELLA: '1.0', TALL: '2.0', PALM: '3.0', RED: '4.0', PINK: '5.0', BUSH: '6.0' }; // see tools/build_city.py

const makeGeometry = (positions, indices, normals) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  if (normals) geometry.setAttribute('normal', floats(normals, 3));
  if (indices) geometry.setIndex(indices);
  return geometry;
};
const fourTimes = (numbers) => [numbers, numbers, numbers, numbers].flat();

// two walls and the roof: the shader turns them towards you
// prettier-ignore
const threeSides = makeGeometry(
  [
    0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0.5, 0.5, 1, -0.5,
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0.5, -0.5, 1, 0.5,
    -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5,
  ],
  [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11],
  [...fourTimes([1, 0, 0]), ...fourTimes([0, 0, 1]), ...fourTimes([0, 1, 0])],
);
const shadowOutline = makeGeometry(
  [-1, -1, 0, 1, -1, 0, 1, -1, 1, 1, 1, 1, -1, 1, 1, -1, 1, 0],
  [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5],
);
const around = makeGeometry([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]);
const upright = makeGeometry([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], [0, 1, 2, 0, 2, 3]);

// one metre in every direction: four slopes and a ridge
const makeHipRoof = () => {
  const [a, b, c, d] = [
      [-0.5, 0, 0.5],
      [0.5, 0, 0.5],
      [0.5, 0, -0.5],
      [-0.5, 0, -0.5],
    ],
    [left, right] = [
      [-0.24, 1, 0],
      [0.24, 1, 0],
    ],
    roof = new THREE.BufferGeometry();
  roof.setAttribute(
    'position',
    floats([a, b, right, a, right, left, b, c, right, c, d, left, c, left, right, d, a, left].flat(), 3),
  );
  roof.computeVertexNormals();
  return roof;
};
// numbered as in on-roof.vert.glsl
const makeOnRoof = () => {
  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    isBottom = (i) => i >= 18 && i < 24;
  block.setIndex([...block.index.array].filter((_, i) => !isBottom(i)));
  const [stairRoom, waterTank, solarPanels, machines, tiledRoof] = [0, 1, 2, 3, 4],
    parts = [
      [stairRoom, block],
      [waterTank, new THREE.CylinderGeometry(0.62, 0.66, 1.3, 7, 1, true).translate(0, 0.65, 0)],
      [waterTank, new THREE.CircleGeometry(0.62, 7).rotateX(-Math.PI / 2).translate(0, 1.3, 0)],
      ...[-2.5, 0, 2.5].map((z) => [solarPanels, new THREE.PlaneGeometry(6, 1.7).rotateX(-1.25).translate(0, 0.75, z)]),
      [tiledRoof, makeHipRoof()],
      ...[-1.6, 1.6].map((x) => [machines, block.clone().scale(2.2, 1.5, 1.5).translate(x, 0, 0)]),
    ],
    [positions, normals, things] = [[], [], []];
  for (const [thing, part] of parts) {
    const { position, normal } = (part.index ? part.toNonIndexed() : part).attributes;
    positions.push(...position.array);
    normals.push(...normal.array);
    for (let i = 0; i < position.count; i++) things.push(thing);
  }
  const geometry = makeGeometry(positions, null, normals);
  geometry.setAttribute('aThing', floats(things, 1));
  return geometry;
};

/** The models of the city. Each is drawn many times, from a few numbers for every building or tree */
export function makeCityModels({ textures, makeMaterial, makeShadowMaterial, addMesh, onGround, throwShadow, warm }) {
  const onRoof = makeOnRoof(),
    side = THREE.DoubleSide;
  const detailed = new THREE.DataTexture(new Uint8Array(SQUARES_X * SQUARES_Z), SQUARES_X, SQUARES_Z, THREE.RedFormat);
  detailed.unpackAlignment = 1;
  detailed.needsUpdate = true;

  const uDetailed = { value: detailed },
    uWalls = { value: textures.facades() },
    // the few buildings of the wide view, which stay away where all of them are drawn
    farDefines = { FAR: 1, FIRST_SQUARE: `${-FIRST_X}, ${-FIRST_Z}`, SQUARES: `${SQUARES_X}, ${SQUARES_Z}` };
  const makeBuildingMaterials = (defines = {}, uniforms = {}) => ({
    body: makeMaterial(
      buildingSize + buildingLook + buildingVertex,
      buildingFragment,
      { side, defines },
      { uWalls, ...uniforms },
    ),
    shadow: makeShadowMaterial(buildingSize + buildingShadowVertex, uniforms, defines),
  });
  const near = makeBuildingMaterials(),
    far = makeBuildingMaterials(farDefines, { uDetailed }),
    onRoofMaterial = makeMaterial(buildingSize + onRoofVertex, onRoofFragment, { side }),
    outlinedMaterial = makeMaterial(
      buildingSize + buildingLook + outlinedVertex,
      buildingFragment,
      { side, defines: { OUTLINED: 1 } },
      { uWalls },
    ),
    outlinedShadow = makeShadowMaterial(outlinedShadowVertex),
    roadMaterial = makeMaterial(roadVertex, roadFragment, onGround),
    darkens = { ...onGround, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor },
    footMaterial = makeMaterial(buildingSize + footVertex, footFragment, darkens),
    uTrees = { value: textures.trees() },
    treeMaterial = makeMaterial(treeSize + treeVertex, treeFragment, { side, defines: TREES }, { uTrees }),
    treeShadowMaterial = makeMaterial(
      treeSize + treeShadowVertex,
      treeShadowFragment,
      { ...darkens, defines: TREES },
      { uTrees },
    );

  warm.first.push(near.body, outlinedMaterial, roadMaterial, treeMaterial);
  warm.soon.push(footMaterial, near.shadow, onRoofMaterial, outlinedShadow, treeShadowMaterial);

  const addCopies = (model, attributes, material, order) => {
    const geometry = new THREE.InstancedBufferGeometry();
    for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
    if (model.index) geometry.setIndex(model.index);
    for (const name in attributes) geometry.setAttribute(name, attributes[name]);
    geometry.instanceCount = 0;
    const mesh = addMesh(geometry, material, order);
    mesh.visible = false;
    return mesh;
  };
  const perCopy = (numbers, size, isShare) => new THREE.InstancedBufferAttribute(numbers, size, isShare);
  return {
    addBuildings({ places, sizes }, isFar = false) {
      const attributes = { aPlace: perCopy(places, 2), aSize: perCopy(sizes, 4, true) },
        materials = isFar ? far : near;
      const body = addCopies(threeSides, attributes, materials.body, ORDER.BUILDINGS),
        shadow = addCopies(shadowOutline, attributes, materials.shadow, 5);
      if (isFar) return { body, shadow };
      const foot = addCopies(around, attributes, footMaterial, 4);
      return {
        body: throwShadow(body),
        shadow,
        foot,
        onRoof: throwShadow(addCopies(onRoof, attributes, onRoofMaterial, ORDER.THINGS)),
      };
    },
    /** The houses of a square that have an outline of their own */
    addOutlined(square, houses) {
      const geometry = buildOutlined(houses),
        body = throwShadow(addMesh(geometry, outlinedMaterial, ORDER.BUILDINGS)),
        shadow = addMesh(geometry, outlinedShadow, 5);
      for (const mesh of [body, shadow]) {
        placeSquare(mesh, square);
        mesh.visible = false;
      }
      return { body, shadow };
    },
    /** Only shadows, for buildings that have a model of their own */
    addShadows: ({ places, sizes }) =>
      addCopies(shadowOutline, { aPlace: perCopy(places, 2), aSize: perCopy(sizes, 4, true) }, near.shadow, 5),
    addTrees({ places, looks }) {
      const attributes = { aPlace: perCopy(places, 2), aTree: perCopy(looks, 4, true) };
      return {
        body: throwShadow(addCopies(upright, attributes, treeMaterial, ORDER.TREES), treeDepthFragment),
        shadow: addCopies(upright, attributes, treeShadowMaterial, 6),
      };
    },
    addRoads(roads) {
      const mesh = addMesh(makeRoads(roads), roadMaterial, 3);
      mesh.visible = false;
      return mesh;
    },
    /** Notes whether a square is there with all its buildings */
    markSquare(i, j, isThere) {
      detailed.image.data[(j - FIRST_Z) * SQUARES_X + i - FIRST_X] = isThere ? 255 : 0;
      detailed.needsUpdate = true;
    },
  };
}
