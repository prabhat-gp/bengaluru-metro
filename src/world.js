import * as THREE from 'three';
import { clamp, smooth } from './engine/math.js';
import { makeCore } from './engine/core.js';
import { makeLight } from './engine/light.js';
import { makeShadows } from './engine/shadows.js';
import { makePlan } from './engine/plan.js';
import { makePicture } from './engine/picture.js';
import { makeGlows } from './engine/glows.js';
import { makeRain } from './engine/rain.js';
import { makeSolids } from './engine/solids.js';
import { makeGround } from './engine/city/ground.js';
import { makeSurfaces } from './engine/city/surfaces.js';
import { LOOK } from './engine/city/look.js';
import { CITY } from './core/city.js';
import { CITY_SCENE } from './core/city-scene.js';
import { makeTrackShapes } from './metro/track-shape.js';
import { makeCity } from './engine/city/city.js';
import { makeTracks } from './metro/tracks.js';
import { makeStations } from './metro/stations.js';
import { makeTunnels } from './metro/tunnels.js';
import { makeLandmarks } from './engine/city/landmarks.js';
import { makeTrains } from './metro/trains.js';
import { makePeople } from './metro/people.js';
import { makeStopView } from './metro/camera/stop-view.js';
import { makeCamera, newRig } from './engine/camera/camera.js';
import { makeOverlay } from './metro/overlay/overlay.js';
import { makeChangeStairs } from './metro/overlay/change-stairs.js';
import { makeTitle } from './metro/overlay/title.js';
import { makeLabels } from './metro/overlay/labels.js';
import { makePicking } from './metro/overlay/picking.js';
import { listenToGestures } from './engine/camera/gestures.js';
import { makeCrossing } from './metro/camera/crossing.js';
import { makeWarm } from './engine/warm.js';
import { makeLoop } from './engine/loop.js';
import screenVertex from './engine/shaders/screen.vert.glsl?raw';
import blackoutFragment from './engine/shaders/blackout.frag.glsl?raw';
import backdropFragment from './engine/shaders/backdrop.frag.glsl?raw';

const DAY = 86400,
  INDIA = 19800, // seconds ahead of universal time
  CLEAR_COLOUR = new THREE.Color().setRGB(0.052, 0.055, 0.063, THREE.LinearSRGBColorSpace),
  BELOW = 1, // the layer of what is drawn below the ground
  METRO = 3; // and of what goes when the metro is switched off

// pictures over the whole screen: the dip to black between city and tunnel, and the background behind a cut-open station
const makeScreens = ({ makeMaterial, addMesh, groundPaint }) => {
  const add = (fragment, order, uniforms) => {
    const mesh = addMesh(new THREE.PlaneGeometry(2, 2), makeMaterial(screenVertex, fragment, groundPaint, uniforms), order);
    mesh.layers.enable(BELOW);
    mesh.visible = false;
    return mesh;
  };
  const uOpacity = { value: 0 };
  return { blackout: add(blackoutFragment, 999, { uOpacity }), uOpacity, backdrop: add(backdropFragment, -100) };
};

const pause = () => new Promise((resolve) => setTimeout(resolve, 4));

/**
 * The 3D view: puts its parts together, draws a frame, and offers the rest of the app a small set of functions.
 * It is built in steps, so the page can do something in between.
 * canvas: where to draw. labelBox: the element for the names on the map. data: what core/data.js loaded. fileUrl(name): where a data file is
 */
export async function makeScene(canvas, labelBox, data, planner, fileUrl) {
  const world = makeCore(canvas, data, planner),
    { renderer, scene, camera, uniforms, screen, pixelSize, softness } = world,
    clock = { ...planner.now(), speed: 1, live: true }, // the real time, or one that somebody picked
    // where the camera looks: a point on the ground and its height, distance, tilt, direction
    view = { x: 0, y: 0, z: 0, d: 6000, p: 0.5, a: 0.6 },
    rig = newRig(),
    // what is marked on the map. only: just these stations. route: its bands. exit: the one to take. tripRuns: the trains of this trip
    shown = {
      marked: new Set(),
      only: null,
      futureYear: 0,
      isPlan: false,
      futureLine: null,
      route: [],
      routeLines: new Set(),
      exit: null,
      tripRuns: new Set(),
      isFocused: false,
      hasMetro: true,
    },
    on = {}; // the app puts its own functions here: avoid, pick, move, frame
  Object.assign(world, { fileUrl, clock, view, rig, shown, on, sights: CITY.sights });

  // each part adds to the world what the ones after it need
  const light = makeLight(world),
    shadows = makeShadows(world),
    plan = (world.plan = makePlan(world)),
    picture = (world.picture = makePicture(world)),
    glows = makeGlows(world),
    rain = makeRain(world),
    warm = makeWarm(world);
  world.resize();
  camera.layers.enable(METRO);
  const step = () => {
    warm.begin();
    return pause();
  };
  makeSolids(world);
  const ground = makeGround(world);
  await step();
  const surfaces = makeSurfaces(world, [...(CITY_SCENE.surfaces ?? []), ...(data.airport?.areas ?? [])]);
  await step();
  makeTrackShapes(world);
  await pause();
  const city = (world.city = makeCity(world));
  await step();
  const others = new Set(scene.children),
    tracks = makeTracks(world),
    stations = makeStations(world),
    tunnels = (world.tunnels = makeTunnels(world));
  const trains = makeTrains(world),
    people = makePeople(world),
    stopView = (world.stopView = makeStopView(world));
  for (const { layers } of scene.children.filter((mesh) => !others.has(mesh)))
    if (layers.isEnabled(0)) {
      layers.disable(0);
      layers.enable(METRO);
    }
  await step();
  makeLandmarks(world);
  await step();
  makeCamera(world);
  const overlay = makeOverlay(world),
    setStairs = makeChangeStairs(world),
    labels = makeLabels(world, labelBox),
    title = makeTitle(world);
  world.pickAt = makePicking(world, labels);
  listenToGestures(world);
  const crossing = makeCrossing(world),
    { blackout, uOpacity, backdrop } = makeScreens(world);
  renderer.setClearColor(CLEAR_COLOUR, 1);

  let liveDay = 0; // of the picture before, while the clock shows the real time
  const nextDay = (days) => {
    if (rig.following) rig.following.offset += DAY * days; // the train is still on yesterday's trip
  };
  const moveClock = (dt) => {
    if (clock.live) {
      Object.assign(clock, planner.now(), { t: (Date.now() / 1000 + INDIA) % DAY });
      if (liveDay) nextDay(clock.day - liveDay);
      liveDay = clock.day;
      return;
    }
    liveDay = 0;
    clock.t += dt * clock.speed * stopView.pace();
    if (clock.t < DAY) return;
    clock.t -= DAY;
    clock.day++;
    nextDay(1);
  };
  /** Moves everything on by dt seconds and draws it. now: in milliseconds */
  const drawFrame = (now, dt, isOnlyPrepared = false) => {
    uniforms.uTime.value = (now / 1000) % 4000;
    moveClock(dt);
    trains.update();
    light.update(dt, clock);
    const isBelow = rig.update(now, dt);
    glows.clear();
    light.drawSky();
    city.draw(now, dt); // also while below, so the city is there on the way out
    if (isBelow) rig.rideBelow();
    uniforms.uCutaway.value.set(view.x, view.z, isBelow && rig.cutaway ? 1 : 0, renderer.domElement.height);
    uniforms.uHazeDensity.value = (LOOK.haze.thick + 3.5 * uniforms.uRain.value) / Math.max(1, view.d / 3600);
    pixelSize.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / screen.height;
    softness.value = smooth(clamp((view.d - 5000) / 16000));

    ground.draw();
    surfaces.draw();
    if (isBelow) tunnels.draw();
    else if (shown.hasMetro) {
      tracks.draw();
      stations.draw(now);
    }
    if (isBelow || shown.hasMetro) trains.draw(isBelow);
    glows.show();
    rain.draw();
    people.update();
    overlay.draw(dt);
    title.draw(dt);
    labelBox.classList.toggle('focused', shown.isFocused && !isBelow);
    labelBox.classList.toggle('night', uniforms.uNight.value > 0.45 || (isBelow && !rig.cutaway));
    labels.draw(now, isBelow);
    backdrop.visible = isBelow && rig.cutaway;
    uOpacity.value = Math.max(rig.darkness, 1 - Math.abs(2 * rig.depth - 1));
    blackout.visible = uOpacity.value > 0.004;
    labelBox.classList.toggle('no-metro', !shown.hasMetro && !isBelow);
    camera.layers.set(isBelow ? BELOW : 0);
    if (shown.hasMetro && !isBelow) camera.layers.enable(METRO);

    if (isOnlyPrepared) return;
    warm.drawWaiting();
    renderer.info.reset();
    if (!isBelow) {
      shadows.draw(dt);
      plan.draw();
    }
    picture.draw(() => {
      renderer.clear();
      renderer.render(scene, camera);
    });
    on.frame?.(now);
  };
  const finishLater = async () => {
    for (const finish of world.later) await finish(pause);
    ground.sharpen();
  };
  const loop = makeLoop(world, drawFrame);
  light.update(1, clock);
  if (import.meta.env.DEV) globalThis.metroWorld = Object.assign(world, { cost: loop.cost, shadows });

  return {
    view,
    clock,
    on,
    district: world.district,
    sights: CITY.sights,
    /** Resolves when the picture of the ground has arrived */
    isLandThere: ground.isThere,

    /** Before start(): makes the first picture ready without holding up the page. until: see warm.js */
    async ready(until) {
      world.resize();
      drawFrame(performance.now(), 0.03, true);
      await warm.warmFirst(until);
    },
    warm: warm.warmOthers,
    start() {
      loop.start();
      setTimeout(finishLater, 300);
    },
    stop: loop.stop,

    goTo: rig.goTo,
    frame: rig.frame,
    follow(...given) {
      shown.hasMetro = true;
      return rig.follow(...given);
    },
    unfollow: rig.unfollow,
    release: rig.release,
    goFree: rig.goFree,
    /** What keys, thumb and buttons want while the camera is on its own way, see engine/camera/free.js. Null on the map */
    get wish() {
      return rig.free?.wish;
    },
    startTour: rig.startTour,
    skipTour: rig.skipTour,
    stopTour: rig.stopTour,
    get isOnTour() {
      return Boolean(rig.tour);
    },
    glide: rig.glide,
    poke: rig.poke,
    bestView: rig.bestView,
    positionOf: rig.placeOf,
    heading: () => view.a + (rig.following?.heading || 0),
    get following() {
      return rig.following;
    },
    get touched() {
      return rig.touched;
    },
    get driverView() {
      return rig.driverView;
    },
    set driverView(isOn) {
      rig.driverView = isOn;
    },
    /** On a ride the camera looks where the train goes */
    set isRiding(isOn) {
      rig.isRiding = isOn;
    },
    /** Looks into an underground station */
    get cutaway() {
      return rig.cutaway;
    },
    set cutaway(isOn) {
      rig.cutaway = isOn;
    },
    /** How far out the view can go. It only grows */
    set maxDistance(metres) {
      rig.maxDistance = Math.max(rig.maxDistance, metres);
    },
    get shiftX() {
      return rig.shiftX;
    },
    get shiftY() {
      return rig.shiftY;
    },
    /** Moves the middle of the picture to the part of the screen that the panel leaves free. x, y: shares of the screen */
    shiftMiddle(x, y, atOnce) {
      Object.assign(rig, { shiftX: x, shiftY: y });
      if (atOnce) Object.assign(rig, { shiftXNow: x, shiftYNow: y });
    },
    /** A followed train is let go when the map is dragged */
    set releaseOnDrag(isOn) {
      world.releaseOnDrag = isOn;
    },
    /** While nobody touches the map, a followed train is filmed from one side after the other */
    set isFilming(isOn) {
      world.isFilming = isOn;
    },

    setRoute(route, ...given) {
      if (route?.length) shown.hasMetro = true;
      return overlay.setRoute(route, ...given);
    },
    /** Without the metro only the city is left: no tracks, stations, trains and their names */
    get hasMetro() {
      return shown.hasMetro;
    },
    set hasMetro(isOn) {
      shown.hasMetro = isOn;
    },
    /** list: the ways to draw, see overlay.js. stairs: the ends of the stairs between two floors */
    setWalks(list, stairs) {
      overlay.setWalks(list);
      setStairs(stairs);
    },
    setTags: labels.setTags,
    me: labels.showMe,
    renameLabels: labels.rename,
    openRoof: stopView.openRoof,
    setMarked(stations) {
      shown.marked = new Set(stations || []);
    },
    showOnly(stations) {
      shown.only = stations ? new Set(stations) : null;
    },
    setTripRuns(runs) {
      shown.tripRuns = new Set(runs || []);
    },
    showExit(exit) {
      shown.exit = exit || null;
    },
    /** The map of the lines to come: clean lines without trains. index: the line that was chosen, or null */
    showPlan(isPlan, index = null) {
      Object.assign(shown, { isPlan, futureLine: index });
    },
    get futureYear() {
      return shown.futureYear;
    },
    set futureYear(year) {
      shown.futureYear = year;
    },

    title,
    crossing,
    trainInfo: trains.describe,
    bridgeHeight: stations.bridgeHeight,
    platformsOf: (station) => world.platforms[station],
    isUnderground: (station) => world.platforms[station][0].y < 0,
    loadCityAround: city.loadAround,
    /** Before start(): the houses that have arrived, as many as fit into a moment. Later this goes by itself */
    buildCity: () => city.build(true),

    setTime(day, t) {
      Object.assign(clock, { live: false, day, t });
      trains.forget();
    },
    setLive() {
      Object.assign(clock, { live: true, speed: 1 });
      trains.forget();
    },
    /** 'auto', or a light that was picked: 'day', 'dusk', 'night', 'rain' */
    get mode() {
      return light.mode;
    },
    set mode(mode) {
      light.mode = mode;
    },
    /** Changes the light at once and not softly */
    snapLight() {
      light.shown = null;
    },
    get isNight() {
      return uniforms.uNight.value > 0.5;
    },
    get sunDirection() {
      return rig.sunDirection();
    },
  };
}
