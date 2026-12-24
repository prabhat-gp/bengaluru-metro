varying vec2 vPlace;

void main() {
  float fromMiddle = length(vPlace),
    wave = fract(uTime * 0.55);
  float ring =
      (1.0 - smoothstep(0.0, 0.045, abs(fromMiddle - (0.34 + 0.62 * wave)))) * (1.0 - wave) * 0.9 +
      (1.0 - smoothstep(0.03, 0.06, abs(fromMiddle - 0.34))),
    shade = (1.0 - smoothstep(0.34, 0.98, fromMiddle)) * 0.42;
  gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.06), vec3(1.0, 0.99, 0.94), clamp(ring * 3.0, 0.0, 1.0)), max(ring, shade));
}
