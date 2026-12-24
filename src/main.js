/* Starts the app: first the planner with a flat map, which is ready at once, then the 3D city over it. */
import '@fontsource-variable/anek-latin';
import '@fontsource-variable/anek-kannada';
import '@fontsource-variable/anek-devanagari';
import './styles/rupee.css';
import { loadFirst, loadNames, loadScene, loadLater, file } from './core/data.js';
import { makePlanner } from './core/planner.js';
import { P, M, st, setData, setScene } from './state.js';
import { t, lang, LANGS, setLang, addNames, addStations } from './i18n/index.js';
import { $, phone, still, keep } from './ui/base.js';
import { start, show, toast, openStation, openTrain, openFut, arrive, words, nameMap, tick } from './app.js';
import * as app from './app.js';
import { layout, raise, covered, panelBox } from './ui/sheet.js';
import { pop, syncClock } from './ui/when.js';
import { showMe } from './ui/locate.js';
import { find } from './ui/trip.js';
import * as rideUi from './ui/ride.js';
import { flat, drawFlat, flatRoute } from './flat/map.js';

const later = {}; // the shapes of walks and bus rides, filled in once they have loaded

// the language: the one in the address, the one chosen before, or the first of the browser's that the app speaks
const speaks = [new URLSearchParams(location.search).get('lang'), keep('lang'), ...(navigator.languages || [])]
  .map((l) => (l || '').slice(0, 2).toLowerCase())
  .find((l) => LANGS.some(([k]) => k == l));
const talk = setLang(speaks).catch(() => {}); // didn't load: English

// without the timetable nothing works: say so, and try again when somebody asks for it or the network is back
const askAgain = () =>
  new Promise((ok) => {
    const off = (v) => ($('tabs').hidden = $('plan').hidden = $('load').hidden = v),
      go = () => {
        window.removeEventListener('online', go);
        off(false);
        $('out').innerHTML = '';
        ok();
      };
    off(true);
    $('out').innerHTML =
      `<p class="note" role="alert">${t('The timetable didn’t load. Check your connection.')}</p><div class="bs"><button class="btn">${t('Try again')}</button></div>`;
    $('out').querySelector('button').onclick = go;
    addEventListener('online', go);
    raise('mid');
  });
let first = null;
while (!first)
  try {
    first = await loadFirst();
  } catch (e) {
    console.warn('Not loaded:', e.message);
    await talk;
    await askAgain();
  }
setData(first.net, makePlanner(first.net, first.buses, later));
addStations(P.S);
await talk;
words();
start();

const names = loadNames().then((l) => {
  addNames(l);
  P.addNames(l);
  if (lang != 'en' && st.v == 'trip' && !st.act) show('trip');
  return l;
});
names.catch(() => {}); // they stay English

// walks along the streets: draw the trip on the screen again with them
loadLater(later).then(
  () => {
    if (st.v == 'trip' && st.res && !st.act && st.open === null) find('same');
  },
  () => {},
);

async function city() {
  const g = document.createElement('canvas').getContext('webgl2');
  if (!g) throw new Error('no WebGL 2');
  g.getExtension('WEBGL_lose_context')?.loseContext();
  const [{ makeScene }, data, list] = await Promise.all([import('./scene/index.js'), loadScene(), names.catch(() => [])]);
  const fonts = Promise.all(
    [
      ['Latin', 'A'],
      ['Kannada', 'ಕ'],
    ].map(([f, letter]) => document.fonts?.load(`600 20px "Anek ${f} Variable"`, letter)),
  ).catch(() => {});
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
  const m = makeScene($('view'), $('labels'), { ...first, ...data, names: list }, P, { file });
  await new Promise((ok) => {
    m.on.land = ok; // the ground has arrived
    setTimeout(ok, 6000);
  });
  setScene(m);
  m.on.avoid = covered;
  m.on.pick = (r) => {
    pop(0);
    if (st.v == 'ride' || !r) return;
    if (r.station !== undefined) openStation(r.station);
    else if (r.future !== undefined) openFut(r.future);
    else if (r.train) openTrain(r.train);
  };
  layout();
  // start exactly over the flat map, so one fades into the other
  const r = $('flat').getBoundingClientRect(),
    [x, z, w, h] = flat.box,
    k = Math.max(w / r.width, h / r.height),
    { shift, shiftY } = m.K.cs;
  Object.assign(m.view, {
    x: x + (innerWidth * (0.5 + shift) - r.left - r.width / 2) * k,
    z: z + (innerHeight * (0.5 - shiftY) - r.top - r.height / 2) * k,
    a: 0,
    p: 1.568,
    d: (k * innerHeight) / 0.7677,
  });
  m.far = m.view.d;
  syncClock();
  m.snapLight();
  m.aside(shift, shiftY, true);
  await nameMap();
  fonts.then(() => m.reword()); // when they came late: the names have another width with them
  await m.ready();
  m.start();
  document.body.classList.add('city');
  $('ctl').hidden = $('cmp').hidden = $('loc').hidden = false;
  let turned = 9;
  m.on.frame = () => {
    const a = m.heading();
    if (Math.abs(a - turned) < 0.004) return;
    turned = a;
    $('cmp').style.setProperty('--h', a.toFixed(3) + 'rad');
  };
  setTimeout(() => ($('flat').style.display = 'none'), 1000);
  setTimeout(() => $('src').classList.add('fold'), 6500); // small screens: the credits fold away to an i, as the rules of OpenStreetMap allow after five seconds
  if (st.me) showMe();
  tick();
  if (st.v == 'home') {
    m.on.loose = 1;
    m.on.drift = !still;
    layout();
    const seen = m.touched,
      wait = (ms) => new Promise((ok) => setTimeout(ok, still ? 0 : ms));
    // the first flight starts when all it needs is ready
    Promise.all([wait(2400), Promise.race([m.warm(), wait(5000)])]).then(() => {
      if (st.v == 'home' && !m.following && m.touched == seen) arrive(); // not when someone is already looking around
    });
  } else {
    show(st.v, true);
    m.warm();
  }
}

setTimeout(async () => {
  try {
    await city();
    window.ready = 1;
  } catch (e) {
    console.warn('3D view not started:', e.message);
    window.ready = -1;
    M?.stop();
    setScene(null);
    drawFlat(1);
    flatRoute();
    $('load').classList.add('x');
    toast(t('Showing the flat map: 3D isn’t available here'));
  }
}, 30);

// The next time the app also opens without network. Only in the built version, and only once everything else is there.
const keepOffline = async () => {
  await navigator.serviceWorker.register('sw.js');
  const { active } = await navigator.serviceWorker.ready;
  active.postMessage(performance.getEntriesByType('resource').map((r) => r.name));
};
if (import.meta.env.PROD && navigator.serviceWorker) setTimeout(() => keepOffline().catch(() => {}), 9000);

if (import.meta.env.DEV) {
  // for tests and for looking around in the console
  window.App = { ...app, ...rideUi, st, P, find, panelBox, phone };
  Object.defineProperty(window, 'M', { get: () => M });
}
