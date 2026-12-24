import * as T from 'three';
import { makeCore } from './core.js';
import { makeLight } from './light.js';
import { makeSolids } from './solids.js';
import { makeGround } from './ground.js';
import { makeCity } from './city.js';
import { makeTracks } from './tracks.js';
import { makeStations } from './stations.js';
import { makeTunnels } from './tunnels.js';
import { makeLandmarks } from './landmarks.js';
import { makeCamera } from './camera.js';
import { makeTrains } from './trains.js';
import { makeOverlay } from './overlay.js';
import { makeLabels } from './labels.js';
import { makeCrossing } from './crossing.js';
import { makePeople } from './people.js';
import { makeStops } from './stops.js';
import { makeWarm } from './warm.js';
import { makeLoop } from './loop.js';

/* The 3D view. Puts the parts together, draws one frame, and offers the rest of the app a small set of functions.
   canvas: where to draw; labelBox: element for the names on the map; data: what core/data.js loaded; plan: the trip planner. */
export function makeScene(canvas, labelBox, data, plan, opt = {}) {
  const K = makeCore(canvas, data, plan, opt),
    { R, scene, cam, U, Q, PX, RES, focus, mat, paint, add } = K;
  K.file = opt.file || ((name) => 'data/' + name); // where a data file is
  K.fr = new T.Frustum();
  K.sph = new T.Sphere();
  K.VP = new T.Matrix4();
  // the clock of the city: the real time, or a time somebody picked
  const clock = (K.clock = { ...plan.now(), speed: 1, live: true });
  // where the camera looks: point on the ground, height of it, distance, tilt, direction
  const view = (K.view = { x: 0, y: 0, z: 0, d: 6000, p: 0.5, a: 0.6 });
  // what the camera is doing
  const cs = (K.cs = {
    fly: null,
    follow: null, // the train it follows
    lastF: null,
    cabin: 0, // 1: in the driver's seat
    cab: 0,
    lift: 0,
    liftT: 0,
    dirT: 0,
    lastBlock: 0,
    cut: 0, // 1: look into an underground station
    wasCut: 0,
    deep: 0, // above 0.5 the camera is below the ground
    deepT: 0,
    vel: [0, 0],
    touched: 0,
    busyT: 0,
    farD: 110000,
    shift: 0, // how far the middle of the picture is moved aside for the panel, as a share of the screen
    shiftY: 0,
    shiftNow: 0,
    shiftYNow: 0,
  });
  // what is shown on top: marked stations, the route, future lines up to a year, the exit to take
  const sel = (K.sel = {
    marked: new Set(),
    only: null,
    futYear: 0,
    routeR: [],
    routeLines: new Set(),
    lit: null,
    mine: new Set(),
  });
  const on = (K.on = {}); // the app puts its own functions here: pick, move, avoid, frame ...

  const light = makeLight(K);
  makeSolids(K);
  const ground = makeGround(K);
  const city = (K.city = makeCity(K));
  const tracks = makeTracks(K);
  const stations = makeStations(K);
  const below = (K.below = makeTunnels(K));
  makeLandmarks(K);
  const trains = makeTrains(K);
  const people = makePeople(K);
  const stops = (K.stops = makeStops(K));
  const camera = (K.camera = makeCamera(K));
  const overlay = makeOverlay(K);
  const labels = makeLabels(K, labelBox);
  K.pick = labels.pick;
  const crossing = makeCrossing(K);

  // a picture over the whole screen: the dip to black between city and tunnel, and the background behind a cut-open station
  const full = (fs, order, u = {}) => {
    const o = add(
      new T.PlaneGeometry(2, 2),
      mat(`varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}`, fs, { ...paint }, u),
      order,
    );
    o.layers.enable(1);
    o.visible = false;
    return o;
  };
  const veil = full(`uniform float uA;void main(){gl_FragColor=vec4(.012,.013,.016,uA);}`, 999, { uA: { value: 0 } }),
    backM = full(
      `varying vec2 u;void main(){gl_FragColor=vec4(mix(vec3(.055,.06,.072),vec3(.115,.125,.15),smoothstep(-1.,1.,u.y)),1.);}`,
      -20,
    );
  R.setClearColor(new T.Color().setRGB(0.052, 0.055, 0.063, T.LinearSRGBColorSpace), 1);

  let frames = 0,
    dark0 = false,
    today = 0; // the day of the picture before, while the clock follows the real time
  function frame(now, dt, dry) {
    U.uTime.value = (now / 1000) % 4000;
    if (clock.live) {
      Object.assign(clock, plan.now(), { t: (Date.now() / 1000 + 19800) % 86400 });
      if (today && cs.follow) cs.follow.off += 86400 * (clock.day - today); // midnight: the train is still on yesterday's trip
      today = clock.day;
    } else {
      today = 0;
      clock.t += dt * clock.speed * stops.pace();
      if (clock.t >= 86400) {
        clock.t -= 86400;
        clock.day++;
        if (cs.follow) cs.follow.off += 86400;
      }
    }
    trains.update();
    light.update(dt, clock);
    const inside = camera.update(now, dt),
      W = canvas.clientWidth,
      H = canvas.clientHeight;
    K.skyMesh.material.uniforms.uInv.value.copy(K.VP).invert();
    U.uDen.value = 1 / Math.max(1, view.d / 3600);
    RES.value.set(W, H);
    K.dist = view.d;
    city.update(K.fr, view, now, dt, !cs.fly && now - cs.touched > 300); // goes on while below, so the city is there on the way out
    if (inside) {
      camera.ride(W, H);
      below.update(K.fr, cam.position, camera.lights(), cs.cut ? { x: focus.x, z: focus.z, h: R.domElement.height } : null);
    }
    backM.visible = inside && !!cs.cut;
    PX.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / H;
    const far = Math.max(0, Math.min(1, (view.d - 5000) / 16000));
    K.soft.value = far * far * (3 - 2 * far);
    ground.draw(view.d);
    if (!inside) {
      tracks.draw(view);
      stations.draw(now);
    }
    trains.draw(inside);
    people.update();
    overlay.draw();
    const night = U.uNight.value > 0.45 || inside;
    if (night != dark0) labelBox.classList.toggle('night', (dark0 = night));
    labels.draw(now, W, H, inside);
    const dark = 1 - Math.abs(2 * cs.deep - 1);
    veil.visible = dark > 0.004;
    veil.material.uniforms.uA.value = dark;
    trains.carU.uUnder.value = inside ? 1 : 0;
    cam.layers.set(inside ? 1 : 0);
    if (dry) return; // only to see what would be drawn
    warm.draw();
    R.info.reset();
    R.clear();
    R.render(scene, cam);
    frames++;
    on.frame?.(now);
  }
  const loop = makeLoop(K, frame),
    warm = makeWarm(K);
  light.update(1, clock);

  return {
    Q,
    U,
    R,
    K,
    view,
    clock,
    city,
    plan,
    on,
    LN: K.LN,
    COL: K.COL,
    LEVELS: K.LEVELS,
    setLevel: K.setLevel,
    size: K.size,
    spot: K.spot,
    deck: stations.deck, // how high the foot bridges of a station are
    area: K.area,
    draw: frame,
    ...loop,
    // before start(): makes the first picture ready without holding up the page
    async ready() {
      K.size();
      frame(performance.now(), 0.03, true);
      await warm.first();
    },
    warm: warm.others,
    // camera
    goTo: camera.goTo,
    fit: camera.fit,
    frame: camera.frame,
    follow: camera.follow,
    unfollow: camera.unfollow,
    glide: camera.glide,
    release: camera.release,
    bestView: camera.bestView,
    clearness: camera.clearness,
    zoom: camera.zoom,
    rot: camera.rot,
    panBy: camera.panBy,
    poke: camera.poke,
    posOf: camera.posOf,
    headingOf: camera.headingOf,
    heading: () => view.a + (cs.follow ? cs.follow.h || 0 : 0),
    rel: (off) => clock.t + (cs.follow ? cs.follow.off : off),
    get following() {
      return cs.follow;
    },
    get flying() {
      return !!cs.fly;
    },
    get touched() {
      return cs.touched;
    },
    get deep() {
      return cs.deep;
    },
    set cabin(v) {
      cs.cabin = v;
    },
    get cabin() {
      return cs.cabin;
    },
    set cut(v) {
      cs.cut = v ? 1 : 0;
    },
    get cut() {
      return cs.cut;
    },
    set far(d) {
      cs.farD = Math.max(cs.farD, d);
    },
    // the part of the screen the panel leaves free: the middle of the picture moves there
    aside(x, y, now) {
      cs.shift = x;
      cs.shiftY = y;
      if (now) {
        cs.shiftNow = x;
        cs.shiftYNow = y;
      }
    },
    // what is shown
    setWalks: overlay.setWalks,
    setTags: labels.setTags,
    me: labels.setMe,
    crossing,
    setRoute(legs) {
      overlay.setRoute(legs);
      sel.routeLines = new Set((legs || []).map((l) => l[0]));
    },
    mark(l) {
      sel.marked = new Set(l || []);
    },
    setOnly(l) {
      sel.only = l ? new Set(l) : null;
    },
    // the trains of the trip on screen: they get a mark of their own
    mine(trips) {
      sel.mine = new Set(trips || []);
    },
    open: stops.open,
    exit(e) {
      sel.lit = e || null;
    },
    set future(y) {
      sel.futYear = y;
    },
    get future() {
      return sel.futYear;
    },
    pick: labels.pick,
    reword: labels.reword,
    px2: labels.px2,
    // time and light
    setTime(day, t) {
      clock.live = false;
      clock.day = day;
      clock.t = t;
      trains.stale();
    },
    setLive() {
      clock.live = true;
      clock.speed = 1;
      trains.stale();
    },
    set mode(v) {
      light.mode = v;
    },
    get mode() {
      return light.mode;
    },
    get alt() {
      return light.alt;
    },
    snapLight() {
      light.shown = null;
    },
    trainInfo: trains.info,
    get trains() {
      return trains.drawn.length;
    },
    get stats() {
      return {
        scale: +Q.scale.toFixed(2),
        level: Q.level,
        ms: +loop.cost().toFixed(1),
        tris: R.info.render.triangles,
        calls: R.info.render.calls,
        ...city.info,
        people: people.count,
        frames,
      };
    },
  };
}
