const KEPT = 'level',
  FEW_CORES = 4, // a computer with so few of them starts in the middle
  LAST_RESORT = 4000, // milliseconds it has to be too much before the picture gets less sharp: a flight passes
  ENOUGH_FRAMES = 45, // to judge by
  middleOf = (numbers) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] || 0;

// the level this device can hold is kept for the next visit, so the picture does not have to change while someone looks
const keepLevel = (level) => {
  try {
    localStorage.setItem(KEPT, level);
  } catch {
    // no storage: it is found again next time
  }
};
/** The level to begin with. The last one, which is less sharp, is never kept */
export const keptLevel = (bestLevel, worstLevel) => {
  try {
    const level = Number(localStorage.getItem(KEPT) ?? (navigator.hardwareConcurrency <= FEW_CORES ? bestLevel + 2 : bestLevel));
    return Math.min(worstLevel - 1, Math.max(bestLevel, level || 0));
  } catch {
    return bestLevel;
  }
};

/**
 * Lowers and raises the level of detail to what this device can do. It measures what a frame costs on the graphics chip where the browser
 * allows that, otherwise it goes by missed frames.
 */
const makeGovernor = ({ renderer, quality, setLevel, bestLevel, worstLevel, resize }) => {
  const gl = renderer.getContext(),
    getTimer = () => gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let timer = getTimer(),
    query = null,
    pending = null,
    chipTimes = [],
    gaps = [],
    pageTimes = [],
    cost = 0, // milliseconds a frame
    easySince = 0,
    heavyFrom = 0,
    restUntil = 0,
    drops = quality.level > bestLevel ? 1 : 0; // the kept level is lower for a reason
  const heavySince = quality.level > bestLevel ? { [quality.level - 1]: performance.now() } : {}; // when a level was too much. It is not tried again soon: a picture that goes up and down blinks
  const forget = () => {
    chipTimes = [];
    gaps = [];
    pageTimes = [];
  };
  const changeLevel = (step, now, rest) => {
    setLevel(quality.level + step);
    keepLevel(quality.level);
    resize();
    easySince = 0;
    restUntil = now + rest;
  };
  return {
    cost: () => cost,
    // phones take the graphics memory away from an app in the background. The picture comes back by itself, the measuring starts anew
    restart() {
      query = pending = null;
      timer = getTimer();
    },
    decide(now) {
      if (now < restUntil || gaps.length <= ENOUGH_FRAMES) return;
      const budget = 1000 / quality.fps,
        late = gaps.filter((gap) => gap > budget * 1.45).length / gaps.length;
      cost = middleOf(chipTimes) + middleOf(pageTimes) * 0.5;
      // only the last level is less sharp: it comes when nothing else helps, and goes as soon as it can
      const isLast = quality.level == worstLevel,
        limit = quality.level == worstLevel - 1 ? 1 : 0.9,
        isTooMuch = timer ? cost > budget * limit || late > 0.5 : late > 0.3,
        isEasy = (timer ? cost < budget * (isLast ? 0.68 : 0.72) : late < 0.04) && late < 0.15;
      forget();
      if (!isTooMuch) heavyFrom = 0;
      if (isTooMuch) {
        easySince = 0;
        heavySince[quality.level] = now;
        heavyFrom ||= now;
        if (isLast || (quality.level == worstLevel - 1 && now - heavyFrom < LAST_RESORT)) return;
        // as far as it has to go at once: one change is hardly seen, three in a row are
        const steps = cost > budget * 1.25 ? 2 : 1;
        heavyFrom = 0;
        changeLevel(Math.min(steps, Math.max(1, worstLevel - 1 - quality.level)), now, 900);
        drops++;
      } else if (isEasy && quality.level > bestLevel) {
        easySince ||= now;
        const isRecent = now - (heavySince[quality.level - 1] ?? -Infinity) < 45000 * drops;
        if (now - easySince > (isLast ? 4000 * drops : 5000) && (isLast || !isRecent)) changeLevel(-1, now, 1500);
      } else easySince = 0;
    },
    /** Draws a frame and measures it. gap: milliseconds since the one before. counts: whether it says something about this device */
    measure(draw, gap, counts, isWarming) {
      if (timer && query && !pending) {
        pending = query;
        query = null;
      }
      if (pending && gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && counts)
          chipTimes.push(gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(pending);
        pending = null;
      }
      const measured = timer && !pending ? gl.createQuery() : null;
      if (measured) gl.beginQuery(timer.TIME_ELAPSED_EXT, measured);
      const start = performance.now();
      try {
        draw();
      } finally {
        if (measured) {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          query = measured;
        }
      }
      if (isWarming) forget();
      else if (counts) {
        pageTimes.push(performance.now() - start);
        gaps.push(gap);
      }
    },
  };
};

export function makeLoop(world, drawFrame) {
  const { canvas, quality, resize, rig, view } = world,
    governor = makeGovernor(world);
  let last = 0,
    isRunning = false;

  // full pace while something near is moving, slower when the picture hardly changes, faster while you drag if there is room
  const paceNow = (now) => {
    const isDragged = rig.pointers.size > 0,
      cost = governor.cost();
    if (isDragged && cost && cost < 11) return 60;
    const isMoving =
      rig.flight || isDragged || now < rig.busyUntil || rig.following || Math.hypot(...rig.slide) > 0.3 || rig.depth > 0;
    return isMoving || world.city.isLoading() || view.d < 6000 ? quality.fps : 15;
  };
  const loop = (now) => {
    if (!isRunning) return;
    requestAnimationFrame(loop);
    if (document.hidden) {
      last = 0;
      return;
    }
    const fps = paceNow(now);
    if (now - last < 1000 / fps - 4) return;
    const gap = last ? now - last : 33;
    last = now;
    governor.decide(now); // before the picture is drawn: another size empties it
    const counts = !world.isWarming && gap < 400 && fps == quality.fps;
    governor.measure(() => drawFrame(now, Math.min(0.1, gap / 1000)), gap, counts, world.isWarming);
  };

  // another size empties the picture: draw it again before it is shown
  new ResizeObserver(() => {
    resize();
    if (isRunning && !document.hidden) drawFrame(performance.now(), 0);
  }).observe(canvas);
  canvas.addEventListener('webglcontextrestored', governor.restart);

  return {
    cost: governor.cost,
    start() {
      if (isRunning) return;
      isRunning = true;
      resize();
      requestAnimationFrame(loop);
    },
    stop() {
      isRunning = false;
    },
  };
}
