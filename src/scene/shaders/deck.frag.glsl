varying vec3 vWorld, vNormal, vColour;
varying float vKind;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vWorld - uCamera);
  if (!gl_FrontFacing) n = -n;
  float away = distance(vWorld, uCamera),
    detail = 1.0 - smoothstep(120.0, 520.0, away);
  vec3 base = vColour * (0.78 + 0.4 * fractalNoise(vWorld.xz * 0.16 + vWorld.y * 0.2));
  if (vKind > 2.5) {
    float lane = abs(fract(vUv.y / 3.4) - 0.5) * 3.4;
    base = mix(base, vec3(0.42), detail * step(1.62, lane) * step(0.5, fract(vUv.x / 5.0)));
  } else if (vKind > 1.5) {
    base *= 1.0 - 0.42 * fractalNoise(vec2((vWorld.x + vWorld.z) * 1.4, vWorld.y * 0.05)) * smoothstep(1.0, -0.3, vUv.y);
    base *= 1.0 - 0.13 * detail * step(0.5, fract(vUv.x / 0.42)); // the grooves of the mould
    base *= 1.0 - 0.45 * detail * (1.0 - smoothstep(0.02, 0.07, abs(fract(vUv.x / 2.5) - 0.5) * 2.5));
  } else if (vKind > 0.5)
    base = mix(
      base,
      vec3(0.27, 0.26, 0.24) * (0.7 + 0.5 * fractalNoise(vWorld.xz)),
      detail * step(0.58, fract(vUv.x / 0.625)) * step(0.95, abs(vUv.y)) * step(abs(vUv.y), 3.2)
    );
  vec3 colour = lit(base, n, n.y < -0.3 ? 0.5 : 0.95, sunOn(vWorld, n));
  colour += vec3(1.0, 0.76, 0.46) * uNight * 0.24 * base + (vKind < -0.5 ? vColour * uNight * 1.7 : vec3(0.0));
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
