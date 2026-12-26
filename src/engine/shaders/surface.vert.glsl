attribute float aKind;
varying vec3 vWorld;
flat varying float vKind;

void main() {
  vWorld = position;
  vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}
