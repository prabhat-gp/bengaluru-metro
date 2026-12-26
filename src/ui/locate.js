import { scene, state } from '../state.js';
import { toMetres } from '../core/city.js';
import { t } from '../i18n/index.js';
import { $, isPhone, reducedMotion } from './base.js';
import { showMessage, showToast } from './view.js';

const MAX_DISTANCE = 45000, // metres from the middle of the city
  TOO_ROUGH = 3000, // metres: with less accuracy the nearest station would be a guess
  ANSWER_TIME = 60000; // some browsers count the time their question is open
let watchId = null;

const keepPosition = ({ coords }) => {
  const { x, z } = toMetres(coords.latitude, coords.longitude);
  if (Math.hypot(x, z) > MAX_DISTANCE) return null;
  return (state.position = { x, z, r: Math.min(1500, coords.accuracy || 30) });
};
export const showMe = () => {
  scene?.me(state.position);
  $('locate').setAttribute('aria-pressed', Boolean(state.position));
};
const keepWatching = () => {
  const update = (fix) => {
    if (keepPosition(fix)) showMe();
  };
  watchId ??= navigator.geolocation.watchPosition(update, () => {}, { maximumAge: 15000 });
};

// browsers share the position only with https pages and localhost
export const canLocate = () => Boolean(navigator.geolocation) && isSecureContext;
const read = (options) =>
  new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 60000, ...options }));
const isAsking = async () => {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state == 'prompt';
  } catch {
    return false; // an older browser
  }
};
// the quick way first, then with GPS
const readPosition = async () => {
  const mustAsk = await isAsking();
  if (mustAsk) showToast(t('Tap Allow when the browser asks for your location.'));
  try {
    const fix = await read({ timeout: mustAsk ? ANSWER_TIME : 9000 });
    if (fix.coords.accuracy <= TOO_ROUGH) return fix;
  } catch (error) {
    if (error.code == error.PERMISSION_DENIED) throw error;
  }
  return read({ timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }); // not the same rough answer again
};
const noPosition = () =>
  t('Your device couldn’t find where you are. Turn on location for this browser in its settings, or choose a starting station.');
/** The position { x, z }, or { problem } in words */
export const locate = async () => {
  if (!canLocate()) return { problem: t('Your location isn’t available. Choose a starting station.') };
  try {
    const fix = await readPosition();
    if (fix.coords.accuracy > TOO_ROUGH) return { problem: noPosition() };
    const position = keepPosition(fix);
    if (!position) return { problem: t('You seem to be outside Bengaluru. Choose a starting station.') };
    keepWatching();
    showMe();
    return position;
  } catch (error) {
    if (error.code == 1)
      return { problem: t('This site may not use your location. Allow it in the browser, or choose a starting station.') };
    return { problem: noPosition() };
  }
};

export const whereAmI = async () => {
  if (!scene) return;
  scene.poke();
  const { view } = state,
    { touched } = scene;
  $('locate').classList.add('waiting');
  const position = await locate();
  $('locate').classList.remove('waiting');
  if (position.problem) return showMessage(position.problem);
  if (state.view != view || scene.touched != touched) return; // looking at something else by now: the dot is enough
  scene.unfollow();
  scene.poke();
  scene.cutaway = false;
  scene.goTo({ x: position.x, z: position.z, d: isPhone() ? 1500 : 1200, p: 0.8, a: 0 }, reducedMotion ? 1 : undefined);
};
