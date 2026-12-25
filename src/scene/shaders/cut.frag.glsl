varying vec3 vWorld, vNormal, vColour;
varying float vKind;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  float away = distance(vWorld, uCamera),
    detail = 1.0 - smoothstep(120.0, 520.0, away),
    depth = clamp(-vWorld.y / 6.4, 0.0, 1.0);
  vec3 base = vColour * (0.78 + 0.4 * fractalNoise(vWorld.xz * 0.16 + vWorld.y * 0.2));
  if (vKind > 1.5) {
    base *= 1.0 - 0.45 * fractalNoise(vec2((vWorld.x + vWorld.z) * 1.1, vWorld.y * 0.06));
    base *= 1.0 - 0.45 * detail * (1.0 - smoothstep(0.02, 0.07, abs(fract(vUv.x / 5.0) - 0.5) * 5.0));
  } else if (vKind > 0.5)
    base = mix(
      base,
      vec3(0.27, 0.26, 0.24) * (0.7 + 0.5 * fractalNoise(vWorld.xz)),
      detail * step(0.58, fract(vUv.x / 0.625)) * step(0.95, abs(vUv.y)) * step(abs(vUv.y), 3.2)
    );
  vec3 colour = lit(base, n, mix(0.95, 0.3, depth), 1.0 - 0.85 * smoothstep(0.02, 0.4, depth));
  colour += vec3(1.0, 0.82, 0.55) * uNight * base * (0.16 + 0.35 * depth);
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
