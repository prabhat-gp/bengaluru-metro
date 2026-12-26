varying vec2 vPlace;

void main() {
  gl_FragColor = vec4(behindCut(vPlace.y * 0.5 + 0.5), 1.0);
}
