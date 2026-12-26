import * as THREE from 'three';
import { clamp, smooth } from '../../engine/math.js';
import { ORDER } from '../../engine/measures.js';
import vertex from '../shaders/title.vert.glsl?raw';
import fragment from '../shaders/title.frag.glsl?raw';

const AWAY = 260, // metres: behind the houses nearby
  STAYS = 0.9, // seconds
  FADES = 0.35;

/** The title of the intro, standing in the city: houses and trains pass in front of it */
export function makeTitle({ scene, camera, screen, makeMaterial, addMesh }) {
  let title = null; // { mesh, rect, age: seconds since it was let go, or null while it stays in its place on the screen }
  const corner = new THREE.Vector3(),
    forward = new THREE.Vector3(),
    size = new THREE.Vector3();
  // the place in the city that is seen at a point of the screen
  const placeAt = (x, y, target) => {
    target
      .set((x / screen.width) * 2 - 1, 1 - (y / screen.height) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position);
    return target.multiplyScalar(AWAY / target.dot(forward)).add(camera.position);
  };
  const place = ({ mesh, rect }) => {
    camera.getWorldDirection(forward);
    const left = placeAt(rect.left, rect.top, new THREE.Vector3()),
      width = placeAt(rect.left + rect.width, rect.top, corner).distanceTo(left),
      height = placeAt(rect.left, rect.top + rect.height, corner).distanceTo(left),
      middle = placeAt(rect.left + rect.width / 2, rect.top + rect.height / 2, corner);
    mesh.matrix.compose(middle, camera.quaternion, size.set(width, height, 1));
    mesh.matrixWorld.copy(mesh.matrix);
  };
  const remove = () => {
    if (!title) return;
    const { mesh } = title;
    title = null;
    scene.remove(mesh);
    mesh.material.uniforms.uPicture.value.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  };
  return {
    /** picture: a canvas. rect: where it is on the screen, in pixels */
    show(picture, rect) {
      remove();
      const texture = new THREE.CanvasTexture(picture);
      texture.premultiplyAlpha = true;
      const material = makeMaterial(
        vertex,
        fragment,
        {
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
        },
        { uPicture: { value: texture }, uShare: { value: 1 } },
      );
      title = { mesh: addMesh(new THREE.PlaneGeometry(1, 1), material, ORDER.TITLE), rect, age: null };
    },
    /** From now on it stays where it is in the city, and goes after a moment */
    letGo() {
      if (title) title.age ??= 0;
    },
    /** It goes now */
    fade() {
      if (title) title.age = Math.max(title.age ?? 0, STAYS);
    },
    draw(dt) {
      if (!title) return;
      if (title.age === null) return place(title);
      title.age += dt;
      const gone = clamp((title.age - STAYS) / FADES);
      if (gone == 1) return remove();
      title.mesh.material.uniforms.uShare.value = 1 - smooth(gone);
    },
  };
}
