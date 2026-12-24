varying vec3 vWorld;

void main() {
  float away = distance(vWorld, uCamera);
  gl_FragColor = vec4(
    toneMap(vec3(0.004, 0.006, 0.012)),
    0.66 * (1.0 - smoothstep(2200.0, 5200.0, away)) * (1.0 - 0.85 * uMap) * uShadowStrength
  );
}
