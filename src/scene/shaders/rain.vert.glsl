// Each drop falls through a box around the camera and comes in again at the top
attribute vec3 aSeed;
varying vec2 vAt;
varying float vNear;

const vec3 BOX = vec3(56.0, 34.0, 56.0);

void main() {
  float speed = 0.62 + 0.2 * aSeed.x;
  vec3 inBox = fract(aSeed + vec3(0.05, -speed, 0.02) * uTime - uCamera / BOX) - 0.5;
  vec3 place = uCamera + inBox * BOX,
    falls = normalize(vec3(0.08, -1.0, 0.03)),
    sight = normalize(place - uCamera),
    aside = normalize(cross(falls, sight));
  vNear = length(inBox * BOX);
  vAt = position.xy * 2.0;
  place += aside * position.x * (0.012 + vNear * 0.0011) + falls * position.y * (0.8 + 0.6 * aSeed.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
