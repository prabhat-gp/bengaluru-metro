varying vec3 vDirection;
uniform sampler2D uClouds; // see tools/clouds/clouds.html

void main() {
  vec3 direction = normalize(vDirection);
  vec3 colour = skyAt(direction);
  float cover = 0.0; // by clouds
  if (direction.y > 0.004) {
    // thin streaks high up
    vec2 place = direction.xz / (direction.y + 0.1) * vec2(0.55, 1.0) + uTime * 0.0012;
    float streaks = smoothstep(0.5, 0.8, fractalNoise(place * 1.4) * 0.62 + fractalNoise(place * 4.1 + 3.0) * 0.38);
    colour = mix(
      colour,
      uHazeColour * 1.05 + uSunColour * 0.1,
      streaks * smoothstep(0.1, 0.45, direction.y) * mix(0.32, 0.12, uNight)
    );

    // the heaps of clouds, lit from where the sun is now: the picture knows how they look with light from five sides
    float rise = asin(min(direction.y, 1.0)),
      up = pow(clamp(rise - 0.004, 0.0, 1.0), 0.66667),
      turn = atan(direction.z, direction.x) / 6.2831853 + uTime * 0.00012;
    vec2 at = vec2(turn, clamp(up, 0.002, 0.995) * 0.5),
      dx = dFdx(direction.xz) * 0.16,
      dy = dFdy(direction.xz) * 0.16;
    vec3 sides = textureGrad(uClouds, at + vec2(0.0, 0.5), dx, dy).rgb,
      body = textureGrad(uClouds, at, dx, dy).rgb;
    sides *= sides;
    body *= body;
    vec2 flatWay = normalize(direction.xz);
    float toRight = dot(uSunDirection.xz, vec2(-flatWay.y, flatWay.x)),
      behind = dot(uSunDirection.xz, flatWay),
      above = uSunDirection.y;
    vec4 share = vec4(max(-toRight, 0.0), max(toRight, 0.0), max(above, 0.0), max(-behind, 0.0));
    share *= share;
    float light = dot(share, vec4(sides, body.g)) + pow(max(behind, 0.0), 2.0) * body.b,
      rim = pow(max(dot(direction, uSunDirection), 0.0), 6.0) * (1.0 - body.r) * 1.6,
      thick = smoothstep(0.02, 0.75, body.r) * smoothstep(1.0, 0.8, up);
    light *= mix(1.0, 0.45, uNight);
    vec3 cloudColour = uSunColour * (light * 0.5 + rim * light) + mix(uHazeColour, uSkyColour, 0.35) * (0.4 + 0.5 * sides.b);
    // the furthest ones disappear in the haze
    cloudColour = mix(cloudColour, colour * 1.04, smoothstep(0.2, 0.0, rise) * 0.62);
    cover = thick;
    colour = mix(colour, cloudColour, thick * mix(0.97, 0.6, uNight));
  }
  if (uRain > 0.01) {
    // one grey ceiling, darker here and there
    vec2 place = direction.xz / (max(direction.y, 0.0) + 0.16) + uTime * 0.004;
    float heavy = fractalNoise(place * 0.5) * 0.6 + fractalNoise(place * 1.3 + 5.0) * 0.4;
    vec3 ceiling = mix(uHazeColour, uSkyColour * mix(1.5, 0.35, smoothstep(0.3, 0.7, heavy)), smoothstep(0.0, 0.3, direction.y));
    cover = max(cover, uRain);
    colour = mix(colour, ceiling, uRain * 0.94);
  }
  colour += uSunColour * smoothstep(0.99935, 0.9998, dot(direction, uSunDirection)) * 2.0 * (1.0 - uNight) * (1.0 - cover);
  if (uNight > 0.4 && direction.y > 0.05) {
    vec2 star = floor(direction.xz / (direction.y + 0.25) * 210.0);
    colour +=
      vec3(0.8, 0.85, 1.0) *
      step(0.9975, random(star)) *
      random(star + 3.0) *
      (uNight - 0.4) *
      (1.0 - cover) *
      smoothstep(0.05, 0.5, direction.y);
  }
  gl_FragColor = vec4(toneMap(colour) + (random(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
