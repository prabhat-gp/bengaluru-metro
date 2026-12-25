// Less light from the sky reaches the ground close to a wall. Multiplies what is there
varying vec2 vOutside;
varying vec3 vWorld;

void main() {
  float metres = length(max(vOutside, 0.0)),
    dark = exp(-metres * 0.85) * smoothstep(4.0, 2.5, metres) * (1.0 - smoothstep(500.0, 900.0, distance(vWorld, uCamera)));
  gl_FragColor = vec4(vec3(1.0 - 0.55 * dark), 1.0);
}
