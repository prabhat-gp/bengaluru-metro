import * as T from 'three';

/* Sun, sky and haze for a day and time in Bengaluru. */
export function makeLight(K) {
  const { U, mat, add, lin, cam } = K,
    V3 = new T.Vector3(),
    L = { mode: 'auto', alt: 40, shown: null };

  K.skyMesh = add(
    new T.PlaneGeometry(2, 2),
    mat(
      `varying vec3 v;uniform mat4 uInv;void main(){vec4 p=uInv*vec4(position.xy,1.,1.);v=p.xyz/p.w-uCam;gl_Position=vec4(position.xy,1.,1.);}`,
      `varying vec3 v;void main(){vec3 d=normalize(v);vec3 c=skyAt(d);if(d.y>.008){vec2 p=d.xz/(d.y+.10)*vec2(.55,1.)+uTime*.0012;float n=nf(p*1.4)*.62+nf(p*4.1+3.)*.38;float cl=smoothstep(.45,.66,n)*smoothstep(.008,.10,d.y);vec3 lc=mix(uFog*1.05+uSunC*.12,uFog*.8,smoothstep(.6,.8,n)*.5);c=mix(c,lc,cl*mix(.78,.35,uNight));}
     c+=uSunC*smoothstep(.99935,.9998,dot(d,uSun))*2.*(1.-uNight);if(uNight>.4&&d.y>.05){vec2 q=floor(d.xz/(d.y+.25)*210.);c+=vec3(.8,.85,1.)*step(.9975,h21(q))*h21(q+3.)*(uNight-.4)*smoothstep(.05,.5,d.y);}
     gl_FragColor=vec4(tone(c)+(h21(gl_FragCoord.xy)-.5)/255.,1.);}`,
      { depthTest: false, depthWrite: false },
      { uInv: { value: new T.Matrix4() } },
    ),
    -10,
  );

  const sunAt = (day, t) => {
    const n = Math.floor((day * 864e5 - Date.UTC(new Date(day * 864e5).getUTCFullYear(), 0, 1)) / 864e5) + 1,
      rd = Math.PI / 180,
      b = (((n - 81) * 360) / 365) * rd,
      eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b),
      h = (t / 3600 + eq / 60 - 0.327 - 12) * 15 * rd,
      de = -23.44 * Math.cos((((n + 10) * 360) / 365) * rd) * rd,
      la = 12.97 * rd,
      s = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(h),
      al = Math.asin(s);
    let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(de) - s * Math.sin(la)) / (Math.cos(al) * Math.cos(la)))));
    if (h > 0) az = 2 * Math.PI - az;
    return [al / rd, az];
  };
  const KEY = [
    [-14, '#4a5f9c', 0.46, '#16244c', '#2b3557', 1],
    [-5, '#5f72a8', 0.46, '#2b4273', '#676c86', 0.92],
    [0, '#ff9f6e', 0.46, '#6c8bb2', '#d2b29c', 0.36],
    [7, '#ffb87c', 1.6, '#7397bf', '#dcc6ae', 0.03],
    [18, '#ffdfba', 2.35, '#6496cd', '#cbd0d2', 0],
    [45, '#fff3e2', 2.45, '#5690d0', '#c6d2dc', 0],
    [90, '#fff8ee', 2.5, '#528dd0', '#c6d4e0', 0],
  ].map((k) => [k[0], lin(k[1]).multiplyScalar(k[2]), lin(k[3]), lin(k[4]), k[5]]);
  // the eye opens when the sun is low, more so when it looks down and sees no bright sky: height of the sun, how much brighter things look
  const EYE = [
    [-14, 1],
    [-6, 1.22],
    [0, 1.62],
    [6, 1.55],
    [14, 1.24],
    [26, 1],
  ];
  const eye = (alt) => {
    let i = 0;
    while (i < EYE.length - 2 && EYE[i + 1][0] < alt) i++;
    const [a, b] = [EYE[i], EYE[i + 1]];
    return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0])));
  };
  const light = (dt, clock) => {
    const s =
      L.mode == 'auto' ? sunAt(clock.day, clock.t) : L.mode == 'day' ? [30, 4.05] : L.mode == 'dusk' ? [5, 4.3] : [-14, 4.4];
    if (!L.shown) L.shown = [...s];
    const k = Math.min(1, dt * 2.2);
    L.shown[0] += (s[0] - L.shown[0]) * k;
    L.shown[1] += Math.atan2(Math.sin(s[1] - L.shown[1]), Math.cos(s[1] - L.shown[1])) * k;
    L.alt = L.shown[0];
    let i = 0;
    while (i < KEY.length - 2 && KEY[i + 1][0] < L.alt) i++;
    const [a, b] = [KEY[i], KEY[i + 1]],
      t = Math.max(0, Math.min(1, (L.alt - a[0]) / (b[0] - a[0])));
    U.uSunC.value.copy(a[1]).lerp(b[1], t);
    U.uSky.value.copy(a[2]).lerp(b[2], t);
    U.uFog.value.copy(a[3]).lerp(b[3], t);
    const n = (U.uNight.value = a[4] + (b[4] - a[4]) * t),
      lo = Math.max(0, Math.min(1, L.alt / 14));
    U.uSh.value = lo * lo * (3 - 2 * lo) * (1 - n);
    const e = (Math.max(L.alt, 15) * Math.PI) / 180;
    U.uSun.value.set(Math.sin(L.shown[1]) * Math.cos(e), Math.sin(e), -Math.cos(L.shown[1]) * Math.cos(e));
    if (n > 0.6) U.uSun.value.lerp(V3.set(-0.35, 0.8, 0.5), (n - 0.6) / 0.4).normalize();
    cam.getWorldDirection(V3);
    U.uEye.value = 1 + (eye(L.alt) - 1) * (0.45 + 0.55 * Math.max(0, Math.min(1, (-V3.y - 0.2) / 0.45)));
    // from high up it is a map: keep its colours plain, whatever the evening light does down below
    let m = Math.max(0, Math.min(1, (cam.position.y - 4000) / 12000));
    m = m * m * (3 - 2 * m) * 0.85 * (1 - n);
    if (m > 0) {
      U.uSunC.value.lerp(KEY[5][1], m);
      U.uSky.value.lerp(KEY[5][2], m);
      U.uFog.value.lerp(KEY[5][3], m);
    }
  };

  return Object.assign(L, { sunAt, update: light });
}
