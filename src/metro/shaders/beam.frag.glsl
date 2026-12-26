varying float vHeight, vFacing;

void main() {
  float fade = 1.0 - vHeight;
  gl_FragColor = vec4(
    1.0,
    0.99,
    0.94,
    (pow(fade, 1.25) * (0.16 + 0.52 * vFacing * vFacing * vFacing) + pow(fade, 14.0) * 0.5) * (0.9 + 0.1 * sin(uTime * 3.0))
  );
}
