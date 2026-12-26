import { makeBullTemple } from './bull-temple.js';
import { makeGlassHouse } from './glass-house.js';
import { makeHighCourt } from './high-court.js';
import { makeKanteerava } from './kanteerava.js';
import { makeLibrary } from './library.js';
import { makeMajestic } from './majestic.js';
import { makePalace } from './palace.js';
import { makeStadium } from './stadium.js';
import { makeTemple } from './temple.js';
import { makeTradeCenter } from './trade-center.js';
import { makeUbCity } from './ub-city.js';
import { makeVidhanaSoudha } from './vidhana-soudha.js';
import { makeVikasaSoudha } from './vikasa-soudha.js';

export const LANDMARKS = {
  buildings: [
    makeBullTemple,
    makeGlassHouse,
    makeHighCourt,
    makeKanteerava,
    makeLibrary,
    makeMajestic,
    makePalace,
    makeTemple,
    makeTradeCenter,
    makeUbCity,
    makeVidhanaSoudha,
    makeVikasaSoudha,
  ],
  solids: [makeStadium],
};
