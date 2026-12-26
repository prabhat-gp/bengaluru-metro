import { pause } from './ui/base.js';
import { isPlaying } from './ui/opening.js';

const HEAD_START = 450; // milliseconds at most for the first picture of the film. After that the app keeps the page busy
Promise.race([isPlaying, pause(HEAD_START)]).then(() => import('./main.js'));
