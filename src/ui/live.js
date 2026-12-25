import { planner, scene, state, DAY } from '../state.js';
import { t } from '../i18n/index.js';
import { $, isPhone, morph, pause, reducedMotion } from './base.js';
import { clock, dayName } from './format.js';
import { currentTrip, findTrip, tripEnds } from './trip.js';
import { cityTime, lightTick, syncClock } from './when.js';
import { showSummary, showView } from './view.js';
import { goBack } from './navigation.js';
import { drawFlatTrains } from './flat-map.js';

let ticks = 0,
  isDark = false;

const showClock = ({ day, t: time }) => {
  const count = planner.running(day, time).length,
    trains = count ? t(count == 1 ? '1 train' : '{n} trains', { n: count }) : t('no trains'),
    isOtherDay = (state.when || state.ride) && day != planner.now().day;
  morph(
    $('clock'),
    `<b class="digits">${clock(time)}</b><span class="quiet digits">${isOtherDay ? dayName(day) + ', ' : ''}${trains}</span>`,
  );
  $('back-to-now').hidden = !state.when || Boolean(state.ride);
};
const showDark = () => {
  const dark = scene.isNight;
  if (dark == isDark) return;
  isDark = dark;
  document.body.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]').content = dark ? '#12161d' : '#dfe6e4';
};
const refreshTrain = () => {
  const { following } = scene,
    isFollowing = following?.run == state.train.run;
  if (isFollowing) state.train.offset = following.offset; // moves on by a day at midnight
  const { hasEnded, nextTrain } = scene.trainInfo(state.train);
  if (hasEnded && !nextTrain) return goBack();
  if (hasEnded) {
    state.train = nextTrain; // at the end of the line it goes back as another train
    if (isFollowing) scene.follow(nextTrain, 'continue');
  }
  showView('train');
};
const refreshSummary = () => {
  const trip = currentTrip(),
    { when, editing, openStep, tripIndex } = state;
  if (trip && !when && !editing && openStep === null && !tripIndex) {
    const now = cityTime(),
      leave = (trip.day - now.day) * DAY + trip.dep - planner.leadSeconds(tripEnds()[0]);
    if (leave - now.t < -75) return findTrip(true);
  }
  showSummary();
};

/** Once a second */
export const tick = () => {
  ticks++;
  const now = state.ride && scene ? { day: scene.clock.day, t: scene.clock.t } : cityTime();
  showClock(now);
  if (scene) {
    lightTick();
    // timers rest in a background tab: catch up
    if (state.when && !state.ride && (scene.clock.day != now.day || Math.abs(scene.clock.t - now.t) > 4)) syncClock();
    showDark();
    if (state.view == 'train') refreshTrain();
    if (state.view == 'home' && scene.following && !state.activeField) {
      const { isUnderground, hasEnded } = scene.trainInfo(scene.following);
      if (isUnderground || hasEnded) followAnyTrain(true);
    }
  } else drawFlatTrains(now);
  if (state.view == 'station' && ticks % 10 == 0) showView('station');
  if (state.view == 'trip' && !state.activeField && state.result && ticks % 5 == 0) refreshSummary();
};

const HIGH = 7, // metres above the ground: on a viaduct
  MIDDLE = { x: 3200, z: 100 },
  MG_ROAD = { x: 1476, z: 22, d: 700, p: 0.3, a: 1.1 },
  CLEAR_OF_ROOF = 20, // seconds after a station
  BESIDE = { distances: [48, 60], tilts: [0.13, 0.2, 0.3, 0.45], seconds: [0, 1] }, // close to the train
  SHORTEST_SWING = 1600, // milliseconds
  LONGEST_SWING = 3800;
let flightId = 0;
// in the open, between two stations and near the middle of the city
const trainToWatch = (notThis) => {
  const { day, t: time } = cityTime();
  const [target] = planner
    .running(day, time)
    .map((train) => ({ train, position: scene.positionOf(train), info: scene.trainInfo(train) }))
    .filter(
      ({ train, position, info }) =>
        position.y > HIGH && !info.at && info.since > CLEAR_OF_ROOF && info.eta > 28 && train.run != notThis,
    )
    .map((found) => ({ ...found, metres: Math.hypot(found.position.x - MIDDLE.x, found.position.z - MIDDLE.z) }))
    .sort((a, b) => a.metres - b.metres);
  return target;
};
const viewOf = (train) => {
  const { d, p, a } = scene.bestView(train, {
    distances: isPhone() ? [200, 250] : [125, 165],
    seconds: reducedMotion ? [0.1, 4] : [4.5, 9],
  });
  return { d, p, a };
};
/** While nobody does anything: flies to a train and follows it */
export const followAnyTrain = (another) => {
  const target = trainToWatch(another && scene.following?.run),
    ms = reducedMotion ? 1 : undefined;
  if (!target) {
    scene.unfollow();
    return scene.goTo(MG_ROAD, ms);
  }
  const id = ++flightId,
    started = Date.now(),
    { touched } = scene,
    { x, z } = target.position;
  const fly = () => {
    const isTyping = state.activeField && scene.following;
    if (id != flightId || state.view != 'home' || isTyping || scene.touched != touched) return;
    if (scene.loadCityAround(x, z, 700) && Date.now() - started < 2600) return setTimeout(fly, 120); // its houses are loading
    const view = viewOf(target.train);
    scene.unfollow();
    scene.follow(target.train);
    scene.goTo(view, ms);
  };
  fly();
};
/** The houses around the train that startAtTrain will show */
export const loadFirstHouses = () => {
  const position = trainToWatch()?.position;
  if (position) scene.loadCityAround(position.x, position.z, 700);
};
/** Puts the view close to a train, at once. Gives the function that swings it out from there, in so many milliseconds */
export const startAtTrain = async () => {
  const target = trainToWatch(),
    started = Date.now();
  let from = { ...MG_ROAD, d: 1500, p: 0.2, a: MG_ROAD.a - 0.8 },
    to = MG_ROAD;
  if (target) {
    const { x, z } = target.position;
    while (scene.loadCityAround(x, z, 700) && Date.now() - started < 1200) {
      scene.buildCity();
      await pause(0);
    }
    to = viewOf(target.train);
    const { a, p, d } = scene.bestView(target.train, { ...BESIDE, near: { a: Math.sign(to.a) * 0.42, p: 0.13 } });
    from = { a, p, d };
    scene.follow(target.train);
    scene.following.share = 1; // there already
  }
  scene.goTo(from, 1);
  const { touched } = scene;
  return (ms) => {
    if (state.view != 'home' || scene.touched != touched) return;
    scene.goTo(to, Math.max(SHORTEST_SWING, Math.min(ms, LONGEST_SWING)));
  };
};
