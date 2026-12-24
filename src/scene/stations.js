import * as T from 'three';

/* Stations above the ground, with their ways in, bridges and name boards. */
export function makeStations(K) {
  const { N, plan, f32, mat, add, scene, cam, TX, COL, LK, LN, DECK, at, shared } = K,
    { conc, pale, steel, glassy, LC, merge, B3, solidF, placedV, placed } = K,
    M4 = new T.Matrix4(),
    o1 = {},
    o2 = {};

  const roofG = (() => {
    const P = [],
      C = [],
      xs = [-66];
    for (let i = 0; i < 16; i++) xs.push(xs.at(-1) + 6.6, xs.at(-1) + 6.6 + 1.65);
    const z = (t) => t * 11,
      y = (x, t) => 6.3 + 2.9 * Math.pow(Math.cos(t * 1.45), 0.75) + 1.5 * Math.cos((x / 66) * 1.5) - 1.1;
    const zs = [-1, -0.955, -0.72, -0.45, -0.15, 0.15, 0.45, 0.72, 0.955, 1];
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < zs.length - 1; j++) {
        const [a, b, c, d] = [xs[i], xs[i + 1], zs[j], zs[j + 1]],
          slot = i % 2 && j > 0 && j < zs.length - 2;
        P.push(a, y(a, c), z(c), a, y(a, d), z(d), b, y(b, d), z(d), a, y(a, c), z(c), b, y(b, d), z(d), b, y(b, c), z(c));
        const col = slot ? [0.1, 0.125, 0.14] : j == 0 || j == zs.length - 2 ? LC : [0.63, 0.645, 0.65];
        for (let q = 0; q < 6; q++) C.push(...col, 0);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 3));
    g.computeVertexNormals();
    return { g, C };
  })();
  const stGeo = (() => {
    const p = [];
    for (const s of [-1, 1]) {
      p.push(
        [B3(132, 1.05, 4.9, 0, 0.52, s * 6.05), [0.4, 0.392, 0.37], 0.08],
        [B3(132, 0.05, 0.16, 0, 1.05, s * 3.68), [0.8, 0.8, 0.78]],
        [B3(132, 0.05, 0.42, 0, 1.06, s * 4.35), [0.5, 0.38, 0.07]],
        [B3(132, 1.25, 0.16, 0, 1.7, s * 8.45), [0.6, 0.61, 0.6]],
        [B3(132, 0.4, 0.2, 0, 2.35, s * 8.45), LC, 0.25],
        [B3(132, 0.35, 0.3, 0, 5.55, s * 8.5), steel],
        [B3(100, 0.12, 0.5, 0, 4.9, s * 5.8), [1, 0.95, 0.85], 1],
      );
      // stairs down to the street, with glass around them
      for (const e of [-1, 1]) {
        p.push(
          [B3(6.6, 0.03, 1.5, e * 32.5, 1.06, s * 7.1), [0.062, 0.06, 0.056]],
          [B3(6.6, 1, 0.05, e * 32.5, 1.55, s * 6.32), glassy],
          [B3(6.6, 0.07, 0.08, e * 32.5, 2.06, s * 6.32), steel],
          [B3(0.05, 1, 1.5, e * 35.8, 1.55, s * 7.1), glassy],
          [B3(0.08, 0.07, 1.5, e * 35.8, 2.06, s * 7.1), steel],
        );
        for (let i = 0; i < 6; i++)
          p.push([
            B3(0.2, 0.012, 1.5, e * (29.5 + i * 0.42), 1.082, s * 7.1),
            [0.34 - i * 0.045, 0.33 - i * 0.045, 0.31 - i * 0.042],
          ]);
      }
      // benches against the wall
      for (const x of [-50, -18, -6, 6, 18, 50])
        p.push([B3(2.4, 0.07, 0.5, x, 1.52, s * 8.05), steel], [B3(2.2, 0.42, 0.08, x, 1.28, s * 8.05), steel]);
      for (let x = -60; x <= 60; x += 12)
        p.push(
          [B3(0.34, 5.2, 0.34, x, 3.4, s * 8.45), [0.72, 0.73, 0.74]],
          [B3(0.26, 0.26, 5.2, x, 5.6, s * 6), [0.72, 0.73, 0.74]],
        );
      for (const x of [-56, -28, 0, 28, 56]) {
        const c = B3(1.5, 1, 1.5, x, 0, s * 6.1),
          q = c.attributes.position;
        for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) < 0 ? -99 : -1.2);
        p.push([c, conc]);
      }
    }
    for (const x of [-56, -28, 0, 28, 56]) p.push([B3(1.7, 1.3, 14.4, x, -2, 0), conc]);
    p.push(
      [B3(132, 0.8, 17.1, 0, -0.75, 0), conc],
      [B3(74, 3.9, 18.2, 0, -3.5, 0), [0.62, 0.59, 0.53]],
      [B3(70, 1.7, 18.5, 0, -3.55, 0), glassy],
      [B3(74.3, 0.45, 18.6, 0, -1.72, 0), LC, 0.2],
    );
    const m = merge(p),
      cat = (a, b) => {
        const o = new Float32Array(a.length + b.length);
        o.set(a);
        o.set(b, a.length);
        return o;
      },
      g = new T.BufferGeometry();
    g.setAttribute('position', f32(cat(m.attributes.position.array, roofG.g.attributes.position.array), 3));
    g.setAttribute('normal', f32(cat(m.attributes.normal.array, roofG.g.attributes.normal.array), 3));
    g.setAttribute('aC', f32(cat(m.attributes.aC.array, roofG.C), 4));
    return g;
  })();
  const elevated = [],
    under = [],
    spot = {};
  for (const k in LN)
    for (const i of N.lines[k].st) {
      const l = LN[k],
        d = l.st[i];
      at(l, d, o1);
      at(l, d + 12, o2);
      const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1,
        q = [o1.x, o1.y, o1.z, (o2.x - o1.x) / m, (o2.z - o1.z) / m, LK.indexOf(k)];
      q.id = i;
      (o1.y > 5 ? elevated : under).push(q);
      (spot[i] = spot[i] || []).push(q);
    }
  const OPEN = { value: new T.Vector3(0, 0, 0) },
    stM = mat(
      placedV
        .replace('varying float em;', 'varying float em;varying vec3 lp;varying float gap;')
        .replace('vec3 p=position;', 'vec3 p=position;lp=p;gap=aA.w;'),
      solidF
        .replace(
          'varying float em;void main(){',
          'varying float em;varying vec3 lp;varying float gap;uniform vec3 uOpen;void main(){if(lp.y>4.1&&distance(w.xz,uOpen.xy)<uOpen.z||gap*lp.z>8.2&&lp.y>1.06&&lp.y<3.2)discard;',
        )
        .replace(
          'vec3 c=lit(b,n,',
          // floor tiles
          'if(n.y>.9&&lp.y>1.04&&lp.y<1.055&&abs(lp.z)>3.76){vec2 tl=abs(fract(lp.xz/1.2)-.5);float near=1.-smoothstep(50.,130.,distance(w,uCam));b*=1.-near*(.20*smoothstep(.482,.496,max(tl.x,tl.y))+.09*h21(floor(lp.xz/1.2)));}vec3 c=lit(b,n,',
        ),
      { side: T.DoubleSide },
      { uOpen: OPEN },
    );
  const spotOf = (i, k) => spot[i].find((q) => q[5] == LK.indexOf(k));
  for (const [i, a, b] of shared) {
    const p = spotOf(i, a),
      q = spotOf(i, b),
      dx = q[0] - p[0],
      dz = q[2] - p[2],
      side = (r) => Math.sign(-dx * r[4] + dz * r[3]);
    p[6] = side(p);
    q[6] = -side(q);
    const w = Math.abs(-dx * p[4] + dz * p[3]) - 16.8;
    if (w > 0.2)
      add(
        merge([
          [
            B3(w, 1.05, 132, 0, 0.52, 0)
              .rotateY(Math.atan2(p[3], p[4]))
              .translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2),
            pale,
          ],
        ]),
        mat(
          `attribute vec4 aC;varying vec3 w,nn,c0;varying float em;void main(){w=position;nn=normal;c0=aC.rgb;em=0.;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
          solidF,
          { side: T.DoubleSide },
        ),
        21,
      );
  }
  const stDraw = placed(stGeo, elevated, 5200, 21, stM);
  // ways in: a small canopy at each real entrance, joined to the station by a covered bridge
  const entG = merge([
    [B3(8, 0.25, 4.4, 0, 3.5, 0), [0.66, 0.67, 0.68]],
    [B3(8.1, 0.55, 4.5, 0, 3.1, 0), LC, 0.3],
    [B3(7.4, 2.8, 0.1, 0, 1.45, 2), glassy],
    [B3(7.4, 2.8, 0.1, 0, 1.45, -2), glassy],
    [B3(0.1, 2.8, 4, -3.7, 1.45, 0), glassy],
    [B3(8, 0.2, 4.4, 0, 0.1, 0), conc],
  ]);
  const towG = merge([
    [B3(5.4, 8.6, 5, 0, 4.3, 0), [0.56, 0.55, 0.52]],
    [B3(5.5, 7, 3, 0, 4.4, 0), glassy],
    [B3(5.9, 0.4, 5.5, 0, 8.7, 0), LC, 0.25],
  ]);
  const ents = [],
    tows = [],
    links = [], // covered bridges and stairs: from, to (x, height, z), line
    posts = []; // what holds them up: x, height, z
  const deck = (s) => Math.min(s[1], DECK) - 4.9, // foot bridges leave the station on the floor of its hall
    nearest = (i, x, z) => spot[i]?.reduce((a, b) => (Math.hypot(a[0] - x, a[2] - z) < Math.hypot(b[0] - x, b[2] - z) ? a : b)),
    along = (s, x, z) => (x - s[0]) * s[3] + (z - s[2]) * s[4],
    beside = (s, x, z) => (z - s[2]) * s[3] - (x - s[0]) * s[4],
    by = new Map((N.over || []).filter((o) => o.p).map((o) => [o.k, o])),
    done = new Set();
  N.ent.forEach(([i, , x, z], k) => {
    const s = nearest(i, x, z),
      o = by.get(k);
    if (!s) return;
    if (!o) {
      ents.push([x, 0, z, s[3], s[4], s[5]]);
      const al = along(s, x, z),
        la = Math.abs(beside(s, x, z));
      if (s[1] > 5 && la > 11 && la < 70 && Math.abs(al) < 90) {
        tows.push([x + s[3] * 6.4, 0, z + s[4] * 6.4, s[3], s[4], s[5]]);
        const ca = Math.max(-34, Math.min(34, al));
        links.push([[s[0] + s[3] * ca, deck(s), s[2] + s[4] * ca], [x, deck(s), z], s[5]]);
      }
      return;
    }
    // a foot bridge: from the hall to the door, over the road, and down to the street
    const h = deck(s),
      p = Array.from({ length: o.p.length / 2 }, (_, n) => [o.p[n * 2], n < o.p.length / 2 - o.down ? h : 0.15, o.p[n * 2 + 1]]),
      ca = Math.max(-36, Math.min(36, along(s, p[0][0], p[0][2]))),
      cb = Math.max(-8, Math.min(8, beside(s, p[0][0], p[0][2])));
    p.unshift([s[0] + s[3] * ca - s[4] * cb, h, s[2] + s[4] * ca + s[3] * cb]);
    if (o.down > 1) {
      // stairs with a landing: down a part of the way on each piece
      const top = p.length - 1 - o.down,
        L = [0];
      for (let n = top + 1; n < p.length; n++) L.push(L.at(-1) + Math.hypot(p[n][0] - p[n - 1][0], p[n][2] - p[n - 1][2]));
      for (let n = top + 1; n < p.length; n++) p[n][1] = h + ((0.15 - h) * L[n - top]) / L.at(-1);
    }
    for (let n = 1; n < p.length; n++) {
      const [a, b] = [p[n - 1], p[n]],
        id = [a, b].flat().map(Math.round).join();
      if (done.has(id)) continue; // both ends of one bridge share its first part
      done.add(id);
      links.push([a, b, s[5]]);
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (a[1] > 3 && n > 1) posts.push(a);
      if (L > 40 && b[1] == h) posts.push([(a[0] + b[0]) / 2, h, (a[2] + b[2]) / 2]);
    }
    const [a, b] = p.slice(-2),
      L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
      d = [(b[0] - a[0]) / L, (b[2] - a[2]) / L];
    if (o.down) ents.push([b[0] - d[0] * 1.5, 0, b[2] - d[1] * 1.5, ...d, s[5]]);
    if (o.lift) {
      const c = p[p.length - 1 - o.down];
      tows.push([c[0] - d[0] * 4.2, 0, c[2] - d[1] * 4.2, ...d, s[5]]);
    }
  });
  const entDraw = placed(entG, ents, 1500),
    towDraw = placed(towG, tows, 2200);
  const small = (geo, list, put) => {
    const o = new T.InstancedMesh(
      geo,
      mat(
        `attribute vec4 aC;varying vec3 w,nn,c0;varying float em,st;void main(){vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;nn=mat3(instanceMatrix)*normal;c0=aC.rgb;em=aC.a;st=step(.6,abs(instanceMatrix[0][1]))*step(position.y,.3);gl_Position=projectionMatrix*viewMatrix*p;}`,
        // steps on whatever goes down
        solidF
          .replace('varying float em;', 'varying float em,st;')
          .replace('vec3 c=lit(b,n,', 'if(st>.5&&n.y>.6)b*=.62+.5*step(.3,fract(w.y/.32));vec3 c=lit(b,n,'),
        { side: T.DoubleSide },
      ),
      list.length,
    );
    list.forEach((q, i) => o.setMatrixAt(i, put(q)));
    o.frustumCulled = false;
    o.renderOrder = 21;
    scene.add(o);
    return o;
  };
  const linkI = small(
      merge([
        [B3(1, 0.35, 3.4, 0, 0, 0), conc],
        [B3(1, 0.25, 3.6, 0, 2.9, 0), [0.62, 0.63, 0.64]],
        [B3(1, 1.1, 0.12, 0, 0.65, 1.65), pale],
        [B3(1, 1.1, 0.12, 0, 0.65, -1.65), pale],
        [B3(1, 1.5, 0.08, 0, 1.95, 1.62), glassy],
        [B3(1, 1.5, 0.08, 0, 1.95, -1.62), glassy],
      ]),
      links,
      ([a, b]) => {
        // the box is stretched from a to b, and leans when one end is lower: its walls stay upright
        const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
          [c, s] = [(b[0] - a[0]) / L, (b[2] - a[2]) / L];
        // prettier-ignore
        return M4.set(b[0] - a[0], 0, -s, (a[0] + b[0]) / 2, b[1] - a[1], 1, 0, (a[1] + b[1]) / 2, b[2] - a[2], 0, c, (a[2] + b[2]) / 2, 0, 0, 0, 1);
      },
    ),
    postI = small(merge([[B3(0.8, 1, 0.8, 0, 0.5, 0), conc]]), posts, (q) => M4.makeScale(1, q[1], 1).setPosition(q[0], 0, q[2]));
  // name boards for the three nearest stations
  const signM = () =>
    mat(
      `varying vec2 u;varying vec3 w;uniform vec4 uA,uD;void main(){u=uv;vec3 p=position;w=vec3(uA.x+p.x*uD.x-p.z*uD.y,p.y+uA.y,uA.z+p.x*uD.y+p.z*uD.x);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      `varying vec2 u;varying vec3 w;uniform sampler2D tS;void main(){vec3 c=texture2D(tS,u).rgb;c*=c;gl_FragColor=vec4(done(c*((uSunC*.35+uSky*.55+uFog*.25)*uEye*(1.-uNight)+uNight*1.15),w),1.);}`,
      {},
      { tS: { value: null }, uA: { value: new T.Vector4() }, uD: { value: new T.Vector4() } },
    );
  const signG = (() => {
    const a = new T.PlaneGeometry(27, 3.1).translate(0, -3.4, 9.36),
      b = new T.PlaneGeometry(27, 3.1).rotateY(Math.PI).translate(0, -3.4, -9.36),
      g = new T.BufferGeometry();
    for (const [k, n] of [
      ['position', 3],
      ['uv', 2],
    ])
      g.setAttribute(k, f32([...a.attributes[k].array, ...b.attributes[k].array], n));
    g.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + 4)]);
    return g;
  })();
  const signs = [0, 1, 2].map(() => {
    const o = add(signG, signM(), 24);
    o.visible = false;
    o.q = null;
    return o;
  });
  let signT = 0;
  const signDraw = (now) => {
    if (now - signT < 400) return;
    signT = now;
    const near =
      cam.position.y > 700
        ? []
        : elevated
            .map((q) => [Math.hypot(q[0] - cam.position.x, q[2] - cam.position.z), q])
            .filter((a) => a[0] < 900)
            .sort((a, b) => a[0] - b[0])
            .slice(0, 3)
            .map((a) => a[1]);
    for (const o of signs)
      if (o.q && !near.includes(o.q)) {
        o.q = null;
        o.visible = false;
        o.material.uniforms.tS.value?.dispose();
      }
    for (const q of near)
      if (!signs.some((o) => o.q == q)) {
        const o = signs.find((o) => !o.q),
          s = plan.S[q.id],
          u = o.material.uniforms;
        o.q = q;
        u.tS.value = TX.sign(s.name, s.kn || s.name, COL[LK[q[5]]]);
        u.uA.value.set(q[0], q[1], q[2], 0);
        u.uD.value.set(q[3], q[4], 0, 0);
        o.visible = true;
      }
  };
  Object.assign(K, { spot, spotOf, OPEN });
  return {
    deck: (i) => deck(spot[i][0]),
    draw(now) {
      stDraw();
      entDraw();
      towDraw();
      linkI.visible = postI.visible = cam.position.y < 1600;
      signDraw(now);
    },
  };
}
