import * as THREE from 'three';

const TRIES = 250,
  PAUSE = 12, // milliseconds
  LONGEST_WAIT = 1500;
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
  let waiting = null; // { mesh, resolve }
  const drawWaiting = () => {
    if (!waiting) return;
    const { mesh, resolve } = waiting,
      { geometry } = mesh,
      isEmpty = geometry.instanceCount === 0;
    if (isEmpty) geometry.instanceCount = 1;
    mesh.layers.mask = camera.layers.mask;
    renderer.getViewport(viewport);
    renderer.setViewport(0, 0, 2, 2);
    renderer.render(room, camera);
    renderer.setViewport(viewport);
    if (isEmpty) geometry.instanceCount = 0;
    room.clear();
    waiting = null;
    resolve();
  };
  const isFilled = ({ attributes }) =>
    attributes.position?.count > 0 && Object.values(attributes).every((attribute) => attribute.count > 0);
  const drawOnce = ({ isInstancedMesh, geometry, material, instanceMatrix, instanceColor }) =>
    new Promise((resolve) => {
      const mesh = isInstancedMesh ? new THREE.InstancedMesh(geometry, material, 1) : new THREE.Mesh(geometry, material);
      if (isInstancedMesh) Object.assign(mesh, { instanceMatrix, instanceColor });
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      room.add(mesh);
      waiting = { mesh, resolve };
      setTimeout(resolve, LONGEST_WAIT);
    });

  /** All that the first picture needs, at once */
  const warmFirst = async () => {
    const programs = new Set();
    scene.traverseVisible((object) => {
      const program = isSeen(object) && makeProgram(object);
      if (program) programs.add(program);
      if (isSeen(object)) world.asShadow(object, () => programs.add(makeProgram(object) || programOf(object.material)));
    });
    await finish([...programs]);
    if (![...programs].every(works)) throw new Error('a program of the 3D view does not run here');
  };
  const isBusy = () => rig.flight || rig.pointers.size || performance.now() < rig.busyUntil || document.hidden;
  /** Everything else, one after the other, while the camera rests */
  const warmOthers = async () => {
    const done = new Set(),
      users = new Map(), // material → an object that shows it, if possible one with something in it
      empty = new THREE.BufferGeometry();
    scene.traverseVisible((object) => isSeen(object) && done.add(programOf(object.material)));
    scene.traverse((object) => {
      const { material } = object;
      if (material && !(users.has(material) && isFilled(users.get(material).geometry))) users.set(material, object);
    });
    for (const material of materials) {
      world.isWarming = false;
      while (isBusy()) await pause(150);
      const object = users.get(material) || new THREE.Mesh(empty, material),
        program = makeProgram(object) || programOf(material);
      if (done.has(program)) continue;
      done.add(program);
      world.isWarming = true;
      world.asShadow(object, () => makeProgram(object));
      await finish([program]);
      if (!works(program)) console.warn('A program of the 3D view does not run here:', gl.getProgramInfoLog(program.program));
      else if (isFilled(object.geometry)) await drawOnce(object);
      else {
        program.getUniforms();
        program.getAttributes();
      }
      await finish();
    }
    world.isWarming = false;
  };
  return { drawWaiting, warmFirst, warmOthers };
}
