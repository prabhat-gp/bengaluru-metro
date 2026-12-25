varying vec3 vWorld;
uniform float uOpacity;

void main() {
  gl_FragColor = vec4(
    mix(toneMap(mix(uHazeColour * 0.1 + uSkyColour * 0.05, vec3(0.004, 0.006, 0.014), uNight)), vec3(0.845, 0.868, 0.885), uMap),
    uOpacity * mix(mix(0.5, 0.58, uNight), 0.66, uMap)
  );
}
