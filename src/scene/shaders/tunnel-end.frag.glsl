// Daylight at the end of a tunnel

void main() {
  gl_FragColor = vec4(toneMap((uHazeColour * 1.1 + uSunColour * 0.25) * mix(1.0, 0.5, uNight)), 1.0);
}
