uniform float uUnderground;
attribute vec4 aLineColour; // and which front
attribute vec4 aState;
attribute vec4 aPart;
varying vec3 vWorld, vNormal, vLineColour, vPoint, vPointNormal, vSight;
varying vec2 vUv, vTrack;
varying float vDoor, vLight;
flat varying float vPart, vLook;

void main() {
  vec4 point = instanceMatrix * vec4(position, 1.0);
  vWorld = point.xyz;
  vDoor = aState.w;
  vSight = transpose(mat3(instanceMatrix)) * (point.xyz - uCamera);
  vNormal = mat3(instanceMatrix) * normal;
  vPoint = position;
  vPointNormal = normal;
  vUv = uv;
  vPart = aPart.x;
  vLight = aPart.y / 255.0;
  vLineColour = aLineColour.rgb;
  vLook = aLineColour.a;
  vTrack = vec2(aState.x + aState.y * position.x, aState.z);
  gl_Position = projectionMatrix * viewMatrix * point;
  if (uUnderground < 0.5 && instanceMatrix[3].y < -6.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // in the tunnel
}
