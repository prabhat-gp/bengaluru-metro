import { scene, state } from '../state.js';
import { t } from '../i18n/index.js';
import { $, isPhone, reducedMotion } from './base.js';
import { showMessage } from './view.js';

const MAX_DISTANCE = 45000; // metres from the middle of Bengaluru
let watchId = null;

const keepPosition = ({ coords }) => {
  const x = (coords.longitude - 77.5929) * 108480,
    z = (12.9757 - coords.latitude) * 110640;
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
const readPosition = () =>
  new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 9000, maximumAge: 60000 }),
  );
/** The position { x, z }, or { problem } in words */
export const locate = async () => {
  if (!canLocate()) return { problem: t('Your location isn’t available. Choose a starting station.') };
  try {
    const position = keepPosition(await readPosition());
    if (!position) return { problem: t('You seem to be outside Bengaluru. Choose a starting station.') };
    keepWatching();
    showMe();
    return position;
  } catch (error) {
    if (error.code == 1)
      return { problem: t('This site may not use your location. Allow it in the browser, or choose a starting station.') };
    return { problem: t('Your location isn’t available. Choose a starting station.') };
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
