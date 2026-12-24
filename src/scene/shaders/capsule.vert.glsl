attribute vec4 aPlace, aDirection, aColour;
uniform vec2 uResolution;
varying vec2 vPlace;
varying vec3 vColour;
varying float vOpacity, vIsMine;

void main() {
  vIsMine = aColour.a;
  vPlace = position.xy * mix(vec2(14.0, 8.0), vec2(26.0), vIsMine);
  vColour = pow(aColour.rgb, vec3(0.4545));
  vOpacity = aDirection.z;
  float reach = distance(aPlace.xyz, uCamera) * 0.03;
  vec4 here = projectionMatrix * viewMatrix * vec4(aPlace.xyz, 1.0),
    ahead = projectionMatrix * viewMatrix * vec4(aPlace.xyz + vec3(aDirection.x, 0.0, aDirection.y) * reach, 1.0);
  vec2 direction = (ahead.xy / ahead.w - here.xy / here.w) * uResolution;
  float size = length(direction);
  direction = size < 0.4 ? vec2(1.0, 0.0) : direction / size;
  gl_Position = here;
  gl_Position.xy +=
    (direction * vPlace.x + vec2(-direction.y, direction.x) * (vPlace.y - aDirection.w)) * aPlace.w * 2.0 / uResolution * here.w;
}
