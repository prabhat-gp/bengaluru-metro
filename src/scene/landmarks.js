import * as T from 'three';

// The plain boxes of the city data in these places make room for a real model: [x from, x to, z from, z to]
export const ROOM = [
  [-4560, -4505, -3810, -3732], // ISKCON temple
  [278, 320, 408, 446], // UB City
  [326, 403, 383, 473],
  [284, 358, 276, 342],
  [-4020, -3940, -4082, -4015], // World Trade Center
  [-125, 62, -342, -150], // High Court
  [-136, -66, -2572, -2496], // Bangalore Palace
];
// Vidhana Soudha around its two courts, from its middle: [x, z, width, depth, height]
const VS = [
  [0, -50, 206, 24, 21],
  [0, 48, 206, 24, 21],
  [-98, -1, 26, 124, 23],
  [98, -1, 26, 124, 23],
  [0, 3, 56, 126, 26],
  [0, 34, 21, 21, 54],
];
// their shadows, as boxes: [x, z, width, depth, direction, height]. The widest a box can be is 160 m: longer ones are made of several
export const SHADE = [
  [-4532.8, -3771, 52, 72, 0, 16],
  [-4532.8, -3769, 30, 44, 0, 36],
  [301.5, 427.5, 38, 34, 0.42, 96],
  [301.5, 427.5, 16, 14, 0.42, 116],
  [374, 456, 62, 32, 0.42, 68],
  [385, 400, 62, 24, 0.42, 48],
  [321.6, 308, 50, 50, 0, 10],
  [-3983, -4049, 84, 36, 0.42, 118],
  [-52.3, -264.2, 250, 17, -0.8065, 15],
  [-7, -220, 214, 15, -0.8065, 15],
  [-29.7, -242.2, 17, 60, -0.8065, 15],
  [-92, -2524, 30, 74, 0.73, 12],
  [-76, -2557, 34, 40, 0.73, 12],
  ...VS.map(([x, z, w, d, h]) => {
    const [c, s] = [Math.cos(-0.8076), Math.sin(-0.8076)];
    return [-238 + x * c - z * s, -443 + x * s + z * c, w, d, -0.8076, h];
  }),
].flatMap(([x, z, w, d, a, h]) => {
  const n = Math.ceil(w / 160);
  return Array.from({ length: n }, (_, i) => {
    const o = ((i + 0.5) / n - 0.5) * w;
    return [x + o * Math.cos(a), z + o * Math.sin(a), w / n, d, a, h];
  });
});

/* Buildings people know the city by. */
export function makeLandmarks(K) {
  const { f32, mat, add, merge, B3, solidF, steel, glassy } = K;
  const p = [],
    gr = [0.6, 0.57, 0.51],
    gd = [0.48, 0.455, 0.41],
    put = (w, h, d, x, y, z, c = gr) => p.push([B3(w, h, d, x, y + h / 2, z), c]),
    dome = (r, x, y, z, c = gr) =>
      p.push(
        [new T.CylinderGeometry(r * 0.92, r, r * 0.9, 16).translate(x, y + r * 0.45, z), gd],
        [new T.SphereGeometry(r, 18, 9, 0, 6.2832, 0, 1.5708).scale(1, 1.12, 1).translate(x, y + r * 0.9, z), c],
        [new T.ConeGeometry(r * 0.13, r * 0.9, 6).translate(x, y + r * 2.3, z), [0.62, 0.45, 0.1]],
      );
  // Vidhana Soudha: long granite wings, a columned porch and the big dome
  for (const z of [-50, 48]) put(206, 21, 24, 0, 0, z);
  for (const x of [-98, 98]) put(24, 21, 110, x, 0, 0);
  put(54, 25, 112, 0, 0, 0);
  for (const z of [-62.3, 60.3])
    for (let x = -92; x <= 92; x += 8) for (const y of [2.5, 8.5, 14.5]) put(4.2, 3.8, 0.3, x, y, z, glassy);
  for (const [x, z] of [
    [-98, -50],
    [98, -50],
    [-98, 48],
    [98, 48],
  ]) {
    put(27, 25, 27, x, 0, z);
    dome(7, x, 25, z);
  }
  put(58, 4, 118, 0, 25, 0, gd);
  put(30, 9, 30, 0, 29, 34);
  dome(12, 0, 38, 34);
  put(60, 3, 14, 0, 25, 66);
  put(66, 2.4, 22, 0, 0, 74, gd);
  for (let x = -26; x <= 26; x += 4.7) p.push([new T.CylinderGeometry(1.15, 1.25, 21, 9).translate(x, 13, 70), gr]);
  put(60, 4, 4, 0, 22, 70);
  const g = merge(p);
  g.rotateY(-Math.atan2(-161, 154));
  g.translate(-238, 0, -443);
  const o = add(
    g,
    mat(
      `attribute vec4 aC;varying vec3 w,nn,c0;varying float em;void main(){w=position;nn=normal;c0=aC.rgb;em=aC.a;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      solidF,
      { side: T.DoubleSide },
    ),
    20,
  );
  // Chinnaswamy Stadium: sloping stands, green field, floodlights
  const s = [],
    C = [725, -348],
    P = [],
    cl = [];
  const n = 44,
    f = (t, r, y) => [C[0] + Math.cos(t) * r * 1.02, y, C[1] + Math.sin(t) * r];
  const quad = (a, b, c, d, k) => {
    P.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) cl.push(...k, 0);
  };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832,
      b = ((i + 1) / n) * 6.2832,
      seat = i % 11 == 0 ? [0.45, 0.44, 0.42] : ((i / 11) | 0) % 2 ? [0.12, 0.22, 0.42] : [0.5, 0.12, 0.1];
    quad(f(a, 70, 2), f(b, 70, 2), f(b, 98, 17), f(a, 98, 17), seat);
    for (const [y0, y1, r, k] of [
      [0, 17, 100, [0.085, 0.083, 0.08]],
      [0, 1, 103.4, [0.44, 0.43, 0.4]],
      [5, 6.1, 103.4, [0.6, 0.585, 0.54]],
      [10.2, 11.3, 103.4, [0.6, 0.585, 0.54]],
      [15.4, 17.6, 103.4, [0.64, 0.62, 0.57]],
      [2, 2.12, 103.3, steel],
      [7.1, 7.22, 103.3, steel],
      [12.3, 12.42, 103.3, steel],
    ])
      quad(f(a, r, y0), f(b, r, y0), f(b, r, y1), f(a, r, y1), k);
    for (const y of [6.1, 11.3, 17.6]) quad(f(a, 98, y), f(b, 98, y), f(b, 103.4, y), f(a, 103.4, y), [0.4, 0.39, 0.365]);
    for (const y of [5, 10.2, 15.4]) quad(f(a, 98, y), f(b, 98, y), f(b, 103.4, y), f(a, 103.4, y), [0.3, 0.29, 0.27]);
    if (i % 44 < 24) quad(f(a, 80, 21), f(b, 80, 21), f(b, 105, 24), f(a, 105, 24), [0.74, 0.75, 0.75]);
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', f32(P, 3));
  sg.computeVertexNormals();
  sg.setAttribute('aC', f32(cl, 4));
  for (let i = 0; i < 88; i++) {
    const a = (i / 88) * 6.2832;
    s.push([new T.BoxGeometry(5.4, 17.4, 0.8).translate(102, 8.7, 0).rotateY(-a).translate(C[0], 0, C[1]), [0.62, 0.6, 0.555]]);
    if (i % 4 == 0)
      s.push([new T.BoxGeometry(0.5, 6.6, 0.4).translate(100.5, 20.4, 0).rotateY(-a).translate(C[0], 0, C[1]), steel]);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.2832 + 0.5;
    s.push(
      [B3(0.9, 46, 0.9, C[0] + Math.cos(a) * 109, 23, C[1] + Math.sin(a) * 109), steel],
      [B3(7, 5, 7, C[0] + Math.cos(a) * 109, 48, C[1] + Math.sin(a) * 109), [0.9, 0.9, 0.85], 0.7],
    );
  }
  s.push(
    [new T.CircleGeometry(70, 40).rotateX(-Math.PI / 2).translate(C[0], 0.3, C[1]), [0.085, 0.17, 0.045]],
    [B3(3.2, 0.1, 21, C[0], 0.36, C[1]), [0.38, 0.31, 0.2]],
  );
  add(sg, o.material, 20);
  add(merge(s), o.material, 20);

  /* ---------- more of them, on their real outlines from OpenStreetMap. Windows, glass and niches are drawn by the shader, so each one stays small ---------- */
  const PLAIN = 0,
    CURTAIN = 2, // glass from floor to ceiling
    GLOW = 2.4, // the same, lit evenly at night
    PIERS = 3, // stone with strips of glass
    ARCH = 4, // walls with arched windows
    NICHES = 5, // temple walls
    BATTLE = 6; // the gaps on top of a castle wall
  const wallM = mat(
    `attribute vec4 aC;attribute vec2 aU;varying vec3 w,nn,c0;varying vec2 u;flat varying float ty;void main(){w=position;nn=normal;c0=aC.rgb;ty=aC.a;u=aU;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    `varying vec3 w,nn,c0;varying vec2 u;flat varying float ty;
    float bx(float f,float a,float b,float e){return smoothstep(a-e,a+e,f)*(1.-smoothstep(b-e,b+e,f));}
    void main(){vec3 n=normalize(nn);if(!gl_FrontFacing)n=-n;vec3 v=normalize(w-uCam);vec2 f=fract(u),id=floor(u),e=clamp(fwidth(u)*.7,.004,.4);vec3 b=c0*(.86+.22*nf(w.xz*.12+w.y*.2));float gl=0.,k=1.-smoothstep(.35,.9,max(e.x,e.y)*2.2);
     if(ty>5.5){if(f.x<.45&&u.y>.45)discard;}
     else if(ty>4.5){float ni=bx(f.x,.28,.72,e.x)*bx(f.y,.10,.70,e.y),co=bx(f.y,.84,1.2,e.y);b*=mix(.86,(1.-.62*ni)*(.90+.25*co),k);}
     else if(ty>3.5){vec2 q=vec2((f.x-.5)/.17,(f.y-.60)/.15);float hole=max(bx(f.x,.33,.67,e.x)*bx(f.y,.14,.60,e.y),(1.-smoothstep(.9,1.1,length(q)))*step(.6,f.y)),tr=max(bx(f.x,.25,.75,e.x)*bx(f.y,.08,.62,e.y),(1.-smoothstep(1.3,1.5,length(q)))*step(.6,f.y));b=mix(b,mix(b,vec3(.62,.58,.50),tr*(1.-hole)*.8),k);b=mix(b,vec3(.03,.035,.04),hole*mix(.5,1.,k));gl=hole;b=mix(b,vec3(.60,.56,.49),bx(f.y,.93,1.2,e.y)*k);}
     else if(ty>2.5){float s=bx(f.x,.20,.80,e.x),sp=1.-bx(f.y,.26,1.3,e.y);b=mix(b,mix(vec3(.020,.032,.052),vec3(.10,.12,.14),sp*k),s*mix(.75,1.,k));gl=s*(1.-sp*.6);}
     else if(ty>1.5){float fr=1.-bx(f.x,.05,.95,e.x)*bx(f.y,.07,1.3,e.y);b=mix(c0*(.65+.5*h21(id)),vec3(.36,.38,.40),fr*mix(.35,.8,k));gl=1.-fr*k;}
     float dr=smoothstep(0.,9.,w.y);vec3 c=lit(b,n,n.y<-.3?.55:mix(.6,1.,dr),1.);vec3 r=reflect(v,n);c=mix(c,skyAt(vec3(r.x,abs(r.y),r.z)),gl*(.20+.6*pow(1.-max(dot(-v,n),0.),3.)));
     float up=step(.5,n.y),on=fract(ty)>.2?.75:step(.50,h21(vec2(floor(id.x/(ty>3.5?1.:4.)),id.y)+floor(ty)*7.))*(.65+.35*h21(id));c+=mix(vec3(1.,.74,.44),vec3(.95,.96,1.),step(1.5,ty)*step(ty,3.5)*.6)*uNight*gl*on*.30*mix(.7,1.,k);
     if(ty<1.5||ty>3.5)c+=b*vec3(1.,.80,.52)*uNight*(.95*exp(-w.y*.03)+.18)*(1.-gl)*(1.-.8*up);else c+=b*vec3(1.,.86,.66)*uNight*.22*(1.-gl)*(1.-.85*up);
     gl_FragColor=vec4(paper(done(c,w),mix(vec3(.80,.77,.71),pow(c0,vec3(.4545)),.45)*(n.y>.5?1.05:.9),w),1.);}`,
    { side: T.DoubleSide },
  );
  const M = () => {
    const P2 = [],
      N2 = [],
      C2 = [],
      U2 = [];
    let ox = 0,
      oz = 0,
      co = 1,
      si = 0;
    const o = {
      at(x, z, a = 0) {
        ox = x;
        oz = z;
        co = Math.cos(a);
        si = Math.sin(a);
      },
      // a flat piece with four corners: bottom left, bottom right, top right, top left. nu × nv windows fit on it
      quad(a, b, c, d, col, ty = PLAIN, nu = 1, nv = 1, v0 = 0) {
        const q = [a, b, c, d].map(([x, y, z]) => [ox + x * co - z * si, y, oz + x * si + z * co]),
          A = [0, 1, 2].map((i) => q[1][i] - q[0][i] || q[2][i] - q[3][i]),
          B = [0, 1, 2].map((i) => (d === a ? q[2][i] : q[3][i]) - q[0][i]), // a triangle when the last corner is the first
          C = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]],
          m = Math.hypot(...C) || 1,
          uv = [
            [0, v0],
            [nu, v0],
            [nu, v0 + nv],
            [0, v0 + nv],
          ];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          P2.push(...q[i]);
          N2.push(C[0] / m, C[1] / m, C[2] / m);
          C2.push(...col, ty);
          U2.push(...uv[i]);
        }
      },
      // a block, or a step of a tower when the top (w1, d1) is smaller than the foot
      tier(w0, d0, w1, d1, h, x, y, z, col, ty = PLAIN, bay = 4, fl = 3.8, roof = 1) {
        const a = [-w0 / 2, w0 / 2, -d0 / 2, d0 / 2],
          b = [-w1 / 2, w1 / 2, -d1 / 2, d1 / 2],
          pt = (s, i, j, Y) => [x + s[i], Y, z + s[j]],
          nv = Math.max(1, Math.round(h / fl));
        for (const [i, j, k, l, len] of [
          [0, 3, 1, 3, w0],
          [1, 3, 1, 2, d0],
          [1, 2, 0, 2, w0],
          [0, 2, 0, 3, d0],
        ])
          o.quad(
            pt(a, i, j, y),
            pt(a, k, l, y),
            pt(b, k, l, y + h),
            pt(b, i, j, y + h),
            col,
            ty,
            Math.max(1, Math.round(len / bay)),
            nv,
          );
        if (roof)
          o.quad(
            pt(b, 0, 3, y + h),
            pt(b, 1, 3, y + h),
            pt(b, 1, 2, y + h),
            pt(b, 0, 2, y + h),
            roof === 1 ? (col[0] > 0.45 ? [0.27, 0.255, 0.225] : col.map((c) => c * 0.9)) : roof,
          );
      },
      box: (w, h, d, x, y, z, ...r) => o.tier(w, d, w, d, h, x, y, z, ...r),
      // walls on an outline
      walls(pts, y, h, col, ty = PLAIN, bay = 4, fl = 3.8, roof = 1) {
        const area2 = pts.reduce((s, [x, z], i) => {
            const [x1, z1] = pts[(i + 1) % pts.length];
            return s + x * z1 - x1 * z;
          }, 0),
          l = area2 > 0 ? [...pts].reverse() : pts,
          nv = Math.max(1, Math.round(h / fl));
        l.forEach(([x, z], i) => {
          const [x1, z1] = l[(i + 1) % l.length];
          o.quad(
            [x, y, z],
            [x1, y, z1],
            [x1, y + h, z1],
            [x, y + h, z],
            col,
            ty,
            Math.max(1, Math.round(Math.hypot(x1 - x, z1 - z) / bay)),
            nv,
          );
        });
        if (roof) {
          const v = l.map(([x, z]) => new T.Vector2(x, z)),
            k = roof === 1 ? [0.23, 0.215, 0.19] : roof;
          for (const f of T.ShapeUtils.triangulateShape(v, [])) {
            const [a, b, c] = f.map((i) => [l[i][0], y + h, l[i][1]]),
              up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
            o.quad(a, up ? b : c, up ? c : b, a, k);
          }
        }
      },
      // round things: [radius, height] from the bottom to the top
      round(prof, x, y, z, col, n = 14, ty = PLAIN, nu = n) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.28319,
            b = ((i + 1) / n) * 6.28319,
            pt = ([r, h], t) => [x + r * Math.cos(t), y + h, z - r * Math.sin(t)];
          for (let j = 1; j < prof.length; j++)
            o.quad(pt(prof[j - 1], a), pt(prof[j - 1], b), pt(prof[j], b), pt(prof[j], a), col, ty, nu / n, 1);
        }
      },
      // an arched roof, round over its width w, along x (or along z)
      vault(len, w, h, x, y, z, col, ty = PLAIN, alongZ = 0, n = 8) {
        const pt = (s, i) => {
          const t = (i / n) * 3.14159,
            a = (s * len) / 2,
            b = (-Math.cos(t) * w) / 2,
            Y = y + Math.sin(t) * h;
          return alongZ ? [x + b, Y, z + a] : [x + a, Y, z - b];
        };
        for (let i = 0; i < n; i++) {
          o.quad(pt(-1, i), pt(1, i), pt(1, i + 1), pt(-1, i + 1), col, ty, Math.round(len / 2.2), 1, i);
          for (const s of [-1, 1])
            o.quad(pt(s, i), pt(s, i + 1), [pt(s, i + 1)[0], y, pt(s, i + 1)[2]], [pt(s, i)[0], y, pt(s, i)[2]], col, ty, 1, 1);
        }
      },
      done() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', f32(P2, 3));
        g.setAttribute('normal', f32(N2, 3));
        g.setAttribute('aC', f32(C2, 4));
        g.setAttribute('aU', f32(U2, 2));
        g.computeBoundingSphere();
        const m = add(g, wallM, 20);
        m.frustumCulled = true;
        return m;
      },
    };
    return o;
  };
  const scale = (pts, k, cx, cz) => pts.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);

  // ISKCON temple on its hill: a stepped white building, towers full of figures, and arched glass between them
  {
    const m = M(),
      white = [0.6, 0.57, 0.5],
      cream = [0.5, 0.45, 0.35],
      gold = [0.72, 0.44, 0.07],
      glass = [0.055, 0.15, 0.19];
    m.at(-4532.8, -3771.2);
    m.box(52, 8, 72, 0, 0, 0, cream, ARCH, 5, 8);
    m.box(53, 0.9, 73, 0, 8, 0, white, PLAIN, 4, 4, [0.36, 0.34, 0.29]);
    m.box(45, 7, 63, 0, 8.9, 1, white, NICHES, 3, 7);
    m.box(46, 0.8, 64, 0, 15.9, 1, cream, PLAIN, 4, 4, [0.36, 0.34, 0.29]);
    m.box(35, 8, 50, 0, 16.7, 2, white, NICHES, 2.6, 8);
    m.vault(30, 19, 9.5, 0, 16.7 + 2, 2, glass, GLOW);
    for (const s of [-1, 1]) {
      m.box(1, 6.4, 20, s * 17.7, 17, 2, glass, GLOW, 1.8, 3.2);
      m.box(20, 6.4, 1, 0, 17, 2 + s * 25.2, glass, GLOW, 1.8, 3.2);
    }
    m.vault(50.6, 19, 9.5, 0, 18.7, 2, glass, GLOW, 1);
    const kalash = (x, y, z, r) =>
      m.round(
        [
          [r * 0.5, 0],
          [r, r * 0.8],
          [r * 0.7, r * 1.6],
          [r * 0.25, r * 2],
          [r * 0.35, r * 2.5],
          [0, r * 4],
        ],
        x,
        y,
        z,
        gold,
        8,
      );
    const tower = (x, z, w, n, step, y) => {
      for (let i = 0; i < n; i++) {
        const a = w * (1 - (i / n) * 0.56),
          b = w * (1 - ((i + 0.8) / n) * 0.56);
        m.tier(a, a, b, b, step * 0.86, x, y + i * step, z, white, NICHES, 1.5, step);
        m.box(a + 0.5, step * 0.14, a + 0.5, x, y + (i + 0.86) * step, z, cream);
      }
      const t = w * 0.44;
      m.vault(t * 1.15, t * 0.9, t * 0.62, x, y + n * step, z, cream, NICHES);
      for (const s of [-1, 0, 1]) kalash(x + s * t * 0.42, y + n * step + t * 0.6, z, t * 0.085);
    };
    for (const a of [-1, 1]) for (const b of [-1, 1]) tower(a * 14.2, 2 + b * 21.5, 9, 5, 3.4, 24.7);
    tower(0, 2, 15, 7, 3.3, 26.5);
    // the golden post in front of the door, at the top of the stairs
    m.round(
      [
        [0.55, 0],
        [0.4, 15],
        [0.9, 15.2],
        [0, 17],
      ],
      0,
      8.9,
      -33.5,
      gold,
      8,
    );
    for (let i = 0; i < 8; i++) m.box(14, 1, 1.4, 0, i, -47.4 + i * 1.4, cream);
    m.done();
  }

  // UB City: a stone tower with a stepped crown, next to it Canberra and the round Comet
  {
    const m = M(),
      stone = [0.47, 0.39, 0.28],
      pale2 = [0.56, 0.5, 0.4],
      blue = [0.03, 0.075, 0.13];
    m.at(340, 430);
    const A = [
      [-26.3, -15.3], [-15.9, -10.6], [-21.1, 1.3], [-19.4, 5.9], [-23.8, 6.9], [-23, 17.9], [-32.6, 13.1], [-45.4, 17.8], [-50.5, 6.7],
      [-62.6, 1.4], [-60, -4.3], [-61.8, -5.1], [-54.3, -21.8], [-51, -20.3], [-48.6, -25.4], [-32.5, -18.2], [-27.9, -19.2],
    ]; // prettier-ignore
    const cx = -38.5,
      cz = -2.5;
    m.walls(A, 0, 14, pale2, ARCH, 5, 7);
    m.walls(scale(A, 0.95, cx, cz), 14, 66, stone, PIERS, 3.2, 3.9);
    m.walls(scale(A, 0.98, cx, cz), 80, 1.4, pale2);
    m.walls(scale(A, 0.78, cx, cz), 81.4, 14, stone, PIERS, 3, 3.9);
    m.walls(scale(A, 0.81, cx, cz), 95.4, 1.2, pale2);
    m.walls(scale(A, 0.56, cx, cz), 96.6, 9, stone, PIERS, 2.6, 4.5);
    m.walls(scale(A, 0.59, cx, cz), 105.6, 1, pale2);
    m.at(340 + cx, 430 + cz, 0.42);
    m.tier(13, 13, 9, 9, 6, 0, 106.6, 0, pale2, NICHES, 2, 6);
    m.tier(8, 8, 4, 4, 4, 0, 112.6, 0, stone);
    m.round(
      [
        [1.5, 0],
        [0.7, 3],
        [1.3, 4.6],
        [0.5, 6],
        [0, 11],
      ],
      0,
      116.6,
      0,
      [0.7, 0.44, 0.1],
      8,
    );
    m.at(340, 430);
    const B2 = [[42.3, 3.1], [56.8, 9.6], [51.6, 21.3], [67.5, 30.1], [62.4, 51.6], [34.9, 39.2], [31.2, 47.4], [-6.6, 30.6], [6.3, 1.4], [37.1, 14.8]], // prettier-ignore
      C2 = [
        [62.1, -2.1], [39.5, -12.1], [44.7, -23.7], [7.7, -40.1], [17.1, -61], [59.6, -42.5], [60.9, -39.8], [65.1, -40.2], [69.1, -39],
        [72.4, -36.4], [74.3, -32.7], [74.8, -28.6], [73.6, -24.6], [70.9, -21.4], [64.3, -19.1], [68.8, -17.1],
      ]; // prettier-ignore
    m.walls(B2, 0, 16, pale2, ARCH, 5, 8);
    m.walls(scale(B2, 0.96, 34, 26), 16, 52, stone, PIERS, 3.2, 3.9);
    m.walls(scale(B2, 0.99, 34, 26), 68, 1.2, pale2);
    m.walls(scale(B2, 0.6, 34, 26), 69.2, 5, stone, PIERS, 3, 5);
    m.walls(C2, 0, 16, pale2, ARCH, 5, 8);
    m.walls(scale(C2, 0.97, 45, -30), 16, 32, blue, CURTAIN, 1.8, 3.9);
    m.walls(C2, 48, 1.6, pale2);
    m.walls([[6.3, 1.4], [-2.8, 22.4], [-22.7, 13.8], [-13.6, -7.1]], 0, 18, blue, CURTAIN, 2.4, 4.5); // prettier-ignore
    m.walls([[62.1, -2.1], [56.8, 9.6], [42.3, 3.1], [47.5, -8.5]], 0, 18, blue, CURTAIN, 2.4, 4.5); // prettier-ignore
    // the round building at the entrance
    m.round([[30, 0], [30, 9]], -18.4, 0, -121.8, pale2, 28, ARCH, 28); // prettier-ignore
    m.round([[31, 0], [31, 1], [27, 1.2], [18, 4.4], [8, 6], [0, 6.4]], -18.4, 9, -121.8, [0.3, 0.33, 0.35], 28); // prettier-ignore
    m.done();
  }

  // World Trade Center: a curved glass slab that you see from the whole Green line
  {
    const m = M(),
      glass = [0.035, 0.1, 0.13],
      band = [0.56, 0.56, 0.54],
      W = [
        [-38.5, -35.6], [-33.7, -18.2], [-24.7, -17.6], [-44.7, 10.1], [-24.8, 11.7], [-8.2, 15.3], [6.3, 20.2], [22.9, 27.3], [35.7, 35.2],
        [45.4, 44.7], [44.6, 16.2], [40.2, 12.8], [46.9, -4], [40.8, -11.7], [26.6, -19.5], [9.4, -27], [-7.2, -31.9], [-26.8, -34.9],
      ]; // prettier-ignore
    m.at(-3985, -4049);
    m.walls(scale(W, 1.02, 2, 0), 0, 12, band, PIERS, 5, 6);
    for (let i = 0; i < 4; i++) {
      m.walls(scale(W, 0.98, 2, 0), 12 + i * 26, 24.6, glass, CURTAIN, 1.8, 4);
      m.walls(scale(W, 1.005, 2, 0), 36.6 + i * 26, 1.4, band);
    }
    m.walls(scale(W, 0.8, 2, 0), 116, 11, glass, CURTAIN, 1.8, 3.7);
    m.walls(scale(W, 0.83, 2, 0), 127, 1.2, band);
    m.done();
  }

  // High Court: the long red building across the road from Vidhana Soudha
  {
    const m = M(),
      red = [0.33, 0.085, 0.06],
      trim = [0.6, 0.56, 0.48],
      roof = [0.15, 0.06, 0.048];
    m.at(-29.7, -242.2, Math.atan2(0.722, -0.692)); // along its length; the side with the columns looks at Vidhana Soudha
    const wing = (w, d, x, z, h = 14.5) => {
      m.box(w + 1, 1.6, d + 1, x, 0, z, trim);
      m.box(w, h - 1.6, d, x, 1.6, z, red, ARCH, 4.6, 6.4);
      m.box(w + 1.4, 0.9, d + 1.4, x, h, z, trim);
      m.tier(w, d, Math.max(w - 9, 1), Math.max(d - 9, 1), 3.2, x, h + 0.9, z, roof);
    };
    wing(250, 17, 0, 31);
    wing(214, 15, 0, -31);
    for (const x of [-117, -60, 0, 60, 117]) wing(17, 48, x, 0);
    // porches with white columns: in the middle and at both ends
    for (const [x, w] of [
      [0, 34],
      [-108, 20],
      [108, 20],
    ]) {
      const z = 31 + 8.5;
      m.box(w, 1.6, 8, x, 0, z + 4, trim);
      m.box(w, 2.4, 8, x, 14, z + 4, trim);
      m.quad([x - w / 2, 16.4, z + 8], [x + w / 2, 16.4, z + 8], [x, 21.5, z + 8], [x, 21.5, z + 8], trim);
      m.quad([x - w / 2, 16.4, z + 8], [x, 21.5, z + 8], [x, 21.5, z - 6], [x - w / 2, 16.4, z - 6], roof);
      m.quad([x, 21.5, z + 8], [x + w / 2, 16.4, z + 8], [x + w / 2, 16.4, z - 6], [x, 21.5, z - 6], roof);
      for (let i = 0; i <= w / 4; i++) m.round([[0.72, 0], [0.6, 11.4], [0.95, 11.8], [0.95, 12.4]], x - w / 2 + 1 + (i * (w - 2)) / (w / 4), 1.6, z + 7, trim, 8); // prettier-ignore
    }
    m.done();
  }

  // Bangalore Palace: a small castle with towers and battlements
  {
    const m = M(),
      wall = [0.42, 0.35, 0.25],
      dark2 = [0.3, 0.11, 0.075],
      stone = [0.44, 0.4, 0.33],
      Q2 = [
        [-2.7, 16.5], [1.5, 19.1], [7.7, 19.4], [13.3, 15.4], [14.9, 7.8], [11.5, 2.2], [14.3, -0.7], [19.5, 4.5], [24.6, -0.5], [21.1, -3.7],
        [25.2, -3.8], [25.3, -7.1], [39.6, -24.4], [17.3, -42.8], [13.4, -42.6], [-1.7, -25.8], [-6.8, -29.9], [-11.9, -24.5], [-18, -30],
        [-24.9, -22.7], [-18.6, -17.2], [-23.5, -12], [-22, -6.8], [-20, -4.2], [-12.7, -0.7], [-16.6, 3.4], [-11.9, 7.7], [-22.6, 18.7],
        [-29.5, 12], [-45.6, 28.7], [-39.6, 34.5], [-43.6, 38.9], [-35.8, 45.9], [-31.4, 40.9], [-27.9, 44.1], [-14.1, 30.2], [-10.6, 30.7],
        [-9.6, 28.5], [-10.7, 25.9], [-6.3, 20.8], [-3.5, 20.5],
      ]; // prettier-ignore
    m.at(-96, -2534);
    m.walls(Q2, 0, 11, wall, ARCH, 3.6, 5.5, [0.19, 0.18, 0.16]);
    m.walls(Q2, 11, 0.5, dark2, PLAIN, 4, 1, 0);
    m.walls(Q2, 11.5, 1.6, stone, BATTLE, 1.7, 1.6, 0);
    const turret = (x, z, r, h, n = 10) => {
      m.round([[r, 0], [r, h]], x, 0, z, stone, n, ARCH, Math.max(4, Math.round(r * 1.6))); // prettier-ignore
      m.round([[r * 1.12, h - 0.5], [r * 1.12, h]], x, 0, z, dark2, n); // prettier-ignore
      m.round([[r * 1.1, 0], [r * 1.1, 1.6]], x, h, z, stone, n, BATTLE, Math.round(r * 3.6)); // prettier-ignore
      m.round([[r, h], [0, h]], x, 0, z, [0.2, 0.19, 0.175], n); // prettier-ignore
    };
    for (const [x, z, r, h] of [
      [4.6, 9.8, 7.6, 14],
      [16, -45.4, 2.4, 18],
      [24, -5, 2.6, 19],
      [13, 1, 2.6, 21],
      [-19.8, -8.6, 4.6, 16],
      [39, -24.4, 2.2, 17],
      [-11.4, 4, 2.4, 19],
      [-10.4, 29, 2.2, 17],
      [-45, 29, 2, 16],
    ])
      turret(x, z, r, h);
    m.at(-96, -2534, 0.73);
    m.box(12, 17, 12, -5.5, 0, -10, wall, ARCH, 4, 5.6);
    for (const [w, d, x, z] of [
      [12, 0.3, -5.5, -16],
      [12, 0.3, -5.5, -4],
      [0.3, 12, -11.5, -10],
      [0.3, 12, 0.5, -10],
    ])
      m.box(w, 1.6, d, x, 17, z, stone, BATTLE, 1.7, 1.6, 0);
    m.done();
  }
}
