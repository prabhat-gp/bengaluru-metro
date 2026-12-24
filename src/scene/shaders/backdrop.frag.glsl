varying vec2 vPlace;

void main() {
  gl_FragColor = vec4(mix(vec3(0.055, 0.06, 0.072), vec3(0.115, 0.125, 0.15), smoothstep(-1.0, 1.0, vPlace.y)), 1.0);
}
