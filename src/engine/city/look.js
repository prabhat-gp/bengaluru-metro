import { CITY } from '../../core/city.js';

/* The colours that make one city look unlike another. cities/NAME/look.js changes what differs from these, which are those of Bangalore */

const USUAL = {
  // paint of the walls: up to which share of the houses, and the colour
  walls: [
    [0.32, [0.94, 0.89, 0.78]],
    [0.54, [0.96, 0.95, 0.92]],
    [0.63, [0.95, 0.86, 0.62]],
    [0.7, [0.93, 0.75, 0.6]],
    [0.76, [0.79, 0.87, 0.72]],
    [0.82, [0.75, 0.84, 0.9]],
    [0.88, [0.91, 0.73, 0.7]],
    [0.95, [0.74, 0.74, 0.72]],
    [1, [0.76, 0.44, 0.31]],
  ],
  roofs: [
    [0.3, [0.62, 0.61, 0.58]],
    [0.55, [0.74, 0.72, 0.69]],
    [0.8, [0.86, 0.84, 0.8]],
    [0.865, [0.64, 0.44, 0.36]],
    [0.895, [0.5, 0.62, 0.71]],
    [0.91, [0.52, 0.6, 0.53]],
    [1, [1.06, 1.055, 1.03]],
  ],
  sheds: [
    [0.62, [0.88, 0.9, 0.91]],
    [0.82, [0.62, 0.71, 0.78]],
    [1, [0.6, 0.47, 0.41]],
  ],
  // roofs of the smallest houses, where they are of sheet metal and plastic: like roofs, or null
  huts: null,
  tiled: [0.74, 0.88], // between these two random numbers a small house has a sloping roof
  // which pictures of walls (see textures/facades.js) the large, the middle and the high buildings have
  large: [
    [0.34, 6],
    [0.46, 7],
    [0.56, 8],
    [0.8, 4],
    [1, 3],
  ],
  middle: [
    [0.28, 3],
    [0.66, 4],
    [0.82, 6],
    [0.94, 5],
    [1, 7],
  ],
  high: [
    [0.36, 5],
    [0.62, 4],
    [0.78, 7],
    [0.9, 8],
    [1, 6],
  ],
  // multiplied with the usual colours
  ground: [1, 1, 1],
  grass: [1, 1, 1],
  urban: 0, // from 0.12 on there are fewer fields between the houses, from 0.55 on none
  grassy: 0, // more or less grass between the houses, from -0.3 to 0.3
  leaves: [1, 1, 1],
  water: [1, 1, 1],
  weeds: 1, // how much green grows on the water
  painted: [1, 1, 1], // the roofs far away
  haze: { colour: '#c0cfdc', share: 0, thick: 1 }, // mixed into the haze of the day, and how much thicker the air is
};
export const LOOK = { ...USUAL, ...CITY.look };

const number = (value) => value.toFixed(3),
  vector = (values) => `vec3(${values.map(number).join(',')})`,
  chosen = (rows, write) =>
    rows
      .map(([upTo, value], i) => (i < rows.length - 1 ? `if (r < ${number(upTo)}) ` : '') + `return ${write(value)};`)
      .join('\n  '),
  makePalette = (name, rows) => `vec3 ${name}(float r) {\n  ${chosen(rows, vector)}\n}\n`,
  makeChoice = (name, rows) => `float ${name}(float r) {\n  ${chosen(rows, number)}\n}\n`;

/** Comes before the shaders for buildings */
export const buildingColours =
  makePalette('wallColour', LOOK.walls) +
  makePalette('roofColour', LOOK.roofs) +
  makePalette('shedRoofColour', LOOK.sheds) +
  makePalette('hutRoofColour', LOOK.huts ?? LOOK.roofs) +
  `const bool HAS_HUTS = ${Boolean(LOOK.huts)};\n` +
  makeChoice('largeWall', LOOK.large) +
  makeChoice('middleWall', LOOK.middle) +
  makeChoice('highWall', LOOK.high);
/** Which houses have sloping roofs: comes before building-size.glsl */
export const tiledShare = `const vec2 TILED = vec2(${LOOK.tiled.map(number).join(',')});\n`;
/** Comes before the shaders for the ground, the trees and the water */
export const groundColours = ['ground', 'grass', 'leaves', 'water', 'painted']
  .map((name) => `const vec3 ${name.toUpperCase()}_TINT = ${vector(LOOK[name])};\n`)
  .join('')
  .concat(`const float GRASSY = ${number(LOOK.grassy)}, URBAN = ${number(LOOK.urban)}, WEEDS = ${number(LOOK.weeds)};\n`);
