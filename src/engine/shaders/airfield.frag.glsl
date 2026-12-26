// Runways (kind 0), taxiways (1), aprons (2), and the open ground between them: rough (3) and mown (4)
varying vec3 vWorld;
varying vec4 vStrip;
flat varying float vKind;

float band(float away, float halfWidth, float blur) {
  return (1.0 - smoothstep(halfWidth, halfWidth + blur, away)) * min(1.0, (halfWidth * 2.0 + blur) / (blur * 1.6));
}

void main() {
  vec2 p = vWorld.xz;
  float away = distance(vWorld, uCamera),
    aside = abs(vStrip.x),
    blur = max(fwidth(vStrip.x), 0.03),
    fromEnd = min(vStrip.y, vStrip.w - vStrip.y),
    grain = noise(p * 0.5),
    large = fractalNoise(p * 0.02),
    lights = 0.0;
  vec3 colour,
    lamp = vec3(1.0, 0.86, 0.6);
  if (vKind > 2.5) {
    // dry grass with bare earth in it, and stripes where it is mown
    float bare = smoothstep(0.52, 0.72, fractalNoise(p * 0.011 + 3.0) + 0.12 * (grain - 0.5)) * (4.0 - vKind),
      stripe = smoothstep(-0.25, 0.25, sin(p.y * 0.35)) * (vKind - 3.0) * (1.0 - smoothstep(500.0, 1800.0, away));
    colour = mix(vec3(0.08, 0.1, 0.038), vec3(0.122, 0.126, 0.058), large);
    colour = mix(colour, vec3(0.2, 0.137, 0.085), bare * 0.6);
    colour = mix(colour, vec3(0.074, 0.106, 0.034), (vKind - 3.0) * 0.75) * (1.0 - 0.1 * stripe);
    float near = 1.0 - smoothstep(40.0, 200.0, away);
    if (near > 0.0) colour *= 1.0 + near * (noise(p * 7.1) + noise(p * 19.0) - 1.0) * 0.55;
    colour *= 0.78 + 0.3 * grain + 0.22 * noise(p * 2.3) * (1.0 - smoothstep(80.0, 400.0, away));
  } else if (vKind > 1.5) {
    // slabs of concrete, darker where the planes stand
    vec2 cell = abs(fract(p / 7.5) - 0.5);
    float joint = smoothstep(0.485, 0.495, max(cell.x, cell.y)) * (1.0 - smoothstep(120.0, 500.0, away));
    colour = vec3(0.205, 0.2, 0.19) * (0.72 + 0.26 * grain + 0.3 * large) * (1.0 - 0.35 * joint);
  } else {
    colour = mix(vec3(0.1, 0.1, 0.103), vec3(0.15, 0.147, 0.142), vKind) * (0.72 + 0.26 * grain + 0.36 * large);
    if (vKind < 0.5) {
      // rubber where the wheels touch down
      float rubber = smoothstep(150.0, 350.0, fromEnd) * smoothstep(1000.0, 500.0, fromEnd) * smoothstep(9.0, 3.0, aside);
      colour *= 1.0 - 0.45 * rubber * (0.6 + 0.4 * noise(vec2(p.x + p.y, 1.0) * 0.2));
      float inside = 1.0 - smoothstep(20.0, 20.0 + blur, aside),
        middle = band(aside, 0.45, blur) * step(0.45, fract(vStrip.y / 60.0)) * step(90.0, fromEnd),
        edges = band(abs(aside - 21.0), 0.45, blur),
        bars =
          step(12.0, fromEnd) *
          step(fromEnd, 42.0) *
          band(abs(fract(aside / 3.6) - 0.5) * 3.6, 0.9, blur) *
          inside *
          step(1.8, aside),
        aiming = step(300.0, fromEnd) * step(fromEnd, 350.0) * band(abs(aside - 9.0), 3.0, blur);
      colour = mix(colour, vec3(0.66, 0.65, 0.62), max(max(middle, edges), max(bars, aiming)) * (0.78 + 0.2 * grain));
    } else colour = mix(colour, vec3(0.62, 0.4, 0.03), band(aside, 0.16, blur) * (1.0 - smoothstep(500.0, 1500.0, away)));
    // lamps along the edges: white on runways, blue on taxiways
    float every = mix(60.0, 45.0, vKind),
      size = max(0.5, away * 0.0014);
    vec2 toLamp = vec2(aside - vStrip.z + 1.0, abs(fract(vStrip.y / every) - 0.5) * every);
    lights = exp(-dot(toLamp, toLamp) / (size * size)) * min(1.0, 900.0 / away + 0.25);
    lamp = mix(lamp, vec3(0.08, 0.2, 1.0), vKind);
  }
  colour *= groundLight(vWorld);
  colour += vec3(1.0, 0.72, 0.4) * uNight * (vKind > 2.5 ? 0.004 : vKind > 1.5 ? 0.05 : 0.008);
  colour = wet(colour, vWorld, smoothstep(0.5, 0.65, large));
  colour += lamp * lights * uNight * 2.4;
  float edge = vKind > 1.5 ? 1.0 : 1.0 - smoothstep(vStrip.z - blur, vStrip.z, aside) * 0.999;
  gl_FragColor = vec4(finish(colour, vWorld), edge * (1.0 - smoothstep(14000.0, 21000.0, away)) * (1.0 - uMap));
}
