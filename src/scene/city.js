import * as T from 'three';
import { makeTraffic } from './traffic.js';
import { ROOM, SHADE } from './landmarks.js';

/* The city around the metro: streets, buildings and trees. far.bin holds the large buildings of the whole city.
   Detailed 2 km blocks are fetched only around the place being looked at. */
export function makeCity(K) {
  const { U, B, Q, mat, paint, add, f32, TX, data, shOpt, shFrag } = K,
    CELL = 1000,
    GX = 16,
    GZ = 12,
    GW = 36,
    GH = 32;
  const L_ = `vec3 L=(uSunC*max(uSun.y,0.)+uSky*.8+uFog*.25)*uEye;`;

  const WID = [10.5, 10, 8.6, 7.4, 6.2, 4.4, 3.2]; // half the roadway of each class is WID/2 for one-way, full for two-way main roads
  const roadM = mat(
    `attribute vec4 aU;varying vec3 w;varying vec4 u;void main(){w=vec3(position.x,0.,position.y);u=aU*vec4(.01,.1,.01,1.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);UNDER}`,
    `varying vec3 w;varying vec4 u;void main(){float d=distance(w,uCam),x=u.x,h=u.z,k=1.-smoothstep(220.,800.,d),main=step(u.w,4.5);float g=n1(w.xz*.55),e=nf(w.xz*.045);
     vec3 c=mix(vec3(.085,.078,.068),vec3(.060,.060,.062),main)*(.66+.42*g+.42*e);float ax=abs(x),aa=max(fwidth(x),.04);
     float walk=main*smoothstep(h-1.7,h-1.7+aa,ax);c=mix(c,vec3(.155,.142,.122)*(.7+.5*g),walk*.85);c*=1.-.45*main*k*(1.-smoothstep(.0,.16+aa,abs(ax-h+1.7)));
     float lane=abs(fract(x/3.3+.5)-.5)*3.3,dash=step(.55,fract(u.y/9.));c=mix(c,vec3(.42),k*main*dash*(1.-smoothstep(.06,.06+aa,lane))*step(ax,h-2.6)*.75);c=mix(c,vec3(.46,.40,.16),k*main*(1.-smoothstep(.07,.07+aa,abs(ax-h+2.1)))*.6);
     ${L_}c*=L;float lp=length(vec2(fract(u.y/34.)-.5,(ax-h+1.)/34.))*34.;c+=vec3(1.,.62,.28)*uNight*(main*.20*exp(-lp*lp*.012)+.035);
     gl_FragColor=vec4(done(c,w),(1.-smoothstep(1700.,4600.,d))*(1.-smoothstep(h-.25,h,ax)*.6)*.95);}`,
    { ...paint, extensions: { derivatives: true } },
  );
  /* ---------- buildings: one box drawn many times. Only the two walls facing you and the roof are drawn ---------- */
  const geo = (p, n, i) => ({ p: f32(p, 3), n: f32(n, 3), i });
  const wallBox = geo(
    [
      0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0.5, 0.5, 1, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0.5, -0.5, 1, 0.5, -0.5, 1, -0.5,
      0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5,
    ],
    [...Array(4).fill([1, 0, 0]), ...Array(4).fill([0, 0, 1]), ...Array(4).fill([0, 1, 0])].flat(),
    [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11],
  );
  const shHex = geo(
    [-1, -1, 0, 1, -1, 0, 1, -1, 1, 1, 1, 1, -1, 1, 1, -1, 1, 0],
    Array(18).fill(0),
    [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5],
  );
  const SIZE = `attribute vec2 aP;attribute vec4 aS;`,
    DIM = `float W=aS.x*aS.x*160.,D=aS.y*aS.y*160.,H=aS.w*aS.w*200.,an=aS.z*3.12932,c=cos(an),s=sin(an);`;
  const HIDE = `uniform sampler2D tNear;`,
    HID = `if(texture2D(tNear,(floor(aP/1000.)+vec2(${GX}.5,${GZ}.5))/vec2(${GW}.,${GH}.)).r>.5){gl_Position=vec4(2.,2.,2.,1.);return;}`;
  const nearA = new Uint8Array(GW * GH),
    nearT = new T.DataTexture(nearA, GW, GH, T.RedFormat);
  nearT.unpackAlignment = 1;
  nearT.needsUpdate = true;
  const nearU = { tNear: { value: nearT } };
  const bldV = (far) =>
    SIZE +
    (far ? HIDE : '') +
    `varying vec3 w,nn,uv0;flat varying vec4 vI;flat varying vec3 vT;flat varying vec4 vR;flat varying float vF;
    vec3 wallc(float r){return r<.32?vec3(.94,.89,.78):r<.54?vec3(.96,.95,.92):r<.63?vec3(.95,.86,.62):r<.70?vec3(.93,.75,.60):r<.76?vec3(.79,.87,.72):r<.82?vec3(.75,.84,.90):r<.88?vec3(.91,.73,.70):r<.95?vec3(.74,.74,.72):vec3(.76,.44,.31);}
    vec3 roofc(float r){return r<.80?vec3(.84,.82,.785)*(.66+r*.52):r<.865?vec3(.64,.44,.36):r<.895?vec3(.50,.62,.71):r<.91?vec3(.52,.60,.53):vec3(1.06,1.055,1.03);}
    void main(){${far ? HID : ''}${DIM}vec2 rc=uCam.xz-aP,lc=vec2(rc.x*c+rc.y*s,-rc.x*s+rc.y*c),sg=vec2(lc.x<0.?-1.:1.,lc.y<0.?-1.:1.);
     vec3 p=vec3(position.x*W*sg.x,position.y*H,position.z*D*sg.y);w=vec3(aP.x+p.x*c-p.z*s,p.y,aP.y+p.x*s+p.z*c);vec3 m=vec3(normal.x*sg.x,normal.y,normal.z*sg.y);nn=vec3(m.x*c-m.z*s,m.y,m.x*s+m.z*c);
     float a=h21(aP*.37),b=h21(aP.yx*.71+3.),ar=W*D,l;bool shed=ar>650.&&H<12.&&b>.3;
     l=shed?10.:ar>1500.&&H>13.?(a<.34?6.:a<.46?7.:a<.56?8.:a<.80?4.:3.):H<15.?floor(a*3.999):H<30.?(a<.28?3.:a<.66?4.:a<.82?6.:a<.94?5.:7.):(a<.36?5.:a<.62?4.:a<.78?7.:a<.9?8.:6.);
     bool wx=normal.x>.5;float len=wx?D:W,t=wx?position.z+.5:position.x+.5;uv0=normal.y>.5?vec3(p.x,p.z,0.):vec3(t*max(1.,floor(len/3.3+.5))+floor(a*61.),p.y,0.);
     vI=vec4(l,a,b,H);vF=max(1.,floor((H-.7)/3.2+.5));vec2 q=vec2(uSun.x*c+uSun.z*s,-uSun.x*s+uSun.z*c)/max(uSun.y,.2);vR=vec4(W*.5,D*.5,q);
     if(normal.y>.5){float r=h21(aP*.53+1.);vT=shed?(r<.62?vec3(.88,.90,.91):r<.82?vec3(.62,.71,.78):vec3(.60,.47,.41)):H>16.||ar>400.?roofc(r*.74):roofc(r);}
     else vT=(l>4.5&&l<9.5?mix(vec3(.93,.93,.91),wallc(b),.25):wallc(b))*(.76+.24*a);
     gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const bldF = `precision highp sampler2DArray;varying vec3 w,nn,uv0;flat varying vec4 vI;flat varying vec3 vT;flat varying vec4 vR;flat varying float vF;uniform sampler2DArray tF;
    void main(){float d=distance(w,uCam),k=1.-smoothstep(500.,1700.,d);vec3 v=(w-uCam)/d,n=nn,c;
     if(nn.y>.5){vec2 q=uv0.xy;vec4 t=texture(tF,vec3(q/12.8+vI.yz*5.,vI.x>9.5?12.:11.));c=t.rgb*t.rgb*vT*vT*(.72+.5*nf(w.xz*.05));
       vec2 e=vR.xy-abs(q),es=vR.xy-q*sign(vR.zw),l=abs(vR.zw)*.95;float rim=1.-smoothstep(.22,.32,min(e.x,e.y)),sh=max(1.-smoothstep(l.x,l.x+.3,es.x),1.-smoothstep(l.y,l.y+.3,es.y));float fr=vI.x>9.5?0.:k;
       c=mix(c,vT*vT*.8,rim*fr*.6);c=lit(c,n,1.-.35*sh*fr*(1.-rim),1.-sh*fr*(1.-rim)*.9);}
     else{float y=uv0.y,fl=min(y/3.2,vF-.015),u=uv0.x;vec2 id=vec2(floor(u),floor(fl));vec4 t;bool shop=y<3.2&&vI.x<6.5&&fract(vI.z*17.)<.42;
       if(shop)t=texture(tF,vec3(u*.25,(y/3.2+floor(vI.y*31.))*.25,9.));else t=texture(tF,vec3(u*.25,(fl+floor(vI.z*13.))*.25,vI.x));
       float gl=clamp(1.-t.a*2.4,0.,1.),wk=clamp(t.a*2.-1.,0.,1.);vec3 a=t.rgb*t.rgb*mix(vec3(1.),vT*vT,wk);a*=.84+.30*nf(vec2(u*.6+vI.y*9.,y*.10));
       float so=mix(.16,1.,smoothstep(.5,8.5,y+nf(w.xz*.02)*5.-1.)),ao=mix(.42,1.,smoothstep(0.,11.,y));c=lit(a,n,ao,so);
       if(gl>.01){vec3 r=reflect(v,n);float f=.10+.75*pow(1.-max(dot(-v,n),0.),3.),big=step(6.5,vI.x)*step(vI.x,8.5);vec3 e=skyAt(vec3(r.x,abs(r.y)*.6+.02,r.z));e=mix(e,vec3(dot(e,vec3(.3,.4,.3))),.42);vec3 g=mix(c*.55,e*mix(.55,.70,big),clamp(f+big*.20,0.,1.))+uSunC*pow(max(dot(r,uSun),0.),60.)*.8*so;c=mix(c,g,gl);}
       if(uNight>.01){bool off=vI.x>5.5&&vI.x<8.5;float o=h21((off?vec2(floor(id.x/7.),id.y):id)+vI.yz*37.),on=step(.56,o)*(off?.75+.35*h21(id):1.);vec3 li=off?mix(vec3(1.,.80,.55),vec3(.80,.90,1.),step(.45,fract(vI.y*23.)))*.8:o>.93?vec3(.62,.78,1.):o>.80?vec3(1.,.92,.78):vec3(1.,.66,.33);if(shop)c+=t.rgb*t.rgb*vec3(1.,.86,.66)*uNight*(t.a<.4?1.25:.12);else c+=li*on*gl*uNight*(.42+.4*t.r);c+=a*vec3(1.,.62,.32)*uNight*(.44*exp(-y*.13)+.05);}}
     gl_FragColor=vec4(paper(done(c,w),nn.y>.5?vec3(.905,.885,.845):vec3(.80,.78,.735)+.07*max(dot(nn,uSun),0.),w),1.);}`;
  const fac = { tF: { value: TX.facades() } },
    bldM = mat(bldV(0), bldF, { side: T.DoubleSide }, { ...fac }),
    bldFarM = mat(bldV(1), bldF, { side: T.DoubleSide }, { ...fac, ...nearU });
  const shV = (far) =>
    SIZE +
    (far ? HIDE : '') +
    `varying vec3 w;void main(){${far ? HID : ''}${DIM}vec2 q=-uSun.xz/uSun.y,l=vec2(q.x*c+q.y*s,-q.x*s+q.y*c),g=vec2(l.x<0.?-1.:1.,l.y<0.?-1.:1.),p=position.xy*g*vec2(W,D)*.5+l*H*position.z;w=vec3(aP.x+p.x*c-p.y*s,0.,aP.y+p.x*s+p.y*c);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);UNDER}`;
  const shM = mat(shV(0), shFrag, shOpt),
    shFarM = mat(shV(1), shFrag, shOpt, nearU);
  // stair room and water tank on the roofs close by
  const topG = (() => {
    const P = [],
      N = [],
      C = [],
      put = (g, id) => {
        g = g.toNonIndexed();
        P.push(...g.attributes.position.array);
        N.push(...g.attributes.normal.array);
        for (let i = 0; i < g.attributes.position.count; i++) C.push(id);
      };
    const b = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    b.setIndex([...b.index.array].filter((_, i) => i < 18 || i >= 24));
    put(b, 0);
    put(new T.CylinderGeometry(0.62, 0.66, 1.3, 7, 1, true).translate(0, 0.65, 0), 1);
    put(new T.CircleGeometry(0.62, 7).rotateX(-Math.PI / 2).translate(0, 1.3, 0), 1);
    for (const i of [0, 1, 2]) put(new T.PlaneGeometry(6, 1.7).rotateX(-1.25).translate(0, 0.75, i * 2.5 - 2.5), 2);
    for (const i of [0, 1]) {
      const q = b.clone();
      q.scale(2.2, 1.5, 1.5).translate(i * 3.2 - 1.6, 0, 0);
      put(q, 3);
    }
    return { p: f32(P, 3), n: f32(N, 3), c: f32(C, 1) };
  })();
  const topM = mat(
    SIZE +
      `attribute float aI;varying vec3 w,nn,c0;void main(){${DIM}float a=h21(aP*.37),b=h21(aP.yx*.71+3.),f=fract(a*19.);if(min(W,D)<6.||W*D>650.&&H<12.&&b>.3||f<.12||aI>1.5&&(min(W,D)<13.||aI<2.5&&f>.62||aI>2.5&&f<.4)){gl_Position=vec4(2.,2.,2.,1.);return;}
     float k=H>30.?2.1:1.;vec3 R=vec3(min(W*.42,3.3),2.5,min(D*.42,2.8))*k,g=vec3(a<.5?-1.:1.,0.,b<.5?-1.:1.),o=vec3(g.x*(W*.5-R.x*.5-.3),H-.75,g.z*(D*.5-R.z*.5-.3)),p=aI>1.5?position+vec3(g.x*W*.12*(aI>2.5?-2.1:1.),H-.75,g.z*D*(aI>2.5?.2:-.14)):aI<.5?position*R+o:fract(a*7.)<.5?position*k+o+vec3(0.,R.y,0.):position+vec3(-g.x*(W*.5-1.5),H-.3,g.z*(D*.5-1.5));
     c0=aI>2.5?vec3(.52,.53,.53):aI>1.5?vec3(.018,.028,.062):aI<.5?vec3(.47,.44,.385)*(.7+.5*b):f<.8?vec3(.018):f<.92?vec3(.62):vec3(.05,.13,.36);w=vec3(aP.x+p.x*c-p.z*s,p.y,aP.y+p.x*s+p.z*c);nn=vec3(normal.x*c-normal.z*s,normal.y,normal.x*s+normal.z*c);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    `varying vec3 w,nn,c0;void main(){vec3 n=normalize(nn),c=lit(c0*(.8+.35*nf(w.xz*.3+w.y)),n,.85,1.);gl_FragColor=vec4(done(c,w),1.);}`,
    { side: T.DoubleSide },
  );

  /* ---------- trees: flat pictures that always face you, shaded as if round ---------- */
  const treeQ = geo([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], Array(12).fill(0), [0, 1, 2, 0, 2, 3]);
  const TV = `attribute vec2 aP;attribute vec4 aK;uniform float uGrow;float asp(float k){return k<.5?1.08:k<1.5?1.55:k<2.5?.62:k<3.5?.98:k<4.5?1.4:k<5.5?1.15:1.7;}`;
  const treeM = mat(
    TV +
      `varying vec2 u,q;varying vec3 w,nr,nu,nc;varying float vh;flat varying vec2 kr;void main(){float k=floor(aK.x*255.+.5),h=aK.y*25.5*uGrow*(1.-smoothstep(.3,.95,uMap))*(1.08+.5*smoothstep(500.,2600.,distance(uCam,vec3(aP.x,0.,aP.y))));if((k==4.||k==5.)&&aK.z>.42)k=0.;kr=vec2(k,aK.z);vec2 t=normalize(aP-uCam.xz);nr=vec3(-t.y,0.,t.x);float tilt=smoothstep(.25,2.2,uCam.y/length(uCam.xz-aP));nu=normalize(vec3(0.,1.,0.)+vec3(t.x,0.,t.y)*tilt*1.1);nc=normalize(cross(nr,nu));if(dot(nc,uCam-vec3(aP.x,0.,aP.y))<0.)nc=-nc;
     float x=position.x*(aK.z>.5?-1.:1.);q=vec2(position.x*2.,position.y*2.-1.);vh=position.y;u=vec2((x+.5+mod(k==0.&&aK.z>.66?7.:k,4.))*.25,(position.y+(k>3.5||k==0.&&aK.z>.66?0.:1.))*.5);w=vec3(aP.x,-.2,aP.y)+(nr*position.x*asp(k)+nu*position.y)*h;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    `varying vec2 u,q;varying vec3 w,nr,nu,nc;varying float vh;flat varying vec2 kr;uniform sampler2D tL;void main(){vec4 t=texture2D(tL,u);float d=distance(w,uCam);if(t.a<mix(.5,.3,smoothstep(200.,900.,d)))discard;float k=kr.x,r=kr.y,cy=k<.5?.1:k<1.5?.28:k<2.5?.05:k<3.5?.35:k<4.5?.2:k<5.5?.15:-.4;vec2 e=vec2(q.x,(q.y-cy)*1.25);float z=sqrt(max(0.,1.-min(dot(e,e),1.)));vec3 n=normalize(nr*e.x+nu*e.y+nc*(z+.25));
     vec3 a=k<.5?mix(vec3(.030,.054,.019),vec3(.054,.074,.024),r):k<1.5?mix(vec3(.028,.049,.019),vec3(.047,.066,.024),r):k<2.5?vec3(.025,.045,.025)*(.8+.6*r):k<3.5?mix(vec3(.034,.060,.020),vec3(.052,.076,.026),r):k<4.5?mix(vec3(.055,.080,.022),vec3(.34,.085,.030),step(.42,fract(t.r*7.+r))):k<5.5?mix(vec3(.07,.09,.03),vec3(.42,.21,.28),step(.34,fract(t.r*5.+r))):vec3(.050,.080,.022)*(.8+.7*r);
     float lf=t.g/max(t.a,.01),g=t.r/max(t.a,.01);g*=g;a=mix(vec3(.075,.058,.042),a,step(.5,lf));float df=clamp(dot(n,uSun)*.82+.24,0.,1.);
     vec3 c=a*(g*2.7+.16)*(uSunC*max(df,.16)*1.05+(uSky*.95+uFog*.5)*(.5+.5*vh))*uEye;c+=a*vec3(1.,.66,.36)*uNight*(1.5*(1.-vh)*(1.-vh)+.25);gl_FragColor=vec4(done(c,w),1.);}`,
    { side: T.DoubleSide },
    { tL: { value: TX.trees() }, uGrow: { value: 1 } },
  );
  const treeSh = mat(
    TV +
      `varying vec2 u;varying vec3 w;void main(){float k=floor(aK.x*255.+.5),h=aK.y*25.5*uGrow*(1.-smoothstep(.3,.95,uMap));u=position.xy-vec2(0.,.5);vec2 s=-uSun.xz/uSun.y,dir=normalize(s),p=aP+s*h*(k>5.5?.2:.62)+dir*u.y*h*(.7+.5*length(s))+vec2(-dir.y,dir.x)*u.x*h*asp(k)*.95;w=vec3(p.x,0.,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);UNDER}`,
    `varying vec2 u;varying vec3 w;void main(){float r=length(u)*2.+(n1(w.xz*.6)-.5)*.55,d=distance(w,uCam),a=(1.-smoothstep(.50,1.05,r))*(1.-smoothstep(1500.,3000.,d))*uSh;gl_FragColor=vec4(mix(vec3(1.),vec3(.50,.55,.64),a),1.);}`,
    { ...paint, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor },
    { uGrow: { value: 1 } },
  );

  const inst = (g, attrs, m, order) => {
    const o = new T.InstancedBufferGeometry();
    o.setAttribute('position', g.p);
    if (g.n) o.setAttribute('normal', g.n);
    if (g.c) o.setAttribute('aI', g.c);
    if (g.i) o.setIndex(g.i);
    for (const k in attrs) o.setAttribute(k, attrs[k]);
    o.instanceCount = 0;
    const e = add(o, m, order);
    e.visible = false;
    return e;
  };
  const IA = (a, n, norm) => new T.InstancedBufferAttribute(a, n, norm),
    taken = (x, z) => ROOM.some(([a, b, c, d]) => x > a && x < b && z > c && z < d); // a landmark stands here

  /* ---------- whole city, large buildings only, in 4 km squares ---------- */
  const farSets = [];
  {
    const a = data.far,
      n = a.length / 8,
      v = new DataView(a.buffer, a.byteOffset),
      by = new Map();
    for (let i = 0; i < n; i++) {
      const x = v.getInt16(i * 8, true),
        z = v.getInt16(i * 8 + 2, true),
        k = Math.floor((x + 16000) / 4000) * 100 + Math.floor((z + 12000) / 4000);
      if (taken(x, z)) continue;
      (by.get(k) || by.set(k, []).get(k)).push(i);
    }
    const big = (i) => a[i * 8 + 4] * a[i * 8 + 5] * a[i * 8 + 7]; // width, depth and height
    for (const [k, l] of by) {
      l.sort((i, j) => big(j) - big(i)); // slow devices draw only the first part of each list
      const p = new Float32Array(l.length * 2),
        s = new Uint8Array(l.length * 4);
      l.forEach((i, j) => {
        p[j * 2] = v.getInt16(i * 8, true);
        p[j * 2 + 1] = v.getInt16(i * 8 + 2, true);
        s.set(a.subarray(i * 8 + 4, i * 8 + 8), j * 4);
      });
      const A = { aP: IA(p, 2), aS: IA(s, 4, true) };
      farSets.push({
        x: Math.floor(k / 100) * 4000 - 14000,
        z: (k % 100) * 4000 - 10000,
        n: l.length,
        b: inst(wallBox, A, bldFarM, 20),
        s: inst(shHex, A, shFarM, 5),
      });
    }
  }

  {
    const s = new Uint8Array(
        SHADE.flatMap(([, , w, d, a, h]) =>
          [Math.sqrt(w / 160), Math.sqrt(d / 160), (((a % 3.14159) + 3.14159) % 3.14159) / 3.12932, Math.sqrt(h / 200)].map((v) =>
            Math.min(255, v * 255),
          ),
        ),
      ),
      o = inst(shHex, { aP: IA(new Float32Array(SHADE.flatMap((q) => q.slice(0, 2))), 2), aS: IA(s, 4, true) }, shM, 5);
    o.geometry.instanceCount = SHADE.length;
    o.visible = true;
  }

  /* ---------- detailed blocks, fetched when needed ---------- */
  const have = new Set(B.blocks),
    blocks = new Map(),
    cells = new Map(),
    queue = [];
  const info = { near: 0, trees: 0, cells: 0, waiting: 0 }; // waiting: blocks that are needed and not there yet
  let busy = 0,
    tick = 0;
  // a block is four squares of 1 km. Its first 48 bytes say how many buildings, bytes of road and trees each of them has
  const unpack = (name, buf) => {
    const a = new Uint8Array(buf),
      h = new Uint32Array(buf, 0, 12),
      [bx, bz] = name.split('_').map(Number);
    let o = 48;
    for (let i = 0; i < 4; i++) {
      const nb = h[i * 3],
        nr = h[i * 3 + 1],
        nt = h[i * 3 + 2];
      queue.push({ name, i: bx * 2 + (i & 1), j: bz * 2 + (i >> 1), a, ob: o, nb, or: o + nb * 7, nr, ot: o + nb * 7 + nr, nt });
      o += nb * 7 + nr + nt * 3;
    }
  };
  const fetchBlock = async (name) => {
    const b = { t: tick, cells: [] },
      stop = new AbortController(),
      late = setTimeout(() => stop.abort(), 30000);
    blocks.set(name, b);
    busy++;
    try {
      const r = await fetch(K.file(`city/${name}.bin`), { signal: stop.signal });
      if (!r.ok) throw new Error(r.status);
      unpack(name, await r.arrayBuffer());
    } catch {
      b.bad = 1; // no network: this square stays plain for now
      setTimeout(() => blocks.get(name) == b && blocks.delete(name), 10000);
    }
    clearTimeout(late);
    busy--;
  };
  const build = (c) => {
    const { a, i, j } = c,
      X = i * CELL,
      Z = j * CELL,
      e = { i, j, x: X + 500, z: Z + 500, nb: c.nb, nt: c.nt, name: c.name, o: [], roads: [] };
    if (c.nb) {
      const p = new Float32Array(c.nb * 2),
        s = new Uint8Array(c.nb * 4);
      for (let k = 0, q = c.ob; k < c.nb; k++, q += 7) {
        p[k * 2] = X + (a[q] | ((a[q + 1] & 15) << 8)) / 4;
        p[k * 2 + 1] = Z + ((a[q + 1] >> 4) | (a[q + 2] << 4)) / 4;
        if (taken(p[k * 2], p[k * 2 + 1])) continue; // stays a box of size 0
        s[k * 4] = a[q + 3];
        s[k * 4 + 1] = a[q + 4];
        s[k * 4 + 2] = a[q + 5];
        s[k * 4 + 3] = a[q + 6];
      }
      const A = { aP: IA(p, 2), aS: IA(s, 4, true) };
      e.b = inst(wallBox, A, bldM, 20);
      e.s = inst(shHex, A, shM, 5);
      e.top = inst(topG, A, topM, 21);
      e.P = p;
      e.S = s;
      e.o.push(e.b, e.s, e.top);
    }
    if (c.nt) {
      const p = new Float32Array(c.nt * 2),
        s = new Uint8Array(c.nt * 4);
      for (let k = 0, q = c.ot; k < c.nt; k++, q += 3) {
        const r = (k * 73 + a[q]) & 255;
        p[k * 2] = X + (a[q] + (r & 7) / 8) * 3.90625;
        p[k * 2 + 1] = Z + (a[q + 1] + ((r >> 3) & 7) / 8) * 3.90625;
        s[k * 4] = a[q + 2] >> 5;
        s[k * 4 + 1] = (3 + (a[q + 2] & 31) * 0.57) * 10;
        s[k * 4 + 2] = r;
      }
      const A = { aP: IA(p, 2), aK: IA(s, 4, true) };
      e.t = inst(treeQ, A, treeM, 22);
      e.ts = inst(treeQ, A, treeSh, 6);
      e.o.push(e.t, e.ts);
    }
    if (c.nr) {
      const v = new DataView(a.buffer),
        R = [],
        end = c.or + c.nr;
      for (let q = c.or; q < end;) {
        const f = a[q],
          n = a[q + 1];
        let x = v.getInt16(q + 2, true),
          z = v.getInt16(q + 4, true);
        q += 6;
        const p = [X + x, Z + z];
        for (let k = 1; k < n; k++, q += 2) {
          x += v.getInt8(q);
          z += v.getInt8(q + 1);
          p.push(X + x, Z + z);
        }
        R.push({ c: f & 127, one: f > 127, p });
      }
      R.sort((p, q) => q.c - p.c);
      let nv = 0,
        ni = 0;
      for (const r of R) {
        const n = r.p.length / 2;
        nv += n * 2;
        ni += (n - 1) * 6;
      }
      const P = new Float32Array(nv * 2),
        S = new Int16Array(nv * 4),
        I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let m = 0,
        t = 0;
      for (const r of R) {
        const p = r.p,
          n = p.length,
          main = r.c < 5,
          h = (WID[r.c] * (main && !r.one ? 1.55 : 1)) / 2 + (main ? 1.7 : 0);
        let L = 0;
        r.h = h;
        for (let k = 0; k < n; k += 2) {
          const u = Math.max(0, k - 2),
            d = Math.min(n - 2, k + 2),
            dx = p[d] - p[u],
            dz = p[d + 1] - p[u + 1],
            l = Math.hypot(dx, dz) || 1;
          if (k) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
          for (const s of [-1, 1]) {
            P[m * 2] = p[k] - (dz / l) * h * s;
            P[m * 2 + 1] = p[k + 1] + (dx / l) * h * s;
            S[m * 4] = h * s * 100;
            S[m * 4 + 1] = Math.min(32000, L * 10);
            S[m * 4 + 2] = h * 100;
            S[m * 4 + 3] = r.c;
            m++;
          }
          if (k) {
            I[t++] = m - 4;
            I[t++] = m - 3;
            I[t++] = m - 2;
            I[t++] = m - 3;
            I[t++] = m - 1;
            I[t++] = m - 2;
          }
        }
        r.L = L;
        if (L > 45 && r.c < 6 && (r.c < 5 || L > 90)) e.roads.push(r);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P, 2));
      g.setAttribute('aU', new T.BufferAttribute(S, 4));
      g.setIndex(new T.BufferAttribute(I, 1));
      e.r = add(g, roadM, 3);
      e.r.visible = false;
      e.o.push(e.r);
    }
    const b = blocks.get(c.name);
    if (!b) {
      e.o.forEach((m) => {
        K.scene.remove(m);
        m.geometry.dispose();
      });
      return;
    }
    b.cells.push(e);
    cells.set(i + ',' + j, e);
    nearA[(j + GZ) * GW + i + GX] = 255;
    nearT.needsUpdate = true;
  };
  const drop = (name) => {
    for (const e of blocks.get(name).cells) {
      e.o.forEach((m) => {
        K.scene.remove(m);
        m.geometry.dispose();
      });
      cells.delete(e.i + ',' + e.j);
      nearA[(e.j + GZ) * GW + e.i + GX] = 0;
    }
    nearT.needsUpdate = true;
    blocks.delete(name);
  };
  // ask for the blocks around a point, closest first. Answers how many of them are still missing
  const want = (x, z, r) => {
    let coming = 0;
    const l = [],
      n = Math.ceil(r / 2000),
      cx = Math.floor(x / 2000),
      cz = Math.floor(z / 2000);
    for (let i = cx - n; i <= cx + n; i++)
      for (let j = cz - n; j <= cz + n; j++) {
        const q = Math.hypot(
            Math.max(0, Math.abs(i * 2000 + 1000 - x) - 1000),
            Math.max(0, Math.abs(j * 2000 + 1000 - z) - 1000),
          ),
          k = i + '_' + j;
        if (q > r || !have.has(k)) continue;
        const b = blocks.get(k);
        if (b) {
          b.t = tick;
          if (b.cells.length < 4 && !b.bad) coming++;
        } else l.push([q, k]);
      }
    l.sort((a, b) => a[0] - b[0]);
    for (const [, k] of l) {
      if (busy >= 3) break;
      fetchBlock(k);
    }
    return coming + l.length;
  };
  // more blocks than may be kept: the one that was not needed for the longest time goes. Never one that is needed now, or it would be fetched again at once
  const tidy = () => {
    if (blocks.size <= Q.keep) return;
    let old = null;
    for (const [k, b] of blocks) if (b.cells.length && b.t < tick && (!old || b.t < blocks.get(old).t)) old = k;
    if (old) drop(old);
  };

  const cars = makeTraffic(K, cells);

  /* ---------- what to draw this frame ---------- */
  const sph = new T.Sphere(),
    order = [];
  let wantT = 0;
  function update(fr, view, now, dt, still) {
    const { x: cx, y: cy, z: cz } = K.cam.position,
      F = K.focus;
    if (queue.length) {
      const t0 = performance.now();
      do build(queue.shift());
      while (queue.length && still && performance.now() - t0 < 5);
    }
    if (now - wantT > 180) {
      wantT = now;
      tick++;
      info.waiting = 0;
      if (view.d < 9500) {
        info.waiting += want(F.x, F.z, Math.min(Q.radius, Math.max(1500, view.d * 1.15)));
        if (view.d < 4000) info.waiting += want((F.x + cx) / 2, (F.z + cz) / 2, 1500);
      }
      if (K.next && K.cs.fly) info.waiting += want(K.next.x, K.next.z, Math.min(Q.radius, 2200)); // not when a finger has stopped the flight
      tidy();
    }
    const vis = (x, z, r) => {
      sph.center.set(x, 30, z);
      sph.radius = r;
      return fr.intersectsSphere(sph);
    };
    for (const f of farSets) {
      const q = Math.hypot(f.x - cx, f.z - cz, cy),
        v = vis(f.x, f.z, 2900);
      f.b.visible = v && q < 42000;
      f.b.geometry.instanceCount = Q.low ? Math.ceil(f.n * 0.6) : f.n;
      f.s.visible = v && q < 7000 && U.uNight.value < 0.9;
      f.s.geometry.instanceCount = f.b.geometry.instanceCount;
    }
    order.length = 0;
    for (const e of cells.values()) {
      e.q = Math.hypot(Math.max(0, Math.abs(e.x - cx) - 500), Math.max(0, Math.abs(e.z - cz) - 500), cy * 0.8);
      e.v = vis(e.x, e.z, 740);
      if (e.v) order.push(e);
      else for (const m of e.o) m.visible = false;
    }
    order.sort((a, b) => a.q - b.q);
    let bud = Q.buildings,
      tb = U.uMap.value < 0.94 ? Q.trees : 0, // the drawn map shows parks and woods, not trees
      tops = Q.tops;
    info.near = info.trees = 0;
    info.cells = order.length;
    const sh = U.uNight.value < 0.9;
    for (const e of order) {
      const q = e.q;
      if (e.b) {
        const share = q < 700 ? 1 : Math.max(0.05, Math.pow(700 / q, 1.25)),
          n = Math.max(Math.min(bud, Math.ceil(e.nb * share)), Math.ceil(e.nb * 0.02));
        bud -= n;
        info.near += n;
        e.b.visible = n > 0;
        e.b.geometry.instanceCount = n;
        e.s.visible = n > 0 && sh && q < 4200;
        e.s.geometry.instanceCount = n;
        const m = q < 650 ? Math.min(tops, n) : 0;
        tops -= m;
        e.top.visible = m > 0;
        e.top.geometry.instanceCount = m;
      }
      if (e.t) {
        const n = Math.min(tb, q < 600 ? e.nt : q < 5200 ? Math.ceil(e.nt * Math.min(1, 600 / q)) : 0);
        tb -= n;
        info.trees += n;
        e.t.visible = n > 0;
        e.t.geometry.instanceCount = n;
        e.ts.visible = n > 0 && sh && q < 2200;
        e.ts.geometry.instanceCount = n;
      }
      if (e.r) e.r.visible = q < 4600;
    }
    cars(dt);
  }
  // tallest roof along a straight line; keeps the camera from hiding behind towers
  const blocked = (a, b) => {
    const n = 14,
      seen = new Set();
    let need = 0;
    for (let k = 2; k <= n; k++) {
      const t = k / n,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t,
        e = cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
      if (e && e.P) seen.add(e);
    }
    const dx = b.x - a.x,
      dz = b.z - a.z,
      L2 = dx * dx + dz * dz;
    if (L2 < 1) return 0;
    for (const e of seen) {
      const { P, S } = e;
      for (let i = 0; i < e.nb; i++) {
        const h = (S[i * 4 + 3] / 255) ** 2 * 200;
        if (h < 12) continue;
        const x = P[i * 2] - a.x,
          z = P[i * 2 + 1] - a.z,
          t = (x * dx + z * dz) / L2;
        if (t < 0.16 || t > 1) continue;
        const r = Math.max((S[i * 4] / 255) ** 2, (S[i * 4 + 1] / 255) ** 2) * 160 * 0.55 + 3;
        if (Math.abs(x * dz - z * dx) / Math.sqrt(L2) > r) continue;
        const y = a.y + (b.y - a.y) * t;
        if (h > y) need = Math.max(need, (h + 3 - a.y) / t);
      }
    }
    return need;
  };
  // for each camera: the share of the points it can see past the buildings, using their real outlines
  const sight = (pts, cams) => {
    const o = pts[pts.length >> 1],
      L = [];
    let R = 70;
    for (const c of cams) R = Math.max(R, Math.hypot(c.x - o.x, c.z - o.z) + 70);
    for (let i = Math.floor((o.x - R) / CELL); i <= Math.floor((o.x + R) / CELL); i++)
      for (let j = Math.floor((o.z - R) / CELL); j <= Math.floor((o.z + R) / CELL); j++) {
        const e = cells.get(i + ',' + j);
        if (!e || !e.P) continue;
        const { P, S } = e;
        for (let k = 0; k < e.nb; k++) {
          const x = P[k * 2],
            z = P[k * 2 + 1],
            h = (S[k * 4 + 3] / 255) ** 2 * 200;
          if (h < 5 || Math.abs(x - o.x) > R || Math.abs(z - o.z) > R) continue;
          const a = (S[k * 4 + 2] / 255) * 3.12932;
          L.push({
            x,
            z,
            h,
            w: (S[k * 4] / 255) ** 2 * 80 + 0.8,
            d: (S[k * 4 + 1] / 255) ** 2 * 80 + 0.8,
            c: Math.cos(a),
            s: Math.sin(a),
          });
        }
      }
    return cams.map((c) => {
      let n = 0;
      for (const p of pts) {
        let ok = 1;
        for (const b of L) {
          const X = p.x - b.x,
            Z = p.z - b.z,
            dX = c.x - p.x,
            dZ = c.z - p.z,
            x = X * b.c + Z * b.s,
            z = Z * b.c - X * b.s,
            dx = dX * b.c + dZ * b.s,
            dz = dZ * b.c - dX * b.s;
          let t0 = 0,
            t1 = 1;
          if (Math.abs(dx) < 1e-6) {
            if (Math.abs(x) > b.w) continue;
          } else {
            const u = (-b.w - x) / dx,
              v = (b.w - x) / dx;
            t0 = Math.max(t0, Math.min(u, v));
            t1 = Math.min(t1, Math.max(u, v));
          }
          if (t0 > t1) continue;
          if (Math.abs(dz) < 1e-6) {
            if (Math.abs(z) > b.d) continue;
          } else {
            const u = (-b.d - z) / dz,
              v = (b.d - z) / dz;
            t0 = Math.max(t0, Math.min(u, v));
            t1 = Math.min(t1, Math.max(u, v));
          }
          if (t0 > t1) continue;
          if (p.y + (c.y - p.y) * (c.y > p.y ? t0 : t1) < b.h) {
            ok = 0;
            break;
          }
        }
        n += ok;
      }
      return n / pts.length;
    });
  };
  return { update, want, blocked, sight, info, blocks, cells };
}
