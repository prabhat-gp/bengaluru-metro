import * as THREE from 'three';
import { clamp, smooth } from '../math.js';
import { floats } from '../geometry.js';
import { ORDER } from '../measures.js';
import { readMainRoads, readMap } from './map-format.js';
import { loadPicture, replacePicture, startPicture } from '../textures/picture.js';
import { groundColours } from './look.js';
import { CITY } from '../../core/city.js';
import { dataUrl } from '../../core/data.js';
import flatVertex from '../shaders/flat.vert.glsl?raw';
import atYourFeet from '../shaders/feet.glsl?raw';
import earthOnly from '../shaders/earth.glsl?raw';
import landFragment from '../shaders/land.frag.glsl?raw';
import shapeVertex from '../shaders/map-shape.vert.glsl?raw';
import shapeFragment from '../shaders/map-shape.frag.glsl?raw';
import water from '../shaders/water.frag.glsl?raw';
import emptyFragment from '../shaders/empty.frag.glsl?raw';
import lineVertex from '../shaders/map-line.vert.glsl?raw';
import lineFragment from '../shaders/map-line.frag.glsl?raw';

const earth = groundColours + atYourFeet + earthOnly,
  waterFragment = groundColours + water;

const landPicture = startPicture(dataUrl('land.webp')),
  soilPicture = startPicture(dataUrl('soil-first.webp')),
  { soil: SOIL_AREA, land: LAND_AREA } = CITY.pictures, // what soil.webp and land.webp cover: west edge, north edge, size in metres
  MAP_FROM = 4600, // metres away: from here it turns into a map, over MAP_OVER metres
  MAP_OVER = 3400,
  LINES_FROM = 500; // metres of height
// the kinds of shapes in map.bin: how green, how wooded, colour on the map
const SHAPES = [
    [0.3, 0, '#e6e6d3'], // campus
    [0.25, 0, '#e2e4ec'], // airfield
    [0.8, 0, '#cfe6bb'], // grass
    [1, 0.35, '#bfe0a8'], // park
    [1, 1, '#b3d79d'], // forest
    [0, 0, '#d3d6e1'], // apron
  ],
  WATER = 6;
// the kinds of lines, from wide to narrow: width in metres, width on the map in pixels, colour, colour of the edge
const LINES = {
    0: [24, 3.3, '#f9cd6b', '#dca045'],
    1: [20, 2.9, '#fbdf95', '#e2b969'],
    2: [13, 2.2, '#ffffff', '#d2cbbb'],
    3: [9, 1.5, '#ffffff', '#d8d2c4'],
    7: [26, 1.2, '#9fcde6', '#9fcde6'], // river
    8: [48, 3.4, '#c3c7d6', '#b3b8ca'], // runway
    9: [22, 1.1, '#cdd1de', '#cdd1de'], // taxiway
  },
  LINE_KINDS = 10;

// as it is on the screen, not as light
const screenColour = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const fillShapes = (shapes) => {
  const positions = [],
    green = [],
    inks = [],
    indices = [];
  for (const { kind, points } of shapes) {
    const first = positions.length / 3,
      [greenness, woods, ink] = SHAPES[kind] ?? [0, 0, '#000000'];
    for (const [x, z] of points) {
      positions.push(x, 0, z);
      green.push(greenness, woods);
      inks.push(...screenColour(ink));
    }
    const outline = points.map(([x, z]) => new THREE.Vector2(x, z));
    for (const corners of THREE.ShapeUtils.triangulateShape(outline, [])) indices.push(...corners.map((i) => first + i));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('aGreen', floats(green, 2));
  geometry.setAttribute('aInk', floats(inks, 3));
  geometry.setIndex(indices);
  return geometry;
};
const drawLines = (lines) => {
  const positions = [],
    across = [],
    kinds = [],
    indices = [];
  for (const { kind, points } of lines)
    points.forEach(([x, z], i) => {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)],
        length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      for (const side of [-1, 1]) {
        positions.push(x, z);
        across.push((-(after[1] - before[1]) / length) * side, ((after[0] - before[0]) / length) * side);
        kinds.push(kind);
      }
      const next = positions.length / 2 - 2;
      if (i) indices.push(next - 2, next - 1, next, next - 1, next + 1, next);
    });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 2));
  geometry.setAttribute('aAcross', floats(across, 2));
  geometry.setAttribute('aKind', floats(kinds, 1));
  geometry.setIndex(indices);
  return geometry;
};
const readDensity = ({ d: text, x0, z0, nx, nz, size }) => {
  const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)),
    texture = new THREE.DataTexture(bytes, nx, nz, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { uDensity: { value: texture }, uDensityArea: { value: new THREE.Vector4(x0, z0, nx * size, nz * size) } };
};

/**
 * The ground. Close by it looks real: earth, grass, fields, water. From high up by day it turns into a drawn map: pale land, green parks,
 * blue lakes, yellow and white roads.
 */
export function makeGround(world) {
  const { uniforms, data, isSmall, camera, view, pixelSize, makeMaterial, onGround, addMesh } = world,
    { uMap, uNight } = uniforms;

  let land;
  const isThere = new Promise((resolve) => (land = loadPicture(landPicture, resolve)));
  land.anisotropy = isSmall ? 2 : 4;
  const soil = loadPicture(soilPicture);
  soil.anisotropy = land.anisotropy;
  const density = {
      ...readDensity(data.base.density),
      uSoil: { value: soil },
      uSoilArea: { value: new THREE.Vector3(...SOIL_AREA) },
    },
    ofLand = { ...density, uLand: { value: land }, uLandArea: { value: new THREE.Vector3(...LAND_AREA) } };
  const flat = new THREE.PlaneGeometry(700000, 700000).rotateX(-Math.PI / 2); // so large that no screen, however tall, sees its edge
  addMesh(flat, makeMaterial(flatVertex, earth + landFragment, { ...onGround, blending: THREE.NoBlending }, ofLand), 0);

  // once all of the ground is painted, it hides what is below it
  addMesh(
    flat,
    makeMaterial(flatVertex, emptyFragment, { ...onGround, depthWrite: true, colorWrite: false, blending: THREE.NoBlending }),
    ORDER.GROUND_DEPTH,
  );

  const onMap = readMap(data.map),
    lines = [...onMap.filter(({ kind }) => kind > WATER), ...readMainRoads(data.roads)],
    isRoad = ({ kind }) => kind < WATER;
  addMesh(
    fillShapes(onMap.filter(({ kind }) => kind < WATER)),
    makeMaterial(shapeVertex, earth + shapeFragment, onGround, density),
    0.5,
  );
  addMesh(fillShapes(onMap.filter(({ kind }) => kind == WATER)), makeMaterial(flatVertex, waterFragment, onGround), 1);

  // the widest road is drawn last
  lines.sort((a, b) => isRoad(a) - isRoad(b) || b.kind - a.kind);
  const uZoom = { value: 0 },
    lineGeometry = drawLines(lines),
    ofKinds = (numbersOf) => Array.from({ length: LINE_KINDS }, (_, kind) => numbersOf(LINES[kind] ?? LINES[9]));
  const makeLineMaterial = (defines, inkOf) =>
    makeMaterial(
      lineVertex,
      lineFragment,
      { ...onGround, defines: { KINDS: LINE_KINDS, ...defines } },
      {
        uWidths: { value: ofKinds(([metres, pixels]) => new THREE.Vector2(metres, pixels)) },
        uInks: { value: ofKinds((line) => new THREE.Vector3(...screenColour(inkOf(line)))) },
        uPixel: pixelSize,
        uZoom,
      },
    );
  const edges = addMesh(
      lineGeometry,
      makeLineMaterial({ EDGE: 1 }, ([, , , edge]) => edge),
      1.9,
    ),
    middles = addMesh(
      lineGeometry,
      makeLineMaterial({}, ([, , ink]) => ink),
      2,
    );

  const draw = () => {
    const isMap = smooth(clamp((view.d - MAP_FROM) / MAP_OVER));
    uMap.value = isMap * clamp((1 - uNight.value) / 0.45); // the night has its own look
    uZoom.value = 1 - clamp((view.d - 5000) / 26000);
    edges.visible = uMap.value > 0.01;
    middles.visible = camera.position.y > LINES_FROM;
  };
  return { draw, isThere, sharpen: () => replacePicture(soil, dataUrl('soil.webp')) };
}
