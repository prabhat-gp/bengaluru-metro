// Tunnels and stations below the ground. The light is worked out for every point, which is cheap because nothing else is drawn here.
// Defined from outside: HALL in a station, REACH of the haze in metres, WIDENED: metres the tracks are further apart, and the surfaces

uniform vec4 uHeadlight; // place and strength
uniform vec3 uHeadDirection;
uniform vec4 uTrain; // where its tail is along the line, its length, its direction, metres aside
uniform vec4 uCutaway; // x and z of the station that is shown cut open, 1 if there is one, height of the picture in pixels
varying vec3 vWorld, vNormal, vLocalNormal, vColour;
varying vec3 vLocal; // metres along, up and aside
varying vec2 vAcross;
varying float vSurface;

// a lamp on each wall every 10 m
float lampAt(vec3 p, vec3 n, vec3 lamp) {
  vec3 way = lamp - p;
  float r = dot(way, way);
  return max(dot(n, way) / sqrt(r) * 0.75 + 0.25, 0.0) / (1.6 + r);
}
float lamps(vec3 p, vec3 n) {
  p.x = mod(p.x, 10.0) - 5.0;
  float next = p.x > 0.0 ? 10.0 : -10.0;
  return lampAt(p, n, vec3(0.0, 3.7, 4.5)) +
  lampAt(p, n, vec3(0.0, 3.7, -4.5)) +
  lampAt(p, n, vec3(next, 3.7, 4.5)) +
  lampAt(p, n, vec3(next, 3.7, -4.5));
}

// long strips in the ceiling of a station
float stripAt(vec3 p, vec3 n, float aside) {
  vec2 way = vec2(aside - p.z, 4.8 - p.y);
  float r = length(way);
  return (max(dot(n.zy, way / r), 0.0) + abs(n.x) * 0.42) / (r + 0.7);
}
float strips(vec3 p, vec3 n) {
  return stripAt(p, n, 4.95) + stripAt(p, n, 8.45) + stripAt(p, n, -4.95) + stripAt(p, n, -8.45);
}

// the train lights the tunnel ahead of it, and its windows the wall beside it
vec3 trainLight(vec3 p) {
  vec3 way = vWorld - uHeadlight.xyz;
  float away = length(way);
  way /= away;
  float ahead = pow(max(dot(way, uHeadDirection), 0.0), 14.0) * exp(-away / 75.0);
  vec3 light = vec3(1.0, 0.95, 0.84) * uHeadlight.w * (max(dot(vNormal, -way), 0.0) * 0.8 + 0.2) * ahead * 2.4;

  float along = (p.x - uTrain.x) * uTrain.z,
    beside = smoothstep(-2.0, 3.0, along) * smoothstep(-2.0, 3.0, uTrain.y - along),
    aside = abs(p.z - uTrain.w * (1.0 + WIDENED / 2.08)),
    height = smoothstep(4.6, 2.2, p.y) * smoothstep(0.2, 1.3, p.y),
    windows = 0.55 + 0.45 * smoothstep(0.15, 0.4, abs(fract(along / 5.4) - 0.5));
  return light +
  vec3(1.0, 0.9, 0.74) * beside * exp(-max(aside - 1.5, 0.0) * 0.62) * height * windows * 0.42 * step(0.5, uHeadlight.w);
}

// rings of concrete with their joints, and stains that run down
vec3 lining(vec3 colour, vec3 p, float detail) {
  float ring = smoothstep(0.485, 0.5, abs(fract(p.x / 1.25) - 0.5)),
    round = atan(p.y - 1.7, p.z) * 1.75 + step(0.5, fract(p.x / 2.5)) * 0.5,
    joint = ring + 0.6 * smoothstep(0.045, 0.0, abs(fract(round) - 0.5)),
    stain = smoothstep(0.55, 0.95, fractalNoise(vec2(p.x * 0.35, p.z * 0.7 + p.y * 0.15)));
  colour *= 1.0 - 0.55 * detail * min(joint, 1.0);
  return colour * (1.0 - 0.35 * stain * smoothstep(6.0, 1.5, p.y));
}
vec3 trackBed(vec3 colour, vec3 p, float detail) {
  float aside = abs(p.z) - WIDENED,
    sleeper = step(0.62, fract(p.x / 0.65)) * step(0.92, aside) * step(aside, 3.24);
  colour = mix(colour, vec3(0.27, 0.265, 0.25), detail * sleeper);
  return colour * (1.0 - 0.4 * exp(-3.0 * abs(aside - 2.08)));
}
vec3 tiles(vec3 colour, vec3 p, float detail) {
  vec2 tile = fract(p.xz / 0.9);
  colour *= 0.86 + 0.28 * random(floor(p.xz / 0.9));
  return colour * (1.0 - 0.35 * detail * step(0.975, max(tile.x, tile.y)));
}
// the strips of light in a polished floor
float mirrored(vec3 p, vec3 sight) {
  float down = max(-sight.y, 0.02),
    aside = p.z + dot(sight.xz, vAcross) / down * 3.8,
    blur = (0.16 + 0.05 / down) * 2.4,
    sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float strip = (i < 2 ? 1.0 : -1.0) * (i == 0 || i == 2 ? 4.95 : 8.45);
    sum += smoothstep(blur, 0.0, abs(aside - strip));
  }
  return sum * (0.05 + 0.55 * pow(1.0 - down, 4.0)) * 1.25;
}
vec3 wallPanel(vec3 colour, vec3 p, float detail) {
  float panel = fract(p.x / 2.5),
    upright = smoothstep(0.006, 0.0, min(panel, 1.0 - panel)),
    level = smoothstep(0.02, 0.0, abs(p.y - 2.4));
  return colour * (1.0 - 0.4 * detail * upright - 0.25 * detail * level) * mix(0.72, 1.0, smoothstep(1.05, 1.5, p.y));
}
vec3 ceilingTiles(vec3 colour, vec3 p, float detail) {
  vec2 tile = fract(p.xz / 1.2);
  return colour * (1.0 - 0.28 * detail * step(0.965, max(tile.x, tile.y)));
}
float besideStrips(float aside) {
  return 0.34 + 0.55 * exp(-abs(abs(aside) - 4.95) * 1.3) + 0.55 * exp(-abs(abs(aside) - 8.45) * 1.3);
}

void main() {
  vec3 sight = normalize(vWorld - uCamera),
    n = normalize(vNormal),
    localN = normalize(vLocalNormal),
    p = vLocal;
  int surface = int(vSurface + 0.5);
  bool isShell = surface == LINING || surface == HOLE || surface >= PANEL && surface <= BAND;
  if (dot(n, sight) > 0.0) {
    if (isShell) discard; // seen from outside: the near side is cut away
    n = -n;
    localN = -localN;
  }
  float away = distance(vWorld, uCamera),
    detail = 1.0 - smoothstep(14.0, 60.0, away);
  #ifdef HALL
  vec3 lampColour = vec3(1.0, 0.985, 0.95);
  float brightness = strips(p, localN) * 1.05 + 0.16;
  #else
  vec3 lampColour = vec3(1.0, 0.93, 0.8);
  float brightness = lamps(p, localN) * 5.2 + 0.045;
  #endif

  vec3 colour = vColour * (0.82 + 0.36 * fractalNoise(vec2(p.x, p.y + p.z) * 0.55)),
    glow = vec3(0.0);
  if (surface == LINING) colour = lining(colour, p, detail);
  else if (surface == BED) colour = trackBed(colour, p, detail);
  else if (surface == LAMP) {
    if (abs(mod(p.x, 10.0) - 5.0) > 0.72) discard;
    glow = vec3(1.0, 0.95, 0.84) * 3.0;
  } else if (surface == STEEL) {
    colour *= 0.45;
    glow = lampColour * brightness * (0.18 + 0.9 * pow(1.0 - abs(dot(n, sight)), 3.0));
  } else if (surface == FLOOR) {
    colour = tiles(colour, p, detail);
    glow = lampColour * mirrored(p, sight);
  } else if (surface == PANEL) colour = wallPanel(colour, p, detail);
  else if (surface == CEILING) {
    colour = ceilingTiles(colour, p, detail);
    brightness = besideStrips(p.z);
  } else if (surface == STRIP) glow = vec3(1.0, 0.985, 0.95) * 1.9;
  else if (surface == BAND) {
    glow = colour * 0.22;
    colour *= 0.8;
  } else if (surface == STEPS) colour *= 0.55 + 0.45 * step(0.3, fract(p.y / 0.17));
  else if (surface == HOLE) colour = vec3(0.012);
  else if (surface == HOOD) glow = colour * 0.05;

  vec3 light = colour * (lampColour * brightness + trainLight(p)) + glow;
  // daylight comes in where the line climbs out
  float day = smoothstep(-9.5, -6.3, vWorld.y - p.y) * (1.0 - 0.6 * uNight);
  light += colour * (uHazeColour * 1.5 + uSunColour * 0.35) * day;
  float haze = 1.0 - exp(-pow(away / REACH, 1.5));
  light = mix(light, vec3(0.0042, 0.0046, 0.0058), haze * step(uCutaway.z, 0.5));
  gl_FragColor = vec4(toneMap(light * 1.5), 1.0);
  if (uCutaway.z > 0.5) {
    // a station cut open fades into the background
    vec3 behind = mix(vec3(0.055, 0.06, 0.072), vec3(0.115, 0.125, 0.15), gl_FragCoord.y / uCutaway.w);
    gl_FragColor.rgb = mix(behind, gl_FragColor.rgb, smoothstep(210.0, 95.0, distance(vWorld.xz, uCutaway.xy)));
  }
}
