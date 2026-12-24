uniform vec3 uPlace, uLineColour;
uniform vec2 uDirection;
attribute vec4 aColour;
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;

void main() {
  vec3 sideways = vec3(-uDirection.y, 0.0, uDirection.x),
    forward = vec3(uDirection.x, 0.0, uDirection.y);
  vWorld = uPlace + sideways * position.x + forward * position.z + vec3(0.0, position.y, 0.0);
  vNormal = sideways * normal.x + forward * normal.z + vec3(0.0, normal.y, 0.0);
  vColour = aColour.r < 0.0 ? mix(uLineColour, vec3(0.2), 0.3) * 0.72 : aColour.rgb;
  vGlow = 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
