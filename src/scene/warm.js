import * as T from 'three';

/* Programs for the graphics chip, made ready before they are needed. Left alone, each is made the moment something new comes into view, and the picture
   stands still for it: up to a quarter of a second, right in the middle of the first flight into the city. */
export function makeWarm(K) {
  const { R, scene, cam, cs } = K,
    gl = R.getContext(),
    par = gl.getExtension('KHR_parallel_shader_compile'),
    program = (m) => R.properties.get(m).currentProgram,
    runs = (p) => gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost(),
    rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
  R.debug.checkShaderErrors = false; // looking for errors makes the browser wait for each program. Here they are looked for once it is done

  // until the browser and the chip are done with everything asked so far. The page goes on meanwhile
  const done = async (l = []) => {
    if (par) for (let n = 0; n < 250 && !l.every((p) => p.isReady()); n++) await rest(12);
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let n = 0; n < 250 && gl.getSyncParameter(s, gl.SYNC_STATUS) != gl.SIGNALED; n++) await rest(12);
    gl.deleteSync(s);
  };
  const make = (o) => {
    if (program(o.material)) return null;
    R.compile(o, cam, scene);
    return program(o.material);
  };

  // some drivers finish a program only when something is drawn with it: so each draws once, on a pixel or two, before the picture is cleared
  const room = new T.Scene(),
    port = new T.Vector4();
  let turn = null,
    drawn = null;
  const draw = () => {
    if (!turn) return;
    const g = turn.geometry,
      n = g.instanceCount;
    if (n === 0) g.instanceCount = 1;
    turn.layers.mask = cam.layers.mask;
    R.getViewport(port);
    R.setViewport(0, 0, 2, 2);
    R.render(room, cam);
    R.setViewport(port);
    if (n === 0) g.instanceCount = 0;
    room.clear();
    turn = null;
    drawn();
  };
  const filled = (g) => g.attributes.position?.count > 0 && Object.values(g.attributes).every((a) => a.count > 0);
  const once = (o) =>
    new Promise((ok) => {
      let q;
      if (o.isInstancedMesh) {
        q = new T.InstancedMesh(o.geometry, o.material, 1);
        q.instanceMatrix = o.instanceMatrix;
        q.instanceColor = o.instanceColor;
      } else q = new T.Mesh(o.geometry, o.material);
      q.frustumCulled = q.matrixAutoUpdate = false;
      room.add(q);
      turn = q;
      drawn = ok;
      setTimeout(ok, 1500);
    });

  return {
    draw,
    // for the first picture: all it needs, at once
    async first() {
      const l = new Set();
      scene.traverseVisible((o) => {
        const p = o.material && o.layers.test(cam.layers) && make(o);
        if (p) l.add(p);
      });
      await done([...l]);
      if (![...l].every(runs)) throw new Error('a program of the 3D view does not run here');
    },
    // everything else, one after the other, while the camera rests
    async others() {
      const seen = new Set(),
        of = new Map(),
        empty = new T.BufferGeometry();
      scene.traverseVisible((o) => o.material && o.layers.test(cam.layers) && seen.add(program(o.material)));
      scene.traverse((o) => {
        if (o.material && (!of.has(o.material) || !filled(of.get(o.material).geometry))) of.set(o.material, o);
      });
      for (const m of K.mats) {
        K.warming = false;
        while (cs.fly || K.camera.ptr.size || performance.now() < cs.busyT || document.hidden) await rest(150);
        const o = of.get(m) || new T.Mesh(empty, m),
          p = make(o) || program(m);
        if (seen.has(p)) continue;
        seen.add(p);
        K.warming = true;
        await done([p]);
        if (!runs(p)) console.warn('A program of the 3D view does not run here:', gl.getProgramInfoLog(p.program));
        else if (filled(o.geometry)) await once(o);
        else {
          p.getUniforms();
          p.getAttributes();
        }
        await done();
      }
      K.warming = false;
    },
  };
}
