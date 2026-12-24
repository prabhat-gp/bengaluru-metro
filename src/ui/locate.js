/* Where the person is: a blue dot on the map, and a starting point. The position stays on the device. */
import { M, st } from '../state.js';
import { t } from '../i18n/index.js';
import { $, phone, still } from './base.js';

const EDGE = 45000; // metres from the middle of Bengaluru
let watch = null;

const read = (p) => {
  const x = (p.coords.longitude - 77.5929) * 108480,
    z = -(p.coords.latitude - 12.9757) * 110640;
  if (Math.hypot(x, z) > EDGE) return null;
  return (st.me = { x, z, r: Math.min(1500, p.coords.accuracy || 30) });
};
export const showMe = () => {
  M?.me(st.me);
  $('loc').setAttribute('aria-pressed', !!st.me);
};
// browsers tell the position only to pages that come over https (or from this computer)
export const canLocate = () => !!navigator.geolocation && isSecureContext;
// asks the device. Answers {x, z}, or {why: what to tell}
export const locate = () =>
  new Promise((ok) => {
    if (!canLocate()) return ok({ why: t('Your location isn’t available. Choose a starting station.') });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const q = read(p);
        if (!q) return ok({ why: t('You seem to be outside Bengaluru. Choose a starting station.') });
        // from now on the dot follows
        if (watch === null)
          watch = navigator.geolocation.watchPosition(
            (p) => {
              if (read(p)) showMe();
            },
            () => {},
            { maximumAge: 15000 },
          );
        showMe();
        ok(q);
      },
      (e) =>
        ok({
          why:
            e.code == 1
              ? t('This site may not use your location. Allow it in the browser, or choose a starting station.')
              : t('Your location isn’t available. Choose a starting station.'),
        }),
      { timeout: 9000, maximumAge: 60000 },
    );
  });
// the button on the map: go and look where I am
export const whereAmI = async (say) => {
  if (!M) return;
  M.poke();
  const at = [st.v, M.touched];
  $('loc').classList.add('wait');
  const p = await locate();
  $('loc').classList.remove('wait');
  if (p.x === undefined) return say(p.why);
  if (st.v != at[0] || M.touched != at[1]) return; // looking at something else by now: the dot is enough
  M.unfollow();
  M.poke();
  M.cut = 0;
  M.goTo({ x: p.x, z: p.z, d: phone() ? 1500 : 1200, p: 0.8, a: 0 }, still ? 1 : undefined);
};
