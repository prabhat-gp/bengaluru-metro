import * as T from 'three';

/* Below the ground: tunnels and station halls. While the train you follow is down here, this is drawn instead of the city, never on top of it.
   Everything is a cross-section pulled along the track, so a new underground station needs no new model, only a line that says it is underground. */
export function makeTunnels(K) {
  const { U, TX, mat, add, f32, COL, LN, at, segs, runs, segMesh, merge, B3, STEP, MOUTH, LANE, APART, apart } = K,
    S = K.plan.S,
    HALF = 7 /* pieces of 10 m on either side of the middle of a hall */,
    EDGE = 3.62,
    WALL = 9.6,
    TOP = 4.9,
    ISLE = LANE + APART - (EDGE - LANE); /* half the width of a platform between the tracks */
  // what a surface is made of
  const LINING = 0,
    BED = 1,
    LAMP = 2,
    STEEL = 3,
    PLAIN = 4,
    FLOOR = 5,
    PANEL = 6,
    CEIL = 7,
    STRIP = 8,
    BAND = 9,
    STEPS = 10,
    HOLE = 11,
    HOOD = 12;
  const grey = [0.4, 0.395, 0.375],
    bed = [0.15, 0.147, 0.14],
    rail = [0.5, 0.51, 0.53],
    LC = [-1, 0, 0];
  // a cross-section: points go round so that the inside is on the left, which makes every surface face the inside
  const pull = (prof) => {
    const P = [],
      Nn = [],
      C = [],
      I = [];
    for (const [z0, y0, z1, y1, c, f] of prof) {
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
  const both = (l) => [...l, ...l.map(([z0, y0, z1, y1, c, f]) => [-z1, y1, -z0, y0, c, f])]; // the same on the other side
  const rails = both([
    [1.29, 0, 1.29, 0.2, [0.12, 0.1, 0.09], PLAIN],
    [1.29, 0.2, 1.43, 0.2, rail, STEEL],
    [2.72, 0, 2.72, 0.2, [0.12, 0.1, 0.09], PLAIN],
    [2.72, 0.2, 2.86, 0.2, rail, STEEL],
    [3.3, 0.5, 3.58, 0.5, [0.62, 0.47, 0.06], HOOD],
    [3.3, 0.28, 3.3, 0.5, [0.62, 0.47, 0.06], HOOD],
  ]);
  const arch = (t) => [5.4 * Math.cos(t), 1.7 + 4.5 * Math.sin(t)],
    tube = (() => {
      const o = [],
        a = -0.17,
        n = 16;
      for (let i = 0; i < n; i++)
        o.push([...arch(a + ((Math.PI - 2 * a) * i) / n), ...arch(a + ((Math.PI - 2 * a) * (i + 1)) / n), grey, LINING]);
      return o;
    })();
  const wide = (z) => z + APART * Math.max(-1, Math.min(1, z / 1.25)); // near a platform in the middle the tunnel is wider: everything but the middle moves outwards
  const bore = pull([
    [-1.25, 0, 1.25, 0, bed, BED],
    ...both([
      [1.25, 0, 4, 0, bed, BED],
      [4, 0, 4, 0.95, grey, PLAIN],
      [4, 0.95, 5.32, 0.95, [0.34, 0.335, 0.32], PLAIN],
      [4.02, 0.962, 4.16, 0.962, [0.75, 0.56, 0.05], PLAIN],
      [4.72, 3.62, 4.72, 3.8, [1, 1, 1], LAMP],
      [5.14, 1.95, 5.14, 2.02, rail, STEEL],
      [5.2, 2.3, 5.2, 2.38, [0.03, 0.03, 0.035], PLAIN],
      [5.19, 2.46, 5.19, 2.54, [0.03, 0.03, 0.035], PLAIN],
      [5.17, 2.62, 5.17, 2.72, [0.16, 0.07, 0.02], PLAIN],
    ]),
    ...rails,
    ...tube,
  ]);
  const hall = pull([
    [-EDGE, 0, EDGE, 0, bed, BED],
    ...both([
      [EDGE, 0, EDGE, 0.85, [0.1, 0.1, 0.1], PLAIN],
      [EDGE - 0.06, 0.85, EDGE - 0.06, 1.05, LC, BAND],
      [EDGE - 0.06, 1.05, WALL, 1.05, [0.34, 0.33, 0.31], FLOOR],
      [EDGE, 1.056, EDGE + 0.16, 1.056, [0.8, 0.8, 0.78], PLAIN],
      [EDGE + 0.62, 1.056, EDGE + 1.02, 1.056, [0.7, 0.5, 0.04], PLAIN],
      [WALL, 1.05, WALL, TOP, [0.5, 0.49, 0.46], PANEL],
      [WALL - 0.03, 3.72, WALL - 0.03, 4.02, LC, BAND],
      [WALL, TOP, 3.9, TOP, [0.42, 0.42, 0.41], CEIL],
      [8.62, TOP - 0.03, 8.28, TOP - 0.03, [1, 1, 1], STRIP],
      [5.12, TOP - 0.03, 4.78, TOP - 0.03, [1, 1, 1], STRIP],
      [3.9, TOP, 3.9, 6.3, [0.16, 0.165, 0.17], CEIL],
      [3.86, TOP, 3.86, 5.2, LC, BAND],
      [3.9, 6.3, 0, 6.3, [0.09, 0.092, 0.096], CEIL],
    ]),
    ...rails,
  ]);
  const hallM = pull([
    [-ISLE, 1.05, ISLE, 1.05, [0.34, 0.33, 0.31], FLOOR],
    [WALL, TOP, -WALL, TOP, [0.42, 0.42, 0.41], CEIL],
    ...both([
      [ISLE, 1.05, ISLE, 0.85, LC, BAND],
      [ISLE, 0.85, ISLE, 0, [0.1, 0.1, 0.1], PLAIN],
      [ISLE - 0.16, 1.056, ISLE, 1.056, [0.8, 0.8, 0.78], PLAIN],
      [ISLE - 1.02, 1.056, ISLE - 0.62, 1.056, [0.7, 0.5, 0.04], PLAIN],
      [ISLE, 0, 4 + APART, 0, bed, BED],
      [4 + APART, 0, 4 + APART, 0.95, grey, PLAIN],
      [4 + APART, 0.95, WALL, 0.95, [0.34, 0.335, 0.32], PLAIN],
      [WALL, 0.95, WALL, TOP, [0.5, 0.49, 0.46], PANEL],
      [WALL - 0.03, 3.72, WALL - 0.03, 4.02, LC, BAND],
      [8.62, TOP - 0.03, 8.28, TOP - 0.03, [1, 1, 1], STRIP],
      [5.12, TOP - 0.03, 4.78, TOP - 0.03, [1, 1, 1], STRIP],
      ...[
        [1.29, 0, 1.29, 0.2, [0.12, 0.1, 0.09], PLAIN],
        [1.29, 0.2, 1.43, 0.2, rail, STEEL],
        [2.72, 0, 2.72, 0.2, [0.12, 0.1, 0.09], PLAIN],
        [2.72, 0.2, 2.86, 0.2, rail, STEEL],
      ].map(([a, b, c, d, ...r]) => [a + APART, b, c + APART, d, ...r]),
    ]),
  ]);
  /* light. In a tunnel: a lamp on each wall every 10 m. In a hall: long strips in the ceiling. Worked out for every point, which is cheap because nothing else is drawn */
  const LIGHT = `
    uniform vec3 uL;uniform vec4 uHead;uniform vec3 uGo;uniform vec4 uTr;uniform vec4 uCut;varying vec3 w,nn,ln,c0,q;varying float fl;varying vec2 lat;
    float lamp1(vec3 p,vec3 n,vec3 l){vec3 d=l-p;float r=dot(d,d);return max(dot(n,d)/sqrt(r)*.75+.25,0.)/(1.6+r);}
    float lamps(vec3 p,vec3 n){float s=mod(p.x,10.)-5.;p.x=s;float k=s>0.?10.:-10.;return lamp1(p,n,vec3(0.,3.7,4.5))+lamp1(p,n,vec3(0.,3.7,-4.5))+lamp1(p,n,vec3(k,3.7,4.5))+lamp1(p,n,vec3(k,3.7,-4.5));}
    float strip1(vec3 p,vec3 n,float z){vec2 d=vec2(z-p.z,4.8-p.y);float r=length(d);return (max(dot(n.zy,d/r),0.)+abs(n.x)*.42)/(r+.7);}
    float strips(vec3 p,vec3 n){return strip1(p,n,4.95)+strip1(p,n,8.45)+strip1(p,n,-4.95)+strip1(p,n,-8.45);}
    // the train lights the tunnel ahead of it, and its windows the wall beside it
    vec3 train(vec3 p,vec3 n){vec3 h=w-uHead.xyz;float d=length(h);h/=d;float c=max(dot(h,uGo),0.);vec3 o=vec3(1.,.95,.84)*uHead.w*(max(dot(nn,-h),0.)*.8+.2)*pow(c,14.)*exp(-d/75.)*2.4;
      float a=(p.x-uTr.x)*uTr.z,e=smoothstep(-2.,3.,a)*smoothstep(-2.,3.,uTr.y-a),z=abs(p.z-uTr.w*(1.+OFF/2.08));o+=vec3(1.,.90,.74)*e*exp(-max(z-1.5,0.)*.62)*smoothstep(4.6,2.2,p.y)*smoothstep(.2,1.3,p.y)*(.55+.45*smoothstep(.15,.4,abs(fract(a/5.4)-.5)))*.42*step(.5,uHead.w);return o;}`;
  const FRAG =
    LIGHT +
    `
    void main(){vec3 v=normalize(w-uCam),n=normalize(nn),m=normalize(ln);bool shell=fl<.5||fl>5.5&&fl<9.5||fl>10.5&&fl<11.5;
      if(shell&&dot(n,v)>0.)discard; // seen from outside: the near side is cut away
      if(dot(n,v)>0.){n=-n;m=-m;}
      vec3 a=c0*(.82+.36*nf(vec2(q.x,q.y+q.z)*.55));float dist=distance(w,uCam),k=1.-smoothstep(14.,60.,dist);
      #ifdef HALL
      float e=strips(q,m)*1.05+.16;vec3 L=vec3(1.,.985,.95);
      #else
      float e=lamps(q,m)*5.2+.045;vec3 L=vec3(1.,.93,.80);
      #endif
      vec3 g=vec3(0.);
      if(fl<.5){float s=fract(q.x/1.25),j=smoothstep(.485,.5,abs(s-.5))+.6*smoothstep(.045,.0,abs(fract(atan(q.y-1.7,q.z)*1.75+step(.5,fract(q.x/2.5))*.5)-.5));a*=1.-.55*k*min(j,1.);a*=1.-.35*smoothstep(.55,.95,nf(vec2(q.x*.35,q.z*.7+q.y*.15)))*smoothstep(6.,1.5,q.y);}
      else if(fl<1.5){float s=fract(q.x/.65);float z=abs(q.z)-OFF;a=mix(a,vec3(.27,.265,.25),k*step(.62,s)*step(.92,z)*step(z,3.24));a*=1.-.4*exp(-3.*abs(z-2.08));}
      else if(fl<2.5){float s=abs(mod(q.x,10.)-5.);if(s>.72)discard;g=vec3(1.,.95,.84)*3.;}
      else if(fl<3.5){float s=pow(1.-abs(dot(n,v)),3.);a*=.45;g=L*e*(.18+.9*s);}
      else if(fl<4.5){}
      else if(fl<5.5){vec2 t=fract(q.xz/vec2(.9,.9));a*=.86+.28*h21(floor(q.xz/.9));a*=1.-.35*k*step(.975,max(t.x,t.y));
        float vy=max(-v.y,.02),vz=dot(v.xz,lat),z=q.z+vz/vy*3.8,b=.16+.05/vy,f=.05+.55*pow(1.-vy,4.);float s=0.;for(int i=0;i<4;i++){float c=(i<2?1.:-1.)*(i==0||i==2?4.95:8.45);s+=smoothstep(b*2.4,0.,abs(z-c));}g=L*s*f*1.25;}
      else if(fl<6.5){float t=fract(q.x/2.5),y=q.y;a*=1.-.4*k*smoothstep(.006,.0,min(t,1.-t))-.25*k*smoothstep(.02,.0,abs(y-2.4));a*=mix(.72,1.,smoothstep(1.05,1.5,y));}
      else if(fl<7.5){vec2 t=fract(q.xz/1.2);a*=1.-.28*k*step(.965,max(t.x,t.y));e=.34+.55*exp(-abs(abs(q.z)-4.95)*1.3)+.55*exp(-abs(abs(q.z)-8.45)*1.3);}
      else if(fl<8.5){g=vec3(1.,.985,.95)*1.9;}
      else if(fl<9.5){g=a*.22;a*=.8;}
      else if(fl<10.5){a*=.55+.45*step(.30,fract(q.y/.17));}
      else if(fl<11.5){a=vec3(.012);}
      else {g=a*.05;}
      vec3 c=a*(L*e+train(q,m))+g;
      float day=smoothstep(-9.5,-6.3,w.y-q.y);c+=a*(uFog*1.5+uSunC*.35)*day*(1.-.6*uNight); // daylight coming in where the line climbs out
      c=mix(c,vec3(.0042,.0046,.0058),(1.-exp(-pow(dist/FOG,1.5)))*step(uCut.z,.5));gl_FragColor=vec4(tone(c*1.5),1.);if(uCut.z>.5)gl_FragColor.rgb=mix(mix(vec3(.055,.06,.072),vec3(.115,.125,.15),gl_FragCoord.y/uCut.w),gl_FragColor.rgb,smoothstep(210.,95.,distance(w.xz,uCut.xy)));}`;
  const bent = `attribute vec4 aC;attribute vec3 aP0,aP1;attribute vec4 aT;attribute float aS;attribute vec2 aE;uniform vec3 uL;varying vec3 w,nn,ln,c0,q;varying float fl;varying vec2 lat;void main(){vec3 b=position.x<.5?aP0:aP1;vec2 t=position.x<.5?aT.xy:aT.zw;lat=vec2(-t.y,t.x);vec3 l=vec3(-t.y,0.,t.x);w=b+l*(position.z+(position.x<.5?aE.x:aE.y)*clamp(position.z/1.25,-1.,1.))+vec3(0.,position.y,0.);vec3 dn=normalize(aP1-aP0);nn=l*normal.z+normalize(vec3(0.,1.,0.)-dn*dn.y)*normal.y;ln=normal;c0=aC.r<0.?uL:aC.rgb;fl=aC.a;q=vec3(aS+position.x*10.,position.y,position.z);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const stood = `attribute vec4 aC;attribute vec4 aP;attribute vec2 aD;uniform vec3 uL;varying vec3 w,nn,ln,c0,q;varying float fl;varying vec2 lat;void main(){vec3 t=vec3(aD.x,0.,aD.y),l=vec3(-aD.y,0.,aD.x);lat=l.xz;w=aP.xyz+t*position.x+l*position.z+vec3(0.,position.y,0.);nn=t*normal.x+l*normal.z+vec3(0.,normal.y,0.);ln=normal;c0=aC.r<0.?uL:aC.rgb;fl=aC.a;q=vec3(aP.w+position.x,position.y,position.z);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  // each line has its own colour, and its own train to be lit by
  const CUT = { value: new T.Vector4(0, 0, 0, 1) },
    lit = {},
    make = (vs, k, isHall, isle) =>
      mat(
        vs,
        FRAG,
        {
          side: T.DoubleSide,
          defines: { ...(isHall ? { HALL: 1 } : {}), FOG: isHall ? '420.' : '330.', OFF: isle ? APART.toFixed(2) : '0.' },
        },
        { uL: { value: LN[k].c }, uCut: CUT, ...lit[k] },
      );

  const parts = [],
    halls = [],
    list = (a, n) => new T.InstancedBufferAttribute(Float32Array.from(a.flat()), n);
  const seen = (o, x, z, r) => {
    o.layers.set(1);
    o.visible = false;
    parts.push({ o, x, z, r });
    return o;
  };
  // things that stand in a hall: columns every 10 m, stairs, and the wall at each end with the mouth of the tunnel in it
  const box = (w, h, d, x, y, z, c, f = PLAIN) => {
      const g = merge([[B3(w, h, d, x, y, z), c, f]]);
      return g;
    },
    join = (l) => {
      const o = new T.BufferGeometry();
      for (const [k, n] of [
        ['position', 3],
        ['normal', 3],
        ['aC', 4],
      ]) {
        const a = l.map((g) => g.attributes[k].array),
          r = new Float32Array(a.reduce((s, b) => s + b.length, 0));
        let i = 0;
        for (const b of a) {
          r.set(b, i);
          i += b.length;
        }
        o.setAttribute(k, f32(r, n));
      }
      return o;
    };
  const bay = join(
    [-1, 1].flatMap((s) => [
      box(0.78, 3.84, 0.78, 0, 2.97, s * 6.75, [0.55, 0.54, 0.51]),
      box(0.84, 0.34, 0.84, 0, 1.22, s * 6.75, [0.2, 0.2, 0.2]),
      box(0.84, 0.1, 0.84, 0, 3.86, s * 6.75, LC, BAND),
      box(2.1, 0.07, 0.5, 5, 1.5, s * 9.1, [0.42, 0.43, 0.45]),
      box(0.08, 0.42, 0.44, 4.2, 1.26, s * 9.1, [0.2, 0.2, 0.21]),
      box(0.08, 0.42, 0.44, 5.8, 1.26, s * 9.1, [0.2, 0.2, 0.21]),
    ]),
  );
  const bayM = join([
    box(0.78, 3.84, 0.78, 0, 2.97, 0, [0.55, 0.54, 0.51]),
    box(0.84, 0.34, 0.84, 0, 1.22, 0, [0.2, 0.2, 0.2]),
    box(0.84, 0.1, 0.84, 0, 3.86, 0, LC, BAND),
    ...[-0.42, 0.42].map((z) => box(2.1, 0.07, 0.5, 5, 1.5, z, [0.42, 0.43, 0.45])),
    box(2.1, 0.5, 0.06, 5, 1.8, 0, [0.42, 0.43, 0.45]),
    box(0.08, 0.42, 1.2, 4.2, 1.26, 0, [0.2, 0.2, 0.21]),
    box(0.08, 0.42, 1.2, 5.8, 1.26, 0, [0.2, 0.2, 0.21]),
  ]);
  const stairs = (at0) => {
      const l = [],
        q = [];
      for (const [s, mid] of at0) {
        const a = mid - 0.9,
          b = mid + 0.9,
          n = 22;
        for (let i = 0; i < n; i++) q.push(box(0.3, 0.17, 1.8, i * 0.3, 1.135 + i * 0.17, mid, [0.36, 0.355, 0.34], STEPS));
        for (const z of [a, b]) {
          const g = new T.PlaneGeometry(1, 1),
            p = g.attributes.position;
          [
            [-0.3, 2.05],
            [6.6, 5.9],
            [-0.3, 1.05],
            [6.6, 4.9],
          ].forEach(([x, y], i) => p.setXYZ(i, x, y, z));
          const nr = g.attributes.normal;
          for (let i = 0; i < 4; i++) nr.setXYZ(i, 0, 0, -s);
          q.push(merge([[g, [0.2, 0.23, 0.25], PLAIN]]));
        }
        const h = new T.PlaneGeometry(5.6, 1.86).rotateX(Math.PI / 2).translate(3.9, TOP - 0.012, mid);
        l.push(merge([[h, [0.01, 0.01, 0.01], HOLE]]));
      }
      return join([...l, ...q]);
    },
    stair = stairs([
      [-1, -8.4],
      [1, 8.4],
    ]),
    stairM = stairs([[1, 0]]);
  // the piece of wall between that flat ceiling and the round top of the tunnel, as you see it from the tunnel
  const lintel = () => {
    const n = 16,
      a = -0.17,
      y0 = TOP - 0.05,
      q = Array.from({ length: n + 1 }, (_, i) => arch(a + ((Math.PI - 2 * a) * i) / n)).map(([z, y]) => [wide(z), y]),
      s = new T.Shape(),
      p = [];
    for (let i = 0; i < n; i++) {
      const [z0, h0] = q[i],
        [z1, h1] = q[i + 1];
      if (h0 > y0) p.push([z0, h0]);
      if (h0 > y0 != h1 > y0) p.push([z0 + ((z1 - z0) * (y0 - h0)) / (h1 - h0), y0]);
    }
    p.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    const g = new T.ShapeGeometry(s).rotateY(-Math.PI / 2).translate(-0.03, 0, 0),
      nr = g.attributes.normal;
    for (let i = 0; i < nr.count; i++) nr.setXYZ(i, -1, 0, 0);
    return g;
  };
  const wall = (isle) => {
      const X = isle ? wide : (z) => z,
        s = new T.Shape();
      s.moveTo(-WALL, -0.2);
      s.lineTo(WALL, -0.2);
      s.lineTo(WALL, 6.4);
      s.lineTo(-WALL, 6.4);
      const h = new T.Path(),
        a = -0.17,
        n = 16;
      h.moveTo(X(-4), -0.1);
      h.lineTo(X(4), -0.1);
      h.lineTo(X(4), 0.95);
      for (let i = 0; i <= n; i++) {
        const [z, y] = arch(a + ((Math.PI - 2 * a) * i) / n);
        h.lineTo(X(z), isle ? Math.min(y, TOP - 0.02) : y);
      }
      h.lineTo(X(-4), 0.95);
      s.holes.push(h);
      const g = new T.ShapeGeometry(s).rotateY(-Math.PI / 2);
      const nr = g.attributes.normal;
      for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 1, 0, 0);
      const end = isle
        ? [[new T.PlaneGeometry(ISLE * 2, 1.05).rotateY(-Math.PI / 2).translate(-0.01, 0.525, 0), [0.3, 0.295, 0.28], PLAIN]]
        : [-1, 1].map((s) => [
            new T.PlaneGeometry(5.5 - EDGE + 0.06, 1.05)
              .rotateY(-Math.PI / 2)
              .translate(-0.01, 0.525, (s * (5.5 + EDGE - 0.06)) / 2),
            [0.3, 0.295, 0.28],
            PLAIN,
          ]);
      return merge([[g, [0.38, 0.375, 0.355], PANEL], ...end, ...(isle ? [[lintel(), [0.17, 0.167, 0.158], PANEL]] : [])]);
    },
    mouth = wall(0),
    mouthM = wall(1);
  const light = (() => {
    const s = new T.Shape(),
      a = -0.17,
      n = 16;
    s.moveTo(-4, 0);
    s.lineTo(4, 0);
    s.lineTo(4, 0.95);
    for (let i = 0; i <= n; i++) s.lineTo(...arch(a + ((Math.PI - 2 * a) * i) / n));
    s.lineTo(-4, 0.95);
    return new T.ShapeGeometry(s).rotateY(-Math.PI / 2);
  })();

  for (const k in LN) {
    const l = LN[k],
      st = Object.keys(l.st)
        .map(Number)
        .filter((i) => at(l, l.st[i], {}).y < -5);
    if (!l.y.some((y) => y < -5)) continue;
    lit[k] = {
      uHead: { value: new T.Vector4() },
      uGo: { value: new T.Vector3(1, 0, 0) },
      uTr: { value: new T.Vector4(-1e6, 0, 1, 0) },
    };
    const inHall = new Set(),
      dir = (i) => {
        const a = l.p[Math.max(0, i - 1)],
          b = l.p[Math.min(l.p.length - 1, i + 1)],
          m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / m, (b[1] - a[1]) / m];
      },
      mTube = make(bent, k, 0);
    const piece = (s, a, b, m, flat) => {
      const g = segs(l, a, b),
        e = (i) => (flat ? 0 : apart(l, l.L[i]));
      g.aS = list(
        Array.from({ length: b - a }, (_, j) => [(a + j) * STEP]),
        1,
      );
      g.aE = list(
        Array.from({ length: b - a }, (_, j) => [e(a + j), e(a + j + 1)]),
        2,
      );
      const c = l.p[(a + b) >> 1];
      seen(segMesh(s, g, m, 50, 1), c[0], c[1], (b - a) * 5 + 12);
    };
    for (const i of st) {
      const isle = l.isles.includes(l.st[i]),
        mHall = make(bent, k, 1, isle),
        mThing = make(stood, k, 1, isle),
        c = Math.round(l.L.findIndex((v) => v >= l.st[i])),
        a = c - HALF,
        b = c + HALF;
      for (let j = a; j < b; j++) inHall.add(j);
      piece(isle ? hallM : hall, a, b, mHall, 1);
      const put = (g, at0) => {
        const o = new T.InstancedBufferGeometry();
        for (const q in g.attributes) o.setAttribute(q, g.attributes[q]);
        o.setAttribute(
          'aP',
          list(
            at0.map(([j, x]) => [l.p[j][0], l.y[j], l.p[j][1], j * STEP]),
            4,
          ),
        );
        o.setAttribute(
          'aD',
          list(
            at0.map(([j, x]) => dir(j).map((v) => v * x)),
            2,
          ),
        );
        o.instanceCount = at0.length;
        seen(add(o, mThing, 50, 1), l.p[c][0], l.p[c][1], 95);
      };
      put(
        isle ? bayM : bay,
        Array.from({ length: 13 }, (_, j) => [a + 1 + j, 1]).filter(([j]) => Math.abs(j - c) != 4),
      );
      put(isle ? stairM : stair, [
        [c + 4, 1],
        [c - 4, -1],
      ]);
      put(isle ? mouthM : mouth, [
        [a, 1],
        [b, -1],
      ]);
      halls.push({ i, k, l, c, dir: dir(c), x: l.p[c][0], y: l.y[c], z: l.p[c][1] });
    }
    for (const [a, b] of runs(l, (i) => Math.max(l.y[i], l.y[i + 1]) <= MOUTH + 0.9 && !inHall.has(i), 30))
      piece(bore, a, b, mTube);
    // daylight at both ends
    for (const [a, b] of runs(l, (i) => Math.max(l.y[i], l.y[i + 1]) <= MOUTH + 0.9, 1e9))
      for (const j of [a, b]) {
        const d = dir(j),
          o = add(
            light,
            mat(
              `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
              `varying vec3 w;void main(){gl_FragColor=vec4(tone((uFog*1.1+uSunC*.25)*mix(1.,.5,uNight)),1.);}`,
              { side: T.DoubleSide },
            ),
            50,
            1,
          );
        o.position.set(l.p[j][0], l.y[j], l.p[j][1]);
        o.rotation.y = Math.atan2(-d[1], d[0]);
        o.updateMatrix();
        seen(o, l.p[j][0], l.p[j][1], 20);
      }
  }
  // the name on the walls of the halls near by
  const board = mat(
      `varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      `varying vec2 u;varying vec3 w;uniform sampler2D tS;void main(){if(!gl_FrontFacing)discard;vec3 c=texture2D(tS,u).rgb;c*=c;gl_FragColor=vec4(tone(c*1.5*exp(-distance(w,uCam)/420.)),1.);}`,
      { side: T.DoubleSide },
      { tS: { value: null } },
    ),
    up = [null, null].map(() => {
      const o = add(new T.BufferGeometry(), board.clone(), 51, 1);
      o.material.uniforms = { ...U, tS: { value: null } };
      o.visible = false;
      return { o, h: null };
    });
  const signs = (h, o) => {
    const P = [],
      V = [],
      I = [],
      W = 7.4,
      H = 0.85,
      y = 2.55;
    for (const s of [-1, 1])
      for (const j of [-5, -3, -1, 1, 3, 5]) {
        const m = h.c + j,
          d = h.l.p[m + 1],
          c = h.l.p[m],
          L = Math.hypot(d[0] - c[0], d[1] - c[1]),
          tx = (d[0] - c[0]) / L,
          tz = (d[1] - c[1]) / L,
          x = c[0] - tz * s * (WALL - 0.06),
          z = c[1] + tx * s * (WALL - 0.06),
          e = P.length / 3;
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          P.push(x + (tx * a * W) / 2, h.l.y[m] + y + (b * H) / 2, z + (tz * a * W) / 2);
          V.push((1 - a * s) / 2, (b + 1) / 2);
        }
        I.push(...(s < 0 ? [e, e + 1, e + 2, e, e + 2, e + 3] : [e, e + 2, e + 1, e, e + 3, e + 2]));
      }
    const g = o.geometry;
    g.setAttribute('position', f32(P, 3));
    g.setAttribute('uv', f32(V, 2));
    g.setIndex(I);
  };
  const sph = new T.Sphere();
  return {
    halls,
    HALL: HALF * STEP,
    // which pieces are in sight, the names on the walls, and the lights of the train
    update(fr, cam, me, cut, reach = cut ? 900 : 1300) {
      if (cut) CUT.value.set(cut.x, cut.z, 1, cut.h);
      else CUT.value.z = 0;
      for (const p of parts) {
        sph.center.set(p.x, -14, p.z);
        sph.radius = p.r;
        p.o.visible = Math.hypot(p.x - cam.x, p.z - cam.z) < reach + p.r && fr.intersectsSphere(sph);
      }
      const near = halls
        .map((h) => [Math.hypot(h.x - cam.x, h.z - cam.z), h])
        .filter((q) => q[0] < reach)
        .sort((a, b) => a[0] - b[0])
        .slice(0, 2)
        .map((q) => q[1]);
      for (const s of up)
        if (s.h && !near.includes(s.h)) {
          s.h = null;
          s.o.visible = false;
          s.o.material.uniforms.tS.value?.dispose();
        }
      for (const h of near)
        if (!up.some((s) => s.h == h)) {
          const s = up.find((s) => !s.h);
          s.h = h;
          const q = S[h.i];
          s.o.material.uniforms.tS.value = TX.sign(q.name, q.kn || q.name, COL[h.k]);
          s.o.geometry.dispose();
          signs(h, s.o);
          s.o.visible = true;
        }
      for (const k in lit) {
        const v = lit[k],
          on = me && me.k == k;
        v.uHead.value.set(...(on ? [me.hx, me.hy, me.hz] : [0, 0, 0]), on ? 1 : 0);
        if (on) {
          v.uGo.value.set(me.dx, -0.02, me.dz).normalize();
          // the walls count in pieces of 10 m, which are not exactly 10 m long along the line
          const { i, t } = at(LN[k], me.tail, {});
          v.uTr.value.set((i + t) * STEP, me.len, me.dr, me.lane);
        }
      }
    },
    hide() {
      for (const p of parts) p.o.visible = false;
      for (const s of up) s.o.visible = false;
    },
  };
}
