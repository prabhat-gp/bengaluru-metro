attribute vec4 aColour; // and how much it glows: 2, 3 and 4 are the red, the amber and the green lamp
attribute vec4 aStand; // x and z, and the way the vehicles go that it is for
attribute float aPhase;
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
  vGlow = min(aColour.a, 1.0);
  if (aColour.a > 1.5) {
    float at = fract(uTime / ROUND + aPhase) * ROUND,
      isOn =
        aColour.a < 2.5
          ? step(GREEN + AMBER, at)
          : aColour.a < 3.5
            ? step(GREEN, at) * step(at, GREEN + AMBER)
            : step(at, GREEN);
    vec3 paint = aColour.a < 2.5 ? vec3(1.0, 0.05, 0.03) : aColour.a < 3.5 ? vec3(1.0, 0.5, 0.03) : vec3(0.06, 0.95, 0.32);
    vColour = paint * mix(0.07, 1.0, isOn);
    vGlow = isOn * 14.0 * (1.0 - 0.75 * uNight);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
