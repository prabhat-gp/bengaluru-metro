uniform vec3 uPlace;
uniform vec2 uDirection;
varying vec3 vWorld;
varying vec2 vPlace;

void main() {
  vPlace = position.xy;
  vWorld = uPlace + vec3(-uDirection.y, 0.0, uDirection.x) * position.x + vec3(0.0, position.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
