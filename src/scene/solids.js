import * as T from 'three';

/* Building blocks for solid things: concrete, steel, stations, landmarks. A colour with red below 0 means "colour of the line". */
export function makeSolids(K) {
  const { N, COL, lin, f32, mat, add, paint, cam } = K,
    LK = Object.keys(N.lines),
    // the colour of line number aB.z, for any number of lines
    lineCol = LK.map((k, i) => (i < LK.length - 1 ? `aB.z<${i}.5?` : '') + `vec3(${lin(COL[k]).toArray()})`).join(':');
  const conc = [0.44, 0.43, 0.405],
    pale = [0.6, 0.585, 0.55],
    dark = [0.1, 0.098, 0.095],
    steel = [0.52, 0.54, 0.57],
    glassy = [0.03, 0.042, 0.05],
    LC = [-1, 0, 0];
  const merge = (parts) => {
    const P = [],
      Nn = [],
      C = [];
    for (const [g0, c, e = 0] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      for (const v of g.attributes.position.array) P.push(v);
      for (const v of g.attributes.normal.array) Nn.push(v);
      for (let i = 0; i < g.attributes.position.count; i++) C.push(...c, e);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', f32(P, 3));
    g.setAttribute('normal', f32(Nn, 3));
    g.setAttribute('aC', f32(C, 4));
    return g;
  };
  const B3 = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const solidF = `varying vec3 w,nn,c0;varying float em;void main(){vec3 n=normalize(nn);if(!gl_FrontFacing)n=-n;vec3 v=normalize(w-uCam);float gl=step(c0.r+c0.g+c0.b,.16)*step(em,.5);vec3 b=c0*(.80+.34*nf(w.xz*.22+w.y*.3));b*=1.-.22*(1.-abs(n.y))*nf(vec2((w.x+w.z)*.9,w.y*.07));
     vec3 c=lit(b,n,n.y<-.3?.55:.95,1.);vec3 r=reflect(v,n);c=mix(c,skyAt(vec3(r.x,abs(r.y),r.z)),gl*(.12+.6*pow(1.-max(dot(-v,n),0.),3.)));c+=c0*em*(.05+uNight*2.2)+vec3(1.,.80,.54)*uNight*(gl*.62+.20*c0);gl_FragColor=vec4(done(c,w),1.);}`;
  // placed copies: x, height, z and direction for each, plus the colour of the line. Points far below stand on the ground
  const placedV = `attribute vec4 aC;attribute vec4 aA;attribute vec4 aB;varying vec3 w,nn,c0;varying float em;void main(){vec3 p=position;float y=p.y<-40.?0.:p.y+aA.y;w=vec3(aA.x+p.x*aB.x-p.z*aB.y,y,aA.z+p.x*aB.y+p.z*aB.x);nn=vec3(normal.x*aB.x-normal.z*aB.y,normal.y,normal.x*aB.y+normal.z*aB.x);
     vec3 lc=${lineCol};c0=aC.r<0.?mix(lc,vec3(.18),.34)*.7:aC.rgb;em=aC.a;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const placedM = mat(placedV, solidF, { side: T.DoubleSide }),
    fr = K.fr,
    sph = K.sph;
  // list items: [x, y, z, cos, sin, line number]; only the near ones are sent to the graphics chip
  const placed = (geo, list, reach, order = 21, m0 = placedM) => {
    const g = new T.InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    if (geo.index) g.setIndex(geo.index);
    const n = list.length,
      A = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage),
      D = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aA', A);
    g.setAttribute('aB', D);
    const o = add(g, m0, order);
    return () => {
      let m = 0;
      const { x, y, z } = cam.position;
      if (y < reach)
        for (const q of list) {
          if (Math.hypot(q[0] - x, q[2] - z) > reach) continue;
          sph.center.set(q[0], q[1], q[2]);
          sph.radius = 80;
          if (!fr.intersectsSphere(sph)) continue;
          A.array.set([q[0], q[1], q[2], q[6] || 0], m * 4);
          D.array.set([q[3], q[4], q[5], 0], m * 4);
          m++;
        }
      g.instanceCount = m;
      o.visible = m > 0;
      A.needsUpdate = D.needsUpdate = true;
    };
  };

  // shadows on the ground, all in one tone even where they overlap
  const shOpt = {
    ...paint,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: T.NotEqualStencilFunc,
    stencilZPass: T.ReplaceStencilOp,
  };
  const shFrag = `varying vec3 w;void main(){float d=distance(w,uCam);gl_FragColor=vec4(tone(vec3(.004,.006,.012)),.66*(1.-smoothstep(2200.,5200.,d))*(1.-.85*uMap)*uSh);}`;
  Object.assign(K, { LK, conc, pale, dark, steel, glassy, LC, merge, B3, solidF, placedV, placedM, placed, shOpt, shFrag });
}
