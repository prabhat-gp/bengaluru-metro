import * as T from 'three';
import { COMMON } from './glsl.js';
import { makeTextures } from './textures.js';

/* The renderer, the limits on work per frame, and the helpers all parts of the scene use.
   Returns K, the one object the parts share. Each part adds what others need. */
export function makeCore(canvas, data, plan, opt = {}) {
  const N = data.net,
    small = opt.small ?? (matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700);
  const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.25);
  // work limits. The governor at the bottom lowers and raises "level" by itself
  const Q = {
    fps: 30,
    scale: dpr,
    max: dpr,
    level: 0,
    low: 0,
    radius: 5200,
    keep: small ? 26 : 44,
    buildings: 0,
    trees: 0,
    cars: 0,
    tops: 0,
  };
  const LEVELS = [
    [26000, 14000, 280, 2600, 1],
    [20000, 9000, 200, 1600, 1],
    [20000, 8000, 160, 1600, 0.82],
    [13000, 5000, 90, 700, 0.68],
    [8000, 2600, 0, 0, 0.55],
  ];
  const setLevel = (i) => {
    Q.level = Math.max(small ? 1 : 0, Math.min(LEVELS.length - 1, i));
    const l = LEVELS[Q.level];
    [Q.buildings, Q.trees, Q.cars, Q.tops] = l;
    Q.low = Q.level > 2;
    Q.scale = Q.max * l[4];
  };
  const R = new T.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'low-power' });
  if (!R.capabilities.isWebGL2) throw new Error('needs WebGL 2');
  R.outputColorSpace = T.LinearSRGBColorSpace;
  R.autoClear = false;
  R.info.autoReset = false;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(42, 1.6, 1, 120000),
    lin = (h) => new T.Color(h);
  const COL = Object.fromEntries([...Object.entries(N.lines).map(([k, l]) => [k, l.c]), ...N.fut.map((f) => [f.k, f.c])]);
  const TX = makeTextures(small ? 256 : 512),
    PX = { value: 0.001 },
    RES = { value: new T.Vector2(1, 1) };

  // light, haze and tone, shared by every material
  const U = {
    uSun: { value: new T.Vector3(0, 1, 0) },
    uSunC: { value: new T.Color() },
    uSky: { value: new T.Color() },
    uFog: { value: new T.Color() },
    uNight: { value: 0 },
    uDen: { value: 1 },
    uTime: { value: 0 },
    uCam: { value: cam.position },
    uSh: { value: 1 },
    uEye: { value: 1 }, // how far the eye has opened in low light
    tN: { value: TX.noise() },
    uMap: { value: 0 }, // 1 when seen from so high up that the city is drawn as a map
  };
  const mats = new Set();
  const mat = (vs, fs, o = {}, u = {}) => {
    const m = new T.ShaderMaterial({ uniforms: { ...U, ...u }, vertexShader: COMMON + vs, fragmentShader: COMMON + fs, ...o });
    mats.add(m);
    m.addEventListener('dispose', () => mats.delete(m));
    return m;
  };
  // painted straight onto the flat ground, in order, so nothing can flicker against it
  const paint = {
    depthTest: false,
    depthWrite: false,
    transparent: false,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    side: T.DoubleSide,
  };
  const add = (g, m, order, layer) => {
    if (!g.boundingSphere) g.boundingSphere = new T.Sphere();
    /* culling is done by hand */ const o = new T.Mesh(g, m);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.renderOrder = order;
    if (layer) o.layers.set(layer);
    scene.add(o);
    return o;
  };
  const f32 = (a, n) => new T.Float32BufferAttribute(a, n);

  const size = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    R.setPixelRatio(Q.scale);
    R.setSize(w, h, false);
  };
  setLevel(small ? 1 : 0);
  return {
    canvas,
    data,
    plan,
    N,
    B: data.base,
    small,
    Q,
    LEVELS,
    setLevel,
    size,
    R,
    scene,
    cam,
    lin,
    COL,
    TX,
    PX,
    RES,
    U,
    mat,
    mats,
    paint,
    add,
    f32,
    focus: { x: 0, z: 0 },
    next: null, // where the camera will be soon, so the city there can be fetched already
    dist: 6000,
  };
}
