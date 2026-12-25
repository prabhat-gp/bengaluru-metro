uniform vec3 uFoot;
uniform float uRadius, uHeight;
varying float vHeight, vFacing;

void main() {
  vHeight = position.y;
  vec3 place = uFoot + vec3(position.x * uRadius, position.y * uHeight, position.z * uRadius);
  vec3 sight = normalize(place - uCamera);
  vFacing = abs(dot(normalize(sight.xz), position.xz));
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
