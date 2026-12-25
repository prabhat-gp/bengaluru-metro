varying vec3 vWorld, vNormal, vColour;

void main() {
  vec3 base = vColour * (0.8 + 0.35 * fractalNoise(vWorld.xz * 0.3 + vWorld.y));
  gl_FragColor = vec4(finish(lit(base, normalize(vNormal), 0.85, 1.0), vWorld), 1.0);
}
