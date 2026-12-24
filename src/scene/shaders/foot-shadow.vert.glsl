attribute vec4 aPlace;
varying vec2 vPlace;

void main() {
  vPlace = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + vec3(position.x * 0.42, 0.03, position.z * 0.42), 1.0);
}
