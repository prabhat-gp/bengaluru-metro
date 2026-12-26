import { makePlaces } from '../../src/engine/city/rooms.js';
import { AIRPORT, AIRPORT_BOXES, AIRPORT_ROADS, AIRPORT_ROOFS } from './airport/index.js';
import { AREAS, PARKED } from './areas.js';
import { LANDMARKS } from './landmarks/index.js';
import { CLEARINGS, ROOMS, SHADOW_BOXES } from './landmarks/places.js';
import { VEHICLES } from './vehicles.js';

/** What only the 3D view needs. It is loaded after the planner: see cities/README.md */
export default {
  vehicles: VEHICLES,
  surfaces: AREAS,
  parked: PARKED,
  landmarks: LANDMARKS,
  airport: AIRPORT,
  bridges: AIRPORT_ROADS,
  places: makePlaces({ rooms: ROOMS, clearings: CLEARINGS, boxes: [...SHADOW_BOXES, ...AIRPORT_BOXES], roofs: AIRPORT_ROOFS }),
};
