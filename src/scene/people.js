import * as T from 'three';

/* People on the platforms. Some wait and get on when the doors open, others get off and walk to the stairs.
   Where everybody is follows from the time alone, so it always fits the trains. Only for the stations close to the view. */
export function makePeople(K) {
  const { plan, LN, LK, at, spot, clock, cam, view, mat, add, paint, small, Q, below, stopTimes, carU } = K,
    MAX = small ? 110 : 220,
    WALK = 1.25; // metres a second

  /* ---------- one figure, 1.7 m tall, looking along x. Every point knows which part it belongs to and which colour it has ---------- */
  const BODY = 0,
    LEG = 1 /* and 2 */,
    ARM = 3 /* and 4 */,
    SKIRT = 5,
    PACK = 6,
    PLAIT = 7,
    TOP = 0,
    LOW = 1,
    SKIN = 2,
    HAIR = 3,
    SHOE = 4;
  const figure = (() => {
    const P = [],
      Nn = [],
      A = [],
      I = [];
    // rings: [height, half depth, half width, middle forward, middle to the side]; col: a colour, or one for each ring
    const tube = (rings, n, part, col) => {
      const o = P.length / 3;
      rings.forEach(([y, rx, rz, cx = 0, cz = 0], i) => {
        const a = rings[Math.max(0, i - 1)],
          b = rings[Math.min(rings.length - 1, i + 1)],
          slope = -(b[1] + b[2] - a[1] - a[2]) / 2 / (b[0] - a[0] || 1);
        for (let j = 0; j < n; j++) {
          const t = (j / n) * 6.28319,
            c = Math.cos(t),
            s = Math.sin(t),
            m = Math.hypot(c / rx, s / rz) || 1,
            q = Math.hypot(1, slope);
          P.push(cx + c * rx, y, cz + s * rz);
          Nn.push(c / rx / m / q, slope / q, s / rz / m / q);
          A.push(part, Array.isArray(col) ? col[i] : col);
        }
        if (i)
          for (let j = 0; j < n; j++) {
            const k = (j + 1) % n,
              u = o + (i - 1) * n,
              v = o + i * n;
            I.push(u + j, v + j, u + k, u + k, v + j, v + k);
          }
      });
      for (const i of [0, rings.length - 1]) {
        const [y, , , cx = 0, cz = 0] = rings[i],
          c = P.length / 3,
          r = o + i * n;
        P.push(cx, y, cz);
        Nn.push(0, i ? 1 : -1, 0);
        A.push(part, Array.isArray(col) ? col[i] : col);
        for (let j = 0; j < n; j++) I.push(...(i ? [c, r + ((j + 1) % n), r + j] : [c, r + j, r + ((j + 1) % n)]));
      }
    };
    for (const s of [-1, 1]) {
      const z = s * 0.088,
        leg = s < 0 ? LEG : LEG + 1,
        arm = s < 0 ? ARM : ARM + 1;
      tube(
        [
          [0.08, 0.05, 0.047, -0.01, z],
          [0.47, 0.066, 0.062, 0.008, z],
          [0.9, 0.094, 0.088, 0, z],
        ],
        6,
        leg,
        LOW,
      );
      tube(
        [
          [0, 0.128, 0.046, 0.05, z],
          [0.05, 0.12, 0.044, 0.045, z],
          [0.095, 0.052, 0.04, -0.01, z],
        ],
        6,
        leg,
        SHOE,
      );
      tube(
        [
          [0.76, 0.03, 0.026, 0.02, s * 0.25],
          [0.86, 0.036, 0.03, 0.015, s * 0.248],
          [1.12, 0.043, 0.04, 0, s * 0.238],
          [1.121, 0.05, 0.047, 0, s * 0.238],
          [1.36, 0.055, 0.05, 0, s * 0.206],
          [1.42, 0.034, 0.03, 0, s * 0.178],
        ],
        5,
        arm,
        [SKIN, SKIN, SKIN, TOP, TOP, TOP],
      );
    }
    tube(
      [
        [0.84, 0.105, 0.165],
        [1.06, 0.1, 0.15],
        [1.3, 0.12, 0.198],
        [1.4, 0.095, 0.165],
        [1.45, 0.055, 0.07],
      ],
      8,
      BODY,
      TOP,
    );
    tube(
      [
        [1.42, 0.046, 0.046],
        [1.49, 0.05, 0.047, 0.012],
        [1.535, 0.082, 0.066, 0.016],
        [1.6, 0.096, 0.076, 0.01],
        [1.67, 0.088, 0.072, 0.002],
        [1.71, 0.05, 0.045],
      ],
      7,
      BODY,
      SKIN,
    );
    tube(
      [
        [1.52, 0.03, 0.05, -0.062],
        [1.58, 0.068, 0.083, -0.038],
        [1.65, 0.096, 0.086, -0.012],
        [1.71, 0.08, 0.072, -0.006],
        [1.74, 0.034, 0.03, -0.006],
      ],
      7,
      BODY,
      HAIR,
    );
    // from the waist down: the long part of a kurta, or a saree
    tube(
      [
        [0.05, 0.19, 0.205],
        [0.5, 0.165, 0.19],
        [0.88, 0.135, 0.18],
        [1.0, 0.108, 0.158],
      ],
      9,
      SKIRT,
      TOP,
    );
    tube(
      [
        [1.0, 0.055, 0.12, -0.155],
        [1.05, 0.075, 0.15, -0.165],
        [1.34, 0.07, 0.145, -0.155],
        [1.4, 0.04, 0.11, -0.13],
      ],
      6,
      PACK,
      HAIR,
    );
    tube(
      [
        [1.12, 0.016, 0.02, -0.125],
        [1.34, 0.03, 0.034, -0.125],
        [1.54, 0.036, 0.05, -0.085],
      ],
      5,
      PLAIT,
      HAIR,
    );
    return { P, Nn, A, I };
  })();
  const shape = (g, i) => {
    g.setAttribute('aP', at0);
    if (i) {
      g.setAttribute('aM', mv);
      g.setAttribute('aC', cl);
    }
    return g;
  };
  const buf = (n) => new T.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(T.DynamicDrawUsage),
    at0 = buf(4), // place and direction
    mv = buf(4), // where in the step, how wide the steps are, clothes, size
    cl = buf(3); // colours: top, lower part, skin
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(figure.P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(figure.Nn, 3));
  g.setAttribute('aQ', new T.Float32BufferAttribute(figure.A, 2));
  g.setIndex(figure.I);
  const body = add(
    shape(g, 1),
    mat(
      `attribute vec2 aQ;attribute vec4 aP,aM;attribute vec3 aC;varying vec3 w,nn,c0;
      vec3 un(float c){return pow(vec3(floor(c/65536.),mod(floor(c/256.),256.),mod(c,256.))/255.,vec3(2.2));}
      void main(){vec3 p=position,n=normal;float q=aQ.x,wear=floor(aM.z+.01),pack=step(.3,fract(aM.z)),sw=sin(aM.x)*aM.y,a=0.,y=0.,hide=0.;
      if(q>.5&&q<2.5){float lr=q<1.5?1.:-1.;a=lr*sw*.39;y=.9;if(p.y<.5){float k=-max(lr*cos(aM.x),0.)*.8*aM.y,kc=cos(k),ks=sin(k);p.y-=.47;p.xy=vec2(p.x*kc-p.y*ks,p.x*ks+p.y*kc);n.xy=vec2(n.x*kc-n.y*ks,n.x*ks+n.y*kc);p.y+=.47;}hide=step(1.5,wear)*step(.12,p.y);}
      else if(q>2.5&&q<4.5){a=(q<3.5?-1.:1.)*sw*.33;y=1.38;}
      else if(q>4.5&&q<5.5){hide=step(wear,.5);if(wear<1.5)p.y=1.-(1.-p.y)*.56;p.x*=1.+aM.y*.22*step(p.y,.6);}
      else if(q>5.5&&q<6.5)hide=1.-pack;else if(q>6.5)hide=step(wear,.5);
      if(hide>.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      float c=cos(a),s=sin(a);p.y-=y;p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);p.y+=y;
      p.y+=abs(cos(aM.x))*aM.y*.035;p*=aM.w;c=cos(aP.w);s=sin(aP.w);
      w=aP.xyz+vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);nn=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
      c0=aQ.y<.5?un(aC.x):aQ.y<1.5?un(aC.y):aQ.y<2.5?un(aC.z):aQ.y<3.5?vec3(.016,.013,.012):vec3(.035,.03,.028);c0=mix(vec3(dot(c0,vec3(.33))),c0,.74);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      `varying vec3 w,nn,c0;uniform float uUnder;void main(){vec3 n=normalize(nn);if(!gl_FrontFacing)n=-n;
      if(uUnder>.5){gl_FragColor=vec4(tone(c0*vec3(1.,.985,.95)*(.50+.62*max(n.y,0.)+.20*abs(n.z)-.16*max(-n.y,0.))*1.5),1.);return;}
      vec3 c=lit(c0,n,.95,1.)+c0*vec3(1.,.88,.68)*uNight*(.55+.45*max(n.y,0.));gl_FragColor=vec4(done(c,w),1.);}`,
      { side: T.DoubleSide },
      { uUnder: carU.uUnder },
    ),
    46,
  );
  const gs = new T.InstancedBufferGeometry();
  gs.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  gs.setIndex([0, 2, 1, 0, 3, 2]);
  const foot = add(
    shape(gs, 0),
    mat(
      `attribute vec4 aP;varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(aP.xyz+vec3(position.x*.42,.03,position.z*.42),1.);}`,
      `varying vec2 u;void main(){float a=1.-smoothstep(.15,1.,length(u));gl_FragColor=vec4(.01,.012,.02,a*.42);}`,
      { ...paint, depthTest: true },
    ),
    45.5,
  );
  for (const o of [body, foot]) {
    o.layers.enable(1);
    o.visible = false;
  }

  /* ---------- who is where ---------- */
  const rnd = (s) => {
    s = Math.imul(s ^ (s >>> 15), 2246822519);
    s = Math.imul(s ^ (s >>> 13), 3266489917);
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
  const hex = (l) => l.split(' ').map((h) => parseInt(h, 16)),
    SHIRT = hex('e8e6df bcd0e4 2c3f63 7d2430 dfe3e6 55795f c9a23c 8d9096 2a2b30 a8552e 2f6d73 d6c7a8 6c7fa6 93394b'),
    KURTA = hex('c2447a e0a93b 2f7f7a 8b2f45 4b5fa8 d8d3c4 b5562c 6d8f4e 7b4a8f'),
    SAREE = hex('b3245a d17b1f 1f7a5c 8e1f2b 3d4fa0 c8a72e 7a2f86 d3557a 2a8c97'),
    TROUSER = hex('2b3a55 1f2024 6b5a41 4b4d52 34445f 23252b 8a7a5e'),
    SKINS = hex('8a5a3c 9c6a48 7a4d33 b07c56 6a4230'),
    pick = (l, r) => l[Math.floor(r * l.length)];
  // how busy it is, by the hour
  const BUSY = [0.1, 0, 0, 0, 0.1, 0.3, 0.45, 0.7, 1, 1, 0.8, 0.6, 0.55, 0.55, 0.55, 0.6, 0.75, 1, 1, 0.95, 0.75, 0.5, 0.35, 0.2];
  // where the doors are, from the middle of the train, in the direction it goes
  const DOORS = [];
  for (let c = -2.5; c < 3; c++) for (const x of [-7.33, -2.41, 2.51, 7.43]) DOORS.push(c * K.CAR + x);

  // most people stand near the middle
  const aDoor = (a, b) => DOORS[Math.min(23, Math.floor(((a + b) / 2) * 24))];

  // the trains that stop at one platform on one day: [arrives, leaves], in order
  const lists = new Map(),
    trainsAt = (i, k, dr, day) => {
      const key = [i, k, dr, day].join();
      if (!lists.has(key)) {
        if (lists.size > 24) lists.clear();
        const l = [];
        for (const tr of plan.tripsOf(plan.service(day)))
          if (tr.line == k && tr.p.dr == dr) {
            const n = tr.p.s.indexOf(i);
            if (n >= 0) l.push([...stopTimes(tr.p, n).map((v) => v + tr.t0), n == 0, n == tr.p.s.length - 1]);
          }
        lists.set(
          key,
          l.sort((a, b) => a[0] - b[0]),
        );
      }
      return lists.get(key);
    };
  // a platform: turns "metres along, metres from the edge, height" into a place in the city
  const sides = new Map(),
    platform = (q, dr) => {
      const key = q.id + ',' + q[5] + ',' + dr;
      if (sides.has(key)) return sides.get(key);
      const k = LK[q[5]],
        l = LN[k],
        s0 = l.st[q.id],
        isle = l.isles.includes(s0),
        under = q[1] < -5,
        hall = under && below.halls.find((h) => h.i == q.id && h.k == k),
        off = hall ? (l.L[hall.c] - s0) * dr : 0, // the hall is built on whole pieces of 10 m
        o = {},
        o2 = {},
        edge = isle ? -4.2 : 3.6,
        turn = isle ? -1 : 1;
      const put = (a, d, y) => {
        const s = edge + d;
        let x, z, h, tx, tz;
        if (under) {
          at(l, s0 + a * dr, o);
          at(l, s0 + (a + 1) * dr, o2);
          const m = Math.hypot(o2.x - o.x, o2.z - o.z) || 1;
          [tx, tz] = [(o2.x - o.x) / m, (o2.z - o.z) / m];
          [x, h, z] = [o.x, o.y, o.z];
        } else {
          [tx, tz] = [q[3] * dr, q[4] * dr];
          [x, h, z] = [q[0] + tx * a, q[1], q[2] + tz * a];
        }
        return [x + tz * turn * s, h + 1.05 + y, z - tx * turn * s, tx, tz];
      };
      const p = { q, k, dr, i: q.id, isle, under, off, turn, put, n: null, list: [] };
      sides.set(key, p);
      return p;
    };
  const path = (pts) => {
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, L, len: L.at(-1) };
  };
  // the people of one train at one platform: those who take it, and those who get off
  const crowd = (p, day, n, prev, [arr, dep, first, last]) => {
    const o = [],
      seed = (p.i * 7919 + p.q[5] * 104729 + (p.dr > 0 ? 31 : 0) + n * 15485863 + day * 6151) | 0,
      busy =
        BUSY[Math.floor(arr / 3600) % 24] *
        (plan.S[p.i].lines.length > 1 ? 1.35 : 1) *
        (0.75 + 0.5 * rnd(seed)) *
        (small ? 0.6 : 1),
      depth = p.under ? (p.isle ? 3.6 : 5.2) : 4.3,
      // the stairs: down on a viaduct, up in a hall below the ground
      stair = (r) => {
        const s = r < 0.5 ? -1 : 1;
        return p.under
          ? { a: p.off + s * 39.4, d: p.isle ? 4.2 : 4.8, end: p.off + s * 46.4, y: 3.9 }
          : { a: s * 29, d: 3.5, end: s * 35.5, y: -2.9 };
      };
    const look = (r) => {
      const a = rnd(r + 1),
        b = rnd(r + 2),
        wear = a < 0.6 ? 0 : a < 0.83 ? 1 : 2;
      return {
        wear: wear + (wear < 2 && rnd(r + 3) < 0.4 ? 0.5 : 0),
        top: pick([SHIRT, KURTA, SAREE][wear], b),
        low: wear == 2 ? pick(SAREE, b) : pick(TROUSER, rnd(r + 4)),
        skin: pick(SKINS, rnd(r + 5)),
        size: (wear ? 0.91 : 0.97) + rnd(r + 6) * 0.11,
        v: WALK * (0.88 + rnd(r + 7) * 0.3),
        beat: rnd(r + 8) * 6,
      };
    };
    if (!last)
      for (let j = 0; j < Math.round(36 * busy); j++) {
        const r = Math.imul(seed + j * 32452843, 7) | 0,
          st = stair(rnd(r)),
          door = aDoor(rnd(r + 9), rnd(r + 17));
        let a = door + (rnd(r + 10) - 0.5) * 3.4,
          d = 1.25 + rnd(r + 11) ** 1.4 * (depth - 1.6);
        if (p.under ? !p.isle && Math.abs(d - 3.15) < 0.75 && Math.abs(((((a - p.off + 5) % 10) + 10) % 10) - 5) < 0.8 : 0)
          d = 1.9; // not inside a column
        if (Math.abs(Math.abs(a - p.off) - (p.under ? 43 : 32)) < 4.6 && d > 2) d = 1.3 + rnd(r + 12) * 0.6; // nor in the stairs
        const from = Math.max(prev ?? -1e9, arr - 620),
          t0 = from + rnd(r + 13) * Math.max(10, arr - from - 14),
          walk = path([
            [st.end, st.d, st.y],
            [st.a, st.d, 0],
            [st.a + (a - st.a) * 0.12, Math.min(d + 0.5, st.d), 0],
            [a, d, 0],
          ]);
        o.push({
          ...look(r),
          t0,
          a: walk,
          face: (rnd(r + 14) - 0.5) * 1.5,
          // as soon as the first ones are out
          t1: arr + 4.6 + Math.abs(a - door) * 0.35 + d * 0.45 + rnd(r + 15) * 5,
          b: path([
            [a, d, 0],
            [door + (rnd(r + 16) - 0.5) * 0.9, 0.55, 0],
            [door + (rnd(r + 16) - 0.5) * 0.7, -1.3, 0],
          ]),
        });
      }
    if (!first)
      for (let j = 0; j < Math.round(26 * busy * (last ? 1.6 : 1)); j++) {
        const r = Math.imul(seed + j * 49979687 + 5, 13) | 0,
          door = aDoor(rnd(r + 9), rnd(r + 17)),
          st = stair(Math.abs(door) > 12 ? (door < 0 ? 0 : 1) : rnd(r)),
          x = door + (rnd(r + 16) - 0.5) * 0.8,
          d = 1.5 + rnd(r + 11) * 1.7;
        o.push({
          ...look(r),
          t0: arr + 2.5 + rnd(r + 13) * 3.6,
          a: path([
            [x, -1.2, 0],
            [x, 0.7, 0],
            [x + (st.a > x ? 1.6 : -1.6), d, 0],
            [st.a + (st.a > x ? -2 : 2), d + (st.d - d) * 0.7, 0],
            [st.a, st.d, 0],
            [st.end, st.d, st.y],
          ]),
          gone: 1,
        });
      }
    void dep;
    return o;
  };

  let n = 0;
  const draw1 = (p, m, t) => {
    if (n >= MAX || t < m.t0) return;
    let walk = m.a,
      s = (t - m.t0) * m.v,
      stand = 0;
    if (s >= walk.len) {
      if (m.gone) return;
      if (t > m.t1) {
        walk = m.b;
        s = (t - m.t1) * m.v;
        if (s >= walk.len) return;
      } else stand = 1;
    }
    const { pts, L } = walk;
    let i = 1;
    while (i < L.length - 1 && L[i] < s) i++;
    const A = pts[i - 1],
      B = pts[i],
      k = Math.min(1, (s - L[i - 1]) / (L[i] - L[i - 1] || 1)),
      [x, y, z, tx, tz] = p.put(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
    // where it looks: the way it goes, or towards the track
    let da = B[0] - A[0],
      dd = B[1] - A[1];
    if (stand) {
      da = Math.sin(m.face);
      dd = -Math.cos(m.face);
    }
    const dx = tx * da + tz * p.turn * dd,
      dz = tz * da - tx * p.turn * dd;
    at0.array.set([x, y, z, Math.atan2(-dz, dx)], n * 4);
    mv.array.set([stand ? m.beat : (s / 0.68) * 3.1416, stand ? 0 : 1, m.wear, m.size], n * 4);
    cl.array.set([m.top, m.low, m.skin], n * 3);
    n++;
  };
  function update() {
    n = 0;
    const { x, y, z } = cam.position,
      far = Q.level > 3 ? 120 : 260;
    if ((view.d < 620 || cam.position.y < 0) && clock.speed <= 12) {
      let { day, t } = clock;
      if (t < 10800) {
        day--;
        t += 86400;
      }
      const near = [];
      for (const i in spot)
        for (const q of spot[i]) {
          const d = Math.hypot(q[0] - x, q[1] - y, q[2] - z);
          if (d < far && q[1] < 0 == cam.position.y < 0) near.push([d, q]);
        }
      near.sort((a, b) => a[0] - b[0]);
      for (const [, q] of near.slice(0, 2))
        for (const dr of [1, -1]) {
          const p = platform(q, dr),
            l = trainsAt(p.i, p.k, dr, day);
          if (!l.length) continue;
          // the last train that came in, and the next one
          let j = l.findIndex((a) => a[0] > t);
          if (j < 0) j = l.length;
          const soon = !!l[j] && l[j][0] - t < 900, // people come to the platform a quarter of an hour before
            key = day + ',' + j + soon;
          if (p.n != key) {
            p.n = key;
            p.list = [];
            for (const m of [j - 1, j])
              if (l[m] && l[m][0] - t < 900 && t - l[m][1] < 90) p.list.push(...crowd(p, day, m, l[m - 1]?.[1], l[m]));
          }
          for (const m of p.list) draw1(p, m, t);
        }
    }
    body.visible = foot.visible = n > 0;
    g.instanceCount = gs.instanceCount = n;
    if (n) at0.needsUpdate = mv.needsUpdate = cl.needsUpdate = true;
  }
  return {
    update,
    get count() {
      return n;
    },
  };
}
