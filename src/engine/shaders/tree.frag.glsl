uniform sampler2D uTrees; // how light it is with light from the left, from the right, and from the front and above: tools/blender/trees.py
varying vec2 vUv, vRound;
varying vec3 vWorld, vRight, vUp, vFront;
varying float vHigh;
flat varying vec2 vTree;

vec3 leavesOf(float kind, float chance, float light) {
  if (kind == UMBRELLA) return mix(vec3(0.058, 0.098, 0.022), vec3(0.09, 0.125, 0.03), chance);
  if (kind == TALL) return vec3(0.04, 0.08, 0.026) * (0.8 + 0.6 * chance);
  if (kind == PALM) return mix(vec3(0.075, 0.125, 0.03), vec3(0.115, 0.15, 0.04), chance);
  if (kind == BUSH) return vec3(0.07, 0.115, 0.026) * (0.8 + 0.7 * chance);
  vec3 green = mix(vec3(0.05, 0.095, 0.024), vec3(0.1, 0.135, 0.034), chance);
  // in flower: most of it on top
  float bloom = noise(vUv * vec2(330.0, 170.0)) * 0.75 + 0.45 * vHigh;
  if (kind == RED) return mix(green, vec3(0.62, 0.07, 0.018), step(0.66, bloom));
  if (kind == PINK) return mix(green, vec3(0.72, 0.24, 0.42), step(0.55, bloom));
  return green;
}
// up to where only the trunk is to be seen
float trunkOf(float kind) {
  if (kind == PALM) return 0.6;
  if (kind == BUSH) return -1.0;
  if (kind == UMBRELLA || kind == RED) return 0.33;
  return 0.17;
}

void main() {
  vec4 picture = texture2D(uTrees, vUv, -0.7);
  if (picture.a < mix(0.5, 0.3, smoothstep(200.0, 900.0, distance(vWorld, uCamera)))) discard;
  vec3 light = picture.rgb / picture.a;
  light *= light * 1.5;
  bool isMirrored = vTree.y > 0.5;
  float toRight = dot(uSunDirection, vRight) * (isMirrored ? -1.0 : 1.0),
    toFront = dot(uSunDirection, vFront),
    above = max(uSunDirection.y, 0.0);
  vec3 share = vec3(max(-toRight, 0.0), max(toRight, 0.0), max(toFront, 0.0) * 0.8 + above * 0.6);
  float sun = dot(share, light) * mix(0.18, 1.0, sunOn(vWorld + vFront * 1.5, vFront)),
    open = 0.2 + 0.55 * (light.r + light.g + light.b),
    through = max(-toFront, 0.0) * 0.3 * (0.4 + light.b), // leaves shine when the sun is behind them
    // narrower towards the leaves
    upTrunk = vHigh / max(trunkOf(vTree.x), 0.001),
    isWood =
      step(0.0, trunkOf(vTree.x)) * step(upTrunk, 1.0) * step(abs(vRound.x), mix(0.16, 0.05, smoothstep(0.45, 0.8, upTrunk)));
  vec3 base = mix(leavesOf(vTree.x, vTree.y, light.b) * LEAVES_TINT, vec3(0.12, 0.092, 0.066), isWood),
    around = (uSkyColour * 0.6 + uHazeColour * 0.6) * (0.45 + 0.55 * vHigh) * open * openAt(vWorld, vec3(0.0)),
    colour = base * (uSunColour * sun * 1.75 + around) * uExposure;
  colour += base * vec3(1.15, 1.2, 0.35) * uSunColour * through * (1.0 - isWood) * uExposure;
  colour += base * uNight * (vec3(1.0, 0.66, 0.36) * 0.42 * (1.0 - vHigh) * (1.0 - vHigh) + vec3(0.16, 0.21, 0.26));
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
