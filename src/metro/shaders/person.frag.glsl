varying vec3 vWorld, vNormal, vColour;
varying float vRests;
uniform float uUnderground;

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  if (uUnderground > 0.5) {
    float light = 0.5 + 0.62 * max(n.y, 0.0) + 0.2 * abs(n.z) - 0.16 * max(-n.y, 0.0);
    gl_FragColor = vec4(toneMap(vColour * vec3(1.0, 0.985, 0.95) * light * 1.5), vRests);
    return;
  }
  vec3 lamps = vColour * vec3(1.0, 0.88, 0.68) * uNight * (0.55 + 0.45 * max(n.y, 0.0));
  gl_FragColor = vec4(finish(lit(vColour, n, 0.95, sunOn(vWorld, n)) + lamps, vWorld), vRests);
}
