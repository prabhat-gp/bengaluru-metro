import { paintFacades } from './facades.js';
import { paintNoise } from './noise.js';
import { paintSign } from './sign.js';
import { paintTrain } from './train.js';
import { paintTrees } from './trees.js';

/** Every picture is painted here in the browser, so none of them has to be downloaded. Phones get smaller ones */
export const makeTextures = (isSmall) => ({
  noise: paintNoise,
  facades: () => paintFacades(isSmall ? 256 : 512),
  trees: () => paintTrees(!isSmall),
  train: paintTrain,
  sign: paintSign,
});
