varying vec2 vPlace;

void main() {
  vPlace = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
