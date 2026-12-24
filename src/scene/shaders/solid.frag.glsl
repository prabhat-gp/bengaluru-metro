varying vec3 vWorld, vNormal, vColour;
varying float vGlow;
#ifdef STAIRS
varying float vStairs;
#endif
#ifdef STATION
varying vec3 vPoint;
varying float vOpenSide; // where one platform serves two lines there is no wall: -1 or 1
uniform vec3 uOpenRoof; // x, z and radius
#endif

void main() {
  #ifdef STATION
  bool isOpenRoof = vPoint.y > 4.1 && distance(vWorld.xz, uOpenRoof.xy) < uOpenRoof.z,
    isOpenWall = vOpenSide * vPoint.z > 8.2 && vPoint.y > 1.06 && vPoint.y < 3.2;
  if (isOpenRoof || isOpenWall) discard;
  #endif
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vWorld - uCamera);
  float glass = step(vColour.r + vColour.g + vColour.b, 0.16) * step(vGlow, 0.5);
  vec3 base = vColour * (0.8 + 0.34 * fractalNoise(vWorld.xz * 0.22 + vWorld.y * 0.3));
  base *= 1.0 - 0.22 * (1.0 - abs(n.y)) * fractalNoise(vec2((vWorld.x + vWorld.z) * 0.9, vWorld.y * 0.07));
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
  vec3 colour = lit(base, n, n.y < -0.3 ? 0.55 : 0.95, 1.0);
  vec3 r = reflect(v, n);
  colour = mix(colour, skyAt(vec3(r.x, abs(r.y), r.z)), glass * (0.12 + 0.6 * pow(1.0 - max(dot(-v, n), 0.0), 3.0)));
  colour += vColour * vGlow * (0.05 + uNight * 2.2) + vec3(1.0, 0.8, 0.54) * uNight * (glass * 0.62 + 0.2 * vColour);
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
