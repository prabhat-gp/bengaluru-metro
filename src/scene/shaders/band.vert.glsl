attribute vec4 aSide, aFar;
varying float vSide, vAlong;
uniform float uWidth, uPixel, uSoftness;

void main() {
  vec3 place = position;
  place.xz = mix(place.xz, aFar.xy, uSoftness);
  place.xz += normalize(mix(aSide.xy, aFar.zw, uSoftness) + 1e-6) * distance(place, uCamera) * uPixel * uWidth;
  vSide = aSide.z;
  vAlong = aSide.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
