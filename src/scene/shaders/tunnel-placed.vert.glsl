// Things that stand in a station below the ground

attribute vec4 aColour; // and what the surface is made of. Red below 0 means the colour of the line
attribute vec4 aPlace; // and metres along the line
attribute vec2 aDirection;
uniform vec3 uLineColour;
varying vec3 vWorld, vNormal, vLocalNormal, vColour;
varying vec3 vLocal; // metres along, up and aside
varying vec2 vAcross;
varying float vSurface;

void main() {
  vec3 along = vec3(aDirection.x, 0.0, aDirection.y),
    across = vec3(-aDirection.y, 0.0, aDirection.x);
  vAcross = across.xz;
  vWorld = aPlace.xyz + along * position.x + across * position.z + vec3(0.0, position.y, 0.0);
  vNormal = along * normal.x + across * normal.z + vec3(0.0, normal.y, 0.0);
  vLocalNormal = normal;
  vColour = aColour.r < 0.0 ? uLineColour : aColour.rgb;
  vSurface = aColour.a;
  vLocal = vec3(aPlace.w + position.x, position.y, position.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
