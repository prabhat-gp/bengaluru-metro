import { pause } from './ui/base.js';
import { isDecided, isSafari } from './ui/opening.js';

// milliseconds at most for the first picture of the film. After that the app keeps the page busy, and Safari would not start it
const HEAD_START = isSafari ? 1200 : 450;
Promise.race([isDecided, pause(HEAD_START)]).then(() => import('./main.js'));
