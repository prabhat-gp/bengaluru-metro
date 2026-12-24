attribute vec3 aLineColour;
attribute vec4 aState;
varying vec3 vWorld, vNormal, vLineColour, vPoint, vPointNormal, vSight;
varying vec2 vUv, vTrack;
varying float vDoor;

void main() {
  vec4 point = instanceMatrix * vec4(position, 1.0);
  vWorld = point.xyz;
  vDoor = aState.w;
  vSight = transpose(mat3(instanceMatrix)) * (point.xyz - uCamera);
  vNormal = mat3(instanceMatrix) * normal;
  vPoint = position;
  vPointNormal = normal;
  vUv = uv;
  vLineColour = aLineColour;
  vTrack = vec2(aState.x + aState.y * position.x, aState.z);
  gl_Position = projectionMatrix * viewMatrix * point;
}
