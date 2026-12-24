import * as T from 'three';

/* The camera: flying to a view, turning and zooming by hand, following a train outside, through tunnels and from the driver's seat. */
export function makeCamera(K) {
  const { canvas, cam, U, PX, view, clock, cs, LN, at, laneOf, dirOf, apart, LANE, MOUTH, CAR, where, fr, focus } = K,
    V3 = new T.Vector3(),
    VP = K.VP,
    look = new T.Vector3(),
    o1 = {},
    o2 = {};
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    BND = [-30000, 34000, -38000, 36000];
  const maxD = () => cs.farD; // how far out the view may go: further on narrow screens, so the whole district fits
  const minP = (d) => Math.max(0.07, Math.min(0.62, 0.07 + (d - 2500) / 42000)),
    clampView = () => {
      view.d = Math.max(45, Math.min(maxD(), view.d));
      view.p = Math.max(minP(view.d), Math.min(1.5, view.p));
      view.x = Math.max(BND[0], Math.min(BND[1], view.x));
      view.z = Math.max(BND[2], Math.min(BND[3], view.z));
    };
  /* One move from a view to another: the shortest way to see it, going up and forward at the same time and down again (van Wijk and Nuij, 2003).
     A new move that starts while another is under way takes over gently, so the camera never stops in between */
  const RHO = 1.3;
  const flight = (a, b, ms) => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      D = Math.hypot(dx, dz),
      w0 = a.d,
      w1 = b.d,
      y1 = b.y,
      turn = wrap(b.a - a.a);
    let S, path;
    if (D < w0 * 0.02 + 1) {
      S = Math.abs(Math.log(w1 / w0)) / RHO;
      path = (t) => [t, w0 * Math.pow(w1 / w0, t)];
    } else {
      const r2 = RHO * RHO,
        b0 = (w1 * w1 - w0 * w0 + r2 * r2 * D * D) / (2 * w0 * r2 * D),
        b1 = (w1 * w1 - w0 * w0 - r2 * r2 * D * D) / (2 * w1 * r2 * D),
        r0 = -Math.asinh(b0),
        r1 = -Math.asinh(b1);
      S = (r1 - r0) / RHO;
      path = (t) => {
        const k = RHO * t * S + r0;
        return [(w0 / (r2 * D)) * (Math.cosh(r0) * Math.tanh(k) - Math.sinh(r0)), (w0 * Math.cosh(r0)) / Math.cosh(k)];
      };
    }
    const T1 = ms || Math.max(700, Math.min(4600, 520 + S * 780 + Math.abs(turn) * 260));
    return {
      b,
      t: 0,
      ms: T1,
      off: { x: 0, y: 0, z: 0, a: 0 }, // see rebase
      // where the camera is, dt milliseconds later
      at(o) {
        let t = Math.max(0, Math.min(1, this.t / T1));
        t = t * t * t * (t * (t * 6 - 15) + 10);
        const [u, d] = path(t),
          { off } = this;
        o.x = a.x + dx * u + off.x;
        o.z = a.z + dz * u + off.z;
        o.d = d;
        o.y = a.y + (y1 - a.y) * t + off.y;
        o.p = Math.max(a.p + (b.p - a.p) * t, Math.min(minP(d), Math.max(a.p, b.p, minP(d) * 0.9)));
        o.a = a.a + turn * t + off.a;
        return o;
      },
    };
  };
  const goTo = (v, ms) => {
    cs.vel = [0, 0];
    const b = { ...view, ...v, y: v.y || 0 };
    if (ms !== undefined && ms < 20) {
      Object.assign(view, b);
      cs.fly = null;
      K.next = null;
      return;
    }
    const old = cs.fly;
    cs.fly = flight({ ...view }, b, ms);
    if (old && old.t < old.ms * 0.97) cs.fly.old = old;
    K.next = b.d < 9000 ? (cs.follow ? posOf(cs.follow) : b) : null;
  };
  // where a move has got to, dt seconds on. The move before it fades out, and so does the one before that
  const stepOf = (f, dt) => {
    f.t += dt * 1000;
    const A = f.at((f.pos ||= {})),
      k = f.old ? Math.min(1, f.t / Math.min(700, f.ms * 0.6)) : 1;
    if (k < 1) {
      const e = k * k * (3 - 2 * k),
        B = stepOf(f.old, dt);
      for (const q of ['x', 'z', 'y', 'p']) A[q] = B[q] + (A[q] - B[q]) * e;
      A.d = B.d * Math.pow(A.d / B.d, e);
      A.a = B.a + wrap(A.a - B.a) * e;
    } else f.old = null;
    return A;
  };
  const flyStep = (dt) => {
    const f = cs.fly;
    Object.assign(view, stepOf(f, dt));
    if (f.t >= f.ms) {
      cs.fly = null;
      K.next = null;
    }
  };
  const panBy = (dx, dy) => {
    const k = view.d * PX.value,
      c = Math.cos(view.a),
      s = Math.sin(view.a),
      f = 1 / Math.max(0.34, Math.sin(view.p));
    view.x -= (dx * c + dy * s * f) * k;
    view.z -= (-dx * s + dy * c * f) * k;
    clampView();
  };
  const rot = (dx, dy) => {
    view.a -= dx * 0.0052;
    view.p += dy * 0.0042;
    clampView();
  };
  // zoom towards a point on the screen, as maps do
  const ray = (px, py) => {
    V3.set((px / canvas.clientWidth) * 2 - 1, 1 - (py / canvas.clientHeight) * 2, 0.5)
      .unproject(cam)
      .sub(cam.position);
    const t = -cam.position.y / V3.y;
    return V3.y < -0.01 && t < view.d * 4 ? [cam.position.x + V3.x * t, cam.position.z + V3.z * t] : null;
  };
  const zoom = (k, px, py) => {
    release();
    const g = !cs.follow && px !== undefined && ray(px, py),
      d0 = view.d;
    cs.fly = null;
    view.d *= k;
    clampView();
    const r = view.d / d0;
    if (g) {
      view.x = g[0] + (view.x - g[0]) * r;
      view.z = g[1] + (view.z - g[1]) * r;
      clampView();
    }
    poke();
  };
  const release = () => {
      if (cs.follow && K.on.loose) unfollow();
    },
    poke = () => {
      cs.touched = performance.now();
      cs.busyT = cs.touched + 900;
    };
  const ptr = new Map();
  let moved = 0,
    movedT = 0,
    tapT = 0;
  canvas.addEventListener('pointerdown', (e) => {
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    if (ptr.size == 1) {
      moved = 0;
      tapT = performance.now();
    } else moved = 99;
    cs.vel = [0, 0];
    poke();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) {
      return;
    }
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1];
    if (ptr.size == 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      p[0] = e.clientX;
      p[1] = e.clientY;
      if (moved < 5) return;
      cs.fly = null;
      release();
      if (cs.follow || e.buttons == 2 || e.shiftKey || e.ctrlKey || e.metaKey) rot(dx, dy);
      else {
        panBy(dx, dy);
        cs.vel = [cs.vel[0] * 0.5 + dx * 0.5, cs.vel[1] * 0.5 + dy * 0.5];
      }
      movedT = performance.now();
    } else if (ptr.size == 2) {
      const o = [...ptr.values()].find((q) => q != p),
        a0 = Math.atan2(p[1] - o[1], p[0] - o[0]),
        l0 = Math.hypot(p[0] - o[0], p[1] - o[1]);
      p[0] = e.clientX;
      p[1] = e.clientY;
      const a1 = Math.atan2(p[1] - o[1], p[0] - o[0]),
        l1 = Math.hypot(p[0] - o[0], p[1] - o[1]),
        b = canvas.getBoundingClientRect();
      zoom(l0 / Math.max(l1, 1), (p[0] + o[0]) / 2 - b.left, (p[1] + o[1]) / 2 - b.top);
      view.a += wrap(a1 - a0);
      if (!cs.follow) panBy(dx / 2, 0);
      view.p += dy * 0.0022;
      clampView();
    }
    poke();
    K.on.move?.();
  });
  const upEv = (e) => {
    if (!ptr.delete(e.pointerId)) return;
    if (performance.now() - movedT > 90) cs.vel = [0, 0]; // held still before letting go: the map stays where it is
    if (!ptr.size && moved < 5 && performance.now() - tapT < 500 && e.type == 'pointerup' && e.button == 0) {
      const b = canvas.getBoundingClientRect();
      cs.vel = [0, 0];
      K.on.pick?.(K.pick(e.clientX - b.left, e.clientY - b.top));
    }
    poke();
  };
  canvas.addEventListener('pointerup', upEv);
  canvas.addEventListener('pointercancel', upEv);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const u = e.deltaMode == 1 ? 18 : 1;
      zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY * u)) * (e.ctrlKey ? 0.0095 : 0.0021)), e.offsetX, e.offsetY);
      K.on.move?.();
    },
    { passive: false },
  );
  canvas.addEventListener('dblclick', (e) => {
    const g = ray(e.offsetX, e.offsetY);
    if (g && !cs.follow) goTo({ x: g[0], z: g[1], d: view.d * 0.45 }, 700);
    poke();
  });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    const s = 70,
      k = {
        ArrowLeft: () => panBy(s, 0),
        ArrowRight: () => panBy(-s, 0),
        ArrowUp: () => panBy(0, s),
        ArrowDown: () => panBy(0, -s),
        '+': () => zoom(0.8),
        '=': () => zoom(0.8),
        '-': () => zoom(1.25),
        q: () => rot(30, 0),
        e: () => rot(-30, 0),
        r: () => rot(0, 30),
        f: () => rot(0, -30),
      }[e.key];
    if (!k || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    cs.fly = null;
    k();
    poke();
    K.on.move?.();
  });

  /* ---------- finding a clear view of a moving train ---------- */
  const trainPts = (f, t) => {
      const l = LN[f.tr.line],
        s = watch(l, where(f.tr, t));
      return [-2.4, -1.2, 0, 1.2, 2.4].map((k) => {
        const p = at(l, s + k * CAR, {});
        p.y = Math.max(1, p.y + 2.6);
        return p;
      });
    },
    back = (f, t) => {
      const l = LN[f.tr.line],
        s = where(f.tr, t);
      at(l, s, o1);
      at(l, s + dirOf(f.tr, t) * 60, o2);
      return Math.atan2(-(o2.x - o1.x), -(o2.z - o1.z));
    };
  // how much of the train is visible for each [angle, tilt, distance], averaged over the coming seconds
  const clearness = (f, list, ahead) => {
    const sum = list.map(() => 0);
    for (const s of ahead) {
      const t = clock.t + f.off + s * clock.speed,
        P = trainPts(f, t),
        o = P[2],
        h = back(f, t);
      K.city
        .sight(
          P,
          list.map(([a, p, d]) => ({
            x: o.x + d * Math.sin(a + h) * Math.cos(p),
            y: o.y + d * Math.sin(p),
            z: o.z + d * Math.cos(a + h) * Math.cos(p),
          })),
        )
        .forEach((v, i) => (sum[i] += v / ahead.length));
    }
    return sum;
  };
  const bestView = (f, { ahead = [4.5, 9], ds = [view.d], near } = {}) => {
    const sun = wrap(Math.atan2(U.uSun.value.x, U.uSun.value.z) - back(f, clock.t + f.off)),
      L = [];
    for (const a of [0.42, 0.68, 1, 1.4, 1.85, 2.3, 2.7])
      for (const s of [a, -a]) for (const p of [0.2, 0.28, 0.4, 0.56]) for (const d of ds) L.push([s, p, d]);
    const v = clearness(f, L, ahead);
    let b = 0,
      m = -1e9;
    L.forEach(([a, p, d], i) => {
      const q =
        v[i] * 2.6 -
        (near
          ? Math.abs(wrap(a - near[0])) * 0.38 + Math.abs(p - near[1]) * 0.9
          : Math.abs(wrap(a - sun)) * 0.2 + Math.abs(p - 0.27) * 1.1 + (d - ds[0]) * 0.001);
      if (q > m) {
        m = q;
        b = i;
      }
    });
    return { a: L[b][0], p: L[b][1], d: L[b][2], clear: v[b] };
  };
  // while you only watch: if buildings hide the train, or are about to, glide to the nearest clear direction
  const direct = (now) => {
    if (now - cs.dirT < 1300) return;
    cs.dirT = now;
    const c = clearness(cs.follow, [[view.a, view.p, view.d]], [0.4, 2.6])[0];
    if (c >= 0.6) return;
    const b = bestView(cs.follow, { ahead: [2.4, 5.5], near: [view.a, view.p] });
    if (b.clear > c + 0.2) goTo({ a: b.a, p: b.p }, 2600);
  };
  const lens = (W, H, near, far, fov) => {
    const sh = cs.shiftNow,
      sy = cs.shiftYNow;
    cam.fov = fov;
    cam.near = near;
    cam.far = far;
    cam.aspect = W / H;
    if (Math.abs(sh) + Math.abs(sy) > 0.001) cam.setViewOffset(W, H, -W * sh * (1 - cs.cab), H * sy * (1 - cs.cab), W, H);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    fr.setFromProjectionMatrix(VP);
  };
  // the driver's place, reached step by step while "cab" goes from 0 to 1, also on the way back out
  const toCab = () => {
    if (!(cs.cab > 0 && cs.lastF)) return;
    const f = cs.lastF,
      t = clock.t + f.off,
      dr = dirOf(f.tr, t),
      s = where(f.tr, t) + dr * (CAR * 3 + 1),
      l = LN[f.tr.line];
    at(l, s, o1);
    at(l, s + dr * 45, o2);
    const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1,
      dx = (o2.x - o1.x) / m,
      dz = (o2.z - o1.z) / m,
      k = cs.cab * cs.cab * (3 - 2 * cs.cab);
    const n = laneOf(f.tr, t, s) * dr * f.tr.p.dr,
      n2 = laneOf(f.tr, t, s + dr * 45) * dr * f.tr.p.dr;
    V3.set(o1.x + dz * n, o1.y + 3.1, o1.z - dx * n);
    cam.position.lerp(V3, k);
    look.lerp(V3.set(o2.x + dz * (n2 - LANE * 0.4), o2.y + 2.3, o2.z - dx * (n2 - LANE * 0.4)), k);
  };
  // while a train goes into a tunnel and you are still outside, the view stays at the mouth until the train is gone
  const watch = (l, s) => {
    const k = cs.deep > 0.5 ? 0 : Math.max(0, Math.min(1, (300 - view.d) / 50));
    if (k && l.mouths)
      for (const m of l.mouths) {
        const x = (s - m.s) * m.d;
        if (x > -40 && x < 400) return s + (m.s + m.d * (-10 - 30 * Math.exp(-(x + 40) / 30)) - s) * k;
      }
    return s;
  };
  // below the ground the camera rides between the two tracks. Turning the view moves it along the train: behind it, beside it, ahead of it
  const trail = () =>
      Math.cos(Math.PI * Math.max(0, Math.min(1, (Math.abs(wrap(view.a)) - 0.95) / 1.25))) *
      (CAR * 3 + Math.max(5, Math.min(40, view.d * 0.115))),
    along = () => (cs.cab > 0.5 ? -CAR * 3 - 1 : trail());
  const chase = () => {
    const f = cs.lastF,
      l = LN[f.tr.line],
      dr = dirOf(f.tr, clock.t + f.off),
      s = where(f.tr, clock.t + f.off),
      b = trail();
    at(l, s - dr * b, o1);
    at(l, s - dr * (b - 45), o2);
    const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1,
      x = (o2.x - o1.x) / m,
      z = (o2.z - o1.z) / m,
      a = Math.abs(wrap(view.a)),
      k = Math.max(0, Math.min(1, (a - 1.1) / 0.94)),
      y = Math.PI * k * k * (3 - 2 * k) * Math.sign(wrap(view.a) || 1) + 0.035,
      c = Math.cos(y),
      q = Math.sin(y),
      h = Math.max(1.7, Math.min(5.4, 2.9 + view.p * 5));
    const e = apart(l, s - dr * b),
      e2 = apart(l, s - dr * (b - 45)) - e;
    cam.position.set(o1.x + z * (e - 0.25), o1.y + h, o1.z - x * (e - 0.25));
    look.set(
      cam.position.x + (x * c + z * q) * 45 + z * e2 * c,
      o2.y + 2.1 + (h - 3.6) * -0.6,
      cam.position.z + (z * c - x * q) * 45 - x * e2 * c,
    );
  };
  const isDeep = (f) => {
    const l = LN[f.tr.line],
      s = where(f.tr, clock.t + f.off + 0.22 * clock.speed); /* a moment ahead, so it is black just as the camera passes */
    return at(l, s - dirOf(f.tr, clock.t + f.off) * along(), o2).y < MOUTH - 0.1 && (cs.cab > 0.5 || at(l, s, o1).y < MOUTH + 1);
  };
  // the lights of the train, for the tunnel it runs through
  const lights = () => {
    const f = cs.follow;
    if (!f) return null;
    const l = LN[f.tr.line],
      t = clock.t + f.off,
      dr = dirOf(f.tr, t),
      s = where(f.tr, t),
      e = CAR * 3;
    at(l, s + dr * e, o1);
    at(l, s + dr * (e + 30), o2);
    const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1,
      dx = (o2.x - o1.x) / m,
      dz = (o2.z - o1.z) / m;
    const n = laneOf(f.tr, t, s + dr * e) * dr * f.tr.p.dr;
    return {
      k: f.tr.line,
      hx: o1.x + dz * n,
      hy: o1.y + 1.4,
      hz: o1.z - dx * n,
      dx,
      dz,
      tail: s - dr * e,
      len: e * 2,
      dr,
      lane: -LANE * dr,
    };
  };
  /* one step: where the camera is now. Returns whether it is below the ground */
  function update(now, dt) {
    if (K.on.drift && cs.follow && !cs.fly && now - cs.touched > 2500) view.a += dt * 0.016;
    if (cs.fly) flyStep(dt);
    else if (!ptr.size && Math.hypot(...cs.vel) > 0.3) {
      panBy(cs.vel[0], cs.vel[1]);
      const f = Math.exp(-dt * 5.5);
      cs.vel = [cs.vel[0] * f, cs.vel[1] * f];
    }
    let tx = view.x,
      tz = view.z,
      ty = view.y,
      ya = view.a,
      pi = view.p;
    cs.cab += ((cs.cabin && cs.follow ? 1 : 0) - cs.cab) * Math.min(1, dt * 3.2);
    if (Math.abs((cs.cabin && cs.follow ? 1 : 0) - cs.cab) < 0.004) cs.cab = cs.cabin && cs.follow ? 1 : 0;
    if (cs.follow) {
      const t = clock.t + cs.follow.off,
        dr = dirOf(cs.follow.tr, t),
        l = LN[cs.follow.tr.line],
        s = watch(l, where(cs.follow.tr, t));
      at(l, s, o1);
      at(l, s + dr * 60, o2);
      const h = Math.atan2(-(o2.x - o1.x), -(o2.z - o1.z));
      cs.follow.h =
        cs.follow.h === undefined
          ? h
          : cs.follow.h + wrap(h - cs.follow.h) * Math.min(1, dt * 1.6 * Math.max(1, Math.min(8, clock.speed)));
      cs.follow.e = Math.min(1, (cs.follow.e || 0) + dt / 2.2);
      const k = cs.follow.e ** 2 * (3 - 2 * cs.follow.e);
      tx += (o1.x - tx) * k;
      tz += (o1.z - tz) * k;
      ty += (o1.y + 3 - ty) * k;
      ya = view.a + cs.follow.h;
      Object.assign(cs.follow, { tx, ty, tz });
      if (k >= 1) {
        view.x = tx;
        view.z = tz;
      }
    }
    if (cs.lift > 0.001) pi = Math.max(pi, Math.min(1.35, cs.lift));
    const cp = Math.cos(pi);
    cam.position.set(tx + view.d * Math.sin(ya) * cp, ty + view.d * Math.sin(pi), tz + view.d * Math.cos(ya) * cp);
    if (cam.position.y < 3.5) cam.position.y = 3.5;
    look.set(tx, ty, tz);
    if (cs.follow) cs.lastF = cs.follow;
    K.stops.step(dt, now, cs.jump);
    cs.jump = 0;
    K.stops.outside(look);
    toCab();
    cam.lookAt(look);
    focus.x = tx;
    focus.z = tz;
    if (now - cs.lastBlock > 350) {
      cs.lastBlock = now;
      cs.liftT = 0;
      if (K.stops.on) {
        // the view stands at the platform
      } else if (cs.follow && !cs.cabin && now - cs.touched > 8000 && clock.speed <= 10 && view.d < 700) {
        if (!cs.fly && cs.follow.e >= 1 && ty > -5) direct(now);
      } else if (view.d < 900 && !cs.cabin && ty > -5) {
        const need = K.city.blocked(
          { x: tx, y: Math.max(ty, 4), z: tz },
          {
            x: tx + view.d * Math.sin(ya) * Math.cos(view.p),
            y: ty + view.d * Math.sin(view.p),
            z: tz + view.d * Math.cos(ya) * Math.cos(view.p),
          },
        );
        if (need) cs.liftT = Math.asin(Math.min(0.62, need / view.d));
      }
    }
    cs.lift += ((cs.liftT || Math.min(cs.lift, view.p)) - cs.lift) * Math.min(1, dt * 1.8);
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    cs.shiftNow += ((cs.shift || 0) - cs.shiftNow) * Math.min(1, dt * 3);
    cs.shiftYNow += ((cs.shiftY || 0) - cs.shiftYNow) * Math.min(1, dt * 3);
    // going below the ground: the picture dips to black, and on the other side there is only the tunnel. The city is left out, not painted over
    const hop =
      cs.follow &&
      cs.follow.seen !== undefined &&
      Math.abs(where(cs.follow.tr, clock.t + cs.follow.off) - cs.follow.seen) > 150 + 60 * clock.speed * dt;
    if (cs.follow) cs.follow.seen = where(cs.follow.tr, clock.t + cs.follow.off);
    const there =
      !cs.fly || cs.deep > 0.5 || (Math.hypot(view.x - cs.fly.b.x, view.z - cs.fly.b.z) < 400 && view.d < cs.fly.b.d * 1.7); // the city stays until the camera is nearly at the station, or you would look at nothing on the way
    cs.deepT =
      (cs.cut && there) ||
      (cs.follow && (cs.follow.e > 0.6 || cs.cab > 0.2 || cs.deep > 0.5) && view.d < (cs.deepT ? 340 : 300) && isDeep(cs.follow))
        ? 1
        : 0;
    // a cut to another view below the ground goes through black
    const shot = cs.cut ? 1 : K.stops.on?.under && K.stops.k > 0.5 ? 2 : 0;
    if (cs.deep > 0.5 && cs.deepT && shot != cs.wasCut) cs.deep = 0.501;
    cs.wasCut = shot;
    if (cs.deepT && cs.deep < 0.5 && (hop || (cs.cab > 0.5 && cs.follow?.e < 0.7))) cs.deep = 0.5;
    const was = cs.deep > 0.5;
    cs.deep = cs.deepT > cs.deep ? Math.min(1, cs.deep + dt / 0.5) : Math.max(cs.deepT, cs.deep - dt / 0.5);
    const inside = cs.deep > 0.5;
    if (
      was &&
      !inside &&
      cs.follow &&
      !cs.cabin &&
      !cs.fly &&
      clearness(cs.follow, [[view.a, view.p, view.d]], clock.speed > 10 ? [0.1, 0.6] : [0.3, 2])[0] < 0.7
    ) {
      const b = bestView(cs.follow, { ahead: clock.speed > 10 ? [0.1, 0.6] : [0.3, 2, 4.5], near: [view.a, view.p] });
      view.a = b.a;
      view.p = b.p;
      cs.lift = 0;
      cs.dirT = now;
    } // out in the open again: from a side where no house is in the way, chosen while the picture is black
    lens(
      W,
      H,
      inside ? 0.25 : cs.cab > 0.5 ? 0.6 : Math.max(1, cam.position.y * 0.05),
      inside ? 4000 : Math.max(120000, view.d * 4),
      42 + 14 * cs.cab,
    );
    return inside;
  }
  // below the ground the camera rides along with the train
  function ride(W, H) {
    if (!cs.cut && cs.lastF) {
      if (!K.stops.inside(look)) {
        chase();
        toCab();
      }
      cam.lookAt(look);
    }
    lens(W, H, 0.25, 4000, cs.cut ? 42 : 58);
  }

  const frameCam = new T.PerspectiveCamera(42, 1.6, 1, 1e6),
    legsBox = (pts, pad = 1.25) => {
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9;
      for (const p of pts) {
        a = Math.min(a, p[0]);
        b = Math.max(b, p[0]);
        c = Math.min(c, p[1]);
        d = Math.max(d, p[1]);
      }
      return { x: (a + b) / 2, z: (c + d) / 2, w: b - a, h: d - c, pad };
    };
  function fit(pts, o = {}) {
    const b = legsBox(pts),
      W = canvas.clientWidth,
      H = canvas.clientHeight,
      f = 2 * Math.tan((21 * Math.PI) / 180),
      w = o.w || 1,
      v = o.h || 1 /* share of the screen not covered by the panel */,
      p = o.p ?? 1,
      a = o.a ?? 0,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a)),
      bw = b.w * c + b.h * s,
      bh = b.w * s + b.h * c;
    return {
      x: b.x,
      z: b.z,
      p,
      a,
      d: Math.max(
        o.min || 1500,
        Math.max(bw / (((f * W) / H) * w), (bh * Math.sin(p)) / (f * v) + bh * Math.cos(p) * 0.45) * 1.2,
      ),
    };
  }
  // the same, exactly: tries the view, measures where the points land, and corrects. "free" is the open part of the screen in pixels
  function frame(pts, { p = 1, a = 0, min = 250, free }) {
    const W = canvas.clientWidth,
      H = canvas.clientHeight,
      c = frameCam,
      v = fit(pts, { p, a, min }),
      g = [...pts],
      k = (2 * Math.tan((21 * Math.PI) / 180)) / H;
    c.aspect = W / H;
    c.updateProjectionMatrix();
    for (let n = 0; n < 9; n++) {
      c.position.set(v.x + v.d * Math.sin(a) * Math.cos(p), v.d * Math.sin(p), v.z + v.d * Math.cos(a) * Math.cos(p));
      c.lookAt(v.x, 0, v.z);
      c.updateMatrixWorld();
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (const [x, z] of g) {
        V3.set(x, 0, z).project(c);
        const X = ((V3.x + 1) / 2) * W + W * (cs.shift || 0),
          Y = ((1 - V3.y) / 2) * H - H * (cs.shiftY || 0);
        x0 = Math.min(x0, X);
        x1 = Math.max(x1, X);
        y0 = Math.min(y0, Y);
        y1 = Math.max(y1, Y);
      }
      const s = Math.max((x1 - x0) / Math.max(60, free.r - free.l), (y1 - y0) / Math.max(60, free.b - free.t)),
        ex = (x0 + x1 - (free.l + free.r)) / 2,
        ey = (y0 + y1 - (free.t + free.b)) / 2,
        f = 1 / Math.max(0.34, Math.sin(p)),
        m = v.d * k;
      v.x += (ex * Math.cos(a) + ey * Math.sin(a) * f) * m;
      v.z += (-ex * Math.sin(a) + ey * Math.cos(a) * f) * m;
      v.d = Math.max(min, Math.min(300000, v.d * Math.max(0.4, s)));
    }
    cs.farD = Math.max(cs.farD, v.d * 1.04);
    return v;
  }

  const posOf = (a) => at(LN[a.tr.line], where(a.tr, clock.t + a.off), {}),
    headingOf = (a) => {
      const l = LN[a.tr.line],
        t = clock.t + a.off,
        s = where(a.tr, t);
      at(l, s, o1);
      at(l, s + dirOf(a.tr, t) * 60, o2);
      return Math.atan2(-(o2.x - o1.x), -(o2.z - o1.z));
    };
  // the view counts from another point or direction: it goes on from the picture as it is, and so do the moves under way. f: the train followed until now
  const rebase = (f, a) => {
    const d = { x: (f?.tx ?? view.x) - view.x, y: (f?.ty ?? view.y) - view.y, z: (f?.tz ?? view.z) - view.z, a };
    for (const k in d) view[k] += d[k];
    view.a = wrap(view.a);
    for (let q = cs.fly; q; q = q.old)
      for (const k in d) {
        q.off[k] += d[k];
        q.b[k] += d[k];
      }
  };
  // keep: the same train under another trip, so the view does not turn. 1: at another time, 2: at this moment
  function follow(a, keep) {
    const f = cs.follow;
    cs.follow = { tr: a.tr, off: a.off };
    if (keep && f) {
      cs.follow.h = f.h;
      cs.follow.e = keep == 1 ? 1 : f.e;
      cs.follow.seen = f.seen;
    } else {
      cs.follow.h = headingOf(a);
      rebase(f, (f?.h || 0) - cs.follow.h);
    }
    if (keep == 1) cs.jump = 1;
  }
  function unfollow() {
    if (!cs.follow) return;
    rebase(cs.follow, cs.follow.h || 0);
    cs.follow = null;
    cs.cabin = 0;
  }
  const glide = (k) => {
    release();
    goTo({ y: view.y, d: Math.max(45, Math.min(maxD(), view.d * k)) }, 420);
    poke();
  };
  return {
    update,
    ride,
    lights,
    goTo,
    panBy,
    rot,
    zoom,
    poke,
    release,
    fit,
    frame,
    follow,
    unfollow,
    glide,
    posOf,
    headingOf,
    bestView,
    clearness,
    ptr,
    wrap,
  };
}
