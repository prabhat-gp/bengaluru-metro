import { planner, scene, state, DAY } from '../state.js';
import { $, isPhone, morph, reducedMotion } from './base.js';
import { currentTrip, routeLegs, tripEnds } from './trip.js';
import { rideHtml } from './ride-bar.js';
import { lookChange, lookWalk } from './look.js';
import { layout } from './sheet.js';
import { syncClock } from './when.js';
import { showView } from './view.js';

const SPEEDS = [1, 10, 30],
  FAST = 10,
  CHANGE_TIME = 12000; // ms until the next train is boarded by itself

export const drawRide = () => {
  if (!state.ride) return;
  const bar = $('ride'),
    before = bar.hidden ? 0 : bar.offsetHeight;
  bar.hidden = false;
  morph(bar, rideHtml());
  if (Math.abs(bar.offsetHeight - before) > 3) layout();
};

const currentTrain = ({ trip, legIndex, dayOffset }) => ({ run: trip.legs[legIndex].run, offset: dayOffset });
const setPace = ({ stage, paused, speed }) => {
  scene.clock.speed = stage == 'go' ? (paused ? 0 : speed) : 1;
};
// seconds: after midnight of the day of the trip
const setRideTime = (ride, seconds) => {
  const days = Math.floor(seconds / DAY);
  ride.dayOffset = days * DAY;
  ride.now = seconds;
  scene.setTime(ride.trip.day + days, seconds - ride.dayOffset);
  setPace(ride);
};

/** Back to the view that belongs to the stage of the ride */
export const lookRide = (ms) => {
  const { ride } = state,
    { trip, legIndex, stage } = ride;
  if (stage == 'change') return lookChange(trip.legs[legIndex], trip.legs[legIndex + 1], ms);
  if (stage != 'go') return lookWalk(stage == 'in' ? 'access' : 'egress', ms);
  if (!scene.following) scene.follow(currentTrain(ride));
  scene.isRiding = true;
  // from a side where no house is in the way, now and over the next seconds
  const { d, p, a } = scene.bestView(scene.following, {
    distances: isPhone() ? [140, 170] : [100, 120],
    tilts: [0.2, 0.3, 0.42, 0.56],
    seconds: ride.speed > FAST / 2 ? [0.1, 0.6, 1.2] : [1, 5],
  });
  scene.goTo({ d, p, a }, reducedMotion ? 1 : ms);
};
const startLeg = (index) => {
  const { ride } = state,
    { legs } = ride.trip;
  ride.legIndex = index;
  ride.stage = 'go';
  scene.showExit(null);
  scene.setWalks(null);
  scene.setTags(null);
  scene.showOnly(legs.flatMap((leg) => leg.stops.map(({ station }) => station.i)));
  scene.openRoof(null);
  scene.cutaway = false;
  setRideTime(ride, legs[index].dep - (ride.speed > FAST ? 8 : 21)); // in time to see the doors open
  scene.follow(currentTrain(ride));
  scene.driverView = ride.driverView;
  lookRide();
};
export const startRide = () => {
  const trip = currentTrip();
  if (!scene || !trip) return;
  const [access, egress] = tripEnds();
  state.ride = { trip, access, egress, legIndex: 0, stage: 'in', speed: FAST, paused: false, driverView: false };
  state.openStep = null;
  scene.setRoute(routeLegs(trip));
  scene.setMarked([trip.legs[0].from.i, ...trip.legs.map((leg) => leg.to.i)]);
  scene.driverView = false;
  showView('ride', true);
  if (state.from.isPlace) {
    setRideTime(state.ride, trip.dep - planner.leadSeconds(access));
    drawRide(); // first the bar, then a view that fits above it
    lookWalk('access');
  } else startLeg(0);
  drawRide();
};
export const boardFirstTrain = () => {
  startLeg(0);
  drawRide();
};
const boardNextTrain = () => {
  if (state.ride?.stage != 'change') return;
  startLeg(state.ride.legIndex + 1);
  drawRide();
};

const legEnd = ({ trip, legIndex, speed }) => trip.legs[legIndex].arr + (speed > FAST ? 2 : 13); // once the doors are open
const endLeg = () => {
  const { ride } = state,
    { trip, legIndex } = ride,
    isLast = legIndex == trip.legs.length - 1;
  ride.stage = isLast ? 'out' : 'change';
  if (isLast) {
    ride.now = trip.arr;
    scene.driverView = false;
    scene.cutaway = false;
  } else ride.changeSince = performance.now();
  scene.clock.speed = isLast ? 1 : 0;
  drawRide();
  lookRide();
};
/** Four times a second */
export const rideTick = () => {
  const { ride } = state;
  if (!ride || !scene) return;
  if (ride.stage == 'change' && performance.now() - ride.changeSince > CHANGE_TIME) return boardNextTrain();
  if (ride.stage == 'go') {
    ride.dayOffset = (scene.clock.day - ride.trip.day) * DAY; // at midnight the clock starts over
    ride.now = ride.dayOffset + scene.clock.t;
    ride.isUnderground = scene.trainInfo(currentTrain(ride)).isUnderground;
    if (ride.now >= legEnd(ride)) return endLeg();
  }
  drawRide();
};

const beforeArrival = (speed) => 2 * Math.max(1, Math.min(6, speed)); // seconds on the clock
/** To a stop of a leg, a moment before the train comes in */
export const rideTo = (legIndex, position) => {
  const { ride } = state;
  if (ride.stage != 'go' || ride.legIndex != legIndex) startLeg(legIndex);
  if (position) {
    setRideTime(ride, ride.trip.legs[legIndex].stops[position].arr - beforeArrival(ride.speed));
    scene.follow(currentTrain(ride), 'jump');
  }
  drawRide();
};
export const skipStop = () => {
  const { ride } = state;
  if (ride.stage == 'change') return boardNextTrain();
  if (ride.stage != 'go') return;
  const { stops } = ride.trip.legs[ride.legIndex],
    position = stops.findIndex((stop, i) => i > 0 && stop.arr > ride.now + 3 + beforeArrival(ride.speed));
  if (position > 0) return rideTo(ride.legIndex, position);
  setRideTime(ride, legEnd(ride));
  endLeg();
};

export const togglePause = () => {
  const { ride } = state;
  ride.paused = !ride.paused;
  if (ride.stage == 'go') setPace(ride);
  drawRide();
};
export const nextSpeed = () => {
  const { ride } = state;
  ride.speed = SPEEDS[(SPEEDS.indexOf(ride.speed) + 1) % SPEEDS.length];
  ride.paused = false;
  if (ride.stage == 'go') setPace(ride);
  drawRide();
};
export const setDriverView = (isOn) => {
  scene.driverView = isOn;
  if (!state.ride) return;
  state.ride.driverView = isOn;
  drawRide();
};
export const endRide = (keepView) => {
  if (!state.ride) return;
  state.ride = null;
  $('ride').hidden = true;
  scene.unfollow();
  scene.isRiding = false;
  scene.openRoof(null);
  scene.cutaway = false;
  scene.driverView = false;
  syncClock();
  if (!keepView) showView(state.result ? 'trip' : 'home', true);
};
