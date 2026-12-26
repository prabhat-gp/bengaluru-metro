import '@fontsource-variable/anek-latin';
import '@fontsource-variable/anek-devanagari';
import './styles/rupee.css';
import { CITY } from './core/city.js';
import { loadFirst, loadNames, loadScene, loadLater, dataUrl } from './core/data.js';
import { makePlanner } from './metro/planner.js';
import { planner, scene, state, setData, setScene } from './state.js';
import { t, lang, LANGS, setLang, addNames, addStations } from './i18n/index.js';
import { $, reducedMotion, remember, pause } from './ui/base.js';
import { startApp } from './app.js';
import { showToast, showView } from './ui/view.js';
import { openFutureLine, openStation, openTrain } from './ui/navigation.js';
import { followAnyTrain, loadFirstHouses, startAtTrain, tick } from './ui/live.js';
import { applyLanguage, nameMapLabels } from './ui/language.js';
import { layout, raise, isCovered } from './ui/sheet.js';
import { showTimePopup, syncClock } from './ui/when.js';
import { showMe } from './ui/locate.js';
import { findTrip } from './ui/trip.js';
import { countVisits } from './ui/visits.js';
import { endIntro, isIntroOn, openSky, playIntro, prepareCity } from './ui/intro.js';
import { flatMap, drawFlatMap, drawFlatRoute } from './ui/flat-map.js';

const SOON = 2100; // milliseconds since the page was opened: until then the city may wait for its details
const lateData = {}; // the paths on the map: the planner works without them

const preferredLanguage = () => {
  const wishes = [new URLSearchParams(location.search).get('lang'), remember('lang'), ...(navigator.languages || [])],
    codes = wishes.map((wish) => (wish || '').slice(0, 2).toLowerCase());
  return codes.find((code) => LANGS.some(([known]) => known == code));
};

const askToRetry = () =>
  new Promise((resolve) => {
    const showProblem = (isVisible) => {
      for (const id of ['tabs', 'form', 'loading']) $(id).hidden = isVisible;
    };
    const retry = () => {
      removeEventListener('online', retry);
      showProblem(false);
      $('page').innerHTML = '';
      resolve();
    };
    showProblem(true);
    $('page').innerHTML =
      `<p class="note" role="alert">${t('The timetable didn’t load. Check your connection.')}</p>` +
      `<div class="buttons"><button class="btn">${t('Try again')}</button></div>`;
    $('page').querySelector('button').onclick = retry;
    addEventListener('online', retry);
    raise('mid');
  });
const loadData = async () => {
  for (;;)
    try {
      return await loadFirst();
    } catch (error) {
      console.warn('Not loaded:', error.message);
      await languageReady;
      await askToRetry();
    }
};

// at once, not when the city is started: this takes longest. If it fails, startCity tries again
const loadCity = () => Promise.all([import('./world.js'), loadScene()]),
  cityFiles = loadCity();
cityFiles.catch(() => {});

const languageReady = setLang(preferredLanguage()).catch(() => {});
const { net, buses } = await loadData();
setData(net, makePlanner(net, buses, lateData));
addStations(planner.stations);
await languageReady;
document.title = CITY.title;
$('tabs').querySelector('[data-tab=future]').hidden = !net.fut.length;
applyLanguage();
const introReady = playIntro().catch(endIntro); // the city does without it
startApp();
setTimeout(() => $('credits').classList.add('folded'), 5000); // OpenStreetMap allows this after five seconds. The i button has the rest

const namesReady = loadNames().then((names) => {
  addNames(names);
  planner.addNames(names);
  if (lang != 'en' && state.view == 'trip' && !state.activeField) showView('trip');
  return names;
});
namesReady.catch(() => {});
loadLater(lateData).then(
  () => {
    if (state.view == 'trip' && state.result && !state.activeField && state.openStep === null) findTrip(true, true);
  },
  () => {},
);

const checkWebGl = () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw new Error('no WebGL 2');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
};
const loadMapFonts = () => {
  const load = (family, letter) => document.fonts?.load(`600 20px "Anek ${family} Variable"`, letter);
  return Promise.all([load('Latin', 'A'), load(CITY.script.family, CITY.script.letter)]).catch(() => {});
};
const onPick = (pick) => {
  showTimePopup(false);
  if (state.view == 'ride' || !pick) return;
  if (pick.station !== undefined) openStation(pick.station);
  else if (pick.future !== undefined) openFutureLine(pick.future);
  else if (pick.train) openTrain(pick.train);
};
// the city starts with the view of the flat map, so one fades into the other
const matchFlatMap = (city) => {
  const box = $('flat-map').getBoundingClientRect(),
    [x, z, width, height] = flatMap.box,
    scale = Math.max(width / box.width, height / box.height),
    { shiftX, shiftY } = city;
  Object.assign(city.view, {
    x: x + (innerWidth * (0.5 + shiftX) - box.left - box.width / 2) * scale,
    z: z + (innerHeight * (0.5 - shiftY) - box.top - box.height / 2) * scale,
    a: 0,
    p: 1.568,
    d: (scale * innerHeight) / 0.7677,
  });
  city.maxDistance = city.view.d;
  city.shiftMiddle(shiftX, shiftY, true);
};
const keepCompass = (city) => {
  let shown = Infinity;
  city.on.frame = () => {
    const heading = city.heading();
    if (Math.abs(heading - shown) < 0.004) return;
    shown = heading;
    $('compass').style.setProperty('--heading', heading.toFixed(3) + 'rad');
  };
};
const showCity = () => {
  document.body.classList.add('city-ready');
  for (const id of ['zoom-buttons', 'compass', 'locate']) $(id).hidden = false;
  setTimeout(() => ($('flat-map').style.display = 'none'), 1000);
};
const flyIntoCity = async (city, swingOut) => {
  if (state.view != 'home') {
    city.title.letGo();
    showView(state.view, true);
    return city.warm();
  }
  city.releaseOnDrag = true;
  city.isFilming = !reducedMotion;
  if (swingOut) {
    const isWarm = city.warm(); // its details come in while the title is still there
    swingOut(await openSky());
    return isWarm;
  }
  layout();
  const { touched } = city,
    wait = (ms) => pause(reducedMotion ? 0 : ms);
  await Promise.all([wait(2400), Promise.race([city.warm(), wait(5000)])]);
  if (state.view == 'home' && !city.following && city.touched == touched) followAnyTrain();
};

async function startCity() {
  checkWebGl();
  const [[{ makeScene }, data], names] = await Promise.all([cityFiles.catch(loadCity), namesReady.catch(() => [])]),
    fonts = loadMapFonts();
  await Promise.race([fonts, pause(1500)]);
  await introReady; // building the city holds the page up
  const city = makeScene($('view'), $('labels'), { net, ...data, names }, planner, dataUrl);
  setScene(city);
  if (isIntroOn() && state.view == 'home') loadFirstHouses();
  await Promise.race([new Promise((resolve) => (city.on.land = resolve)), pause(6000)]);
  city.on.avoid = isCovered;
  city.on.pick = onPick;
  layout();
  matchFlatMap(city);
  syncClock();
  city.snapLight();
  await nameMapLabels();
  fonts.then(() => city.renameLabels()); // label widths change with the fonts
  const swingOut = isIntroOn() && state.view == 'home' && (await startAtTrain());
  if (isIntroOn()) prepareCity();
  await city.ready(SOON);
  city.start();
  keepCompass(city);
  showCity();
  if (state.position) showMe();
  tick();
  flyIntoCity(city, swingOut);
}
const stayFlat = (error) => {
  console.warn('3D view not started:', import.meta.env.DEV ? error.stack : error.message);
  endIntro();
  scene?.stop();
  setScene(null);
  state.city = 'off';
  drawFlatMap(true);
  drawFlatRoute();
  $('loading').classList.add('gone');
  showToast(t('Showing the flat map: 3D isn’t available here'));
};
setTimeout(async () => {
  try {
    await startCity();
    state.city = 'on';
  } catch (error) {
    stayFlat(error);
  }
}, 30);

const keepOffline = async () => {
  await navigator.serviceWorker.register('sw.js');
  const { active } = await navigator.serviceWorker.ready;
  active.postMessage(performance.getEntriesByType('resource').map((entry) => entry.name));
};
setTimeout(countVisits, 3000); // after the first rush
if (import.meta.env.PROD && navigator.serviceWorker) setTimeout(() => keepOffline().catch(() => {}), 9000);
