/* What the whole app shares: the data, the planner, the 3D scene once it is there, and what the person has chosen so far. */
export let N = null, // the metro network
  P = null, // the trip planner
  S = null, // the stations
  M = null; // the 3D scene, null while it loads or where it cannot run

export const setData = (net, plan) => {
  N = net;
  P = plan;
  S = plan.S;
};
export const setScene = (m) => (M = m);

export const DAY = 86400;

export const st = {
  v: 'home', // the screen: home, trip, ride, list, stn, train, future, line
  tab: 'trip',
  prev: 'home', // where Back leads from a station or a train
  from: null,
  to: null,
  act: null, // the field being typed in
  wait: null, // the field that waits for the position of the device
  sug: [],
  hi: -1,
  when: null, // null: now. Otherwise {day, t, set, by}: leave at, or arrive by, that time
  res: null, // what the planner found
  way: 0,
  pick: 0,
  open: null, // the step of the trip that is open
  ex: null, // the exit that was tapped
  stn: null,
  line: null, // the open line in the list of stations
  q: '',
  year: 2039, // future lines up to this year
  fut: null, // the open future line
  train: null,
  ride: null,
  me: null, // where the person is
};
