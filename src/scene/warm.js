import * as THREE from 'three';
import { ORDER } from './measures.js';

const TRIES = 600,
  PAUSE = 5, // milliseconds
  LONGEST_WAIT = 1500,
  BETWEEN = 50,
  AT_ONCE = 4,
  LATER = [ORDER.THINGS, ORDER.RAILINGS, ORDER.VEHICLES, ORDER.BOARDS]; // what the first picture can do without
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Makes the programs for the graphics chip ready before they are needed. Left alone, each is made the moment something new comes into view,
 * and the picture stands still for it: up to a quarter of a second, right in the middle of the first flight into the city.
 */
export function makeWarm(world) {
  const { renderer, scene, camera, rig, materials } = world,
    gl = renderer.getContext(),
    canAsk = Boolean(gl.getExtension('KHR_parallel_shader_compile')),
    programOf = (material) => renderer.properties.get(material).currentProgram,
    works = ({ program }) => gl.getProgramParameter(program, gl.LINK_STATUS) || gl.isContextLost(),
    isSeen = ({ material, layers }) => material && layers.test(camera.layers);
  renderer.debug.checkShaderErrors = false; // looking for errors makes the browser wait for each program. Here it is done once they are ready

  // until the browser and the chip are done with everything asked so far. The page goes on meanwhile
  const finish = async (programs = []) => {
    if (canAsk) for (let i = 0; i < TRIES && !programs.every((program) => program.isReady()); i++) await pause(PAUSE);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < TRIES && gl.getSyncParameter(sync, gl.SYNC_STATUS) != gl.SIGNALED; i++) await pause(PAUSE);
    gl.deleteSync(sync);
  };
  // the program for an object, or null when it was there already
  const makeProgram = (object) => {
    if (programOf(object.material)) return null;
    renderer.compile(object, camera, scene);
    return programOf(object.material);
  };

  // some drivers finish a program only when something is drawn with it: so each draws once, on a pixel or two, before the picture is cleared
  const room = new THREE.Scene(),
    viewport = new THREE.Vector4();
  const drawSmall = (mesh) => {
    const { geometry } = mesh,
      isEmpty = geometry.instanceCount === 0;
    if (isEmpty) geometry.instanceCount = 1;
    mesh.layers.mask = camera.layers.mask;
    room.add(mesh);
    renderer.getViewport(viewport);
    renderer.setViewport(0, 0, 2, 2);
    renderer.render(room, camera);
    renderer.setViewport(viewport);
    if (isEmpty) geometry.instanceCount = 0;
    room.clear();
  };
  let isShown = false, // the city is on screen: only while a frame is drawn may anything be drawn
    waiting = null; // { mesh, resolve }
  const drawWaiting = () => {
    if (!waiting) return;
    const { mesh, resolve } = waiting;
    waiting = null;
    drawSmall(mesh);
    resolve();
  };
  const isFilled = ({ attributes }) =>
    attributes.position?.count > 0 && Object.values(attributes).every((attribute) => attribute.count > 0);
  const drawOnce = ({ isInstancedMesh, geometry, instanceMatrix, instanceColor }, material) => {
    const mesh = isInstancedMesh ? new THREE.InstancedMesh(geometry, material, 1) : new THREE.Mesh(geometry, material);
    if (isInstancedMesh) Object.assign(mesh, { instanceMatrix, instanceColor });
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    if (!isShown) return drawSmall(mesh);
    return new Promise((resolve) => {
      waiting = { mesh, resolve };
      setTimeout(resolve, LONGEST_WAIT);
    });
  };
  // one program, from its text until the chip has drawn with it. The page goes on in between. Returns whether it runs here
  const warmOne = async (object, material = object.material) => {
    const usual = object.material;
    object.material = material;
    const program = makeProgram(object) || programOf(material);
    object.material = usual;
    await finish([program]);
    if (!works(program)) return false;
    if (isFilled(object.geometry)) await drawOnce(object, material);
    else {
      program.getUniforms();
      program.getAttributes();
    }
    await finish();
    return true;
  };

  let putOff = []; // what is not drawn yet: { object, material }
  const show = async ({ object, material }) => {
    material.visible = true;
    if (!(await warmOne(object, material))) console.warn('A program of the 3D view does not run here');
  };
  /**
   * What the first picture needs: ground, houses, trees, tracks, trains and sky. The rest follows while there is time, in milliseconds
   * since the page was opened. What is left then comes when the city is on screen: shadows, cars, the details of stations, routes
   */
  const warmFirst = async (until) => {
    const users = new Map(), // material → an object with it
      shadows = [];
    scene.traverseVisible((object) => isSeen(object) && !users.has(object.material) && users.set(object.material, object));
    const objects = [...users.values()],
      canWait = ({ renderOrder, material }) =>
        (LATER.includes(renderOrder) && !('PIER' in material.defines)) || renderOrder > ORDER.TITLE;
    for (const object of objects) world.asShadow(object, ({ material }) => shadows.push({ object, material }));
    putOff = [...shadows, ...objects.filter(canWait).map((object) => ({ object, material: object.material }))].filter(
      ({ material }) => !programOf(material),
    );
    for (const { material } of putOff) material.visible = false;
    const first = objects.filter(({ material }) => material.visible);
    // all at once, so the browser can work on several, then drawn a few at a time
    first.forEach(makeProgram);
    await finish(first.map(({ material }) => programOf(material)));
    for (const [i, object] of first.entries()) {
      if (!works(programOf(object.material))) throw new Error('a program of the 3D view does not run here');
      if (isFilled(object.geometry)) drawOnce(object, object.material);
      if (i % AT_ONCE == AT_ONCE - 1) await finish();
    }
    await finish();
    while (putOff.length && performance.now() < until) await show(putOff.shift());
    isShown = true;
  };
  const isBusy = () => rig.flight || rig.pointers.size || performance.now() < rig.busyUntil || document.hidden;
  /** Everything else, one after the other: at once what the picture still lacks, then what may come into view, while the camera rests */
  const warmOthers = async () => {
    const done = new Set(),
      users = new Map(), // material → an object that shows it, if possible one with something in it
      empty = new THREE.BufferGeometry();
    while (putOff.length) {
      world.isWarming = true;
      await show(putOff.shift());
      await pause(BETWEEN);
    }
    scene.traverseVisible((object) => isSeen(object) && done.add(programOf(object.material)));
    scene.traverse((object) => {
      const { material } = object;
      if (material && !(users.has(material) && isFilled(users.get(material).geometry))) users.set(material, object);
    });
    for (const material of materials) {
      world.isWarming = false;
      while (isBusy()) await pause(150);
      const object = users.get(material) || new THREE.Mesh(empty, material);
      if (done.has(programOf(material))) continue;
      world.isWarming = true;
      world.asShadow(object, () => makeProgram(object));
      if (!(await warmOne(object, material))) console.warn('A program of the 3D view does not run here');
      done.add(programOf(material));
    }
    world.isWarming = false;
  };
  return { drawWaiting, warmFirst, warmOthers };
}
