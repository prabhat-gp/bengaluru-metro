import * as T from 'three';
import { CROSS, over } from './turns.js';

/* The shape of each line, and what it runs on: viaduct, open cuts, tunnel mouths, piers.
   One 10 m piece is drawn many times, bent to follow the track. */
export function makeTracks(K) {
  const {
      N,
      plan,
      lin,
      f32,
      mat,
      add,
      U,
      LK,
      conc,
      pale,
      dark,
      steel,
      LC,
      merge,
      B3,
      solidF,
      placed,
      shOpt,
      shFrag,
      fr,
      sph,
      cam,
    } = K,
    o1 = {},
    o2 = {};

  const STEP = 10,
    DECK = 10.5,
    sIdx = Object.fromEntries(plan.S.map((s) => [s.id, s.i]));
  const resample = (p, st) => {
    const o = [];
    let carry = 0;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = p[i - 1],
        dx = p[i][0] - a,
        dz = p[i][1] - b,
        L = Math.hypot(dx, dz);
      let t = carry;
      for (; t < L; t += st) o.push([a + (dx * t) / L, b + (dz * t) / L]);
      carry = t - L;
    }
    o.push(p.at(-1).slice());
    return o;
  };
  const pairs = (a) => {
    const o = [];
    for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]);
    return o;
  };
  // where a line runs higher than usual, [from, to, metres, length of the slope], or one floor lower than the other line
  const HIGH = {
      YELLOW: ['RGDT', 'SBJT', 18.5, 420], // on top of a road flyover, from Ragigudda to Silk Board
      PINK: ['JDHP', 'JDHP', 27.5, 480], // over the Yellow Line at Jayadeva Hospital
    },
    LOW = { GREEN: 'KGWA' }; // Majestic
  const LN = {};
  for (const k in N.lines) {
    const src = N.lines[k];
    let p = resample(pairs(src.path), STEP);
    for (let s = 0; s < 10; s++)
      p = p.map((q, i) =>
        i && i < p.length - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q,
      );
    let ug = p.map((_, i) => src.ug.some(([a, b]) => i / p.length > a && i / p.length < b));
    // behind the last stations the tracks go on: there the trains turn around. In whole pieces of 10 m
    const tail = (n) => resample([p.at(-n), ...pairs(src.tail[n])], STEP).slice(1, -1),
      t0 = tail(0).reverse(),
      t1 = tail(1);
    p = [...t0, ...p, ...t1];
    ug = [...t0.map(() => ug[0]), ...ug, ...t1.map(() => ug.at(-1))];
    const L = [0];
    for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const st = {},
      ends = [1e9, 0]; // the first and the last station, as a piece of the track
    for (const i of src.st) {
      const s = plan.S[i];
      let b = 0,
        m = 1e12;
      p.forEach((q, j) => {
        const d = (q[0] - s.x) ** 2 + (q[1] - s.z) ** 2;
        if (d < m) {
          m = d;
          b = j;
        }
      });
      st[i] = L[b];
      ends[0] = Math.min(ends[0], b);
      ends[1] = Math.max(ends[1], b);
    }
    const [h0, h1, up, run] = HIGH[k] || [],
      hi = h0 ? [st[sIdx[h0]], st[sIdx[h1]], up, run] : 0,
      low = LOW[k] ? st[sIdx[LOW[k]]] : -1e9;
    let y = p.map((_, i) =>
      ug[i]
        ? Math.abs(L[i] - low) < 230
          ? -22
          : -13
        : hi && L[i] > Math.min(hi[0], hi[1]) - hi[3] && L[i] < Math.max(hi[0], hi[1]) + hi[3]
          ? hi[2]
          : DECK,
    );
    for (let s = 0; s < 220; s++) y = y.map((v, i) => (i && i < y.length - 1 ? (y[i - 1] + v * 2 + y[i + 1]) / 4 : v));
    LN[k] = { k, p, L, y, st, ends, len: L.at(-1), c: lin(src.c), from: t0.length * STEP };
  }
  const at = (l, d, o) => {
    const { p, L, y } = l;
    d = Math.max(0, Math.min(l.len - 0.01, d));
    let i = Math.min(L.length - 2, (d / STEP) | 0);
    while (i > 0 && L[i] > d) i--;
    while (i < L.length - 2 && L[i + 1] < d) i++;
    const t = (d - L[i]) / (L[i + 1] - L[i] || 1);
    o.x = p[i][0] + (p[i + 1][0] - p[i][0]) * t;
    o.z = p[i][1] + (p[i + 1][1] - p[i][1]) * t;
    o.y = y[i] + (y[i + 1] - y[i]) * t;
    o.i = i;
    o.t = t;
    return o;
  };
  /* The same line as it is drawn from far away: corners rounded, as on a printed map. At its ends and where lines meet it stays where it is.
     K.soft says how much of it is used: 0 close by, 1 from high up */
  K.soft = { value: 0 };
  for (const k in LN) {
    const l = LN[k],
      n = l.p.length,
      R = 24;
    let q = l.p;
    for (let pass = 0; pass < 3; pass++) {
      const get = (i) =>
        i < 0
          ? [2 * q[0][0] - q[-i][0], 2 * q[0][1] - q[-i][1]]
          : i >= n
            ? [2 * q[n - 1][0] - q[2 * n - 2 - i][0], 2 * q[n - 1][1] - q[2 * n - 2 - i][1]]
            : q[i];
      let x = 0,
        z = 0;
      for (let i = -R; i <= R; i++) {
        const g = get(i);
        x += g[0];
        z += g[1];
      }
      const o = [];
      for (let i = 0; i < n; i++) {
        o.push([x / (2 * R + 1), z / (2 * R + 1)]);
        const a = get(i + R + 1),
          b = get(i - R);
        x += a[0] - b[0];
        z += a[1] - b[1];
      }
      q = o;
    }
    l.q = q;
    for (const i in l.st)
      if (plan.S[i].lines.length > 1 || l.ends.some((j) => l.L[j] == l.st[i])) {
        const c = at(l, l.st[i], o1).i,
          dx = l.p[c][0] - q[c][0],
          dz = l.p[c][1] - q[c][1];
        for (let j = Math.max(0, c - 110); j < Math.min(n, c + 111); j++) {
          const w = (1 - ((j - c) / 111) ** 2) ** 2;
          q[j] = [q[j][0] + dx * w, q[j][1] + dz * w];
        }
      }
  }
  // moves a point found with at() to where it is drawn at the moment
  const soften = (l, o) => {
    const k = K.soft.value;
    if (k > 0.001) {
      const a = l.q[o.i],
        b = l.q[o.i + 1];
      o.x += (a[0] + (b[0] - a[0]) * o.t - o.x) * k;
      o.z += (a[1] + (b[1] - a[1]) * o.t - o.z) * k;
    }
    return o;
  };
  /* where platforms are (N.change lists them as you pass them, left to right). A number between two tracks of one line is a platform in the middle, and the tracks
     move apart around it; between tracks of two lines it is one platform for both */
  const LANE = 2.08 /* from the middle to each track */,
    APART = 3.66,
    shared = [];
  for (const k in LN) LN[k].isles = [];
  for (const id in N.change || {})
    for (const row of N.change[id].side)
      row.forEach((t, n) => {
        if (!t.includes('|')) return;
        const name = (q) =>
            q &&
            Object.keys(LN).find(
              (k) => N.lines[k].st.includes(sIdx[id]) && { PURPLE: 'P', GREEN: 'G', YELLOW: 'Y', PINK: 'K' }[k] == q[0],
            ),
          a = name(row[n - 1]),
          b = name(row[n + 1]);
        if (!a || !b) return; // a platform at the edge
        if (a == b) LN[a].isles.push(LN[a].st[sIdx[id]]);
        else shared.push([sIdx[id], a, b]);
      });
  const apart = (l, s) => {
      let e = 0;
      for (const c of l.isles) {
        const x = Math.max(0, Math.min(1, (156 - Math.abs(s - c)) / 78));
        e = Math.max(e, x * x * (3 - 2 * x));
      }
      return e * APART;
    },
    laneAt = (l, s) => LANE + (l.isles.length ? apart(l, s) : 0);

  /* ---------- viaduct ---------- */
  const strip = (prof) => {
    const P = [],
      Nn = [],
      C = [],
      I = [];
    for (const [z0, y0, z1, y1, c, f = 0] of prof) {
      const l = Math.hypot(z1 - z0, y1 - y0) || 1,
        ny = (z1 - z0) / l,
        nz = -(y1 - y0) / l,
        o = P.length / 3;
      for (const x of [0, 1])
        for (const [z, y] of [
          [z0, y0],
          [z1, y1],
        ]) {
          P.push(x, y, z);
          Nn.push(0, ny, nz);
          C.push(...c, f);
        }
      I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
    return { P: f32(P, 3), N: f32(Nn, 3), C: f32(C, 4), I };
  };
  const hood = [0.7, 0.52, 0.05],
    deckHi = strip([
      [-4.75, -0.35, -4.75, 1.2, pale, 2],
      [-4.8, 1.2, -4.45, 1.2, LC],
      [-4.8, 0.95, -4.8, 1.2, LC],
      [-4.5, 1.2, -4.5, 0, conc],
      [-4.5, 0, -3.8, 0, conc],
      [-3.8, 0.5, -3.5, 0.5, hood],
      [-3.8, 0, -3.8, 0.5, hood],
      [-3.5, 0.5, -3.5, 0.1, dark],
      [-3.8, 0, -0.75, 0, dark, 1],
      [-2.86, 0.2, -2.72, 0.2, steel],
      [-1.43, 0.2, -1.29, 0.2, steel],
      [-0.75, 0.28, 0.75, 0.28, conc],
      [-0.75, 0, -0.75, 0.28, conc],
      [0.75, 0.28, 0.75, 0, conc],
      [0.75, 0, 3.8, 0, dark, 1],
      [1.29, 0.2, 1.43, 0.2, steel],
      [2.72, 0.2, 2.86, 0.2, steel],
      [3.5, 0.1, 3.5, 0.5, dark],
      [3.5, 0.5, 3.8, 0.5, hood],
      [3.8, 0.5, 3.8, 0, hood],
      [3.8, 0, 4.5, 0, conc],
      [4.5, 0, 4.5, 1.2, conc],
      [4.45, 1.2, 4.8, 1.2, LC],
      [4.8, 1.2, 4.8, 0.95, LC],
      [4.75, 1.2, 4.75, -0.35, pale, 2],
      [4.75, -0.35, 2.4, -0.95, conc],
      [2.4, -0.95, 1.8, -2.4, conc],
      [1.8, -2.4, -1.8, -2.4, conc],
      [-1.8, -2.4, -2.4, -0.95, conc],
      [-2.4, -0.95, -4.75, -0.35, conc],
    ]);
  const deckLo = strip([
    [-4.75, -0.35, -4.75, 0.6, pale],
    [-4.8, 0.5, -4.8, 1.2, LC],
    [-4.8, 1.2, -4.3, 1.2, LC],
    [-4.4, 1.2, -4.4, 0, pale],
    [-4.4, 0, 4.4, 0, [0.17, 0.165, 0.155]],
    [4.4, 0, 4.4, 1.2, pale],
    [4.3, 1.2, 4.8, 1.2, LC],
    [4.8, 1.2, 4.8, 0.5, LC],
    [4.75, 0.6, 4.75, -0.35, pale],
    [4.75, -0.35, 1.8, -2.4, conc],
    [1.8, -2.4, -1.8, -2.4, conc],
    [-1.8, -2.4, -4.75, -0.35, conc],
  ]);
  const flyover = strip([
    [-8.6, -0.6, -8.6, 1, pale, 2],
    [-8.6, 1, -8.3, 1, pale],
    [-8.3, 1, -8.3, 0, conc],
    [-8.3, 0, 8.3, 0, [0.062, 0.062, 0.065], 3],
    [8.3, 0, 8.3, 1, conc],
    [8.3, 1, 8.6, 1, pale],
    [8.6, 1, 8.6, -0.6, pale, 2],
    [8.6, -0.6, 2.6, -1.9, conc],
    [2.6, -1.9, -2.6, -1.9, conc],
    [-2.6, -1.9, -8.6, -0.6, conc],
  ]);
  const segV = `uniform vec3 uL;attribute vec4 aC;attribute vec3 aP0,aP1;attribute vec4 aT;attribute float aH;varying vec3 w,nn,c0;varying float fl;varying vec2 u;void main(){vec3 b=position.x<.5?aP0:aP1;vec2 t=position.x<.5?aT.xy:aT.zw;vec3 lat=vec3(-t.y,0.,t.x);w=b+lat*position.z+vec3(0.,position.y>.7?mix(position.y,.7,aH):position.y,0.);if(position.y<-1.5&&b.y<5.)w.y=min(w.y,0.);w.y=max(w.y,0.);nn=lat*normal.z+vec3(0.,normal.y,0.);c0=aC.r<0.?mix(uL,vec3(.2),.30)*.72:aC.rgb;fl=aC.r<0.?-1.:aC.a;u=vec2(position.x*10.,abs(normal.y)>.5?position.z:position.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const segM = mat(
      segV,
      `varying vec3 w,nn,c0;varying float fl;varying vec2 u;void main(){vec3 n=normalize(nn);vec3 v=normalize(w-uCam);if(!gl_FrontFacing)n=-n;float d=distance(w,uCam),k=1.-smoothstep(120.,520.,d);vec3 b=c0*(.78+.40*nf(w.xz*.16+w.y*.2));
     if(fl>2.5){float l=abs(fract(u.y/3.4)-.5)*3.4;b=mix(b,vec3(.42),k*step(1.62,l)*step(.5,fract(u.x/5.)));}else if(fl>1.5){b*=1.-.42*nf(vec2((w.x+w.z)*1.4,w.y*.05))*smoothstep(1.2,-.3,u.y);b*=1.-.45*k*(1.-smoothstep(.02,.07,abs(fract(u.x/2.5)-.5)*2.5));}else if(fl>.5)b=mix(b,vec3(.27,.26,.24)*(.7+.5*nf(w.xz)),k*step(.58,fract(u.x/.625))*step(.95,abs(u.y))*step(abs(u.y),3.2));
     vec3 c=lit(b,n,n.y<-.3?.5:.95,1.);c+=vec3(1.,.8,.5)*uNight*.16*b+(fl<-.5?c0*uNight*1.7:vec3(0.));gl_FragColor=vec4(done(c,w),1.);}`,
      { side: T.DoubleSide, extensions: { derivatives: true } },
      { uL: { value: lin('#fff') } },
    ),
    tint = (m, c) => {
      const q = m.clone();
      q.uniforms = { ...m.uniforms, uL: { value: c } };
      return q;
    };
  const segSh = mat(
    `attribute vec3 aP0,aP1;attribute vec4 aT;varying vec3 w;void main(){vec3 b=position.x<.5?aP0:aP1;vec2 t=position.x<.5?aT.xy:aT.zw;w=vec3(b.x,0.,b.z)+vec3(-t.y,0.,t.x)*position.z;w.xz-=uSun.xz/uSun.y*max(b.y,0.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);UNDER}`,
    shFrag,
    shOpt,
  );
  /* where a line goes below the ground: an open cut with concrete walls that gets deeper until the tunnel begins.
     The ground's depth is taken away in the opening, so the cut and the train in it show there and nowhere else: the edge of the ground hides the rest */
  const MOUTH = -6.4 /* height of the track where the tunnel begins */,
    bentV = `attribute vec3 aP0,aP1;attribute vec4 aT;varying vec3 w;void main(){vec3 b=position.x<.5?aP0:aP1;vec2 t=position.x<.5?aT.xy:aT.zw;w=vec3(b.x,0.,b.z)+vec3(-t.y,0.,t.x)*position.z;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);`;
  const openM = mat(bentV + `gl_Position.z=gl_Position.w*.9999999;}`, `void main(){gl_FragColor=vec4(0.);}`, {
    colorWrite: false,
    depthFunc: T.AlwaysDepth,
    side: T.DoubleSide,
  });
  // heights from 50 up are measured from the ground (100 = ground level), the others from the track
  const cutV = `uniform vec3 uL;attribute vec4 aC;attribute vec3 aP0,aP1;attribute vec4 aT;varying vec3 w,nn,c0;varying float fl;varying vec2 u;void main(){vec3 b=position.x<.5?aP0:aP1;vec2 t=position.x<.5?aT.xy:aT.zw;vec3 lat=vec3(-t.y,0.,t.x);w=b+lat*position.z;w.y=position.y>50.?position.y-100.:min(b.y,0.)+position.y;nn=lat*normal.z+vec3(0.,normal.y,0.);c0=aC.r<0.?mix(uL,vec3(.2),.30)*.72:aC.rgb;fl=aC.a;u=vec2(position.x*10.,abs(normal.y)>.5?position.z:w.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const cutF = `varying vec3 w,nn,c0;varying float fl;varying vec2 u;void main(){vec3 n=normalize(nn);if(!gl_FrontFacing)n=-n;float d=distance(w,uCam),k=1.-smoothstep(120.,520.,d),dp=clamp(-w.y/6.4,0.,1.);vec3 b=c0*(.78+.40*nf(w.xz*.16+w.y*.2));
     if(fl>1.5){b*=1.-.45*nf(vec2((w.x+w.z)*1.1,w.y*.06));b*=1.-.45*k*(1.-smoothstep(.02,.07,abs(fract(u.x/5.)-.5)*5.));}else if(fl>.5)b=mix(b,vec3(.27,.26,.24)*(.7+.5*nf(w.xz)),k*step(.58,fract(u.x/.625))*step(.95,abs(u.y))*step(abs(u.y),3.2));
     vec3 c=lit(b,n,mix(.95,.30,dp),1.-.85*smoothstep(.02,.4,dp));c+=vec3(1.,.82,.55)*uNight*b*(.16+.35*dp);gl_FragColor=vec4(done(c,w),1.);}`;
  const cutM = mat(cutV, cutF, { side: T.DoubleSide }, { uL: { value: lin('#fff') } }),
    wallC = [0.47, 0.46, 0.43];
  const cutIn = strip([
    [-4.6, 100, -4.6, 0, wallC, 2],
    [-4.6, 0, 4.6, 0, [0.13, 0.128, 0.122], 1],
    [-2.86, 0.2, -2.72, 0.2, steel],
    [-1.43, 0.2, -1.29, 0.2, steel],
    [1.29, 0.2, 1.43, 0.2, steel],
    [2.72, 0.2, 2.86, 0.2, steel],
    [-0.75, 0.28, 0.75, 0.28, conc],
    [4.6, 0, 4.6, 100, wallC, 2],
  ]);
  const cutRim = strip([
    [-4.95, 100, -4.95, 101.2, pale, 2],
    [-5, 101.2, -4.55, 101.2, LC],
    [-4.6, 101.2, -4.6, 100, wallC, 2],
    [4.6, 100, 4.6, 101.2, wallC, 2],
    [4.55, 101.2, 5, 101.2, LC],
    [4.95, 101.2, 4.95, 100, pale, 2],
  ]);
  // the mouth of the tunnel: a wall with an arch, and a look into the lit tunnel worked out for every point, without drawing the tunnel
  const mouthV = `uniform vec3 uAt;uniform vec2 uD;varying vec3 w;varying vec2 q;void main(){q=position.xy;w=uAt+vec3(-uD.y,0.,uD.x)*position.x+vec3(0.,position.y,0.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    mouthF = `uniform vec2 uD;varying vec3 w;varying vec2 q;void main(){vec3 c;float e=q.y<1.7?abs(q.x)/4.15:length(vec2(q.x/4.15,(q.y-1.7)/3.9));
     if(e<1.){vec3 v=normalize(w-uCam);float f=max(dot(v.xz,uD),.02),l=dot(v.xz,vec2(-uD.y,uD.x)),a=l>0.?(4.15-q.x)/max(l,1e-4):(-4.15-q.x)/min(l,-1e-4),b=v.y>0.?(5.4-q.y)/max(v.y,1e-4):-q.y/min(v.y,-1e-4),t=min(a,b),s=f*t,m=mod(s,10.)-5.,y=q.y+v.y*t;
       c=vec3(a<b?.30:v.y>0.?.24:.10)*(vec3(1.,.90,.74)*(.03+.85/(1.+m*m*.25))*exp(-s/110.)+(uFog*.7+uSunC*.12)*exp(-s/7.));if(a<b&&abs(y-3.7)<.12&&abs(m)<.7)c+=vec3(1.,.95,.84)*1.6*exp(-s/160.);}
     else{vec3 b=mix(vec3(.60,.585,.55),vec3(.47,.46,.43),smoothstep(1.07,1.09,e))*(.78+.40*nf(w.xz*.2+w.y*.3))*(1.-.4*nf(vec2(q.x*1.3,w.y*.07)));c=lit(b,vec3(-uD.x,0.,-uD.y),mix(.95,.42,clamp(-w.y/6.4,0.,1.)),1.-.6*smoothstep(0.,-4.,w.y))+vec3(1.,.82,.55)*uNight*b*.25;}
     gl_FragColor=vec4(done(c,w),1.);}`;
  const flatQ = (w) => ({ P: f32([0, 0, -w, 0, 0, w, 1, 0, -w, 1, 0, w], 3), I: [0, 1, 2, 1, 3, 2] }),
    shQ = flatQ(4.8),
    shQ2 = flatQ(8.7),
    openQ = flatQ(4.6),
    chunks = [],
    piers = [];
  const segs = (l, i0, i1, y) => {
    const n = i1 - i0,
      A = new Float32Array(n * 3),
      Bq = new Float32Array(n * 3),
      D = new Float32Array(n * 4),
      H = new Float32Array(n), // 1 at a station: no parapet there, the platform begins
      dir = (i) => {
        const a = l.p[Math.max(0, i - 1)],
          b = l.p[Math.min(l.p.length - 1, i + 1)],
          m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / m, (b[1] - a[1]) / m];
      };
    for (let k = 0; k < n; k++) {
      const i = i0 + k;
      A.set([l.p[i][0], y ?? l.y[i], l.p[i][1]], k * 3);
      Bq.set([l.p[i + 1][0], y ?? l.y[i + 1], l.p[i + 1][1]], k * 3);
      D.set([...dir(i), ...dir(i + 1)], k * 4);
      for (const s in l.st) if (Math.abs(l.L[i] + STEP / 2 - l.st[s]) < 62) H[k] = 1;
    }
    return {
      aP0: new T.InstancedBufferAttribute(A, 3),
      aP1: new T.InstancedBufferAttribute(Bq, 3),
      aT: new T.InstancedBufferAttribute(D, 4),
      aH: new T.InstancedBufferAttribute(H, 1),
    };
  };
  const segMesh = (s, a, m, order, layer) => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', s.P);
    if (s.N) g.setAttribute('normal', s.N);
    if (s.C) g.setAttribute('aC', s.C);
    g.setIndex(s.I);
    for (const k in a) g.setAttribute(k, a[k]);
    g.instanceCount = a.aP0.count;
    const o = add(g, m, order, layer);
    o.visible = false;
    return o;
  };
  const runs = (l, f, max) => {
    const o = [];
    let s = -1;
    for (let i = 0; i < l.p.length; i++) {
      const v = i < l.p.length - 1 && f(i);
      if (v && s < 0) s = i;
      if (s >= 0 && (!v || i - s >= max)) {
        o.push([s, i]);
        s = v ? i : -1;
      }
    }
    return o;
  };
  for (const k in LN) {
    const l = LN[k],
      sm = tint(segM, l.c);
    for (const [a, b] of runs(l, (i) => l.y[i] > 0.05 || l.y[i + 1] > 0.05, 50)) {
      const s = segs(l, a, b),
        m = l.p[(a + b) >> 1];
      chunks.push({
        x: m[0],
        z: m[1],
        hi: segMesh(deckHi, s, sm, 21),
        lo: segMesh(deckLo, s, sm, 21),
        sh: segMesh(shQ, s, segSh, 5),
      });
    }
    l.mouths = [];
    for (const [a, b] of runs(l, (i) => Math.min(l.y[i], l.y[i + 1]) > MOUTH && l.y[i] < 0.9, 1e9)) {
      const down = l.y[b] < l.y[a],
        j = down ? b : a,
        f = l.p[down ? j + 1 : j - 1];
      if (!f) continue; // the line itself ends here
      const g = segs(l, a, b),
        m = l.p[(a + b) >> 1],
        e = l.p[j],
        q = Math.hypot(f[0] - e[0], f[1] - e[1]),
        u = {
          uAt: { value: new T.Vector3(e[0], l.y[j], e[1]) },
          uD: { value: new T.Vector2((f[0] - e[0]) / q, (f[1] - e[1]) / q) },
        },
        H = -l.y[j];
      const face = add(new T.PlaneGeometry(10.4, H).translate(0, H / 2, 0), mat(mouthV, mouthF, { side: T.DoubleSide }, u), 4.3),
        top = add(
          merge([
            [B3(9.9, 1.2, 0.5, 0, H + 0.6, 0), pale],
            [B3(10, 0.06, 0.6, 0, H + 1.2, 0), LC],
          ]),
          mat(
            `uniform vec3 uAt,uL;uniform vec2 uD;attribute vec4 aC;varying vec3 w,nn,c0;varying float em;void main(){vec3 l=vec3(-uD.y,0.,uD.x),t=vec3(uD.x,0.,uD.y);w=uAt+l*position.x+t*position.z+vec3(0.,position.y,0.);nn=l*normal.x+t*normal.z+vec3(0.,normal.y,0.);c0=aC.r<0.?mix(uL,vec3(.2),.30)*.72:aC.rgb;em=0.;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
            solidF,
            { side: T.DoubleSide },
            { ...u, uL: { value: l.c } },
          ),
          21,
        );
      const o = [segMesh(openQ, g, openM, 4), segMesh(cutIn, g, cutM, 4.2), segMesh(cutRim, g, tint(cutM, l.c), 21), face, top];
      for (const e of o) e.visible = false;
      chunks.push({ x: m[0], z: m[1], ramp: o });
      l.mouths.push({ s: l.L[j], d: down ? 1 : -1 });
    }
    for (let d = (l.from - 110) % 28; d < l.len; d += 28) {
      at(l, d, o1);
      at(l, d + 4, o2);
      const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1;
      if (o1.y > 5) piers.push([o1.x, o1.y, o1.z, (o2.x - o1.x) / m, (o2.z - o1.z) / m, LK.indexOf(k)]);
    }
  }
  {
    const l = LN.YELLOW,
      a = Math.min(l.st[sIdx.RGDT], l.st[sIdx.SBJT]) - 350,
      b = Math.max(l.st[sIdx.RGDT], l.st[sIdx.SBJT]) + 250;
    for (const [i, j] of runs(l, (i) => l.L[i] > a && l.L[i] < b, 50)) {
      const s = segs(l, i, j, 8.6),
        m = l.p[(i + j) >> 1];
      const f = segMesh(flyover, s, segM, 21);
      chunks.push({ x: m[0], z: m[1], hi: f, lo: f, sh: segMesh(shQ2, s, segSh, 5) });
    }
  }
  const oct = (r0, r1, y0, y1, zs = 1) =>
    new T.CylinderGeometry(r1, r0, 1, 10, 1, true)
      .translate(0, 0.5, 0)
      .scale(1, y1 - y0, zs)
      .translate(0, y0, 0);
  const shaft = (() => {
      const g = oct(1.12, 1.02, 0, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) < 0.5 ? -99 : -4.2);
      return g;
    })(),
    capG = new T.CylinderGeometry(1, 1, 1, 4, 1).rotateY(Math.PI / 4);
  {
    const p = capG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setXYZ(i, Math.sign(p.getX(i)) * (top ? 1.25 : 1), top ? -2.4 : -4.3, Math.sign(p.getZ(i)) * (top ? 2.9 : 1));
    }
    capG.computeVertexNormals();
  }
  const pierDraw = placed(
    merge([
      [shaft, conc],
      [capG, conc],
    ]),
    piers,
    2600,
  );

  /* behind the stations where trains turn around: the rails from one side to the other. And the end of the track behind the last stations */
  const cross = [],
    bed = [],
    stop = [];
  for (const key of new Set(N.pat.map(({ l, s }) => [l, s.at(-1), Math.sign(LN[l].st[s.at(-1)] - LN[l].st[s[0]])].join()))) {
    const [k, i, dr] = key.split(','),
      l = LN[k],
      s = l.st[i],
      aside = (c) => laneAt(l, c) * over(dr * (c - s));
    for (let v = CROSS[0] + 2.5; v < CROSS[1]; v += 5) {
      const c = s + dr * v;
      at(l, c - 2.5, o1);
      at(l, c + 2.5, o2);
      const y = (o1.y + o2.y) / 2,
        m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1,
        x = (o2.x - o1.x) / m,
        z = (o2.z - o1.z) / m,
        q = [(o1.x + o2.x) / 2, y, (o1.z + o2.z) / 2];
      if (y < 5) continue;
      bed.push([...q, x, z, LK.indexOf(k)]);
      for (const f of [1, -1]) {
        const e = f * aside(c),
          t = (f * (aside(c + 2.5) - aside(c - 2.5))) / 5,
          n = Math.hypot(1, t);
        cross.push([q[0] + z * e, y, q[2] - x * e, (x + z * t) / n, (z - x * t) / n, LK.indexOf(k)]);
      }
    }
  }
  for (const k in LN)
    for (const [a, b] of [
      [6, 0],
      [LN[k].len - 6, LN[k].len],
    ]) {
      at(LN[k], a, o1);
      at(LN[k], b, o2);
      const m = Math.hypot(o2.x - o1.x, o2.z - o1.z) || 1;
      if (o2.y > 5) stop.push([o2.x, o2.y, o2.z, (o2.x - o1.x) / m, (o2.z - o1.z) / m, LK.indexOf(k)]);
    }
  const red = [0.55, 0.05, 0.04],
    railDraw = placed(
      merge([
        [B3(5.06, 0.1, 0.14, 0, 0.29, -0.71), steel],
        [B3(5.06, 0.1, 0.14, 0, 0.29, 0.71), steel],
      ]),
      cross,
      900,
    ),
    bedDraw = placed(merge([[B3(5.06, 0.02, 1.7, 0, 0.29, 0), dark]]), bed, 1600),
    stopDraw = placed(
      merge([
        [B3(0.4, 3.6, 9.6, -0.2, -0.6, 0), conc],
        ...[-LANE, LANE].flatMap((z) => [
          [B3(0.5, 0.55, 2.5, -3, 1.05, z), red],
          [B3(0.4, 0.8, 0.3, -3, 0.4, z - 0.72), dark],
          [B3(0.4, 0.8, 0.3, -3, 0.4, z + 0.72), dark],
        ]),
      ]),
      stop,
      2600,
    );

  const draw = (view) => {
    const { x: cx, z: cz } = cam.position;
    for (const c of chunks) {
      const q = Math.hypot(c.x - cx, c.z - cz);
      let v = false;
      if (q < 5200 && view.d < 7000) {
        sph.center.set(c.x, 8, c.z);
        sph.radius = 330;
        v = fr.intersectsSphere(sph);
      }
      if (c.ramp) {
        for (const o of c.ramp) o.visible = v;
        continue;
      }
      const hi = v && q < 1100;
      c.hi.visible = hi;
      if (c.lo != c.hi) c.lo.visible = v && !hi;
      else c.hi.visible = v;
      c.sh.visible = v && q < 3400 && U.uNight.value < 0.9;
    }
    pierDraw();
    bedDraw();
    railDraw();
    stopDraw();
  };
  Object.assign(K, { STEP, DECK, MOUTH, LANE, APART, LN, at, soften, apart, laneAt, shared, sIdx, pairs, segs, runs, segMesh });
  return { draw };
}
