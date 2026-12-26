// A cross-section, bent to follow the track

attribute vec4 aColour; // and what the surface is made of. Red below 0 means the colour of the line
attribute vec3 aStart, aEnd;
attribute vec4 aDirections; // x and z of the direction of the track, at both ends
attribute float aAlong; // metres along the line
attribute vec2 aWiden; // metres further apart, at both ends
uniform vec3 uLineColour;
varying vec3 vWorld, vNormal, vLocalNormal, vColour;
varying vec3 vLocal; // metres along, up and aside
varying vec2 vAcross;
varying float vSurface;

void main() {
  bool isStart = position.x < 0.5;
  vec2 direction = isStart ? aDirections.xy : aDirections.zw;
  vec3 across = vec3(-direction.y, 0.0, direction.x);
  vAcross = across.xz;
  float widen = (isStart ? aWiden.x : aWiden.y) * clamp(position.z / 1.25, -1.0, 1.0);
  vWorld = (isStart ? aStart : aEnd) + across * (position.z + widen) + vec3(0.0, position.y, 0.0);
  vec3 along = normalize(aEnd - aStart);
  vNormal = across * normal.z + normalize(vec3(0.0, 1.0, 0.0) - along * along.y) * normal.y;
  vLocalNormal = normal;
  vColour = aColour.r < 0.0 ? uLineColour : aColour.rgb;
  vSurface = aColour.a;
  vLocal = vec3(aAlong + position.x * 10.0, position.y, position.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
