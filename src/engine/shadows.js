import * as THREE from 'three';
import { clamp } from './math.js';
import common from './shaders/common.glsl?raw';
import nothing from './shaders/empty.frag.glsl?raw';

const CASTS = 2, // the layer of what throws a shadow
  DEEP = 420, // metres towards the sun and away from it
  NEAREST = 110, // metres around the middle of the picture that get shadows, from close by and from far away
  FURTHEST = 620,
  EVERY_FRAME = 1; // up to this level of detail. After that every other one

const makeTarget = (renderer, size) => {
  const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType),
    target = new THREE.WebGLRenderTarget(size, size, { depthTexture });
  depthTexture.compareFunction = THREE.LessEqualCompare;
  depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.setRenderTarget(null);
  return target;
};

/** Shadows of houses, trees, trains and bridges on each other: the city as the sun sees it, drawn before every picture */
export function makeShadows(world) {
  const { renderer, scene, camera, uniforms, view, isSmall } = world,
    size = isSmall ? 1024 : 2048,
    target = makeTarget(renderer, size),
    none = makeTarget(renderer, 1), // while the real one is being drawn
    sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DEEP * 2),
    sunPlace = new THREE.Vector3(),
    middle = new THREE.Vector3(),
    ahead = new THREE.Vector3(),
    toTexture = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    casters = new Map(), // material → the one that draws only depth
    swapped = [];
  sun.layers.set(CASTS);
  sun.matrixAutoUpdate = false;
  uniforms.uShadows.value = target.depthTexture;

  /** From now on this mesh throws a shadow. fragment: a shader that leaves out what is see-through */
  world.throwShadow = (mesh, fragment = nothing) => {
    const { material } = mesh;
    mesh.layers.enable(CASTS);
    if (casters.has(material)) return mesh;
    const depth = new THREE.ShaderMaterial({
      uniforms: { ...material.uniforms, uCamera: { value: sunPlace } }, // what turns to the camera turns to the sun
      vertexShader: material.vertexShader,
      fragmentShader: common + fragment,
      defines: { ...material.defines, SHADOW: 1 },
      side: THREE.DoubleSide,
      colorWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1.6,
      polygonOffsetUnits: 3,
    });
    casters.set(material, depth);
    return mesh;
  };

  const place = (radius) => {
    // the middle is a bit ahead of what the camera looks at, where most of the picture is
    camera.getWorldDirection(ahead);
    middle.set(view.x, view.y || 0, view.z);
    const flat = Math.hypot(ahead.x, ahead.z) || 1;
    middle.x += (ahead.x / flat) * radius * 0.25;
    middle.z += (ahead.z / flat) * radius * 0.25;
    sunPlace.copy(uniforms.uSunDirection.value).multiplyScalar(DEEP).add(middle);
    sun.position.copy(sunPlace);
    sun.up.set(0, 1, 0);
    sun.lookAt(middle);
    sun.updateMatrix();
    // whole pixels only, or the edges would crawl while the camera moves
    const pixel = (2 * radius) / size,
      inverse = sun.quaternion.clone().invert(),
      seen = middle.clone().applyQuaternion(inverse);
    seen.x -= Math.round(seen.x / pixel) * pixel;
    seen.y -= Math.round(seen.y / pixel) * pixel;
    seen.z = 0;
    sun.position.sub(seen.applyQuaternion(sun.quaternion));
    sun.updateMatrix();
    sun.updateMatrixWorld(true);
    Object.assign(sun, { left: -radius, right: radius, top: radius, bottom: -radius });
    sun.updateProjectionMatrix();
    uniforms.uToShadows.value.copy(toTexture).multiply(sun.projectionMatrix).multiply(sun.matrixWorldInverse);
    sunPlace.copy(uniforms.uSunDirection.value).multiplyScalar(50000).add(middle);
    return pixel;
  };

  let isSkipped = false,
    rich = world.quality.isSimple ? 0 : 1, // the simple way of drawing has none
    share = 0; // they come in softly once all that throws one is ready, see warm.js
  const isReady = () => [...casters.values()].every(({ visible }) => visible);
  const draw = (dt) => {
    if (share < 1 && (share || isReady())) share = Math.min(1, share + dt * 2);
    rich = clamp(rich + (world.quality.isSimple ? -dt : dt) * 0.8);
    const radius = clamp(view.d * 1.5, NEAREST, FURTHEST),
      strength =
        clamp((2600 - view.d) / 900) * clamp((0.75 - uniforms.uNight.value) / 0.3) * (1 - uniforms.uRain.value) * rich * share;
    uniforms.uShadowLook.value.x = strength;
    if (strength < 0.01) return;
    isSkipped = !isSkipped && world.quality.level > EVERY_FRAME;
    if (isSkipped && uniforms.uShadowLook.value.y > 0) return;
    const pixel = place(radius);
    uniforms.uShadowLook.value.set(strength, 0.05 + pixel * 1.3, 1 / size);
    scene.traverseVisible((object) => {
      if (!object.material || !object.layers.isEnabled(CASTS)) return;
      const { near } = object.userData;
      if (near && Math.hypot(near.x - middle.x, near.z - middle.z) > near.radius + radius * 1.2) {
        object.visible = false;
        swapped.push([object, null]);
        return;
      }
      swapped.push([object, object.material]);
      object.material = casters.get(object.material);
    });
    // the picture of the sun must not be read while it is drawn
    uniforms.uShadows.value = none.depthTexture;
    renderer.setRenderTarget(target);
    renderer.clear(false, true, false);
    renderer.render(scene, sun);
    renderer.setRenderTarget(null);
    uniforms.uShadows.value = target.depthTexture;
    for (const [object, material] of swapped) {
      if (material) object.material = material;
      else object.visible = true;
    }
    swapped.length = 0;
  };
  /** Runs something with an object as it is drawn for its shadow, if it throws one */
  world.asShadow = (object, run) => {
    const { material } = object,
      depth = casters.get(material);
    if (!depth) return;
    object.material = depth;
    run(object);
    object.material = material;
  };
  return { draw };
}
