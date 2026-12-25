// Multiplies what is there, so shadows that overlap look like one

varying vec2 vUv;
varying vec3 vWorld;

void main() {
  float r = length(vUv) * 2.0 + (noise(vWorld.xz * 0.6) - 0.5) * 0.55,
    away = distance(vWorld, uCamera),
    dark = (1.0 - smoothstep(0.5, 1.05, r)) * (1.0 - smoothstep(1500.0, 3000.0, away)) * uShadowStrength;
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.5, 0.55, 0.64), dark), 1.0);
}
