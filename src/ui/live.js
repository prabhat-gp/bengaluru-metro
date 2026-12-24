import { planner, scene, state, DAY } from '../state.js';
import { t } from '../i18n/index.js';
import { $, isPhone, morph, reducedMotion } from './base.js';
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
  MG_ROAD = { x: 1476, z: 22, d: 700, p: 0.3, a: 1.1 };
let flightId = 0;
/** While nobody does anything: a train in the open, between two stations and near the middle of the city */
export const followAnyTrain = (another) => {
  const { day, t: time } = cityTime(),
    ms = reducedMotion ? 1 : undefined;
  const [target] = planner
    .running(day, time)
    .map((train) => ({ train, position: scene.positionOf(train), info: scene.trainInfo(train) }))
    .filter(({ train, position, info }) => {
      const isSame = another && scene.following?.run == train.run;
      return position.y > HIGH && !info.at && info.eta > 28 && !isSame;
    })
    .map((found) => ({ ...found, metres: Math.hypot(found.position.x - MIDDLE.x, found.position.z - MIDDLE.z) }))
    .sort((a, b) => a.metres - b.metres);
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
    const { d, p, a } = scene.bestView(target.train, {
      distances: isPhone() ? [200, 250] : [125, 165],
      seconds: reducedMotion ? [0.1, 4] : [4.5, 9],
    });
    scene.unfollow();
    scene.follow(target.train);
    scene.goTo({ d, p, a }, ms);
  };
  fly();
};
