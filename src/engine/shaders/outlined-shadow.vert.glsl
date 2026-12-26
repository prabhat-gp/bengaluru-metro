// The whole house laid flat on the ground, away from the sun

attribute vec4 aCorner;
varying vec3 vWorld;

void main() {
  vWorld = (modelMatrix * vec4(aCorner.xyz * 0.1, 1.0)).xyz;
  vWorld.xz -= uSunDirection.xz / uSunDirection.y * vWorld.y;
  vWorld.y = 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}
