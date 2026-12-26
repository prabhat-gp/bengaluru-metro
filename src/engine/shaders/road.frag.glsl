varying vec3 vWorld;
varying vec4 vRoad;

// a line of a width, no thinner than a pixel but fainter instead
float line(float away, float halfWidth, float blur) {
  return (1.0 - smoothstep(halfWidth, halfWidth + blur, away)) * min(1.0, (halfWidth * 2.0 + blur) / (blur * 1.6));
}

void main() {
  float away = distance(vWorld, uCamera),
    detail = 1.0 - smoothstep(260.0, 900.0, away),
    close = 1.0 - smoothstep(40.0, 150.0, away),
    aside = abs(vRoad.x),
    halfWidth = vRoad.z,
    isTwoWay = step(9.5, vRoad.w),
    rank = vRoad.w - 10.0 * isTwoWay,
    isMain = step(rank, 4.5),
    blur = max(fwidth(vRoad.x), 0.02),
    grain = noise(vWorld.xz * 0.55),
    patches = fractalNoise(vWorld.xz * 0.045),
    stones = close > 0.0 ? noise(vWorld.xz * 9.0) * 0.6 + noise(vWorld.xz * 23.0) * 0.4 : 0.5;
  // asphalt, mended here and there
  float mended = smoothstep(0.6, 0.62, fractalNoise(vWorld.xz * 0.031 + 5.0));
  vec3 colour = mix(vec3(0.118, 0.114, 0.108), vec3(0.082, 0.083, 0.087), isMain) * (0.74 + 0.3 * grain + 0.3 * patches);
  colour *= 1.0 - 0.2 * mended * detail;
  colour *= 1.0 + 0.34 * (stones - 0.5) * close;

  // main roads have a pavement with a kerb, lanes a strip of concrete slabs over the drain
  float strip = mix(0.62, 1.7, isMain),
    pavement = smoothstep(halfWidth - strip, halfWidth - strip + blur, aside),
    across = halfWidth - aside,
    slabLength = mix(1.1, 0.6, isMain),
    joint = max(
      line(abs(fract(vRoad.y / slabLength) - 0.5) * slabLength, 0.012, fwidth(vRoad.y)),
      isMain * line(abs(fract(across / 0.6) - 0.5) * 0.6, 0.012, blur)
    );
  vec3 slabs =
    vec3(0.235, 0.225, 0.208) * (0.72 + 0.34 * grain + 0.16 * random(floor(vec2(vRoad.y / slabLength, across / 0.6))) * close);
  slabs *= 1.0 - 0.5 * joint * close;
  colour = mix(colour, slabs, pavement * mix(0.85, 0.95, isMain));
  // the kerb is painted black and yellow, and the wheels have left darker tracks
  float kerb = line(abs(aside - halfWidth + strip), 0.09, blur);
  vec3 kerbPaint = mix(vec3(0.035), vec3(0.5, 0.36, 0.05), smoothstep(-0.1, 0.1, sin(vRoad.y * 3.4)));
  colour = mix(colour, kerbPaint, isMain * detail * kerb * 0.9);
  colour *= 1.0 - 0.18 * detail * (1.0 - pavement) * smoothstep(0.55, 0.95, sin(vRoad.x * 3.81) * 0.5 + 0.5);

  // white dashes between the lanes, a line at the edge
  float toLane = abs(fract(vRoad.x / 3.3 + 0.5) - 0.5) * 3.3,
    worn = 0.62 + 0.38 * smoothstep(0.3, 0.5, grain),
    dashes = smoothstep(0.0, 0.02, fract(vRoad.y / 9.0) - 0.62) * line(toLane, 0.06, blur) * step(aside, halfWidth - 2.6),
    edge = line(abs(aside - halfWidth + 2.1), 0.06, blur);
  colour = mix(colour, vec3(0.62, 0.61, 0.58), detail * isMain * worn * max(dashes, edge * 0.8));
  // the largest have a strip in the middle, with a kerb and shrubs on it
  float hasMiddle = isTwoWay * step(rank, 2.5) * detail,
    middle = 1.0 - smoothstep(0.62, 0.62 + blur, aside),
    shrubs = 1.0 - smoothstep(0.42, 0.42 + blur, aside),
    leaves = noise(vWorld.xz * 1.6) * 0.6 + stones * 0.4;
  colour = mix(colour, kerbPaint, hasMiddle * middle);
  colour = mix(colour, mix(vec3(0.03, 0.055, 0.016), vec3(0.09, 0.13, 0.035), leaves), hasMiddle * shrubs);

  colour *= groundLight(vWorld);
  float toLamp = length(vec2(fract(vRoad.y / 34.0) - 0.5, (aside - halfWidth + 1.0) / 34.0)) * 34.0;
  colour += vec3(1.0, 0.62, 0.28) * uNight * (isMain * 0.2 * exp(-toLamp * toLamp * 0.012) + 0.035);
  colour = wet(colour, vWorld, smoothstep(0.42, 0.62, patches) * (1.0 - pavement));
  float opacity = (1.0 - smoothstep(1700.0, 4600.0, away)) * (1.0 - smoothstep(halfWidth - blur, halfWidth, aside));
  gl_FragColor = vec4(finish(colour, vWorld), opacity);
}
