import * as THREE from 'three';
import { ORDER } from '../../measures.js';
import { WALL_NUMBERS } from './builder.js';
import { makeHighCourt } from './high-court.js';
import { makePalace } from './palace.js';
import { makeStadium } from './stadium.js';
import { makeTemple } from './temple.js';
import { makeTradeCenter } from './trade-center.js';
import { makeUbCity } from './ub-city.js';
import { makeVidhanaSoudha } from './vidhana-soudha.js';
import solidVertex from '../../shaders/solid.vert.glsl?raw';
import solidFragment from '../../shaders/solid.frag.glsl?raw';
import landmarkVertex from '../../shaders/landmark.vert.glsl?raw';
import landmarkFragment from '../../shaders/landmark.frag.glsl?raw';

/** Buildings people know the city by */
export function makeLandmarks({ makeMaterial, addMesh }) {
  const side = THREE.DoubleSide,
    solid = makeMaterial(solidVertex, solidFragment, { side }),
    withWindows = makeMaterial(landmarkVertex, landmarkFragment, { side, defines: WALL_NUMBERS });
  for (const geometry of makeStadium()) addMesh(geometry, solid, ORDER.BUILDINGS);
  for (const make of [makeVidhanaSoudha, makeTemple, makeUbCity, makeTradeCenter, makeHighCourt, makePalace])
    addMesh(make(), withWindows, ORDER.BUILDINGS).frustumCulled = true;
}
