// Comes before the fragment shaders for the ground

// What the ground looks like at your feet: blades of grass, or grit. Each size fades out before it is smaller than a pixel
vec3 atYourFeet(vec3 colour, vec2 p, float away) {
  if (away > 70.0) return colour;
  float pixel = max(length(dFdx(p)), length(dFdy(p))),
    grassy = smoothstep(0.0, 0.016, colour.g - colour.r),
    large = 1.0 - smoothstep(0.2, 0.6, pixel * 5.0),
    middle = 1.0 - smoothstep(0.2, 0.6, pixel * 15.0),
    small = 1.0 - smoothstep(0.2, 0.6, pixel * 42.0);
  vec2 q = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
  float clumps = noise(p * 5.0) - 0.5,
    blades = max(noise(p * vec2(38.0, 19.0)), noise(q * vec2(21.0, 41.0) + 9.0)) - 0.62,
    grit = noise(q * 42.0) - 0.5,
    grass = 0.62 * clumps * large + 0.85 * blades * middle,
    stones = 0.2 * clumps * large + 0.24 * (noise(q * 15.0) - 0.5) * middle + 0.3 * grit * small;
  colour *= max(0.25, 1.0 + mix(stones, grass, grassy));
  return colour + vec3(0.012, 0.018, 0.002) * grassy * middle * smoothstep(0.12, 0.34, blades); // the tips are lighter
}
