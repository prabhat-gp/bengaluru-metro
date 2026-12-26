import { network, planner, scene, state } from './state.js';
import { $, isPhone, morph, reducedMotion } from './ui/base.js';
import { icons } from './ui/icons.js';
import { clock } from './ui/format.js';
import { currentTrip, routeLegs, selectWay, stationEnd } from './ui/trip.js';
import { openLevel, showView } from './ui/view.js';
import { sampleTrip, showRushHour } from './ui/home.js';
import { chooseSuggestion, makeSearch, setEnd } from './ui/search.js';
import { pickWhenMode, readWhenFields, setLight, setWhen, showTimePopup, syncClock } from './ui/when.js';
import { stationRows } from './ui/stations.js';
import {
  chooseTripExit,
  goBack,
  goHome,
  openFromAddress,
  openFutureLine,
  openFutureLines,
  openStation,
  openTab,
  pickExit,
  planFromStation,
  toggleLine,
  toggleStep,
} from './ui/navigation.js';
import {
  boardFirstTrain,
  endRide,
  lookRide,
  nextSpeed,
  rideTick,
  rideTo,
  setDriverView,
  skipStop,
  startRide,
  togglePause,
} from './ui/ride.js';
import { lookAtCity, lookFutureLine, lookLine, lookTrip, markTripTrains, refit } from './ui/look.js';
import { getLevel, layout, makeSheet, raise, setLevel } from './ui/sheet.js';
import { whereAmI } from './ui/locate.js';
import { makeCameraControls, pickCamera, showCameraPopup, switchMetro, startTour } from './ui/camera.js';
import { changeLanguage, showLanguages } from './ui/language.js';
import { tick } from './ui/live.js';
import { drawFlatMap, drawFlatRoute } from './ui/flat-map.js';

const showAbout = () => {
  $('about').showModal();
  $('about').scrollTop = 0;
};
const editTrip = (whenOpen) => {
  state.editing = true;
  if (whenOpen) state.whenOpen = true;
  showView('trip');
  setLevel('mid');
};

// buttons with data-action
const ACTIONS = {
  back: goBack,
  sample: sampleTrip,
  rushHour: showRushHour,
  ask: () => {
    state.activeField = 'to';
    showView('home');
    $('to').focus();
  },
  askWhen: () => {
    state.whenOpen = true;
    showView('home', true);
  },
  cancel: () => {
    state.activeField = state.locatingField = null;
    state.whenOpen = state.editing = false;
    document.activeElement?.blur?.();
    if (state.result) showView('trip', true);
    else goHome();
  },
  when: () => {
    state.whenOpen = !state.whenOpen;
    showView(state.view);
  },
  live: () => {
    setWhen('now');
    showTimePopup(false);
    tick();
  },
  edit: () => editTrip(false),
  editWhen: () => editTrip(true),
  steps: () => raise('full'),
  exits: chooseTripExit,
  fromHere: () => planFromStation('from'),
  toHere: () => planFromStation('to'),

  ride: startRide,
  getIn: boardFirstTrain,
  skip: skipStop,
  pause: togglePause,
  speed: nextSpeed,
  endRide: () => endRide(),

  about: showAbout,
  metro: switchMetro,
  closeAbout: () => $('about').close(),
};

const pickDeparture = (index) => {
  state.tripIndex = index;
  state.openStep = null;
  syncClock();
  showView('trip');
  if (!scene) return;
  scene.setRoute(routeLegs(currentTrip()));
  markTripTrains();
};
const pickWay = (index) => {
  selectWay(index);
  state.openStep = null;
  showView('trip', true);
};
const pickLight = (mode) => {
  setLight(mode);
  showTimePopup(true);
  setTimeout(tick, 900);
};
const lookAtFutureStation = (index) => {
  const [, x, z] = network.fut[state.futureIndex].st[index];
  scene?.goTo({ x, z, d: 2600, p: 0.75, a: 0 }, reducedMotion ? 1 : undefined);
};

// what a button does, by its data attribute
const BUTTONS = {
  action: (name) => ACTIONS[name](),
  tab: openTab,
  line: toggleLine,
  suggestion: (index) => chooseSuggestion(state.activeField || 'to', state.suggestions[+index]),
  to: (id) => setEnd('to', stationEnd(planner.byId[id])),
  station: (index) => openStation(+index),
  step: (index) => toggleStep(+index),
  when: pickWhenMode,
  lang: (code) => {
    showLanguages(false);
    changeLanguage(code);
  },
  departure: (index) => pickDeparture(+index),
  way: (index) => pickWay(+index),
  year: (year) => openFutureLines(+year),
  future: (index) => openFutureLine(+index),
  futureStation: (index) => lookAtFutureStation(+index),
  stop: (stop) => rideTo(...stop.split(',').map(Number)),
  cab: (isOn) => {
    setDriverView(isOn == '1');
    if (state.view == 'train') showView('train');
  },
  light: pickLight,
  camera: pickCamera,
  sight: (index) => startTour(+index),
};
const onClick = ({ target }) => {
  if (!target.closest('#time-popup,#time-button')) showTimePopup(false);
  if (!target.closest('#camera-popup,#camera-button')) showCameraPopup(false);
  if (!target.closest('#language-popup,#language-button')) showLanguages(false);
  const stationOnMap = target.closest('#flat-map [data-station]'),
    exit = target.closest('[data-exit]'),
    button = target.closest('button');
  if (stationOnMap) return openStation(+stationOnMap.dataset.station);
  if (exit) return pickExit(+exit.dataset.exit);
  if (!button) {
    if (isPhone() && getLevel() == 'low' && target.closest('#summary')) raise('full');
    return;
  }
  const name = Object.keys(BUTTONS).find((key) => key in button.dataset);
  if (name) BUTTONS[name](button.dataset[name]);
};

const showAll = () => {
  const { view, futureIndex } = state;
  if (view == 'trip') return lookTrip(900);
  if (!scene) return;
  if (view == 'train') goBack();
  else if (view == 'stations') lookLine(1200);
  else if (view == 'line') lookFutureLine(futureIndex, 900);
  else if (view == 'ride') lookRide(900);
  else {
    scene.unfollow();
    scene.poke();
    lookAtCity(1500);
  }
};
const turnNorth = () => {
  if (!scene) return;
  scene.release();
  scene.poke();
  scene.goTo({ a: 0 }, 600);
};

const listenToMapButtons = () => {
  $('time-button').onclick = () => showTimePopup($('time-popup').hidden);
  $('back-to-now').onclick = ACTIONS.live;
  $('language-button').onclick = () => showLanguages($('language-popup').hidden);
  $('zoom-in').onclick = () => scene?.glide(0.55);
  $('zoom-out').onclick = () => scene?.glide(1.8);
  $('locate').onclick = whereAmI;
  $('compass').onclick = turnNorth;
  $('show-all').onclick = showAll;
  $('time-popup').addEventListener('input', ({ target }) => {
    if (target.id != 'time-slider') return;
    const seconds = +target.value * 60;
    $('time-shown').textContent = clock(seconds);
    $('time-live').hidden = false;
    setWhen(state.when?.by ? 'by' : 'at', +target.dataset.day, seconds);
    tick();
  });
};
const listenToFields = () => {
  const page = $('page'),
    when = $('when');
  page.addEventListener('input', ({ target }) => {
    if (target.id != 'station-search') return;
    state.query = target.value;
    morph($('station-list'), stationRows(state.query));
    layout();
  });
  page.addEventListener('focusin', ({ target }) => {
    if (target.id == 'station-search' && isPhone()) setLevel('full');
  });
  page.addEventListener('keydown', ({ target, key }) => {
    if (target.id == 'station-search' && key == 'Enter' && state.query.trim())
      $('station-list').querySelector('[data-station]')?.click();
  });
  when.addEventListener('change', ({ target }) => {
    if (target.id == 'when-day' || target.id == 'when-time') readWhenFields();
  });
  when.addEventListener('focusout', ({ target }) => {
    if (target.id == 'when-time' && !target.value) setTimeout(() => showView(state.view)); // left empty: the old time comes back
  });
};
const stopTyping = ({ target }) => {
  if (!state.activeField || target.closest('#panel')) return;
  state.activeField = null;
  document.activeElement?.blur?.();
  showView(state.result ? 'trip' : 'home');
};
const onEscape = ({ key }) => {
  if (key != 'Escape' || $('about').open) return;
  if (!$('time-popup').hidden) showTimePopup(false);
  else if (!$('language-popup').hidden) showLanguages(false);
  else if (state.view != 'home') goBack();
};

let lastWidth = innerWidth;
const onResize = () => {
  const isTurned = innerWidth != lastWidth;
  lastWidth = innerWidth;
  if (!scene) {
    drawFlatMap();
    drawFlatRoute();
  }
  if (state.view != 'ride') showView(state.view);
  if (isTurned && isPhone()) setLevel(openLevel(state.view));
  layout();
  if (isTurned) setTimeout(() => refit(700), 400);
};
const onNewAddress = () => {
  if (state.ride) endRide(true);
  state.stationIndex = state.train = state.activeField = null;
  scene?.unfollow();
  openFromAddress();
};

const BUTTON_ICONS = {
  'zoom-in': 'plus',
  'zoom-out': 'minus',
  'show-all': 'all',
  locate: 'me',
  swap: 'swap',
  cancel: 'back',
  'clear-from': 'x',
  'clear-to': 'x',
};
const drawIcons = () => {
  for (const [id, icon] of Object.entries(BUTTON_ICONS)) $(id).innerHTML = icons[icon];
  for (const button of $('tabs').children) button.insertAdjacentHTML('afterbegin', icons[button.dataset.tab]);
  $('back-to-now').insertAdjacentHTML('afterbegin', icons.undo);
};

export function startApp() {
  drawIcons();
  document.addEventListener('click', onClick);
  document.addEventListener('pointerdown', stopTyping);
  document.addEventListener('keydown', onEscape);
  makeSearch();
  makeCameraControls();
  makeSheet();
  listenToFields();
  listenToMapButtons();
  addEventListener('resize', onResize);
  addEventListener('hashchange', onNewAddress);
  new ResizeObserver(layout).observe($('panel'));

  drawFlatMap();
  if (!openFromAddress()) showView('home', true);
  if (isPhone() || innerHeight > innerWidth) drawFlatMap(); // the panel has its size now
  tick();
  setInterval(tick, 1000);
  setInterval(() => {
    if (state.view == 'ride') rideTick();
  }, 250);
}
