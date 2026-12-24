varying vec3 vInk;
varying vec2 vGreen;

void main() {
  vec3 colour = earth(vGreen.x, vGreen.y, 0.6, distance(vWorld, uCamera));
  float opacity = mix(0.35 + 0.65 * max(vGreen.x, vGreen.y), 1.0, uMap);
  gl_FragColor = vec4(onPaper(finish(colour, vWorld), vInk, vWorld), opacity);
}
