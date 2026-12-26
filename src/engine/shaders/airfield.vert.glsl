attribute vec4 aStrip; // metres aside and along, half the width, the whole length. Aprons have a width of 0
varying vec3 vWorld;
varying vec4 vStrip;
flat varying float vKind;
attribute float aKind;

void main() {
  vWorld = vec3(position.x, 0.0, position.y);
  vStrip = aStrip;
  vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}
