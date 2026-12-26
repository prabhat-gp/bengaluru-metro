uniform vec2 uDirection;
varying vec3 vWorld;
varying vec2 vPlace;

void main() {
  vec3 colour;
  float edge = vPlace.y < 1.7 ? abs(vPlace.x) / 4.15 : length(vec2(vPlace.x / 4.15, (vPlace.y - 1.7) / 3.9));
  if (edge < 1.0) {
    vec3 v = normalize(vWorld - uCamera);
    float forward = max(dot(v.xz, uDirection), 0.02),
      sideways = dot(v.xz, vec2(-uDirection.y, uDirection.x)),
      toWall = sideways > 0.0 ? (4.15 - vPlace.x) / max(sideways, 1e-4) : (-4.15 - vPlace.x) / min(sideways, -1e-4),
      toFloor = v.y > 0.0 ? (5.4 - vPlace.y) / max(v.y, 1e-4) : -vPlace.y / min(v.y, -1e-4),
      reach = min(toWall, toFloor),
      inside = forward * reach,
      fromLamp = mod(inside, 10.0) - 5.0,
      height = vPlace.y + v.y * reach;
    colour =
      vec3(toWall < toFloor ? 0.3 : v.y > 0.0 ? 0.24 : 0.1) *
      (vec3(1.0, 0.9, 0.74) * (0.03 + 0.85 / (1.0 + fromLamp * fromLamp * 0.25)) * exp(-inside / 110.0) +
        (uHazeColour * 0.7 + uSunColour * 0.12) * exp(-inside / 7.0));
    if (toWall < toFloor && abs(height - 3.7) < 0.12 && abs(fromLamp) < 0.7)
      colour += vec3(1.0, 0.95, 0.84) * 1.6 * exp(-inside / 160.0);
  } else {
    vec3 toFloor =
      mix(vec3(0.6, 0.585, 0.55), vec3(0.47, 0.46, 0.43), smoothstep(1.07, 1.09, edge)) *
      (0.78 + 0.4 * fractalNoise(vWorld.xz * 0.2 + vWorld.y * 0.3)) *
      (1.0 - 0.4 * fractalNoise(vec2(vPlace.x * 1.3, vWorld.y * 0.07)));
    colour =
      lit(
        toFloor,
        vec3(-uDirection.x, 0.0, -uDirection.y),
        mix(0.95, 0.42, clamp(-vWorld.y / 6.4, 0.0, 1.0)),
        1.0 - 0.6 * smoothstep(0.0, -4.0, vWorld.y)
      ) +
      vec3(1.0, 0.82, 0.55) * uNight * toFloor * 0.25;
  }
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
