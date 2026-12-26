import * as THREE from 'three';
import buildingSize from './shaders/building-size.glsl?raw';
import { tiledShare } from './city/look.js';
import planVertex from './shaders/plan.vert.glsl?raw';
import planFragment from './shaders/plan.frag.glsl?raw';

const SIZE = 512, // pixels
  AREAS = [768, 1536, 3072], // metres
  STEP = 64;

// as in common.glsl
const NOISE = `float random(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n`;
/**
 * How high the city is, seen from right above: a small picture of the houses around the camera. From it every wall and street knows how much
 * of the sky it sees, so narrow lanes are darker than wide roads and roofs. See openAt in common.glsl
 */
export function makePlan({ renderer, uniforms, view, quality, warm }) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }),
    scene = new THREE.Scene(),
    camera = new THREE.Camera(),
    uArea = uniforms.uPlanArea.value,
    drawn = { x: 0, z: 0, area: 0 },
    outline = new THREE.PlaneGeometry(1, 1),
    material = new THREE.ShaderMaterial({
      vertexShader: NOISE + tiledShare + buildingSize + planVertex,
      fragmentShader: planFragment,
      uniforms: { uPlanArea: uniforms.uPlanArea },
      side: THREE.DoubleSide,
    });
  warm.first.push(material);
  let isOld = true;
  /** attributes: aPlace and aSize of the houses. Returns what to give to remove */
  const add = ({ aPlace, aSize }, count, middle) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', outline.attributes.position);
    geometry.setIndex(outline.index);
    geometry.setAttribute('aPlace', aPlace);
    geometry.setAttribute('aSize', aSize);
    geometry.instanceCount = count;
    const mesh = new THREE.Mesh(geometry, material);
    Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, userData: middle });
    scene.add(mesh);
    isOld = true;
    return mesh;
  };
  const remove = (mesh) => {
    scene.remove(mesh);
    mesh.geometry.dispose();
    isOld = true;
  };
  let richness = quality.isSimple ? 0 : 1;
  const draw = () => {
    const strength = Math.min(1, Math.max(0, (3400 - view.d) / 1400));
    richness += ((quality.isSimple ? 0 : 1) - richness) * 0.04; // softly, when the level changes
    uArea.w = richness < 0.02 ? 0 : strength * richness;
    if (!uArea.w) return;
    const area = AREAS.find((metres) => metres > view.d * 1.7) ?? AREAS.at(-1),
      x = Math.round((view.x - (Math.sin(view.a) * -area) / 6) / STEP) * STEP,
      z = Math.round((view.z - (Math.cos(view.a) * area) / 6) / STEP) * STEP;
    if (!isOld && area == drawn.area && Math.hypot(x - drawn.x, z - drawn.z) < area * 0.12) return;
    Object.assign(drawn, { x, z, area });
    isOld = false;
    uArea.set(x - area / 2, z - area / 2, area, strength * richness);
    for (const mesh of scene.children)
      mesh.visible = Math.max(Math.abs(mesh.userData.x - x), Math.abs(mesh.userData.z - z)) < area / 2 + 520;
    uniforms.uPlan.value = null;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    uniforms.uPlan.value = target.texture;
  };
  return { add, remove, draw };
}
