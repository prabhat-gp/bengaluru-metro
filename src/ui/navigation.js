import { planner, stations, scene, state } from '../state.js';
import { $, isPhone, isSmall, reducedMotion, replaceAddress } from './base.js';
import { placeEnd, stationEnd, findTrip, tripEnds } from './trip.js';
import { tripSteps } from './steps.js';
import { syncClock } from './when.js';
import { showView } from './view.js';
import { drawRide, endRide } from './ride.js';
import { setEnd } from './search.js';
import { getLevel, setLevel } from './sheet.js';
import { exitTags, lookAtCity, lookExit, lookFutureLine, lookLine, lookStation, lookStep, lookTrip, lookWalk } from './look.js';

export const goHome = () => {
  Object.assign(state, {
    from: null,
    to: null,
    result: null,
    direct: null,
    stationIndex: null,
    train: null,
    activeField: null,
    locatingField: null,
  });
  replaceAddress(location.pathname + location.search);
  syncClock();
  showView('home', true);
  if (scene && !scene.following) lookAtCity();
};
export const openTab = (tab) => {
  state.activeField = null;
  if (state.ride) endRide(true);
  scene?.unfollow();
  state.stationIndex = state.train = null;
  if (tab == 'future') openFutureLines(state.futureYear);
  else if (tab == 'stations') {
    state.query = '';
    showView('stations', true);
  } else if (state.result) showView('trip', true);
  else {
    showView('home', true);
    lookAtCity();
  }
};
export const goBack = () => {
  const { view, previousView } = state;
  if (view == 'ride') return endRide();
  scene?.unfollow();
  if (view == 'trip') return goHome();
  if (view == 'line') return openFutureLines(state.futureYear);
  const target = view == 'station' || view == 'train' ? previousView : 'home';
  state.stationIndex = state.train = null;
  state.exitKey = null;
  if (target == 'stations') showView('stations', true);
  else if (target == 'future') openFutureLines(state.futureYear);
  else if (target == 'line') openFutureLine(state.futureIndex);
  else if (state.result) showView('trip', true);
  else if (view == 'home') goHome();
  else {
    showView('home', true);
    lookAtCity();
  }
};

const rememberView = () => {
  if (state.view != 'station' && state.view != 'train') state.previousView = state.view;
};
export const openStation = (index) => {
  rememberView();
  state.stationIndex = index;
  state.train = null;
  state.exitKey = null;
  state.activeField = null;
  showView('station', true);
  if (scene) lookStation(index);
};
export const openTrain = (train) => {
  if (!scene) return;
  rememberView();
  state.train = train;
  state.stationIndex = null;
  showView('train', true);
  scene.follow(train);
  scene.goTo({ d: 95, p: 0.24, a: 0.55 }, reducedMotion ? 1 : undefined);
};
export const openFutureLines = (year) => {
  state.futureYear = year;
  state.futureIndex = null;
  scene?.unfollow();
  showView('future', true);
  lookAtCity();
};
export const openFutureLine = (index) => {
  state.futureIndex = index;
  showView('line', true);
  lookFutureLine(index);
};
export const toggleLine = (id) => {
  state.lineId = state.lineId == id ? null : id;
  lookLine();
  showView('stations');
  if (!state.lineId) return;
  const scroll = { block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' };
  requestAnimationFrame(() => document.querySelector(`[data-line="${id}"]`)?.scrollIntoView(scroll));
};
export const planFromStation = (field) => {
  const station = stations[state.stationIndex];
  state.stationIndex = state.result = null;
  setEnd(field, stationEnd(station));
};

const scrollToOpenStep = () => {
  const scroll = () => {
    const step = $('page').querySelector('[data-step][aria-expanded=true]')?.parentElement,
      body = $('scroller');
    if (!step) return;
    if (!isSmall()) return step.scrollIntoView({ block: 'nearest' });
    body.scrollTop += step.getBoundingClientRect().top - body.getBoundingClientRect().top - 4;
  };
  scroll();
  if (isPhone()) setTimeout(scroll, 330); // again once the panel has moved
};
export const toggleStep = (index) => {
  const isOpen = state.openStep == index;
  state.openStep = isOpen ? null : index;
  if (isPhone() && !isOpen) setLevel('mid');
  showView('trip');
  if (isOpen) return lookTrip();
  lookStep(tripSteps()[index].look);
  if (isSmall()) scrollToOpenStep();
};
export const chooseTripExit = () => {
  state.openStep = tripSteps().length - 1;
  if (isPhone()) setLevel('mid');
  showView('trip');
  lookWalk('egress');
  scrollToOpenStep();
};
export const pickExit = (key) => {
  const exit = planner.exit(key),
    { view, ride, result, to } = state;
  if (!exit || (view == 'ride' && ride.stage == 'go')) return;
  if (view == 'station') {
    state.exitKey = key;
    if (scene) {
      scene.cutaway = false;
      scene.showExit(exit);
      scene.setTags(exitTags(exit.station, key));
      lookExit(exit, stations[exit.station]);
    }
    return showView('station');
  }
  if (!result) return;
  const which = tripEnds()[1].station.i == exit.station ? 'egress' : 'access';
  if (which == 'egress' && !to.isPlace) state.exitKey = key;
  if (view == 'trip') {
    const index = tripSteps().findIndex((step) => step.look?.walk == which);
    if (index >= 0) state.openStep = index;
    if (isPhone() && getLevel() == 'full') setLevel('mid');
  }
  lookWalk(which);
  if (view == 'ride') return drawRide();
  showView(view);
  if (!isPhone() || getLevel() != 'low') scrollToOpenStep();
};

// #from=ETCT&to=p:Church Street, #stations or #future
const endFromLink = (text) => {
  if (!text) return null;
  if (Object.hasOwn(planner.byId, text)) return stationEnd(planner.byId[text]);
  if (!text.startsWith('p:')) return null;
  const name = text.slice(2),
    found = planner.search(name, 12),
    entry = found.find(({ kind, name: other }) => kind == 'place' && other == name) || found[0];
  if (!entry) return null;
  return entry.kind == 'station' ? stationEnd(entry.station) : placeEnd(entry);
};
export const openFromAddress = () => {
  const params = new URLSearchParams(location.hash.slice(1)),
    from = endFromLink(params.get('from')),
    to = endFromLink(params.get('to'));
  if (from || to) {
    Object.assign(state, { from, to, result: null, locatingField: null });
    if (from && to) findTrip();
    else showView('home', true);
  } else if (location.hash == '#stations') showView('stations', true);
  else if (location.hash == '#future') openFutureLines(state.futureYear);
  else return false;
  return true;
};
