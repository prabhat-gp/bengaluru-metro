import * as T from 'three';

/* The ground. Close by it looks real: earth, grass, fields, water. From high up by day it turns into a drawn map: pale land, green parks, blue lakes, yellow and white roads.
   map.bin holds the shapes (see tools/build_map.py), land.webp how green and how built-up every 78 m is, roads.bin the main roads of the district. */
const LAND = [-36000, -42000, 80000]; // the square land.webp covers: west edge, north edge, size
// kinds in map.bin: how green, how wooded, and the colour on the map
const KIND = [
  [0.3, 0, '#e6e6d3'], // campus
  [0.25, 0, '#e2e4ec'], // airfield
  [0.8, 0, '#cfe6bb'], // grass
  [1, 0.35, '#bfe0a8'], // park
  [1, 1, '#b3d79d'], // forest
  [0, 0, '#d3d6e1'], // apron
];
const WATER = 6;
// lines, from narrow to wide: [real width in metres, width on the map in pixels, colour, colour of the edge]
const LINE = {
  0: [24, 3.3, '#f9cd6b', '#dca045'],
  1: [20, 2.9, '#fbdf95', '#e2b969'],
  2: [13, 2.2, '#ffffff', '#d2cbbb'],
  3: [9, 1.5, '#ffffff', '#d8d2c4'],
  7: [26, 1.2, '#9fcde6', '#9fcde6'], // river
  8: [48, 3.4, '#c3c7d6', '#b3b8ca'], // runway
  9: [22, 1.1, '#cdd1de', '#cdd1de'], // taxiway
};

export function makeGround(K) {
  const { U, B, PX, mat, paint, add, f32, small, data } = K;
  const flat = `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const srgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  // light on flat ground
  const L_ = `vec3 L=(uSunC*max(uSun.y,0.)+uSky*.8+uFog*.25)*uEye;`;

  const land = new T.TextureLoader().load(data.landUrl, () => K.on.land?.());
  land.anisotropy = small ? 2 : 4;
  land.colorSpace = T.NoColorSpace;
  const dens = (() => {
    const d = B.density,
      t = new T.DataTexture(
        Uint8Array.from(atob(d.d), (c) => c.charCodeAt(0)),
        d.nx,
        d.nz,
        T.RedFormat,
      );
    t.minFilter = t.magFilter = T.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return { t, e: new T.Vector4(d.x0, d.z0, d.nx * d.size, d.nz * d.size) };
  })();
  const u = {
    tM: { value: land },
    tD: { value: dens.t },
    uD: { value: dens.e },
    uE: { value: new T.Vector3(...LAND) },
  };
  /* what the ground is made of, close by. g: how green, wd: how wooded, tw: how built-up, d: distance.
     Fields outside the city are patches of different crops; earth and grass get finer grain near the camera */
  const EARTH = `uniform sampler2D tM,tD;uniform vec4 uD;uniform vec3 uE;
    float edge(vec4 e,float m){vec2 a=w.xz-e.xy,b=e.xy+e.zw-w.xz;return smoothstep(0.,m,min(min(a.x,a.y),min(b.x,b.y)));}
    vec3 field(vec2 p){vec2 r=vec2(p.x*.94+p.y*.34,p.y*.94-p.x*.34)+(nf(p*.0016)-.5)*260.;vec2 c=floor(r/vec2(150.,96.));float f=h21(c),k=h21(c+7.);vec2 e=abs(fract(r/vec2(150.,96.))-.5);
      vec3 a=f<.30?vec3(.088,.112,.040):f<.52?vec3(.150,.134,.070):f<.70?vec3(.172,.118,.074):f<.88?vec3(.066,.092,.036):vec3(.122,.120,.052);a*=.82+.36*k;return mix(a,vec3(.060,.078,.032),smoothstep(.455,.49,max(e.x,e.y))*.6);}
    vec3 earth(float g,float wd,float tw,float d){float k=1.-smoothstep(300.,2400.,d),k2=1.-smoothstep(5000.,16000.,d),dn=texture2D(tD,(w.xz-uD.xy)/uD.zw).r*edge(uD,500.);
      float a=nf(w.xz*.013),b=n1(w.xz*.42),e=nf(w.xz*.09+3.);vec3 town=mix(vec3(.178,.144,.106),vec3(.170,.156,.134),smoothstep(.35,.6,e)*.7+.3*a);town=mix(town,vec3(.300,.268,.222),smoothstep(1000.,4200.,d)*.8);
      vec3 c=mix(field(w.xz),town,smoothstep(.12,.55,max(tw,dn*1.6)));c=mix(c,mix(vec3(.066,.106,.027),vec3(.098,.126,.040),a),g);
      if(wd>.02){vec2 p=w.xz*.082;float h0=n1(p)*.7+n1(p*2.1+5.)*.3,h1=n1(p+uSun.xz*.30)*.7+n1(p*2.1+5.+uSun.xz*.5)*.3;c=mix(c,vec3(.040,.060,.022)*(.45+1.05*h0+clamp((h0-h1)*3.4,-.45,.9)),wd*.86*(1.-smoothstep(7000.,16000.,d)*.5));}
      c*=mix(1.,.62+.76*a,k2*.8);c*=mix(1.,.62+.42*b+.36*e,k*.85*(1.-wd));c*=1.-.22*dn*k2*(1.-g);${L_}c*=L;
      return c+vec3(1.,.60,.30)*uNight*dn*dn*(.05+.13*texture2D(tN,w.xz*.0021).b*k2)*(1.-g*.8);}`;
  add(
    new T.PlaneGeometry(700000, 700000).rotateX(-Math.PI / 2), // so large that no screen, however tall, sees its edge
    mat(
      flat,
      `varying vec3 w;${EARTH}
     void main(){vec2 q=(w.xz-uE.xy)/uE.z,m=texture2D(tM,vec2(q.x,1.-q.y)).rg*edge(vec4(uE.xy,uE.zz),6000.);float d=distance(w,uCam),g=smoothstep(.14,.60,m.r)*.85;
      vec3 ink=mix(mix(vec3(${srgb('#eff2e2')}),vec3(${srgb('#ece8e0')}),smoothstep(.05,.8,m.g)),vec3(${srgb('#d3e8c2')}),g*.8);
      gl_FragColor=vec4(paper(done(earth(g,g*.45,m.g,d),w),ink,w),1.);}`,
      {},
      u,
    ),
    0,
  );

  /* ---------- the shapes of the map ---------- */
  const shapes = [],
    lines = [];
  {
    const b = data.map;
    let p = 0;
    const num = () => {
        let v = 0,
          k = 0,
          c;
        do {
          c = b[p++];
          v |= (c & 127) << k;
          k += 7;
        } while (c & 128);
        return v;
      },
      step = () => {
        const v = num();
        return v & 1 ? -(v + 1) / 2 : v / 2;
      };
    while (p < b.length) {
      const k = num(),
        n = num(),
        q = [];
      let x = 0,
        z = 0;
      for (let i = 0; i < n; i++) q.push([(x += step()) * 2, (z += step()) * 2]);
      (k > WATER ? lines : shapes).push([k, q]);
    }
    const r = new Int16Array(data.roads.buffer, data.roads.byteOffset, data.roads.length >> 1);
    for (let i = 0; i < r.length;) {
      const c = Math.min(3, r[i++]),
        n = r[i++],
        q = [];
      for (let k = 0; k < n; k++, i += 2) q.push([r[i] * 2, r[i + 1] * 2]);
      lines.push([c, q]);
    }
  }
  // filled shapes, all of one sort in one mesh: position, how green, how wooded, colour
  const fill = (list, extra) => {
    const P = [],
      C = [],
      I = [];
    for (const [k, q] of list) {
      const o = P.length / 3;
      for (const [x, z] of q) {
        P.push(x, 0, z);
        if (extra) C.push(KIND[k][0], KIND[k][1], ...srgb(KIND[k][2]));
      }
      for (const f of T.ShapeUtils.triangulateShape(
        q.map((v) => new T.Vector2(...v)),
        [],
      ))
        I.push(o + f[0], o + f[1], o + f[2]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 3));
    if (extra) {
      const a = new T.InterleavedBuffer(new Float32Array(C), 5);
      g.setAttribute('aG', new T.InterleavedBufferAttribute(a, 2, 0));
      g.setAttribute('aC', new T.InterleavedBufferAttribute(a, 3, 2));
    }
    g.setIndex(I);
    return g;
  };
  add(
    fill(
      shapes.filter((s) => s[0] < WATER),
      1,
    ),
    mat(
      `attribute vec2 aG;attribute vec3 aC;varying vec3 w,ink;varying vec2 gw;void main(){w=position;ink=aC;gw=aG;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      `varying vec3 w,ink;varying vec2 gw;${EARTH}void main(){float d=distance(w,uCam);gl_FragColor=vec4(paper(done(earth(gw.x,gw.y,.6,d),w),ink,w),mix(.35+.65*max(gw.x,gw.y),1.,uMap));}`,
      paint,
      u,
    ),
    0.5,
  );
  add(
    fill(shapes.filter((s) => s[0] == WATER)),
    mat(
      flat,
      `varying vec3 w;void main(){vec3 v=normalize(w-uCam);float d=distance(w,uCam),k=1.-smoothstep(400.,6000.,d);vec3 n=normalize(vec3((n1(w.xz*.11+uTime*.3)-.5)*.13*k+(nf(w.xz*.01)-.5)*.05,1.,(n1(w.xz*.14-uTime*.27)-.5)*.13*k));
     vec3 r=reflect(v,n);r.y=abs(r.y);float f=.04+.96*pow(1.-max(dot(-v,n),0.),4.);vec3 c=mix(mix(vec3(.02,.042,.036),vec3(.045,.075,.03),smoothstep(.5,.7,nf(w.xz*.004)))*(uSunC*.6+uSky),skyAt(r),min(f+.12,1.));c+=uSunC*pow(max(dot(r,uSun),0.),160.)*1.4;
     gl_FragColor=vec4(paper(done(c,w),vec3(${srgb('#9fcfea')}),w),mix(.94,1.,uMap));}`,
      paint,
    ),
    1,
  );

  /* ---------- roads, rivers and runways as lines, for wide views: never thinner than on a map ---------- */
  const strips = (() => {
    const P = [],
      S = [],
      A = [],
      I = [];
    lines.sort((a, b) => (b[0] > 6) - (a[0] > 6) || b[0] - a[0]); // main roads on top
    for (const [k, q] of lines)
      q.forEach(([x, z], i) => {
        const a = q[Math.max(0, i - 1)],
          b = q[Math.min(q.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        for (const s of [-1, 1]) {
          P.push(x, z);
          S.push((-(b[1] - a[1]) / l) * s, ((b[0] - a[0]) / l) * s);
          A.push(k);
        }
        if (i) {
          const o = P.length / 2 - 2;
          I.push(o - 2, o - 1, o, o - 1, o + 1, o);
        }
      });
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 2));
    g.setAttribute('aS', f32(S, 2));
    g.setAttribute('aK', f32(A, 1));
    g.setIndex(I);
    return g;
  })();
  const pick = (f) =>
    Object.entries(LINE)
      .map(([k, l]) => `k<${k}.5?${f(l)}:`)
      .join('') + f(LINE[9]);
  const num = (v) => (Number.isInteger(v) ? v + '.' : '' + v),
    v3 = (h) => `vec3(${srgb(h).map((v) => v.toFixed(4))})`;
  const line = (edge) =>
    mat(
      `attribute vec2 aS;attribute float aK;varying vec3 w;varying vec2 u;uniform float uPx,uZoom;void main(){w=vec3(position.x,0.,position.y);float d=distance(w,uCam),k=aK,real=${pick((l) => num(l[0]))},px=${pick((l) => num(l[1]))};
       float wide=mix(${edge ? '0.' : 'max(real*.5,d*uPx*px*.42)'},d*uPx*(px*(1.+uZoom*1.5)*.5+${edge ? '.8' : '0.'}),uMap);w.xz+=aS*wide;u=vec2(d,k);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);UNDER}`,
      edge
        ? `varying vec3 w;varying vec2 u;void main(){float k=u.y;gl_FragColor=vec4(paper(vec3(.5),${pick((l) => v3(l[3]))},w),uMap);}`
        : `varying vec3 w;varying vec2 u;void main(){float k=u.y,road=step(k,6.5),big=step(k,1.5);vec3 c=mix(k<7.5?vec3(.035,.055,.050):vec3(.075,.076,.080),vec3(.085,.082,.080),road);${L_}c*=L;c+=vec3(1.,.6,.27)*uNight*road*mix(.30,.72,big);c=mix(c,vec3(.20,.19,.175)*L,road*smoothstep(5000.,16000.,u.x)*(1.-uNight));
         float a=road*mix(mix(.20,.40,big),mix(.5,.85,big),uNight)*smoothstep(900.,2600.,u.x)+(1.-road)*.85*(1.-uNight*.5);gl_FragColor=vec4(paper(done(c,w),${pick((l) => v3(l[2]))},w),mix(a,1.,uMap));}`,
      paint,
      { uPx: PX, uZoom },
    );
  const uZoom = { value: 0 },
    under = add(strips, line(1), 1.9),
    over = add(strips, line(0), 2);

  return {
    // d: how far out the view is
    draw(d) {
      const k = Math.max(0, Math.min(1, (d - 1700) / 1700));
      U.uMap.value = k * k * (3 - 2 * k) * Math.max(0, Math.min(1, (1 - U.uNight.value) / 0.45)); // the night has its own look
      uZoom.value = 1 - Math.max(0, Math.min(1, (d - 5000) / 26000));
      under.visible = U.uMap.value > 0.01;
      over.visible = K.cam.position.y > 500;
    },
  };
}
