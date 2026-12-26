uniform vec3 uLineColour;
attribute vec4 aColour;
attribute vec3 aStart, aEnd;
attribute vec4 aDirections;
attribute float aAtStation;
varying vec3 vWorld, vNormal, vColour;
varying float vKind;
varying vec2 vUv;

void main() {
  vec3 middle = position.x < 0.5 ? aStart : aEnd;
  vec2 direction = position.x < 0.5 ? aDirections.xy : aDirections.zw;
  vec3 sideways = vec3(-direction.y, 0.0, direction.x);
  vWorld =
    middle +
    sideways * position.z +
    vec3(0.0, position.y > 0.7 && abs(position.z) > 4.4 ? mix(position.y, 0.7, aAtStation) : position.y, 0.0);
  if (position.y < -1.5 && middle.y < 5.0) vWorld.y = min(vWorld.y, 0.0);
  vWorld.y = max(vWorld.y, 0.0);
  vNormal = sideways * normal.z + vec3(0.0, normal.y, 0.0);
  vColour = aColour.r < 0.0 ? mix(uLineColour, vec3(0.2), 0.3) * 0.72 : aColour.rgb;
  vKind = aColour.r < 0.0 ? -1.0 : aColour.a;
  vUv = vec2(position.x * 10.0, abs(normal.y) > 0.5 ? position.z : position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
