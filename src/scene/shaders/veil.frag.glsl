uniform float uOpacity;

void main() {
  gl_FragColor = vec4(mix(vec3(0.93, 0.94, 0.95), vec3(0.025, 0.03, 0.055), uNight), uOpacity);
}
