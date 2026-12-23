import * as T from 'three';

/* Cars, auto rickshaws and buses on the streets near by. cells: the squares of the city that are loaded, with their roads. */
export function makeTraffic(K, cells) {
  const { Q, TX, mat, f32 } = K;
  const V = (parts) => {
    const P = [],
      N = [],
      C = [];
    for (const [w, h, d, x, y, z, c, top = 1, e = 0] of parts) {
      const g = new T.BoxGeometry(w, h, d);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) > 0) {
          p.setX(i, p.getX(i) * top);
          p.setZ(i, p.getZ(i) * (top < 1 ? 0.86 : 1));
        }
      const q = g.translate(x, y, z).toNonIndexed();
      P.push(...q.attributes.position.array);
      N.push(...q.attributes.normal.array);
      for (let i = 0; i < q.attributes.position.count; i++) C.push(...c, e);
    }
    const o = new T.BufferGeometry();
    o.setAttribute('position', f32(P, 3));
    o.setAttribute('normal', f32(N, 3));
    o.setAttribute('aC', f32(C, 4));
    return o;
  };
  const P = [-1, 0, 0],
    gl = [0.02, 0.025, 0.03],
    bk = [0.015, 0.015, 0.016],
    W = [1, 0.95, 0.8],
    Rd = [0.8, 0.03, 0.02];
  const lamps = (x, y, z, w) => [
    [0.08, 0.22, 0.34, x, y, z, W, 1, 1],
    [0.08, 0.22, 0.34, x, y, -z, W, 1, 1],
    [0.08, 0.2, 0.3, -w, y, z, Rd, 1, 0.5],
    [0.08, 0.2, 0.3, -w, y, -z, Rd, 1, 0.5],
  ];
  const kinds = [
    V([
      [4.1, 0.72, 1.7, 0, 0.72, 0, P],
      [2.5, 0.62, 1.56, -0.2, 1.36, 0, gl, 0.74],
      [1.75, 0.07, 1.28, -0.2, 1.68, 0, P],
      [3.4, 0.34, 1.74, 0, 0.3, 0, bk],
      ...lamps(2.05, 0.78, 0.58, 2.05),
    ]),
    V([
      [2.5, 0.75, 1.28, -0.05, 0.68, 0, [0.03, 0.16, 0.06]],
      [2.0, 0.72, 1.24, -0.2, 1.32, 0, gl],
      [2.25, 0.2, 1.34, -0.2, 1.74, 0, [0.8, 0.5, 0.02], 0.9],
      [0.5, 0.8, 0.9, 1.05, 0.8, 0, [0.75, 0.47, 0.02], 0.8],
      [2.2, 0.3, 1.2, 0, 0.24, 0, bk],
      ...lamps(1.32, 0.8, 0.2, 1.32),
    ]),
    V([
      [11, 1.25, 2.5, 0, 1.05, 0, P],
      [10.9, 1.0, 2.46, 0, 2.15, 0, gl],
      [11, 0.35, 2.5, 0, 2.8, 0, P],
      [10.6, 0.4, 2.44, 0, 0.3, 0, bk],
      ...lamps(5.5, 0.9, 0.95, 5.5),
    ]),
  ];
  const m = mat(
    `attribute vec4 aC;varying vec3 w,nn,c0;varying float e;void main(){vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;nn=mat3(instanceMatrix)*normal;c0=aC.r<0.?instanceColor:aC.rgb;e=aC.a;gl_Position=projectionMatrix*viewMatrix*p;}`,
    `varying vec3 w,nn,c0;varying float e;void main(){vec3 n=normalize(nn),v=normalize(w-uCam);vec3 r=reflect(v,n);vec3 c=lit(c0,n,.9,1.);c=mix(c,skyAt(vec3(r.x,abs(r.y),r.z)),.07+.4*pow(1.-max(dot(-v,n),0.),4.));c+=c0*e*(.15+uNight*2.6);gl_FragColor=vec4(done(c,w),1.);}`,
  );
  const MAX = 320,
    sets = kinds.map((g) => {
      const o = new T.InstancedMesh(g, m, MAX);
      o.setColorAt(0, new T.Color());
      o.frustumCulled = false;
      o.renderOrder = 23;
      o.count = 0;
      K.scene.add(o);
      return o;
    }),
    list = [],
    r = TX.rnd(91),
    PAL = [
      ['#f2f2ee', 0.42],
      ['#b9bcbe', 0.62],
      ['#5d6063', 0.76],
      ['#16181b', 0.85],
      ['#8f1d1a', 0.92],
      ['#1f3f74', 1],
    ].map(([c, p]) => [new T.Color(c), p]),
    BUS = ['#1d4f9c', '#2f74bd', '#d9dde0', '#a52a22'].map((c) => new T.Color(c)),
    M = new T.Matrix4(),
    Y = new T.Vector3(0, 1, 0),
    QT = new T.Quaternion(),
    V1 = new T.Vector3(),
    V2 = new T.Vector3();
  let pool = [],
    poolKey = '';
  const spawn = (v, any) => {
    const o = pool[(r() * pool.length) | 0];
    if (!o) return false;
    v.r = o;
    v.dir = o.one || r() < 0.5 ? 1 : -1;
    v.s = any ? r() * o.L : 0;
    v.k = r() < 0.56 ? 0 : r() < 0.84 || o.c > 3 ? 1 : 2;
    v.v = (v.k == 2 ? 6 : 7) + r() * 5 - o.c * 0.5;
    const w = o.h - 3,
      lanes = Math.max(1, Math.floor((w / 3) * (o.one ? 2 : 1)));
    v.off = o.c > 4 ? -1 : o.one ? -w + 1 + ((r() * lanes) | 0) * ((2 * w) / lanes) : -(1.6 + ((r() * lanes) | 0) * 3);
    v.col = v.k == 2 ? BUS[(r() * 4) | 0] : PAL.find((p) => p[1] >= r())?.[0] || PAL[0][0];
    return true;
  };
  return (dt) => {
    const on = K.cam.position.y < 900,
      near = [];
    const F = K.focus,
      reach = Math.max(520, Math.min(1500, K.dist * 1.1));
    if (on) for (const e of cells.values()) if (Math.hypot(e.x - F.x, e.z - F.z) < reach + 720) near.push(e);
    const key = near.length + ',' + Math.round(F.x / 160) + ',' + Math.round(F.z / 160) + ',' + Math.round(reach / 200);
    if (key != poolKey) {
      poolKey = key;
      pool = [];
      for (const e of near)
        for (const o of e.roads) {
          const m = (o.p.length >> 2) << 1;
          if (Math.hypot(o.p[m] - F.x, o.p[m + 1] - F.z) < reach)
            for (let i = 0; i < Math.min(9, o.c > 4 ? +(o.L > 160) : Math.ceil((o.L / 90) * (5.4 - o.c) * 0.5)); i++)
              pool.push(o);
        }
    }
    const target = on && pool.length ? Math.min(Q.cars, pool.length * 2) : 0;
    while (list.length < target) {
      const v = {};
      if (!spawn(v, 1)) break;
      list.push(v);
    }
    if (list.length > target) list.length = target;
    const n = [0, 0, 0];
    for (const v of list) {
      v.s += v.v * dt;
      if (v.s > v.r.L || Math.hypot(v.r.p[0] - F.x, v.r.p[1] - F.z) > reach + 1100) {
        if (!spawn(v, v.s <= v.r.L)) continue;
      }
      const p = v.r.p,
        m = p.length;
      let s = v.dir > 0 ? v.s : v.r.L - v.s,
        i = 0,
        l = 0;
      for (; i < m - 2; i += 2) {
        l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
        if (s <= l || i == m - 4) break;
        s -= l;
      }
      const dx = (p[i + 2] - p[i]) / (l || 1),
        dz = (p[i + 3] - p[i + 1]) / (l || 1),
        tx = dx * v.dir,
        tz = dz * v.dir,
        x = p[i] + dx * s,
        z = p[i + 1] + dz * s,
        e = Math.min(1, v.s / 8, (v.r.L - v.s) / 8),
        o = sets[v.k],
        q = n[v.k];
      if (q >= MAX || e <= 0.02) continue;
      M.compose(V1.set(x + tz * -v.off, 0.02, z - tx * -v.off), QT.setFromAxisAngle(Y, Math.atan2(-tz, tx)), V2.set(e, e, e));
      o.setMatrixAt(q, M);
      o.setColorAt(q, v.col);
      n[v.k]++;
    }
    sets.forEach((o, i) => {
      o.count = n[i];
      o.visible = n[i] > 0;
      o.instanceMatrix.needsUpdate = true;
      o.instanceColor.needsUpdate = true;
    });
  };
}
