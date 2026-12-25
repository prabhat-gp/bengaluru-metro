varying vec3 vWorld;
varying vec4 vRoad;

void main() {
  float away = distance(vWorld, uCamera),
    detail = 1.0 - smoothstep(220.0, 800.0, away),
    aside = abs(vRoad.x),
    halfWidth = vRoad.z,
    isMain = step(vRoad.w, 4.5),
    blur = max(fwidth(vRoad.x), 0.04),
    grain = noise(vWorld.xz * 0.55),
    patches = fractalNoise(vWorld.xz * 0.045);
  vec3 colour = mix(vec3(0.085, 0.078, 0.068), vec3(0.06, 0.06, 0.062), isMain) * (0.66 + 0.42 * grain + 0.42 * patches);
  // the pavement and its kerb
  float pavement = isMain * smoothstep(halfWidth - 1.7, halfWidth - 1.7 + blur, aside),
    kerb = 1.0 - smoothstep(0.0, 0.16 + blur, abs(aside - halfWidth + 1.62));
  colour = mix(colour, vec3(0.155, 0.142, 0.122) * (0.7 + 0.5 * grain), pavement * 0.85);
  // the kerb is painted black and yellow, and the wheels have left darker tracks
  vec3 kerbPaint = mix(vec3(0.03), vec3(0.42, 0.3, 0.04), smoothstep(-0.1, 0.1, sin(vRoad.y * 3.4)));
  colour = mix(colour, kerbPaint, isMain * detail * kerb * 0.8);
  colour *= 1.0 - 0.16 * isMain * detail * (1.0 - pavement) * smoothstep(0.55, 0.95, sin(vRoad.x * 3.81) * 0.5 + 0.5);
  // slabs on the pavement
  vec2 slab = abs(fract(vRoad.xy / 0.9) - 0.5);
  colour *= 1.0 - 0.3 * pavement * (1.0 - smoothstep(40.0, 130.0, away)) * smoothstep(0.44, 0.48, max(slab.x, slab.y));
  // white dashes between the lanes, a yellow line at the edge
  float toLane = abs(fract(vRoad.x / 3.3 + 0.5) - 0.5) * 3.3,
    dashes = step(0.55, fract(vRoad.y / 9.0)) * (1.0 - smoothstep(0.06, 0.06 + blur, toLane)) * step(aside, halfWidth - 2.6),
    edge = 1.0 - smoothstep(0.07, 0.07 + blur, abs(aside - halfWidth + 2.1));
  colour = mix(colour, vec3(0.42), detail * isMain * dashes * 0.75);
  colour = mix(colour, vec3(0.46, 0.4, 0.16), detail * isMain * edge * 0.6);

  colour *= groundLight();
  float toLamp = length(vec2(fract(vRoad.y / 34.0) - 0.5, (aside - halfWidth + 1.0) / 34.0)) * 34.0;
  colour += vec3(1.0, 0.62, 0.28) * uNight * (isMain * 0.2 * exp(-toLamp * toLamp * 0.012) + 0.035);
  colour = wet(colour, vWorld, smoothstep(0.42, 0.62, patches));
  float opacity = (1.0 - smoothstep(1700.0, 4600.0, away)) * (1.0 - smoothstep(halfWidth - 0.25, halfWidth, aside) * 0.6);
  gl_FragColor = vec4(finish(colour, vWorld), opacity * 0.95);
}
