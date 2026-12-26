// Comes before the shaders for the ground: what it is made of, close by

uniform sampler2D uDensity; // how many buildings there are
uniform vec4 uDensityArea; // west and north edge, width and height in metres
uniform sampler2D uSoil; // seen from space: red how green it is, green how bare: tools/build_soil.py
uniform vec3 uSoilArea; // west and north edge, size in metres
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
vec3 upClose(vec3 town, vec2 soil, float medium, float fine, float detail, float away, float crowded) {
  float nearby = 1.0 - smoothstep(60.0, 260.0, away),
    blades = nearby > 0.0 ? noise(vWorld.xz * 2.7) * 0.6 + noise(vWorld.xz * 7.1 + 3.0) * 0.4 : 0.5,
    edge = mix(0.05, 0.012, nearby),
    yard = smoothstep(
      0.51 - edge,
      0.51 + edge,
      noise(vWorld.xz * 0.05 + 11.0) + 0.03 * (fine - 0.5) + 0.34 * crowded + 0.12 - 0.5 * soil.g
    ),
    grass =
      fractalNoise(vWorld.xz * 0.028 + 7.0) * 0.6 +
      0.16 * fine +
      0.2 * (blades - 0.5) * nearby +
      0.62 * soil.r +
      GRASSY -
      0.2 -
      0.3 * soil.g,
    tufts = smoothstep(0.57 - edge * 2.0, 0.57 + edge * 2.0, grass);
  vec2 turnedPlace = vec2(vWorld.x * 0.86 - vWorld.z * 0.5, vWorld.x * 0.5 + vWorld.z * 0.86),
    slab = abs(fract(turnedPlace / 1.8) - 0.5);
  vec3 paved = vec3(0.225, 0.218, 0.205) * mix(vec3(1.0), GROUND_TINT, 0.6) * (0.78 + 0.28 * medium + 0.1 * blades);
  paved *= 1.0 - 0.34 * smoothstep(0.47, 0.49, max(slab.x, slab.y)) * nearby * (1.0 - tufts); // no lines through grass
  town *= 1.0 + 0.3 * (blades - 0.5) * nearby;
  town = mix(town, paved, yard * detail * 0.9);
  return mix(
    town,
    mix(vec3(0.045, 0.068, 0.02), vec3(0.1, 0.112, 0.042), blades) * GRASS_TINT,
    tufts * detail * (1.0 - yard * 0.85 * (1.0 - soil.r)) * 0.92
  );
}

// Far away only some of the houses are models. The others are painted: roofs in rows, with a dark side and lanes between them
vec4 paintedRoofs(vec2 p) {
  float block = random(floor(p / 420.0));
  float angle = block * 1.2 - 0.35;
  vec2 q = vec2(p.x * cos(angle) + p.y * sin(angle), p.y * cos(angle) - p.x * sin(angle)) / vec2(13.0, 17.0);
  q.x += 0.4 * random(vec2(floor(q.y), block));
  vec2 id = floor(q),
    inCell = q - id,
    blur = clamp(fwidth(q), 0.01, 1.0);
  float chance = random(id + block * 50.0),
    side = 0.1 + 0.14 * random(id + 9.0);
  vec2 from = smoothstep(vec2(side) - blur, vec2(side) + blur, inCell),
    to = 1.0 - smoothstep(vec2(0.94) - blur, vec2(0.94) + blur, inCell);
  float roof = from.x * from.y * to.x * to.y,
    known = 1.0 - smoothstep(0.35, 0.8, max(blur.x, blur.y));
  vec3 colour = chance < 0.1 ? vec3(0.27, 0.12, 0.075) : chance < 0.3 ? vec3(0.4, 0.39, 0.37) : vec3(0.31, 0.285, 0.24);
  colour *= 0.75 + 0.45 * random(id + 3.0);
  return vec4(mix(vec3(0.27, 0.245, 0.21), mix(vec3(0.085, 0.082, 0.08), colour, roof), known), step(0.16, random(id + 21.0)));
}

// green, wooded and builtUp: from 0 to 1
vec3 earth(float green, float wooded, float builtUp, float away) {
  float detail = 1.0 - smoothstep(300.0, 2400.0, away),
    pattern = 1.0 - smoothstep(5000.0, 16000.0, away),
    density = texture2D(uDensity, (vWorld.xz - uDensityArea.xy) / uDensityArea.zw).r * inside(uDensityArea, 500.0),
    large = fractalNoise(vWorld.xz * 0.013),
    medium = fractalNoise(vWorld.xz * 0.09 + 3.0),
    fine = noise(vWorld.xz * 0.42);
  vec2 inSoil = (vWorld.xz - uSoilArea.xy) / uSoilArea.z,
    soil = texture2D(uSoil, vec2(inSoil.x, 1.0 - inSoil.y)).rg * inside(vec4(uSoilArea.xy, uSoilArea.zz), 900.0);
  vec3 town = mix(vec3(0.152, 0.147, 0.126), vec3(0.166, 0.163, 0.15), smoothstep(0.35, 0.6, medium) * 0.7 + 0.3 * large);
  town = mix(town, vec3(0.225, 0.172, 0.116), soil.g * 0.7);
  town = mix(town, vec3(0.262, 0.246, 0.218), smoothstep(1000.0, 4200.0, away) * 0.8);
  // from further away the green between the houses
  town = mix(
    town,
    vec3(0.072, 0.094, 0.034),
    smoothstep(0.3, 0.8, soil.r + 0.3 * (medium - 0.5)) * smoothstep(300.0, 1500.0, away) * 0.8
  );
  town *= GROUND_TINT;
  if (detail > 0.01) town = upClose(town, soil, medium, fine, detail, away, density);
  float farHouses = smoothstep(1100.0, 3000.0, away) * smoothstep(0.1, 0.45, density) * (1.0 - smoothstep(0.35, 0.75, soil.r));
  if (farHouses > 0.01) {
    vec4 roofs = paintedRoofs(vWorld.xz);
    town = mix(town, roofs.rgb * PAINTED_TINT, farHouses * roofs.a * (1.0 - soil.g));
  }
  vec3 colour = mix(
    fields(vWorld.xz) * GRASS_TINT,
    town,
    smoothstep(0.12, 0.55, max(max(builtUp, density * 1.6), URBAN * inside(uDensityArea, 900.0)))
  );
  colour = mix(colour, mix(vec3(0.066, 0.106, 0.027), vec3(0.098, 0.126, 0.04), large) * GRASS_TINT, green);
  if (wooded > 0.02) {
    vec2 p = vWorld.xz * 0.082;
    float top = treetops(p, vec2(0.0)),
      towardsSun = treetops(p, uSunDirection.xz);
    vec3 wood = vec3(0.04, 0.06, 0.022) * LEAVES_TINT * (0.45 + 1.05 * top + clamp((top - towardsSun) * 3.4, -0.45, 0.9));
    colour = mix(colour, wood, wooded * 0.86 * (1.0 - smoothstep(7000.0, 16000.0, away) * 0.5));
  }
  colour *= mix(1.0, 0.62 + 0.76 * large, pattern * 0.8);
  colour *= mix(1.0, 0.62 + 0.42 * fine + 0.36 * medium, detail * 0.85 * (1.0 - wooded));
  colour *= 1.0 - 0.22 * density * pattern * (1.0 - green);
  colour = atYourFeet(colour, vWorld.xz, away);
  float streetlight = density * density * (0.05 + 0.13 * texture2D(uNoise, vWorld.xz * 0.0021).b * pattern) * (1.0 - green * 0.8);
  return wet(colour * groundLight(vWorld), vWorld, smoothstep(0.6, 0.72, medium) * detail) +
  vec3(1.0, 0.6, 0.3) * uNight * streetlight;
}
