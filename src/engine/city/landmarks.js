import * as THREE from 'three';
import { CITY_SCENE } from '../../core/city-scene.js';
import { ORDER } from '../measures.js';
import { WALL_NUMBERS } from './landmark-builder.js';
import solidVertex from '../shaders/solid.vert.glsl?raw';
import solidFragment from '../shaders/solid.frag.glsl?raw';
import landmarkVertex from '../shaders/landmark.vert.glsl?raw';
import landmarkFragment from '../shaders/landmark.frag.glsl?raw';

/** Buildings people know the city by. The city has a list of functions that make them, with makeBuilder or as merged solids */
export function makeLandmarks({ makeMaterial, addMesh, throwShadow }) {
  const { buildings = [], solids = [] } = CITY_SCENE.landmarks,
    side = THREE.DoubleSide,
    solid = makeMaterial(solidVertex, solidFragment, { side }),
    withWindows = makeMaterial(landmarkVertex, landmarkFragment, { side, defines: WALL_NUMBERS });
  for (const make of solids) for (const geometry of [make()].flat()) addMesh(geometry, solid, ORDER.BUILDINGS);
  for (const make of buildings) throwShadow(addMesh(make(), withWindows, ORDER.BUILDINGS)).frustumCulled = true;
}
