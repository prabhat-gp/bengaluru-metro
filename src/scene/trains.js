import * as T from 'three';
import { READY, beyond, prepare, side, turned } from './turns.js';

/* The trains: their model, where each one is by the timetable, and drawing them. Far away a train is a small bright capsule, always big enough to see. */
export function makeTrains(K) {
  const { N, plan, small, mat, paint, add, f32, scene, cam, TX, RES, LN, at, soften, laneAt, MOUTH, B3, cs, sel, view, clock } =
      K,
    M4 = new T.Matrix4(),
    V3 = new T.Vector3(),
    QT = new T.Quaternion(),
    QZ = new T.Quaternion(),
    UP = new T.Vector3(0, 1, 0),
    ZAX = new T.Vector3(0, 0, 1),
    S3 = new T.Vector3(),
    o1 = {},
    o2 = {},
    drawn = [],
    run = { act: [], actT: -1e9, actDay: -1 };
  // where each stop is along the line, and which way a train runs
  N.pat.forEach((p) => {
    p.ds = p.s.map((i) => LN[p.l].st[i]);
    p.dr = Math.sign(p.ds.at(-1) - p.ds[0]);
  });

  // when a train stands at stop number i of its trip: [comes in, leaves], in seconds after the start of the trip. It stands ready before the first one
  // and at the last one its doors close before it rolls away (the timetable has other numbers for the two ends)
  const stopTimes = (p, i) => [i ? p.a[i] : p.d[0] - 26, i < p.a.length - 1 ? p.d[i] : p.a[i] + 26],
    // how far its doors are open, 0 to 1, and at which stop
    doors = (tr, t) => {
      const { p } = tr,
        ease = (v) => ((v = Math.max(0, Math.min(1, v))), v * v * (3 - 2 * v));
      t -= tr.t0;
      for (let i = 0; i < p.a.length; i++) {
        const [a, d] = stopTimes(p, i);
        if (t < a) return [0, i];
        if (t <= d) return [ease((t - a - 1) / 1.8) * ease((d - 1.6 - t) / 1.8), i];
      }
      return [0, 0];
    };

  const CAR = 21.6,
    trainT = { value: TX.train() };
  const carGeo = (nose) => {
    const pr = [
        [-1.36, 0.3],
        [-1.46, 0.62],
        [-1.46, 2.95],
        [-1.34, 3.38],
        [-0.9, 3.7],
        [0, 3.8],
        [0.9, 3.7],
        [1.34, 3.38],
        [1.46, 2.95],
        [1.46, 0.62],
        [1.36, 0.3],
      ],
      xs = nose ? [-10.45, 8.2, 9.3, 10.15, 10.55] : [-10.45, 10.45],
      sy = nose ? [1, 1, 0.975, 0.87, 0.74] : [1, 1],
      sz = nose ? [1, 1, 0.975, 0.9, 0.8] : [1, 1],
      P = [],
      n = [],
      u = [],
      I = [];
    const pt = (V, i) => [xs[i], 0.3 + (V[1] - 0.3) * sy[i], V[0] * sz[i]];
    for (let j = 0; j < pr.length - 1; j++) {
      const A = pr[j],
        B = pr[j + 1],
        L = Math.hypot(B[0] - A[0], B[1] - A[1]),
        ny = (B[0] - A[0]) / L,
        nz = -(B[1] - A[1]) / L,
        o = P.length / 3,
        side = j < 2 || j > 7;
      xs.forEach((x, i) => {
        for (const V of [A, B]) {
          P.push(...pt(V, i));
          n.push(nose && i > 1 ? 0.55 : 0, ny, nz);
          const t = (x + 10.45) / 21;
          if (nose && i > 1) u.push(side ? 0.985 : 0.26, side ? 0.5 + ((V[1] - 0.3) / 2.65) * 0.5 : 0.02);
          else
            u.push(
              side ? t : 0.25 + t * 0.75,
              side ? Math.min(0.998, 0.502 + ((V[1] - 0.3) / 2.65) * 0.496) : ((V[0] + 1.46) / 2.92) * 0.496,
            );
        }
        if (i) {
          const c = o + i * 2;
          I.push(c - 2, c - 1, c, c, c - 1, c + 1);
        }
      });
    }
    for (const e of [0, xs.length - 1]) {
      const o = P.length / 3;
      pr.forEach((V) => {
        const q = pt(V, e);
        P.push(...q);
        n.push(e ? 1 : -1, 0, 0);
        if (nose && e) u.push(0.125 + (V[0] / 2.92) * 0.25, ((V[1] - 0.3) / 3.5) * 0.5);
        else u.push(0.16, 0.035);
      });
      for (let i = 1; i < pr.length - 1; i++) I.push(o, o + i, o + i + 1);
    }
    const bx = (w, h, d, x, y, z) => {
      const g = B3(w, h, d, x, y, z),
        o = P.length / 3;
      P.push(...g.attributes.position.array);
      n.push(...g.attributes.normal.array);
      for (let i = 0; i < 24; i++) u.push(0.125, 0.058); // dark: what is under the floor and between the cars
      for (const i of g.index.array) I.push(o + i);
    };
    bx(17, 0.42, 2.3, 0, 0.1, 0);
    for (const x of [-6.8, 6.8]) bx(3.4, 0.55, 2.1, x, -0.12, 0);
    if (!nose) bx(1.1, 2.3, 1.7, 10.9, 1.7, 0);
    else bx(1.1, 2.3, 1.7, -10.9, 1.7, 0);
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 3));
    g.setAttribute('normal', f32(n, 3));
    g.setAttribute('uv', f32(u, 2));
    g.setIndex(I);
    return g;
  };
  const carU = { tS: trainT, uUnder: { value: 0 } },
    carM = mat(
      `attribute vec3 aL;attribute vec4 aS;varying vec3 w,nn,lc,pl,nl,dl;varying vec2 u,sh;varying float op;void main(){vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;op=aS.w;dl=transpose(mat3(instanceMatrix))*(p.xyz-uCam);nn=mat3(instanceMatrix)*normal;pl=position;nl=normal;u=uv;lc=aL;sh=vec2(aS.x+aS.y*position.x,aS.z);gl_Position=projectionMatrix*viewMatrix*p;}`,
      `varying vec3 w,nn,lc,pl,nl,dl;varying vec2 u,sh;varying float op;uniform sampler2D tS;uniform float uUnder;
      // through an open door you look into the car. No model for that: floor, ceiling, the far wall, poles and people are worked out along the line of sight
      vec3 saloon(vec3 p,vec3 d,float sd){float fy=.84,t1=(-sd*1.36-p.z)/d.z,t2=d.y<0.?(fy-p.y)/d.y:(2.86-p.y)/d.y,t=min(t1,t2);vec3 h=p+d*t,c;
        if(t1<t2){float q=abs(mod(h.x+9.79,4.92)-2.46);c=vec3(.46,.47,.46);if(h.y>1.62&&h.y<2.52&&(q<1.05&&abs(q-.6)<.38||q>1.5))c=vec3(.10,.13,.16)+uFog*.35*(1.-uUnder)*(1.-uNight);if(h.y<1.42&&q>1.4)c=vec3(.03,.16,.20)*(h.y>1.30?1.5:1.);}
        else if(d.y<0.)c=vec3(.33,.335,.34)*(.90+.20*h21(floor(h.xz*9.)));else c=vec3(.62)+step(abs(abs(h.z)-.6),.08)*1.5;
        c*=.62+.38*smoothstep(fy,fy+1.1,h.y);
        float aa=distance(w,uCam)*.0009,flo=step(t2,t1)*step(d.y,0.);
        for(int i=0;i<2;i++){float zz=(i==0?-.55:.66)*sd,tm=(zz-p.z)/d.z;vec3 m=p+d*tm;float k=floor((m.x+10.2)/.82),s=k+floor(sh.x*.37)+float(i)*17.,r=h21(vec2(s,3.1)),x=(fract((m.x+10.2)/.82)-.5)*.82+(r-.5)*.2,y=m.y-fy-(r-.5)*.1,ax=abs(x),on=step(.45,r)*(i==1&&abs(mod(k,6.)-3.)<.5?0.:1.);
          if(flo>.5){float kf=floor((h.x+10.2)/.82),rf=h21(vec2(kf+floor(sh.x*.37)+float(i)*17.,3.1));if(rf>.45&&!(i==1&&abs(mod(kf,6.)-3.)<.5))c*=1.-.5*smoothstep(.36,.06,length(vec2((fract((h.x+10.2)/.82)-.5)*.82+(rf-.5)*.2,h.z-zz)));}
          if(tm>0.&&tm<t&&on>.5&&y>0.&&y<1.72){vec3 top=r>.90?vec3(.30,.05,.10):r>.82?vec3(.34,.26,.10):r>.72?vec3(.06,.20,.21):r>.60?vec3(.44,.43,.40):vec3(.10,.16,.30),low=fract(r*37.)>.5?vec3(.055,.06,.085):vec3(.16,.13,.10),skin=vec3(.23,.13,.08);
            if(y<.86){if(abs(ax-.082)<.052+.026*y+aa){c=y<.07?vec3(.03):low*(.7+.3*y);t=tm;}}
            else if(y<1.44&&ax<mix(.150,.190,smoothstep(.95,1.3,y))*smoothstep(1.50,1.39,y)+aa){c=top*(.72+.28*y);t=tm;}
            else if(length(vec2(x,y-1.57)*vec2(1.2,1.))<.115+aa){c=y>1.62?vec3(.02):skin;t=tm;}
            if(y>.80&&y<1.38&&abs(ax-.225)<.036+aa){c=y<1.1?skin:top*.9;t=tm;}}
          if(i==1&&tm>0.&&tm<=t+.001){float pw=.02,e=abs(mod(m.x+.41,1.64)-.82);c=mix(c,vec3(.52,.53,.55),smoothstep(pw+aa,max(pw-aa,0.),e)*min(1.,pw/aa));}}
        return c*vec3(1.,.975,.93);}
      void main(){if(uUnder<.5&&w.y-pl.y<-6.15)discard;vec3 n=normalize(nn),v=normalize(w-uCam);vec2 uv=u;
      if(abs(op)>.004&&pl.z*op>0.&&abs(nl.z)>.55&&pl.y>.53&&pl.y<2.67&&pl.x<8.19){float q=mod(pl.x+9.79,4.92)-2.46,o=1.23*abs(op);if(abs(q)<o){vec3 c=saloon(pl,normalize(dl),sign(pl.z));gl_FragColor=vec4(uUnder>.5?tone(c*1.15):done(c*(.95+.10*uNight),w),1.);return;}if(abs(q)<1.23)uv.x-=sign(q)*o/21.;}
      if(dot(n,v)>0.)n=-n;vec3 t=texture2D(tS,uv).rgb;float r=t.r*t.r,g=t.b;vec3 a=mix(vec3(r)*vec3(.98,1.,1.03),lc*(.5+.5*r),t.g);
      float near=step(.7,abs(nl.z))*step(.5,g)*(1.-smoothstep(45.,80.,distance(w,uCam)));
      if(uUnder>.5){float hl=fract(sh.y*.5)*2.,s=abs(mod(sh.x,10.)-5.),top=max(nl.y,0.),side=abs(nl.z);float lm=1./(1.+s*s*.22),tun=.10+lm*(.55*side+.40*top)+.05*top,hal=.42+.62*top+.22*side;float e=mix(tun,hal,hl);vec3 lt=mix(vec3(1.,.93,.80),vec3(1.,.985,.95),hl);
        vec3 r1=reflect(v,n);float gl=pow(1.-max(dot(-v,n),0.),4.),st=mix(lm*.5,.55+.45*step(.4,fract(sh.x/10.)),hl),nose=step(.35,abs(nl.x))*step(0.,pl.x);float lamp=step(.9,t.r)*step(.9,g),back=TAIL*lamp*step(pl.y,2.6);vec3 c=a*lt*e*(1.-back)+lt*gl*st*.35*(.4+.6*max(r1.y,0.))+(near>0.?mix(vec3(1.,.90,.72)*1.15,saloon(pl,normalize(dl),sign(pl.z))*vec3(1.,.97,.9)*.92,near):vec3(1.,.90,.72)*mix(1.15,.035,nose))*g*(1.-lamp)+nose*g*(1.-lamp)*lt*(.05+.22*smoothstep(1.9,3.3,pl.y)*mix(lm,1.,hl))+mix(vec3(1.,.97,.9)*2.4,vec3(1.,.02,.01)*.75,back)*lamp;c=mix(c,vec3(.0042,.0046,.0058),1.-exp(-pow(distance(w,uCam)/360.,1.5)));gl_FragColor=vec4(tone(c*1.5),1.);return;}
      vec3 r0=reflect(v,n),e=skyAt(vec3(r0.x,abs(r0.y),r0.z));vec3 c=lit(a,n,.95,1.);float f=.05+.42*pow(1.-max(dot(-v,n),0.),4.);c=mix(c,e,f*(g>.08?1.25:.62));c+=uSunC*pow(max(dot(r0,uSun),0.),44.)*(g>.08?1.2:.3);float lamp=step(.9,t.r)*step(.9,g);c+=(near*uNight>.01?mix(vec3(1.,.90,.70)*.95,saloon(pl,normalize(dl),sign(pl.z))*1.05,near)*uNight:vec3(1.,.90,.70)*(.018+uNight*.95))*step(.5,g)*(1.-lamp)+mix(vec3(1.,.96,.86)*(.9+uNight*3.),vec3(1.,.03,.015)*(.6+uNight),TAIL*step(pl.y,2.6))*lamp;gl_FragColor=vec4(done(c,w),1.);}`,
      { side: T.DoubleSide, defines: { TAIL: 'step(1.5,sh.y)' } },
      carU,
    );
  const MAXC = 420,
    cars = [false, true].map((nose) => {
      const o = new T.InstancedMesh(carGeo(nose), carM, MAXC);
      for (const [k, n] of [
        ['aL', 3],
        ['aS', 4],
      ])
        o.geometry.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(MAXC * n), n).setUsage(T.DynamicDrawUsage));
      o.instanceMatrix.setUsage(T.DynamicDrawUsage);
      o.frustumCulled = false;
      o.renderOrder = 45;
      o.layers.enable(1);
      scene.add(o);
      return o;
    });
  // far away a train is a small capsule in the colour of its line with an arrow the way it goes, always big enough to see. Your own is larger, with rings going out from it
  const pill = (() => {
    const n = 140,
      g = new T.InstancedBufferGeometry();
    g.setAttribute('position', f32([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage),
      D = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage),
      C = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aA', A);
    g.setAttribute('aD', D);
    g.setAttribute('aL', C);
    const o = add(
      g,
      mat(
        `attribute vec4 aA,aD,aL;uniform vec2 uRes;varying vec2 q;varying vec3 c0;varying float al,my;void main(){my=aL.a;q=position.xy*mix(vec2(14.,8.),vec2(26.),my);c0=pow(aL.rgb,vec3(.4545));al=aD.z;float r=distance(aA.xyz,uCam)*.03;vec4 a=projectionMatrix*viewMatrix*vec4(aA.xyz,1.),b=projectionMatrix*viewMatrix*vec4(aA.xyz+vec3(aD.x,0.,aD.y)*r,1.);vec2 t=(b.xy/b.w-a.xy/a.w)*uRes;float l=length(t);t=l<.4?vec2(1.,0.):t/l;gl_Position=a;gl_Position.xy+=(t*q.x+vec2(-t.y,t.x)*(q.y-aD.w))*aA.w*2./uRes*a.w;}`,
        `varying vec2 q;varying vec3 c0;varying float al,my;void main(){float d=length(max(abs(q)-vec2(5.4,0.),0.))-4.9;vec3 body=c0*.90;float bright=dot(body,vec3(.3,.59,.11)),t=(6.6-q.x)*.62-abs(q.y),ar=smoothstep(-.5,.5,t)*smoothstep(1.5,2.3,q.x);
        vec3 c=mix(vec3(1.),mix(body,bright>.58?vec3(.10,.10,.13):vec3(1.),ar),1.-smoothstep(-2.,-1.2,d));c=mix(c,vec3(.10,.11,.15),smoothstep(-.7,.1,d)*.75);float a=1.-smoothstep(-.2,.7,d),sh=(1.-smoothstep(-2.4,1.6,d-1.4))*.26;vec4 o=vec4(mix(vec3(0.),c,a),max(a,sh));
        if(my>.5){float r=length(q),k=fract(uTime*.5),w=(1.-smoothstep(1.,1.9,abs(r-(12.+13.*k))))*(1.-k);vec3 rc=mix(mix(c0,vec3(1.),.75),c0*.85,uMap);o=vec4(mix(rc,o.rgb,a),max(o.a,w*.95));}gl_FragColor=vec4(o.rgb,o.a*al);}`,
        paint,
        { uRes: RES },
      ),
      46,
    );
    return { g, A, D, C, o, n };
  })();

  /* ---------- where each train is ---------- */
  const where = (tr, t) => {
    const { a, d, ds, dr } = tr.p,
      m = tr.out ? beyond(tr, t) : 0;
    if (m) return (m > 0 ? ds.at(-1) : ds[0]) + dr * m;
    t -= tr.t0;
    let i = 0;
    while (i < d.length - 1 && a[i + 1] <= t) i++;
    if (i >= d.length - 1) return ds.at(-1);
    if (t <= d[i]) return ds[i];
    const T0 = a[i + 1] - d[i],
      x = (t - d[i]) / T0,
      r = Math.min(0.3, 18 / T0),
      v = 1 / (1 - r);
    const f = x < r ? (v * x * x) / (2 * r) : x > 1 - r ? 1 - (v * (1 - x) ** 2) / (2 * r) : v * (x - r / 2);
    return ds[i] + (ds[i + 1] - ds[i]) * f;
  };
  // how far to its side of the line a car runs that is at c metres. m: how far the train is behind its last station, or before its first one
  const laneOf = (tr, t, c, m = beyond(tr, t)) => {
    const { dr, ds, l } = tr.p;
    return laneAt(LN[l], c) * (m ? side(tr, t, dr * (m > 0 ? c - ds.at(-1) : ds[0] - c)) : 1);
  };
  // which way it goes along the line at the moment
  const dirOf = (tr, t) => (turned(tr, t) ? -tr.p.dr : tr.p.dr);
  const nextStop = (tr, t) => {
    let i = 0;
    while (i < tr.p.a.length - 1 && tr.p.a[i] <= t - tr.t0) i++;
    return i;
  };
  // the trains to be seen, looked up again every two seconds: those on a trip, and those that have just ended one or are about to start one
  const refresh = () => {
    for (const d of [clock.day, clock.day - 1]) prepare(plan.tripsOf(plan.service(d)), N.lines);
    run.act = plan.running(clock.day, clock.t, (tr) => [tr.in.since - 3, tr.out.gone]);
    run.actT = clock.t;
    run.actDay = clock.day;
  };

  const inHall = (l, s) => {
    let v = 0;
    for (const h of K.below.halls) if (h.l == l) v = Math.max(v, Math.min(1, (K.below.HALL + 4 - Math.abs(s - l.L[h.c])) / 9));
    return Math.max(0, v);
  };
  function draw(inside) {
    const { x: cx, y: cy, z: cz } = cam.position;
    const nc = [0, 0];
    let np = 0;
    drawn.length = 0;
    for (const a of run.act) {
      const { tr, off } = a,
        t = clock.t + off;
      if (t < tr.in.since || t >= tr.out.gone) continue;
      const l = LN[tr.line],
        s = where(tr, t),
        dr = tr.p.dr,
        m = beyond(tr, t),
        rear = turned(tr, t) ? 0 : 5; // the end with the red lights
      at(l, s, o1);
      const x = o1.x,
        y = o1.y,
        z = o1.z,
        q = Math.hypot(x - cx, y - cy, z - cz),
        mine = cs.follow && cs.follow.tr == tr,
        yours = mine || sel.mine.has(tr);
      soften(l, o1);
      const reach = Math.max(5200, view.d * 2.6),
        far =
          mine && y < -3 && view.d > 260
            ? 1
            : Math.max(0, Math.min(1, (q - 2600) / 1200)) *
              Math.max(0, Math.min(1, ((reach - q) / reach) * 3)) *
              (m && !yours ? Math.max(0, 1 - Math.abs(m) / 130) : 1); // on the turning track only from close by
      const dot = far > 0 && np < pill.n && !(cs.follow && view.d < 2000 && !mine && y < 0); // seen as a capsule
      // on: it can still be asked where it goes, when it is to be seen
      drawn.push({ a, x: o1.x, y, z: o1.z, l, s, on: m <= 0 && ((dot && far > 0.3) || (q < 3600 && y < MOUTH == !!inside)) });
      if (dot) {
        soften(l, at(l, s + dr * 40, o2));
        const dx = o2.x - o1.x,
          dz = o2.z - o1.z,
          m = Math.hypot(dx, dz) || 1,
          big = (yours ? 1.3 : sel.routeR.length ? 0.7 : 0.95) * Math.max(0.62, Math.min(1, 1.3 - view.d / 95000));
        pill.A.array.set([o1.x, 13, o1.z, big * (small ? 1.15 : 1)], np * 4);
        pill.D.array.set(
          [
            dx / m,
            dz / m,
            far * (sel.routeR.length && !yours ? (sel.routeLines.has(tr.line) ? 0.75 : 0.3) : 1),
            yours ? 0 : -2.4,
          ],
          np * 4,
        );
        pill.C.array.set([l.c.r, l.c.g, l.c.b, yours ? 1 : 0], np * 4);
        np++;
      }
      if (q > 4200) continue;
      const [open, stop] = q < 700 ? doors(tr, t) : [0, 0],
        inner = open && l.isles.includes(l.st[tr.p.s[stop]]) ? 1 : -1; // the platform is outside the tracks, or between them
      const k = Math.max(1, Math.min(2.6, q / 1500));
      for (let i = 0; i < 6; i++) {
        if (mine && cs.cab > 0.5 && i < 1) continue;
        const c = s + dr * (2.5 - i) * CAR * k,
          e = CAR * 0.33 * k;
        at(l, c + dr * e, o2);
        at(l, c - dr * e, o1);
        if (inside ? Math.min(o1.y, o2.y) > 0 : Math.max(o1.y, o2.y) < MOUTH) continue;
        let dx = o2.x - o1.x,
          dz = o2.z - o1.z;
        const dy = o2.y - o1.y,
          n = Math.hypot(dx, dz) || 1,
          u = laneOf(tr, t, c, m) * k,
          turn = m || l.isles.length ? (laneOf(tr, t, c + dr * e, m) - laneOf(tr, t, c - dr * e, m)) / n : 0;
        if (turn) {
          const x = dx + dz * turn;
          dz -= dx * turn;
          dx = x;
        }
        const end = i == 0 || i == 5 ? 1 : 0,
          o = cars[end];
        if (nc[end] >= MAXC) continue;
        const f = i == 5 ? Math.PI : 0;
        QT.setFromAxisAngle(UP, Math.atan2(-dz, dx) + f);
        if (Math.abs(dy) > 0.05) QT.multiply(QZ.setFromAxisAngle(ZAX, Math.atan2(dy, n) * (f ? -1 : 1)));
        M4.compose(
          V3.set((o1.x + o2.x) / 2 + (dz / n) * u, (o1.y + o2.y) / 2 + 0.22, (o1.z + o2.z) / 2 - (dx / n) * u),
          QT,
          S3.set(k, k, k),
        );
        o.setMatrixAt(nc[end], M4);
        o.geometry.attributes.aL.setXYZ(nc[end], l.c.r, l.c.g, l.c.b);
        o.geometry.attributes.aS.setXYZW(
          nc[end],
          c,
          dr * (f ? -1 : 1),
          (inside ? Math.min(0.98, inHall(l, c)) : 0) + (i == rear ? 2 : 0),
          open * inner * (f ? -1 : 1),
        );
        nc[end]++;
      }
    }
    cars.forEach((o, i) => {
      o.count = nc[i];
      o.visible = nc[i] > 0;
      o.instanceMatrix.needsUpdate = true;
      o.geometry.attributes.aL.needsUpdate = true;
      o.geometry.attributes.aS.needsUpdate = true;
    });
    pill.g.instanceCount = np;
    pill.o.visible = np > 0;
    pill.A.needsUpdate = pill.D.needsUpdate = pill.C.needsUpdate = true;
  }
  Object.assign(K, { CAR, where, laneOf, dirOf, nextStop, stopTimes, drawn, carU });
  return {
    draw,
    drawn,
    carU,
    get act() {
      return run.act;
    },
    // for the panel: where a train is going, its next stop, and when it gets there
    info(a) {
      const t = clock.t + a.off,
        i = nextStop(a.tr, t),
        p = a.tr.p,
        j = Math.max(0, i - 1),
        there = t >= a.tr.t1, // at the last station
        ready = !i && t >= a.tr.t0 - READY; // at the first one
      return {
        line: a.tr.line,
        to: plan.S[p.s.at(-1)],
        i,
        next: plan.S[p.s[i]],
        at: there
          ? plan.S[p.s.at(-1)]
          : ready || (i > 0 && t >= a.tr.t0 + p.a[j] && t <= a.tr.t0 + p.d[j])
            ? plan.S[p.s[j]]
            : null,
        eta: Math.max(0, a.tr.t0 + (i ? p.a[i] : -READY) - t),
        under: at(LN[a.tr.line], where(a.tr, t), o1).y < -3,
        ended: t >= (a.tr.out?.at ?? Infinity), // the doors have closed, and it rolls to the turning track
        then: a.tr.out?.next && { tr: a.tr.out.next, off: a.off }, // the trip it comes back on
      };
    },
    // after the clock was moved by hand
    stale() {
      run.actT = -1e9;
    },
    update() {
      if (Math.abs(clock.t - run.actT) > 2 || clock.day != run.actDay) refresh();
    },
  };
}
