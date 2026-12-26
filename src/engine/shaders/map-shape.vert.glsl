attribute vec2 aGreen; // how green and how wooded
attribute vec3 aInk;
varying vec3 vWorld, vInk;
varying vec2 vGreen;

void main() {
  vWorld = position;
  vInk = aInk;
  vGreen = aGreen;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
