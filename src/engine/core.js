import * as THREE from 'three';
import { keptLevel } from './loop.js';
import { clamp } from './math.js';
import { makeTextures } from './textures/index.js';
import { OPENING } from './measures.js';
import common from './shaders/common.glsl?raw';

// What is drawn at each level of detail. fullTo: metres up to which every house and tree is there. sharpness: pixels drawn for a pixel of the page, on a laptop and on a phone. The picture stays
// sharp for as long as anything else can be left out
const LEVELS = [
    { buildings: 30000, trees: 17000, cars: 340, roofs: 2600, fullTo: 1700, sharpness: [1.5, 2] },
    { buildings: 22000, trees: 11000, cars: 260, roofs: 1600, fullTo: 1250, sharpness: [1.25, 2] },
    { buildings: 15000, trees: 7000, cars: 170, roofs: 1000, fullTo: 900, sharpness: [1.1, 1.7] },
    { buildings: 10000, trees: 4000, cars: 100, roofs: 500, fullTo: 700, sharpness: [1, 1.4] },
    { buildings: 7000, trees: 2400, cars: 0, roofs: 0, fullTo: 600, sharpness: [0.75, 1.1] },
  ],
  SIMPLE = 3; // from this level on, things are drawn in a simpler way

/** The renderer, the limits on work per frame and the helpers of all parts of the scene. Each part adds to this object what others need */
export function makeCore(canvas, data, planner) {
  const network = data.net,
    isSmall = matchMedia('(pointer:coarse)').matches || Math.min(window.screen.width, window.screen.height) < 700,
    bestLevel = isSmall ? 1 : 0;

  const quality = { fps: 30, cityRadius: 5200, keptTiles: isSmall ? 26 : 44 };
  const setLevel = (wanted) => {
    const level = clamp(wanted, bestLevel, LEVELS.length - 1),
      { sharpness, ...amounts } = LEVELS[level];
    Object.assign(quality, amounts, {
      level,
      isSimple: level >= SIMPLE,
      pixelRatio: Math.min(devicePixelRatio || 1, sharpness[isSmall ? 1 : 0]),
    });
  };
  setLevel(keptLevel(bestLevel, LEVELS.length - 1));

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    stencil: false,
    depth: false,
    powerPreference: 'low-power',
  });
  if (!renderer.capabilities.isWebGL2) throw new Error('needs WebGL 2');
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  const screen = { width: 1, height: 1 }, // the part of it that shows the city, in pixels
    resolution = { value: new THREE.Vector2(1, 1) };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    Object.assign(screen, { width, height });
    resolution.value.set(width, height);
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.setSize(width, height, false);
  };

  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(42, 1.6, 1, 120000),
    textures = makeTextures(isSmall);
  // light, haze and tone, the same for every material
  const uniforms = {
    uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
    uSunColour: { value: new THREE.Color() },
    uSkyColour: { value: new THREE.Color() },
    uHazeColour: { value: new THREE.Color() },
    uHazeDensity: { value: 1 },
    uShadowStrength: { value: 1 },
    uNight: { value: 0 },
    uRain: { value: 0 }, // 1 when it pours
    uExposure: { value: 1 }, // how far the eye has opened in low light
    uMap: { value: 0 }, // 1 when seen from so high up that the city is drawn as a map
    uTime: { value: 0 },
    uCamera: { value: camera.position },
    uNoise: { value: textures.noise() },
    uCutaway: { value: new THREE.Vector4(0, 0, 0, 1) }, // see common.glsl
    uShadows: { value: null }, // see shadows.js
    uToShadows: { value: new THREE.Matrix4() },
    uShadowLook: { value: new THREE.Vector3() },
    uPlan: { value: null }, // see plan.js
    uPlanArea: { value: new THREE.Vector4(0, 0, 1, 0) },
  };
  const projected = new THREE.Vector3();
  // x, y: pixels from the top left. across, up: from -1 to 1. isAhead: not behind the camera
  const toScreen = (x, y, z) => {
    projected.set(x, y, z).project(camera);
    const { x: across, y: up } = projected;
    return { x: ((across + 1) / 2) * screen.width, y: ((1 - up) / 2) * screen.height, across, up, isAhead: projected.z < 1 };
  };
  const materials = new Set();
  const makeMaterial = (vertexShader, fragmentShader, options, ownUniforms) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...ownUniforms },
      vertexShader: common + vertexShader,
      fragmentShader: common + fragmentShader,
      ...options,
    });
    materials.add(material);
    material.addEventListener('dispose', () => materials.delete(material));
    return material;
  };
  // painted over what is there, in order
  const groundPaint = {
    depthTest: false,
    depthWrite: false,
    transparent: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    side: THREE.DoubleSide,
  };
  // the same for what is part of the ground. It stays out of the openings where a line goes down, see cuts.js
  const onGround = {
    ...groundPaint,
    depthTest: true,
    stencilWrite: true,
    stencilRef: OPENING,
    stencilFuncMask: OPENING,
    stencilFunc: THREE.NotEqualStencilFunc,
  };
  const addMesh = (geometry, material, order, layer) => {
    geometry.boundingSphere ||= new THREE.Sphere(); // each part finds out by itself what is in sight
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    if (layer) mesh.layers.set(layer);
    scene.add(mesh);
    return mesh;
  };

  const lines = [...Object.entries(network.lines), ...network.fut.map((line) => [line.k, line])];
  return {
    canvas,
    data,
    planner,
    network,
    isSmall,
    quality,
    setLevel,
    bestLevel,
    worstLevel: LEVELS.length - 1,
    renderer,
    screen,
    resize,
    scene,
    camera,
    toScreen,
    textures,
    uniforms,
    pixelSize: { value: 0.001 }, // metres a pixel shows, for each metre away
    softness: { value: 0 }, // how round the lines are drawn: 0 close by, 1 from high up
    resolution,
    materials,
    warm: { first: [], soon: [] }, // materials of things that come later: made ready with the first picture, or right after it
    later: [], // async functions that finish what can wait until the city is on screen. They call the function they get now and then
    makeMaterial,
    groundPaint,
    onGround,
    addMesh,
    lineColours: Object.fromEntries(lines.map(([line, { c }]) => [line, c])),
    focus: { x: 0, z: 0 },
    nextPlace: null, // where the camera will be soon, so the city there can be fetched already
    frustum: new THREE.Frustum(),
    sphere: new THREE.Sphere(), // to find out what is in sight
    viewProjection: new THREE.Matrix4(),
  };
}
