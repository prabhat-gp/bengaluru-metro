uniform sampler2D uTrees; // red: how light, green: leaves or wood
varying vec2 vUv, vRound;
varying vec3 vWorld, vRight, vUp, vFront;
varying float vHigh;
flat varying vec2 vTree;

// how high the middle of its crown is, from -1 to 1
float crownOf(float kind) {
  if (kind == UMBRELLA) return 0.28;
  if (kind == TALL) return 0.05;
  if (kind == PALM) return 0.35;
  if (kind == RED) return 0.2;
  if (kind == PINK) return 0.15;
  if (kind == BUSH) return -0.4;
  return 0.1;
}
vec3 leavesOf(float kind, float chance, float light) {
  if (kind == UMBRELLA) return mix(vec3(0.028, 0.049, 0.019), vec3(0.047, 0.066, 0.024), chance);
  if (kind == TALL) return vec3(0.025, 0.045, 0.025) * (0.8 + 0.6 * chance);
  if (kind == PALM) return mix(vec3(0.034, 0.06, 0.02), vec3(0.052, 0.076, 0.026), chance);
  if (kind == RED) return mix(vec3(0.055, 0.08, 0.022), vec3(0.34, 0.085, 0.03), step(0.42, fract(light * 7.0 + chance)));
  if (kind == PINK) return mix(vec3(0.07, 0.09, 0.03), vec3(0.42, 0.21, 0.28), step(0.34, fract(light * 5.0 + chance)));
  if (kind == BUSH) return vec3(0.05, 0.08, 0.022) * (0.8 + 0.7 * chance);
  return mix(vec3(0.03, 0.054, 0.019), vec3(0.054, 0.074, 0.024), chance);
}

void main() {
  vec4 picture = texture2D(uTrees, vUv);
  if (picture.a < mix(0.5, 0.3, smoothstep(200.0, 900.0, distance(vWorld, uCamera)))) discard;
  vec2 fromCrown = vec2(vRound.x, (vRound.y - crownOf(vTree.x)) * 1.25);
  float front = sqrt(max(0.0, 1.0 - min(dot(fromCrown, fromCrown), 1.0)));
  vec3 n = normalize(vRight * fromCrown.x + vUp * fromCrown.y + vFront * (front + 0.25));

  float isLeaf = step(0.5, picture.g / max(picture.a, 0.01)),
    light = picture.r / max(picture.a, 0.01),
    sun = clamp(dot(n, uSunDirection) * 0.82 + 0.24, 0.0, 1.0);
  vec3 base = mix(vec3(0.075, 0.058, 0.042), leavesOf(vTree.x, vTree.y, picture.r), isLeaf),
    around = (uSkyColour * 0.95 + uHazeColour * 0.5) * (0.5 + 0.5 * vHigh),
    colour = base * (light * light * 2.7 + 0.16) * (uSunColour * max(sun, 0.16) * 1.05 + around) * uExposure;
  colour += base * vec3(1.0, 0.66, 0.36) * uNight * (1.5 * (1.0 - vHigh) * (1.0 - vHigh) + 0.25);
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
