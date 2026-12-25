// Comes before the shaders for the ground: what it is made of, close by

uniform sampler2D uDensity; // how many buildings there are
uniform vec4 uDensityArea; // west and north edge, width and height in metres
varying vec3 vWorld;

// 1 inside an area, fading to 0 at its edges
float inside(vec4 area, float fade) {
  vec2 a = vWorld.xz - area.xy,
    b = area.xy + area.zw - vWorld.xz;
  return smoothstep(0.0, fade, min(min(a.x, a.y), min(b.x, b.y)));
}

// outside the city there are patches with different crops, and hedges between them
vec3 fields(vec2 p) {
  vec2 patchSize = vec2(150.0, 96.0),
    r = vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34) + (fractalNoise(p * 0.0016) - 0.5) * 260.0,
    id = floor(r / patchSize),
    toEdge = abs(fract(r / patchSize) - 0.5);
  float crop = random(id);
  vec3 colour =
    crop < 0.3
      ? vec3(0.088, 0.112, 0.04)
      : crop < 0.52
        ? vec3(0.15, 0.134, 0.07)
        : crop < 0.7
          ? vec3(0.172, 0.118, 0.074)
          : crop < 0.88
            ? vec3(0.066, 0.092, 0.036)
            : vec3(0.122, 0.12, 0.052);
  colour *= 0.82 + 0.36 * random(id + 7.0);
  return mix(colour, vec3(0.06, 0.078, 0.032), smoothstep(0.455, 0.49, max(toEdge.x, toEdge.y)) * 0.6);
}
float treetops(vec2 p, vec2 shift) {
  return noise(p + shift * 0.3) * 0.7 + noise(p * 2.1 + 5.0 + shift * 0.5) * 0.3;
}

// close by: paved yards with a clear edge, trodden earth, and grass in tufts
vec3 upClose(vec3 town, float medium, float fine, float detail, float away) {
  float nearby = 1.0 - smoothstep(60.0, 260.0, away),
    blades = nearby > 0.0 ? noise(vWorld.xz * 2.7) * 0.6 + noise(vWorld.xz * 7.1 + 3.0) * 0.4 : 0.5,
    edge = mix(0.05, 0.012, nearby),
    yard = smoothstep(0.51 - edge, 0.51 + edge, noise(vWorld.xz * 0.05 + 11.0) + 0.03 * (fine - 0.5)),
    grass = fractalNoise(vWorld.xz * 0.028 + 7.0) * 0.75 + 0.2 * fine + 0.24 * (blades - 0.5) * nearby,
    tufts = smoothstep(0.57 - edge * 2.0, 0.57 + edge * 2.0, grass);
  vec2 turnedPlace = vec2(vWorld.x * 0.86 - vWorld.z * 0.5, vWorld.x * 0.5 + vWorld.z * 0.86),
    slab = abs(fract(turnedPlace / 1.8) - 0.5);
  vec3 paved = vec3(0.2, 0.19, 0.172) * (0.78 + 0.28 * medium + 0.1 * blades);
  paved *= 1.0 - 0.34 * smoothstep(0.47, 0.49, max(slab.x, slab.y)) * nearby;
  town *= 1.0 + 0.3 * (blades - 0.5) * nearby;
  town = mix(town, paved, yard * detail * 0.9);
  return mix(town, mix(vec3(0.045, 0.068, 0.02), vec3(0.1, 0.112, 0.042), blades), tufts * detail * (1.0 - yard * 0.85) * 0.85);
}

// green, wooded and builtUp: from 0 to 1
vec3 earth(float green, float wooded, float builtUp, float away) {
  float detail = 1.0 - smoothstep(300.0, 2400.0, away),
    pattern = 1.0 - smoothstep(5000.0, 16000.0, away),
    density = texture2D(uDensity, (vWorld.xz - uDensityArea.xy) / uDensityArea.zw).r * inside(uDensityArea, 500.0),
    large = fractalNoise(vWorld.xz * 0.013),
    medium = fractalNoise(vWorld.xz * 0.09 + 3.0),
    fine = noise(vWorld.xz * 0.42);
  vec3 town = mix(vec3(0.178, 0.144, 0.106), vec3(0.17, 0.156, 0.134), smoothstep(0.35, 0.6, medium) * 0.7 + 0.3 * large);
  town = mix(town, vec3(0.3, 0.268, 0.222), smoothstep(1000.0, 4200.0, away) * 0.8);
  if (detail > 0.01) town = upClose(town, medium, fine, detail, away);
  vec3 colour = mix(fields(vWorld.xz), town, smoothstep(0.12, 0.55, max(builtUp, density * 1.6)));
  colour = mix(colour, mix(vec3(0.066, 0.106, 0.027), vec3(0.098, 0.126, 0.04), large), green);
  if (wooded > 0.02) {
    vec2 p = vWorld.xz * 0.082;
    float top = treetops(p, vec2(0.0)),
      towardsSun = treetops(p, uSunDirection.xz);
    vec3 wood = vec3(0.04, 0.06, 0.022) * (0.45 + 1.05 * top + clamp((top - towardsSun) * 3.4, -0.45, 0.9));
    colour = mix(colour, wood, wooded * 0.86 * (1.0 - smoothstep(7000.0, 16000.0, away) * 0.5));
  }
  colour *= mix(1.0, 0.62 + 0.76 * large, pattern * 0.8);
  colour *= mix(1.0, 0.62 + 0.42 * fine + 0.36 * medium, detail * 0.85 * (1.0 - wooded));
  colour *= 1.0 - 0.22 * density * pattern * (1.0 - green);
  float streetlight = density * density * (0.05 + 0.13 * texture2D(uNoise, vWorld.xz * 0.0021).b * pattern) * (1.0 - green * 0.8);
  return wet(colour * groundLight(), vWorld, smoothstep(0.6, 0.72, medium) * detail) + vec3(1.0, 0.6, 0.3) * uNight * streetlight;
}
