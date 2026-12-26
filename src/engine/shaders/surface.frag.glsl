// Squares, lawns and flower beds. The kinds are numbered in surfaces.js
varying vec3 vWorld;
flat varying float vKind;

vec3 slabs(vec2 p, float size, float close) {
  vec2 cell = abs(fract(p / size) - 0.5);
  float joint = smoothstep(0.47, 0.492, max(cell.x, cell.y)) * close;
  return vec3(0.29, 0.272, 0.245) * (0.86 + 0.2 * random(floor(p / size)) * close + 0.1 * (1.0 - close)) * (1.0 - 0.4 * joint);
}

void main() {
  vec2 p = vWorld.xz;
  float away = distance(vWorld, uCamera),
    close = 1.0 - smoothstep(60.0, 260.0, away),
    grain = noise(p * 0.55),
    fine = close > 0.0 ? noise(p * 7.1) * 0.5 + noise(p * 19.0) * 0.5 : 0.5,
    large = fractalNoise(p * 0.03),
    puddles = 0.0;
  vec3 colour;
  if (vKind > 6.5) {
    // bare red earth, where something is going to be built: tracks of lorries, and weeds here and there
    colour = mix(vec3(0.165, 0.115, 0.078), vec3(0.235, 0.187, 0.14), smoothstep(0.3, 0.7, large)) * (0.8 + 0.4 * grain);
    colour = mix(colour, vec3(0.1, 0.115, 0.04), 0.7 * smoothstep(0.56, 0.72, fractalNoise(p * 0.017 + 7.0)));
    colour *= 1.0 + 0.2 * (fine - 0.5);
  } else if (vKind < 0.5 || vKind > 5.5) {
    // asphalt, with oil where the buses stand
    colour = vec3(0.098, 0.097, 0.099) * (0.74 + 0.26 * grain + 0.42 * large) * (1.0 + 0.3 * (fine - 0.5) * close);
    colour *= 1.0 - 0.25 * smoothstep(0.6, 0.75, fractalNoise(p * 0.11 + 4.0));
    puddles = smoothstep(0.45, 0.62, large);
    if (vKind > 5.5) {
      // places for buses, one every 4 metres, 13 long, with a lane for walking after each row
      vec2 bay = vec2(abs(fract(p.x / 4.0) - 0.5) * 4.0, mod(p.y, 26.0));
      float side = smoothstep(1.92, 1.97, bay.x) * step(bay.y, 13.0),
        ends = smoothstep(0.09, 0.05, abs(bay.y - 0.1)),
        arrow = step(abs(mod(p.x, 24.0) - 12.0), 2.2) * smoothstep(0.1, 0.06, abs(bay.y - 19.5)) * 0.8;
      colour = mix(
        colour,
        vec3(0.46, 0.45, 0.4),
        max(max(side, ends), arrow) * (0.45 + 0.35 * fine) * (1.0 - smoothstep(140.0, 420.0, away))
      );
    }
  } else if (vKind < 1.5) {
    colour = slabs(p, 2.4, close) * (0.78 + 0.22 * grain + 0.24 * large);
    puddles = 0.4;
  } else if (vKind < 3.5) {
    float mown = 0.5 + 0.5 * smoothstep(-0.2, 0.2, sin((p.x * 0.8 + p.y * 0.6) * 0.75));
    colour = mix(vec3(0.05, 0.088, 0.02), vec3(0.085, 0.128, 0.032), 0.45 * large + 0.35 * grain + 0.2 * mown);
    colour *= 0.82 + 0.4 * fine;
    if (vKind > 2.5) {
      // beds in rows, each of one colour
      float row = p.x * 0.6 - p.y * 0.8,
        colourOf = random(vec2(floor(row / 2.2), floor((p.x * 0.8 + p.y * 0.6) / 14.0)));
      vec3 bloom =
        colourOf < 0.3
          ? vec3(0.62, 0.07, 0.03)
          : colourOf < 0.55
            ? vec3(0.72, 0.42, 0.04)
            : colourOf < 0.8
              ? vec3(0.55, 0.12, 0.33)
              : vec3(0.6, 0.57, 0.5);
      float between = smoothstep(0.3, 0.42, abs(fract(row / 2.2) - 0.5));
      colour = mix(colour, bloom, (1.0 - between) * mix(0.55, smoothstep(0.42, 0.6, noise(p * 5.0)) * 0.9, close));
    }
  } else if (vKind < 4.5) colour = vec3(0.3, 0.2, 0.125) * (0.74 + 0.3 * grain + 0.24 * large) * (1.0 + 0.2 * (fine - 0.5));
  else colour = vec3(0.34, 0.1, 0.065) * (0.85 + 0.2 * grain + 0.1 * fine);
  if (vKind > 1.5 && vKind < 4.5) colour = atYourFeet(colour, p, away);
  colour *= groundLight(vWorld);
  colour += vec3(1.0, 0.62, 0.3) * uNight * (vKind < 1.5 || vKind > 5.5 ? 0.035 : 0.006);
  colour = wet(colour, vWorld, puddles);
  float seen = (1.0 - smoothstep(2600.0, 5200.0, away)) * (1.0 - uMap);
  gl_FragColor = vec4(finish(colour, vWorld), seen);
}
