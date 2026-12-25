varying vec2 vPlace;

void main() {
  float shade = 1.0 - smoothstep(0.15, 1.0, length(vPlace));
  gl_FragColor = vec4(0.01, 0.012, 0.02, shade * 0.42);
}
