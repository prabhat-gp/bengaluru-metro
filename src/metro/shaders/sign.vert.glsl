varying vec2 vUv;
varying vec3 vWorld;
uniform vec4 uPlace, uDirection;

void main() {
  vUv = uv;
  vec3 point = position;
  vWorld = vec3(
    uPlace.x + point.x * uDirection.x - point.z * uDirection.y,
    point.y + uPlace.y,
    uPlace.z + point.x * uDirection.y + point.z * uDirection.x
  );
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
