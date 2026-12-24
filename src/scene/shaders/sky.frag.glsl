varying vec3 vDirection;

void main() {
  vec3 direction = normalize(vDirection);
  vec3 colour = skyAt(direction);
  if (direction.y > 0.008) {
    vec2 place = direction.xz / (direction.y + 0.1) * vec2(0.55, 1.0) + uTime * 0.0012;
    float density = fractalNoise(place * 1.4) * 0.62 + fractalNoise(place * 4.1 + 3.0) * 0.38;
    float cloud = smoothstep(0.45, 0.66, density) * smoothstep(0.008, 0.1, direction.y);
    vec3 cloudColour = mix(uHazeColour * 1.05 + uSunColour * 0.12, uHazeColour * 0.8, smoothstep(0.6, 0.8, density) * 0.5);
    colour = mix(colour, cloudColour, cloud * mix(0.78, 0.35, uNight));
  }
  colour += uSunColour * smoothstep(0.99935, 0.9998, dot(direction, uSunDirection)) * 2.0 * (1.0 - uNight);
  if (uNight > 0.4 && direction.y > 0.05) {
    vec2 star = floor(direction.xz / (direction.y + 0.25) * 210.0);
    colour +=
      vec3(0.8, 0.85, 1.0) *
      step(0.9975, random(star)) *
      random(star + 3.0) *
      (uNight - 0.4) *
      smoothstep(0.05, 0.5, direction.y);
  }
  gl_FragColor = vec4(toneMap(colour) + (random(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
