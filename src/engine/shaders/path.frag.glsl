// Paths in parks, steps and the kerbs of lawns. The kinds are numbered in surfaces.js
varying vec3 vWorld;
varying vec3 vPath;
flat varying float vKind;

void main() {
  float away = distance(vWorld, uCamera),
    close = 1.0 - smoothstep(40.0, 200.0, away),
    aside = abs(vPath.x),
    blur = max(fwidth(vPath.x), 0.01),
    grain = noise(vWorld.xz * 0.8);
  vec3 colour = vec3(0.3, 0.278, 0.24) * (0.76 + 0.3 * grain);
  if (vKind < 0.5) {
    // slabs between two rows of stones
    float joint = smoothstep(0.46, 0.49, max(abs(fract(vPath.y / 0.9) - 0.5), abs(fract(vPath.x / 0.9) - 0.5)));
    colour *= 1.0 - 0.3 * joint * close;
    colour = mix(colour, vec3(0.42, 0.4, 0.36), smoothstep(vPath.z - 0.2 - blur, vPath.z - 0.2, aside) * close);
  } else if (vKind < 1.5) colour *= 0.6 + 0.6 * step(0.5, fract(vPath.y / 0.45));
  else colour = vec3(0.46, 0.44, 0.4);
  colour *= groundLight(vWorld);
  float toLamp = abs(fract(vPath.y / 24.0) - 0.5) * 24.0;
  colour += vec3(1.0, 0.64, 0.3) * uNight * (vKind < 1.5 ? 0.02 + 0.24 * exp(-toLamp * toLamp * 0.05) : 0.03);
  colour = wet(colour, vWorld, 0.3);
  float seen =
    (1.0 - smoothstep(900.0, 2600.0, away)) *
    (1.0 - smoothstep(vPath.z - blur, vPath.z, aside) * 0.999) *
    min(1.0, 2.0 * vPath.z / blur);
  gl_FragColor = vec4(finish(colour, vWorld), seen);
}
