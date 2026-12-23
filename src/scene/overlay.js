import * as T from 'three';
import { COMMON } from './glsl.js';

/* What is drawn on top of the city: the lines as bands of the same thickness at any distance, the route, the way on foot, station marks, the exit to take, the edge of the district. */
export function makeOverlay(K) {
  const { N, plan, COL, lin, f32, mat, paint, add, scene, cam, PX, Q, LN, at, pairs, spot, view, sel } = K,
    o1 = {};

  /* a band along points [x, z]. soft: the same points where they are drawn from far away.
     kind: 0 a line, 1 broken (not built yet), 2 the route, with light running along it */
  const ribbon = (pts, col, y, kind = 0, order = 40, soft = pts) => {
    const P = [],
      S = [],
      F = [],
      I = [];
    let L = 0;
    pts.forEach((q, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        c = soft[i],
        e = soft[Math.max(0, i - 1)],
        g = soft[Math.min(pts.length - 1, i + 1)],
        h = Math.hypot(g[0] - e[0], g[1] - e[1]) || 1;
      if (i) L += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]);
      for (const s of [-1, 1]) {
        P.push(q[0], q[2] ?? y, q[1]);
        S.push((-(b[1] - a[1]) / m) * s, ((b[0] - a[0]) / m) * s, s, L);
        F.push(c[0], c[1], (-(g[1] - e[1]) / h) * s, ((g[0] - e[0]) / h) * s);
      }
      if (i) {
        const o = i * 2;
        I.push(o - 2, o - 1, o, o - 1, o + 1, o);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 3));
    g.setAttribute('aS', f32(S, 4));
    g.setAttribute('aF', f32(F, 4));
    g.setIndex(I);
    const u = {
        uSoft: K.soft,
        uC: { value: lin(col) },
        uW: { value: 1 },
        uA: { value: 1 },
        uD: { value: kind },
        uLen: { value: L },
        uPx: PX,
      },
      o = add(
        g,
        mat(
          `attribute vec4 aS,aF;varying float s,l;uniform float uW,uPx,uSoft;void main(){vec3 w=position;w.xz=mix(w.xz,aF.xy,uSoft);w.xz+=normalize(mix(aS.xy,aF.zw,uSoft)+1e-6)*distance(w,uCam)*uPx*uW;s=aS.z;l=aS.w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
          `varying float s,l;uniform vec3 uC;uniform float uA,uD,uW,uLen;void main(){float e=abs(s)*uW,in0=uW-1.6;if(uD>.5&&uD<1.5&&fract(l/520.)>.62)discard;vec3 c=pow(uC,vec3(.4545));c=mix(c,vec3(1.),(1.-smoothstep(0.,uW*.4,e))*.16);if(uD>1.5){float t=fract(l/1500.-uTime*.55);c=mix(c,vec3(1.),smoothstep(.80,.99,t)*step(e,in0)*.75);}c=mix(c,uD>1.5?vec3(1.):mix(vec3(.05,.05,.07),vec3(1.),uMap),smoothstep(in0-.4,in0+.4,e)*(uD>1.5?1.:mix(.6,.95,uMap)));gl_FragColor=vec4(c,uA*(1.-smoothstep(uW-.9,uW,e)));}`,
          paint,
          u,
        ),
        order,
      );
    return { o, u };
  };
  const rib = {},
    fut = N.fut.map((f) => {
      const p = pairs(f.path),
        r = ribbon(p, f.c, 12, 1, 39);
      return { ...f, ...r, p };
    });
  for (const k in LN) {
    const [a, b] = LN[k].ends, // from the first to the last station
      thin = (l) => l.slice(a, b + 1).filter((q, i, a) => i % 3 == 0 || i == a.length - 1);
    rib[k] = ribbon(thin(LN[k].p), COL[k], 12, 0, 40, thin(LN[k].q));
  }
  const setRoute = (legs) => {
    sel.routeR.forEach((r) => {
      scene.remove(r.o);
      r.o.geometry.dispose();
      r.o.material.dispose();
    });
    sel.routeR = (legs || []).map(([k, a, b]) => {
      const l = LN[k],
        i = l.st[a],
        j = l.st[b],
        q = [],
        far = [],
        n = Math.max(2, Math.ceil(Math.abs(j - i) / 30));
      for (let t = 0; t <= n; t++) {
        at(l, i + ((j - i) * t) / n, o1);
        q.push([o1.x, o1.z]);
        const a = l.q[o1.i],
          b = l.q[o1.i + 1];
        far.push([a[0] + (b[0] - a[0]) * o1.t, a[1] + (b[1] - a[1]) * o1.t]);
      }
      const r = ribbon(q, COL[k], 14, 2, 41, far);
      r.u.uW.value = 6;
      return r;
    });
  };
  // the district: a clear edge, and everything outside it held back. Seen from high up only
  const area = (() => {
      let p = pairs(N.district);
      if (p[0][0] == p.at(-1)[0] && p[0][1] == p.at(-1)[1]) p.pop();
      for (let k = 0; k < 2; k++)
        p = p.flatMap((a, i) => {
          const b = p[(i + 1) % p.length];
          return [
            [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
            [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75],
          ];
        });
      return p;
    })(),
    edge = (() => {
      const p = [...area, area[0]],
        k = ribbon(p, '#ffffff', 2, 0, 38),
        r = 350000,
        V = [
          [-r, -r],
          [r, -r],
          [r, r],
          [-r, r],
        ].map((q) => new T.Vector2(...q)),
        H = area.map((q) => new T.Vector2(...q));
      const g = new T.BufferGeometry();
      g.setAttribute(
        'position',
        f32(
          [...V, ...H].flatMap((q) => [q.x, 0, q.y]),
          3,
        ),
      );
      g.setIndex(T.ShapeUtils.triangulateShape(V, [H]).flat());
      const u = { uA: { value: 0 } },
        veil = add(
          g,
          mat(
            `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
            `varying vec3 w;uniform float uA;void main(){gl_FragColor=vec4(mix(tone(mix(uFog*.10+uSky*.05,vec3(.004,.006,.014),uNight)),vec3(.845,.868,.885),uMap),uA*mix(mix(.50,.58,uNight),.66,uMap));}`,
            paint,
            u,
          ),
          3,
        );
      k.o.material.fragmentShader =
        COMMON +
        `varying float s,l;uniform float uA,uW;void main(){float e=abs(s)*uW;float core=1.-smoothstep(.55,1.35,e),glow=pow(1.-min(e/uW,1.),2.)*.26;gl_FragColor=vec4(mix(vec3(1.),vec3(.44,.51,.60),uMap),uA*max(core*.92,glow));}`;
      return { line: k, veil, u };
    })();
  // the way to and from the metro: dots that move the way you walk, a blue line for a bus or an auto (in pieces where the road is not known). In front of everything where it is in the open, faint where something hides it
  let walks = [];
  const setWalks = (list) => {
    walks.forEach((o) => {
      scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    });
    walks = [];
    for (const { mode, p, rough } of list || []) {
      if (!p || p.length < 2) continue;
      const foot = mode == 'walk',
        cross = mode == 'cross',
        h = (q) => q[2] ?? 0.5,
        q = [[p[0][0], p[0][1], h(p[0])]];
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1],
          c = p[i],
          n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / (cross ? 2 : 25)));
        for (let k = 1; k <= n; k++)
          q.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n, h(a) + ((h(c) - h(a)) * k) / n]);
      }
      for (const top of [0, 1]) {
        const r = ribbon(q, '#ffffff', 0.5, 0, (cross ? 60 : foot ? 42.1 : 41.9) + top * 0.1),
          m = r.o.material;
        if (cross) r.o.layers.enable(1);
        m.depthTest = !!top;
        m.uniforms.uS = DOT;
        m.uniforms.uA.value = top ? 1 : cross ? 0.8 : 0.5;
        m.uniforms.uW.value = cross ? 9 : foot ? 5.6 : 5;
        m.uniforms.uD.value = rough ? 1 : 0;
        m.fragmentShader =
          COMMON +
          `varying float s,l;uniform float uA,uW,uS,uD;void main(){` +
          (foot
            ? `float t=(fract(l/uS-uTime*.9)-.5)*17.;float d=length(vec2(t,s*uW));if(d>5.5)discard;gl_FragColor=vec4(mix(vec3(1.),vec3(.05,.07,.12),smoothstep(3.1,3.9,d)),uA*(1.-smoothstep(4.6,5.4,d))*min(1.,l*.2));}`
            : cross
              ? `float e=abs(s)*uW,a=fract((l+abs(s)*1.5)/5.5-uTime*.4);vec3 c=mix(vec3(1.),vec3(.12,.36,.86),smoothstep(.0,.06,a)*smoothstep(.30,.24,a)*step(e,uW-3.));c=mix(c,vec3(.05,.05,.06),smoothstep(uW-2.6,uW-1.9,e));gl_FragColor=vec4(c,uA*(1.-smoothstep(uW-.9,uW,e)));}`
              : `float e=abs(s)*uW,t=fract(l/(uS*11.)-uTime*.28);if(uD>.5&&fract(l/(uS*1.7))>.62)discard;vec3 c=mix(vec3(.18,.49,.965),vec3(1.),smoothstep(.84,.99,t)*.6);c=mix(c,vec3(1.),smoothstep(uW-2.3,uW-1.5,e));gl_FragColor=vec4(c,uA*(1.-smoothstep(uW-.9,uW,e)));}`);
        walks.push(r.o);
      }
    }
  };
  const DOT = { value: 10 };
  // the exit to take: a column of light standing on it, and a ring on the ground
  const beam = (() => {
    const g = new T.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0),
      u = { uP: { value: new T.Vector3() }, uR: { value: 1 }, uH: { value: 40 } },
      c = add(
        g,
        mat(
          `uniform vec3 uP;uniform float uR,uH;varying float y,f;void main(){y=position.y;vec3 w=uP+vec3(position.x*uR,position.y*uH,position.z*uR);vec3 v=normalize(w-uCam);f=abs(dot(normalize(v.xz),position.xz));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
          `varying float y,f;void main(){float k=1.-y;gl_FragColor=vec4(1.,.99,.94,(pow(k,1.25)*(.16+.52*f*f*f)+pow(k,14.)*.5)*(.9+.1*sin(uTime*3.)));}`,
          { ...paint, side: T.FrontSide },
          u,
        ),
        44,
      );
    const r = add(
      new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      mat(
        `uniform vec3 uP;uniform float uR;varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(uP+vec3(q.x*uR*3.4,.3,q.y*uR*3.4),1.);}`,
        `varying vec2 q;void main(){float d=length(q),t=fract(uTime*.55);float a=(1.-smoothstep(.0,.045,abs(d-(.34+.62*t))))*(1.-t)*.9+(1.-smoothstep(.03,.06,abs(d-.34))),b=(1.-smoothstep(.34,.98,d))*.42;gl_FragColor=vec4(mix(vec3(.02,.03,.06),vec3(1.,.99,.94),clamp(a*3.,0.,1.)),max(a,b));}`,
        paint,
        u,
      ),
      42,
    );
    c.visible = r.visible = false;
    return { c, r, u };
  })();
  // round station marks
  const dots = (() => {
    const n = 220,
      g = new T.BufferGeometry(),
      P = new Float32Array(n * 3),
      A = new Float32Array(n * 4);
    g.setAttribute('position', new T.BufferAttribute(P, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('aD', new T.BufferAttribute(A, 4).setUsage(T.DynamicDrawUsage));
    const o = new T.Points(
      g,
      mat(
        `attribute vec4 aD;uniform float uRes;varying vec4 v;varying float r;void main(){v=aD;r=aD.w;gl_PointSize=(aD.w*2.+3.)*uRes;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        `varying vec4 v;varying float r;void main(){float d=length(gl_PointCoord-.5)*(r*2.+3.);float a=1.-smoothstep(r-.6,r+.5,d);vec3 c=mix(vec3(1.),v.rgb,smoothstep(r*.52,r*.52+.9,d));gl_FragColor=vec4(c,a);}`,
        { ...paint },
        { uRes: { value: 1 } },
      ),
    );
    o.frustumCulled = false;
    o.renderOrder = 43;
    scene.add(o);
    return { o, g, P, A, n };
  })();

  const futOn = (i) => N.fut[i].year <= sel.futYear;
  // colours of the rings, as seen on the screen
  const DARK = [0.07, 0.08, 0.11],
    ring = Object.fromEntries(
      Object.entries(COL).map(([k, c]) => [k, [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) * 0.86)]),
    );
  // where a station is drawn at the moment: on the line, also when the line is drawn with round corners
  const softSpot = {};
  for (const s of plan.S) {
    const l = s.lines.map((k) => {
      const c = LN[k],
        i = at(c, c.st[s.i], o1).i;
      return o1.t > 0.5 ? c.q[i + 1] : c.q[i];
    });
    softSpot[s.i] = [0, 1].map((n) => l.reduce((a, q) => a + q[n], 0) / l.length);
  }
  const place = (i) => {
    const q = spot[i][0],
      f = softSpot[i],
      k = K.soft.value;
    return [q[0] + (f[0] - q[0]) * k, q[2] + (f[1] - q[2]) * k];
  };
  function draw() {
    const { x: cx, z: cz } = cam.position;
    const la = Math.max(0, Math.min(1, (view.d - 1100) / 2400)),
      lw = Math.min(1, la * 3.2);
    for (const k in rib) {
      rib[k].o.visible = la > 0;
      rib[k].u.uA.value = lw * (sel.routeR.length ? 0.26 : 1);
      rib[k].u.uW.value = 1.2 + 3.2 * la;
    }
    for (const r of sel.routeR) {
      r.u.uA.value = lw;
      r.u.uW.value = 2 + 4 * la;
      r.o.visible = la > 0;
    }
    fut.forEach((f, i) => {
      f.o.visible = futOn(i);
      f.u.uW.value = 3.5;
      f.u.uA.value = 1;
    });
    {
      const k = Math.max(0, Math.min(1, (view.d - 11000) / 14000));
      edge.veil.visible = edge.line.o.visible = k > 0;
      edge.u.uA.value = k;
      edge.line.u.uA.value = k;
      edge.line.u.uW.value = 6;
    }
    if (walks.length) DOT.value = 17 * Math.pow(2, Math.round(Math.log2(Math.max(0.2, PX.value * view.d))));
    beam.c.visible = beam.r.visible = !!sel.lit && view.d < 5000;
    if (beam.c.visible) {
      const q = Math.max(1, view.d / 420);
      beam.u.uP.value.set(sel.lit.x, 0, sel.lit.z);
      beam.u.uR.value = 4.6 * q;
      beam.u.uH.value = 95 * q;
    }
    let nd = 0;
    if (la > 0) {
      // c: colour of the ring
      const put = (x, y, z, r, c) => {
        dots.P.set([x, y, z], nd * 3);
        dots.A.set([...c, r], nd * 4);
        nd++;
      };
      for (const s of plan.S) {
        const on = sel.marked.has(s.i),
          [x, z] = place(s.i),
          big = s.lines.length > 1;
        if (nd >= dots.n || (sel.only && !sel.only.has(s.i)) || Math.hypot(x - cx, z - cz) > Math.max(4200, view.d * 2.4))
          continue;
        const r = on ? 7.5 : big ? 6.4 : view.d > 40000 ? 2.9 : view.d > 22000 ? 3.3 : view.d > 12000 ? 3.9 : 4.6;
        put(x, 12, z, r * (0.5 + la * 0.5), on || big ? DARK : ring[s.lines[0]]);
      }
      if (sel.futYear)
        N.fut.forEach((f, i) => {
          if (futOn(i)) for (const s of f.st) if (nd < dots.n) put(s[1], 12, s[2], view.d > 22000 ? 2.9 : 3.8, ring[f.k]);
        });
    }
    dots.g.setDrawRange(0, nd);
    dots.o.visible = nd > 0;
    dots.g.attributes.position.needsUpdate = dots.g.attributes.aD.needsUpdate = true;
    dots.o.material.uniforms.uRes.value = Q.scale;
  }
  Object.assign(K, { area, futOn, place });
  return { draw, setRoute, setWalks };
}
