varying vec3 vWorld, vNormal, vColour;
uniform float uOpacity;

void main() {
  float light = 0.55 + 0.5 * abs(vNormal.y);
  gl_FragColor = vec4(fadeCut(toneMap(vColour * light * 1.5), vWorld, 95.0, 210.0), uOpacity);
}
