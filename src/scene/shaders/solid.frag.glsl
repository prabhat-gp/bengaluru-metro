varying vec3 vWorld, vNormal, vColour;
varying float vGlow;
#ifdef STAIRS
varying float vStairs;
#endif
#ifdef STATION
varying vec3 vPoint;
#endif

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vWorld - uCamera);
  float glass = step(vColour.r + vColour.g + vColour.b, 0.16) * step(vGlow, 0.5);
  vec3 base = vColour * (0.8 + 0.34 * fractalNoise(vWorld.xz * 0.22 + vWorld.y * 0.3));
  base *= 1.0 - 0.22 * (1.0 - abs(n.y)) * fractalNoise(vec2((vWorld.x + vWorld.z) * 0.9, vWorld.y * 0.07));
  #ifdef PIER
  // black and yellow at the foot, so nobody drives into it, and dirt from the road above that
  float turn = atan(vNormal.z, vNormal.x),
    stripes = step(0.5, fract(vWorld.y * 0.8 + abs(turn) * 0.95));
  if (vWorld.y < 1.5) base = mix(vec3(0.03), vec3(0.62, 0.42, 0.02), stripes) * (0.75 + 0.3 * fractalNoise(vWorld.xz + vWorld.y));
  else base *= 1.0 - 0.3 * smoothstep(5.0, 1.5, vWorld.y);
  #endif
  #ifdef STAIRS
  if (vStairs > 0.5 && n.y > 0.6) base *= 0.62 + 0.5 * step(0.3, fract(vWorld.y / 0.32));
  #endif
  #ifdef STATION
  bool isFloor = n.y > 0.9 && vPoint.y > 1.04 && vPoint.y < 1.055 && abs(vPoint.z) > 3.76;
  if (isFloor) {
    vec2 tile = abs(fract(vPoint.xz / 1.2) - 0.5);
    float near = 1.0 - smoothstep(50.0, 130.0, distance(vWorld, uCamera));
    base *= 1.0 - near * (0.2 * smoothstep(0.482, 0.496, max(tile.x, tile.y)) + 0.09 * random(floor(vPoint.xz / 1.2)));
  }
  #endif
  // frames between the panes of glass, joints between the plates of a wall, seams on a metal roof
  float close = 1.0 - smoothstep(90.0, 260.0, distance(vWorld, uCamera)),
    along = dot(vWorld.xz, normalize(vec2(-n.z, n.x) + 1e-5)),
    isUpright = step(abs(n.y), 0.3);
  if (close > 0.0 && isUpright > 0.5) {
    vec2 metres = vec2(along, vWorld.y),
      blur = fwidth(metres) + 0.004,
      toFrame = abs(fract(metres / vec2(1.5, 1.35)) - 0.5) * vec2(1.5, 1.35),
      frame = smoothstep(vec2(0.71, 0.64) - blur, vec2(0.71, 0.64) + blur, toFrame) * min(vec2(1.0), 0.08 / blur);
    vec2 toJoint = abs(fract(metres / vec2(3.0, 1.8)) - 0.5) * vec2(3.0, 1.8),
      joint = smoothstep(vec2(1.485, 0.885) - blur, vec2(1.485, 0.885) + blur, toJoint) * min(vec2(1.0), 0.03 / blur);
    float isFrame = max(frame.x, frame.y) * close * glass;
    base = mix(base, vec3(0.3, 0.31, 0.33), isFrame);
    glass *= 1.0 - isFrame;
    #ifdef STATION
    base *= 1.0 - 0.4 * max(joint.x, joint.y) * close * (1.0 - glass) * step(vGlow, 0.5);
    #endif
  }
  #ifdef STATION
  if (vPoint.y > 5.7 && n.y > 0.15) {
    float seam = abs(fract(vPoint.x / 1.1) - 0.5) * 1.1,
      blur = fwidth(vPoint.x) + 0.01;
    base *= 1.0 - 0.28 * close * smoothstep(0.52 - blur, 0.52 + blur * 0.5, seam) * min(1.0, 0.06 / blur);
  }
  #endif
  vec3 colour = lit(base, n, n.y < -0.3 ? 0.55 : 0.95, sunOn(vWorld, n));
  if (glass > 0.0) {
    vec3 r = reflect(v, n);
    colour = mix(colour, mirroredSky(vec3(r.x, abs(r.y), r.z)), glass * (0.12 + 0.6 * pow(1.0 - max(dot(-v, n), 0.0), 3.0)));
  }
  colour +=
    vColour * vGlow * (0.05 + uNight * 2.2) +
    vec3(1.0, 0.8, 0.54) * uNight * (glass * (0.34 + 0.4 * fract(vWorld.y / 2.7)) + 0.2 * base);
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
