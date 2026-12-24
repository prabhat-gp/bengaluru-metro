/* The frame loop, and the governor that keeps the work per frame inside what this device can do: it measures what a frame costs and lowers or raises the level of detail. */
export function makeLoop(K, frame) {
  const { R, Q, LEVELS, setLevel, size, small, canvas, cs, view } = K;
  // another size empties the picture: draw it again before it is shown
  new ResizeObserver(() => {
    size();
    if (running && !document.hidden) frame(performance.now(), 0);
  }).observe(canvas);
  const gl = R.getContext(),
    timer = () => gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let tq = timer(),
    last = 0,
    running = false,
    query = null,
    pending = null,
    gpu = [],
    gaps = [],
    cpu = [],
    goodT = 0,
    holdT = 0,
    ms = 0,
    fail = 0;
  // phones take the graphics memory away from an app in the background. The picture comes back by itself, the measuring starts anew
  canvas.addEventListener('webglcontextrestored', () => {
    query = pending = null;
    tq = timer();
  });
  // cost of a frame: measured on the graphics chip where the browser allows it, otherwise from missed frames
  const mid = (a) => {
    const b = [...a].sort((x, y) => x - y);
    return b[b.length >> 1] || 0;
  };
  const govern = (now) => {
    if (now < holdT || gaps.length < 30) return;
    const t = mid(gpu) + mid(cpu) * 0.5,
      budget = 1000 / Q.fps,
      late = gaps.filter((g) => g > budget * 1.45).length / gaps.length;
    ms = t;
    const over = tq ? t > budget * 0.74 || late > 0.5 : late > 0.3,
      easy = (tq ? t < budget * 0.36 : late < 0.04) && late < 0.15;
    gaps.length = gpu.length = cpu.length = 0;
    if (over) {
      goodT = 0;
      if (Q.level < LEVELS.length - 1) {
        setLevel(Q.level + 1);
        size();
        holdT = now + 900;
        fail++;
      }
    } else if (easy && Q.level > (small ? 1 : 0)) {
      goodT = goodT || now;
      if (now - goodT > 9000 * (1 + fail)) {
        setLevel(Q.level - 1);
        size();
        holdT = now + 1500;
        goodT = 0;
      }
    } else goodT = 0;
  };
  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (document.hidden) {
      last = 0;
      return;
    }
    // full pace while something near is moving, slower when the picture hardly changes, faster while you drag if there is room
    const active =
        cs.fly ||
        K.camera.ptr.size ||
        now < cs.busyT ||
        cs.follow ||
        Math.hypot(...cs.vel) > 0.3 ||
        K.city.info.waiting ||
        cs.deep > 0,
      fps = K.camera.ptr.size && ms && ms < 11 ? 60 : active || view.d < 6000 ? Q.fps : 15;
    if (now - last < 1000 / fps - 4) return;
    const gap = last ? now - last : 33,
      dt = Math.min(0.1, gap / 1000);
    last = now;
    // before the picture is drawn: another size empties it
    if (gaps.length > 45) govern(now);
    const count = !K.warming && gap < 400 && fps == Q.fps; // only frames at full pace say something about this device
    if (tq && query && !pending) {
      pending = query;
      query = null;
    }
    if (pending && gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(tq.GPU_DISJOINT_EXT) && count) gpu.push(gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(pending);
      pending = null;
    }
    const m = tq && !pending ? gl.createQuery() : null;
    if (m) gl.beginQuery(tq.TIME_ELAPSED_EXT, m);
    const t0 = performance.now();
    try {
      frame(now, dt);
    } finally {
      if (m) {
        gl.endQuery(tq.TIME_ELAPSED_EXT);
        query = m;
      }
    }
    if (K.warming) gaps.length = gpu.length = cpu.length = 0;
    else if (count) {
      cpu.push(performance.now() - t0);
      gaps.push(gap);
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      size();
      requestAnimationFrame(loop);
    },
    stop() {
      running = false;
    },
    // wait until the graphics chip is done, for measuring
    finish() {
      gl.finish();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    },
    cost: () => ms,
  };
}
