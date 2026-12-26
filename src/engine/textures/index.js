import { paintFacades } from './facades.js';
import { paintNoise } from './noise.js';
import { paintSign } from './sign.js';
import { paintTrain } from './train.js';
import { loadTrees } from './trees.js';

/** Most pictures are painted here in the browser, so they need not be downloaded. Phones get smaller ones */
export const makeTextures = (isSmall) => ({
  noise: paintNoise,
  facades: () => paintFacades(isSmall ? 512 : 1024),
  trees: loadTrees,
  train: () => paintTrain(!isSmall),
  sign: paintSign,
});
