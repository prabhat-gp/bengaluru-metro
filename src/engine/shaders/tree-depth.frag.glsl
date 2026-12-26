uniform sampler2D uTrees;
varying vec2 vUv;

void main() {
  if (texture2D(uTrees, vUv).a < 0.4) discard;
  gl_FragColor = vec4(0.0);
}
