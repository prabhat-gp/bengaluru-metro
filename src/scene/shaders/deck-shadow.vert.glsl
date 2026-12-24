attribute vec3 aStart, aEnd;
attribute vec4 aDirections;
varying vec3 vWorld;

void main() {
  vec3 middle = position.x < 0.5 ? aStart : aEnd;
  vec2 direction = position.x < 0.5 ? aDirections.xy : aDirections.zw;
  vWorld = vec3(middle.x, 0.0, middle.z) + vec3(-direction.y, 0.0, direction.x) * position.z;
  vWorld.xz -= uSunDirection.xz / uSunDirection.y * max(middle.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}
