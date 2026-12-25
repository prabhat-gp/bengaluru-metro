// Multiplies what is there, so shadows that overlap look like one
uniform sampler2D uTrees;
varying vec2 vUv;
varying vec3 vWorld;

void main() {
  float away = distance(vWorld, uCamera),
    dark = smoothstep(0.1, 0.8, texture2D(uTrees, vUv, 1.5).a) * (1.0 - smoothstep(500.0, 950.0, away)) * uShadowStrength;
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.4, 0.45, 0.55), dark), 1.0);
}
