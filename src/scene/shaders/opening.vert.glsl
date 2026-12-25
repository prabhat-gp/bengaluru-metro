attribute vec3 aStart, aEnd;
attribute vec4 aDirections;

void main() {
  vec3 middle = position.x < 0.5 ? aStart : aEnd;
  vec2 direction = position.x < 0.5 ? aDirections.xy : aDirections.zw;
  vec3 place = vec3(middle.x, 0.0, middle.z) + vec3(-direction.y, 0.0, direction.x) * position.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
  gl_Position.z = gl_Position.w * 0.9999999; // as far away as can be
}
