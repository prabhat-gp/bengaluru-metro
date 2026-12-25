varying vec2 vAt;
varying float vNear;

void main() {
  float opacity =
    (1.0 - vAt.x * vAt.x) * (1.0 - vAt.y * vAt.y) * smoothstep(1.5, 5.0, vNear) * (1.0 - smoothstep(18.0, 28.0, vNear));
  gl_FragColor = vec4(toneMap(uHazeColour * 1.7 + vec3(0.05)), opacity * 0.62 * uRain);
}
