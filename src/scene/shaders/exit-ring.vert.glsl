uniform vec3 uFoot;
uniform float uRadius;
varying vec2 vPlace;

void main() {
  vPlace = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(uFoot + vec3(vPlace.x * uRadius * 3.4, 0.3, vPlace.y * uRadius * 3.4), 1.0);
}
