import * as THREE from 'three';
import screenVertex from './shaders/screen.vert.glsl?raw';
import gatherFragment from './shaders/gather.frag.glsl?raw';
import finalFragment from './shaders/final.frag.glsl?raw';

const LEAST = 0.05, // of each new picture goes into what is there already
  STEPS = 16, // places within a pixel
  ENOUGH = 12; // pictures: from then on they are smooth without any help

// evenly spread numbers from 0 to 1 (Halton)
const spread = (i, base) => {
  let [result, share] = [0, 1];
  for (; i > 0; i = Math.floor(i / base)) result += (share /= base) * (i % base);
  return result;
};
const SHIFTS = Array.from({ length: STEPS }, (_, i) => [spread(i + 1, 2) - 0.5, spread(i + 1, 3) - 0.5]);

/**
 * From what was drawn to what is on the screen. While the camera rests, every picture looks through another part of each pixel, and all of
 * them are put together: after a third of a second it is as sharp as one drawn many times as large. Then it gets a little sharper and richer.
 */
export function makePicture({ renderer, camera, uniforms, viewProjection, quality, warm }) {
  const canGather = Boolean(
      renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float'),
    ),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    flat = new THREE.Scene(),
    size = new THREE.Vector2(),
    before = new THREE.Matrix4();
  quad.frustumCulled = false;
  flat.add(quad);
  const makeMaterial = (fragmentShader, uniforms) =>
      new THREE.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false }),
    gather = makeMaterial(gatherFragment, { uNow: { value: null }, uBefore: { value: null }, uShare: { value: 1 } }),
    final = makeMaterial(finalFragment, {
      uPicture: { value: null },
      uMap: uniforms.uMap,
      uNight: uniforms.uNight,
      uSharpen: { value: 0.5 },
    });
  warm.first.push(gather, final);
  const makeTarget = (options) =>
    new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, ...options });
  // the graphics chip smooths the edges while the camera moves. It is the dearest part of a picture, so at rest it is left out
  const smooth = makeTarget({ samples: 4, stencilBuffer: true }),
    plain = makeTarget({ stencilBuffer: true });
  quad.layers.enableAll(); // underground the camera sees another layer, and this is always to be seen
  let [gathered, next] = [0, 1].map(() =>
      makeTarget({ depthBuffer: false, type: canGather ? THREE.HalfFloatType : THREE.UnsignedByteType }),
    ),
    still = 0; // how many pictures the camera has rested for

  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(flat, camera);
  };
  const isResting = () => {
    const isSame = viewProjection.elements.every(
      (value, i) => Math.abs(value - before.elements[i]) <= Math.abs(value) * 1e-6 + 1e-7,
    );
    before.copy(viewProjection);
    return isSame;
  };
  /** render(): draws the scene */
  const draw = (render) => {
    renderer.getDrawingBufferSize(size);
    const samples = quality.level < 2 ? 4 : 2;
    if (smooth.samples != samples) {
      smooth.samples = samples;
      smooth.dispose();
    }
    if (smooth.width != size.x || smooth.height != size.y) {
      for (const target of [smooth, plain, gathered, next]) target.setSize(size.x, size.y);
      still = -1;
    }
    still = isResting() ? still + 1 : 0;
    const drawn = still > ENOUGH && canGather ? plain : smooth,
      { elements } = camera.projectionMatrix,
      [x, y] = [elements[8], elements[9]];
    if (still > 0) {
      const [dx, dy] = SHIFTS[still % STEPS];
      elements[8] += (2 * dx) / size.x;
      elements[9] += (2 * dy) / size.y;
    }
    renderer.setRenderTarget(drawn);
    render();
    elements[8] = x;
    elements[9] = y;
    if (still > 0 && canGather) {
      gather.uniforms.uNow.value = drawn.texture;
      gather.uniforms.uBefore.value = still > 1 ? gathered.texture : drawn.texture;
      gather.uniforms.uShare.value = Math.max(LEAST, 1 / still);
      pass(gather, next);
      [gathered, next] = [next, gathered];
    }
    final.uniforms.uPicture.value = (still > 0 && canGather ? gathered : drawn).texture;
    pass(final, null);
  };
  return { draw, target: smooth };
}
