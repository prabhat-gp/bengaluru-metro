// Windows, glass and niches are drawn here, so that the models stay small. The kinds of walls are defined from outside

varying vec3 vWorld, vNormal, vColour;
varying vec2 vUv;
flat varying int vWall;

float within(float x, float from, float to, float blur) {
  return smoothstep(from - blur, from + blur, x) * (1.0 - smoothstep(to - blur, to + blur, x));
}

void main() {
  vec3 n = normalize(vNormal),
    sight = normalize(vWorld - uCamera);
  if (!gl_FrontFacing) n = -n;
  vec2 bay = fract(vUv),
    id = floor(vUv),
    blur = clamp(fwidth(vUv) * 0.7, 0.004, 0.4);
  float detail = 1.0 - smoothstep(0.35, 0.9, max(blur.x, blur.y) * 2.2),
    glass = 0.0;
  vec3 colour = vColour * (0.86 + 0.22 * fractalNoise(vWorld.xz * 0.12 + vWorld.y * 0.2));

  if (vWall == BATTLEMENTS) {
    if (bay.x < 0.45 && vUv.y > 0.45) discard;
  } else if (vWall == NICHES) {
    float niche = within(bay.x, 0.28, 0.72, blur.x) * within(bay.y, 0.1, 0.7, blur.y),
      cornice = within(bay.y, 0.84, 1.2, blur.y);
    colour *= mix(0.86, (1.0 - 0.62 * niche) * (0.9 + 0.25 * cornice), detail);
  } else if (vWall == ARCHES) {
    float round = length(vec2((bay.x - 0.5) / 0.17, (bay.y - 0.6) / 0.15)),
      isTop = step(0.6, bay.y),
      opening = max(
        within(bay.x, 0.33, 0.67, blur.x) * within(bay.y, 0.14, 0.6, blur.y),
        (1.0 - smoothstep(0.9, 1.1, round)) * isTop
      ),
      trim = max(
        within(bay.x, 0.25, 0.75, blur.x) * within(bay.y, 0.08, 0.62, blur.y),
        (1.0 - smoothstep(1.3, 1.5, round)) * isTop
      );
    colour = mix(colour, vec3(0.62, 0.58, 0.5), trim * (1.0 - opening) * 0.8 * detail);
    colour = mix(colour, vec3(0.03, 0.035, 0.04), opening * mix(0.5, 1.0, detail));
    colour = mix(colour, vec3(0.6, 0.56, 0.49), within(bay.y, 0.93, 1.2, blur.y) * detail);
    glass = opening;
  } else if (vWall == PIERS) {
    float strip = within(bay.x, 0.2, 0.8, blur.x),
      storey = 1.0 - within(bay.y, 0.26, 1.3, blur.y);
    vec3 pane = mix(vec3(0.02, 0.032, 0.052), vec3(0.1, 0.12, 0.14), storey * detail);
    colour = mix(colour, pane, strip * mix(0.75, 1.0, detail));
    glass = strip * (1.0 - storey * 0.6);
  } else if (vWall == CURTAIN || vWall == GLOW) {
    float frame = 1.0 - within(bay.x, 0.05, 0.95, blur.x) * within(bay.y, 0.07, 1.3, blur.y);
    colour = mix(vColour * (0.65 + 0.5 * random(id)), vec3(0.36, 0.38, 0.4), frame * mix(0.35, 0.8, detail));
    glass = 1.0 - frame * detail;
  }

  float open = n.y < -0.3 ? 0.55 : mix(0.6, 1.0, smoothstep(0.0, 9.0, vWorld.y));
  vec3 light = lit(colour, n, open, 1.0),
    ray = reflect(sight, n);
  light = mix(light, skyAt(vec3(ray.x, abs(ray.y), ray.z)), glass * (0.2 + 0.6 * pow(1.0 - max(dot(-sight, n), 0.0), 3.0)));

  bool isModern = vWall == GLOW || vWall == CURTAIN || vWall == PIERS;
  vec2 room = vec2(floor(id.x / (isModern ? 4.0 : 1.0)), id.y);
  float isOn = vWall == GLOW ? 0.75 : step(0.5, random(room + float(vWall) * 7.0)) * (0.65 + 0.35 * random(id)),
    roof = step(0.5, n.y);
  vec3 lamp = isModern ? mix(vec3(1.0, 0.74, 0.44), vec3(0.95, 0.96, 1.0), 0.6) : vec3(1.0, 0.74, 0.44),
    floodlight = isModern
      ? vec3(1.0, 0.86, 0.66) * 0.22 * (1.0 - 0.85 * roof)
      : vec3(1.0, 0.8, 0.52) * (0.95 * exp(-vWorld.y * 0.03) + 0.18) * (1.0 - 0.8 * roof);
  light += uNight * (lamp * glass * isOn * 0.3 * mix(0.7, 1.0, detail) + colour * floodlight * (1.0 - glass));

  vec3 ink = mix(vec3(0.8, 0.77, 0.71), pow(vColour, vec3(0.4545)), 0.45) * (n.y > 0.5 ? 1.05 : 0.9);
  gl_FragColor = vec4(onPaper(finish(light, vWorld), ink, vWorld), 1.0);
}
