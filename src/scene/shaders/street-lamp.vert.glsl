attribute vec4 aColour;
attribute vec4 aStand; // x and z, and the way its arm points
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;

void main() {
  vWorld = vec3(
    aStand.x + position.x * aStand.z - position.z * aStand.w,
    position.y,
    aStand.y + position.x * aStand.w + position.z * aStand.z
  );
  vNormal = vec3(normal.x * aStand.z - normal.z * aStand.w, normal.y, normal.x * aStand.w + normal.z * aStand.z);
  vColour = aColour.rgb;
  vGlow = aColour.a;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
