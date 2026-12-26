uniform vec3 uLineColour;
attribute vec4 aColour;
attribute vec3 aStart, aEnd;
attribute vec4 aDirections;
varying vec3 vWorld, vNormal, vColour;
varying float vKind;
varying vec2 vUv;

void main() {
  vec3 middle = position.x < 0.5 ? aStart : aEnd;
  vec2 direction = position.x < 0.5 ? aDirections.xy : aDirections.zw;
  vec3 sideways = vec3(-direction.y, 0.0, direction.x);
  vWorld = middle + sideways * position.z;
  vWorld.y = position.y > 50.0 ? position.y - 100.0 : min(middle.y, 0.0) + position.y;
  vNormal = sideways * normal.z + vec3(0.0, normal.y, 0.0);
  vColour = aColour.r < 0.0 ? mix(uLineColour, vec3(0.2), 0.3) * 0.72 : aColour.rgb;
  vKind = aColour.a;
  vUv = vec2(position.x * 10.0, abs(normal.y) > 0.5 ? position.z : vWorld.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
