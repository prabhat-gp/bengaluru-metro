varying vec3 vWorld, vNormal, vLineColour, vPoint, vPointNormal, vSight;
varying vec2 vUv, vTrack;
varying float vDoor, vLight; // vLight: how much of the light around reaches this place
flat varying float vPart, vLook; // see tools/blender/train.py; which of the painted fronts
const float SIDE = 0.0,
  ROOF = 1.0,
  NOSE = 2.0,
  PLAIN = 3.0,
  RUBBER = 4.0,
  LEAF = 0.71, // half of an open door
  CRISP = 0.7;
uniform sampler2D uSkin;
uniform float uUnderground;
// through an open door you look into the car. No model for that: floor, ceiling, the far wall, poles and people are worked out along the line of sight
vec3 insideCar(vec3 from, vec3 ray, float side) {
  float floorY = 0.84,
    toWall = (-side * 1.36 - from.z) / ray.z,
    toFloor = ray.y < 0.0 ? (floorY - from.y) / ray.y : (2.86 - from.y) / ray.y,
    reach = min(toWall, toFloor);
  vec3 hit = from + ray * reach,
    colour;
  if (toWall < toFloor) {
    float fromDoor = abs(mod(hit.x + 9.79, 4.92) - 2.46);
    colour = vec3(0.46, 0.47, 0.46);
    if (hit.y > 1.62 && hit.y < 2.52 && (fromDoor < 1.05 && abs(fromDoor - 0.6) < 0.38 || fromDoor > 1.5))
      colour = vec3(0.1, 0.13, 0.16) + uHazeColour * 0.35 * (1.0 - uUnderground) * (1.0 - uNight);
    if (hit.y < 1.42 && fromDoor > 1.4) colour = vec3(0.03, 0.16, 0.2) * (hit.y > 1.3 ? 1.5 : 1.0);
  } else if (ray.y < 0.0) {
    float fromWay = abs(mod(hit.x + 9.79, 4.92) - 2.46);
    colour = vec3(0.36, 0.38, 0.4) * (0.94 + 0.12 * noise(hit.xz * 6.0));
    if (abs(hit.z) > 0.86 && fromWay > 0.95)
      colour = vec3(0.03, 0.19, 0.23) * (0.9 + 0.35 * step(0.06, abs(fract(hit.x / 0.45) - 0.5))); // seats
    else if (abs(hit.z) > 1.14 && fromWay < 0.72) colour = vec3(0.55, 0.42, 0.05); // the edge at the door
  } else colour = vec3(0.62) + step(abs(abs(hit.z) - 0.6), 0.08) * 1.5;
  colour *= 0.62 + 0.38 * smoothstep(floorY, floorY + 1.1, hit.y);
  float blur = distance(vWorld, uCamera) * 0.0009,
    onFloor = step(toFloor, toWall) * step(ray.y, 0.0);
  for (int i = 0; i < 2; i++) {
    float rowZ = (i == 0 ? -0.55 : 0.66) * side,
      toRow = (rowZ - from.z) / ray.z;
    vec3 at = from + ray * toRow;
    float slot = floor((at.x + 10.2) / 0.82),
      seed = slot + floor(vTrack.x * 0.37) + float(i) * 17.0,
      chance = random(vec2(seed, 3.1)),
      across = (fract((at.x + 10.2) / 0.82) - 0.5) * 0.82 + (chance - 0.5) * 0.2,
      height = at.y - floorY - (chance - 0.5) * 0.1,
      aside = abs(across),
      isTaken = step(0.45, chance) * (i == 1 && abs(mod(slot, 6.0) - 3.0) < 0.5 ? 0.0 : 1.0);
    if (onFloor > 0.5) {
      float slotBelow = floor((hit.x + 10.2) / 0.82),
        chanceBelow = random(vec2(slotBelow + floor(vTrack.x * 0.37) + float(i) * 17.0, 3.1));
      if (chanceBelow > 0.45 && !(i == 1 && abs(mod(slotBelow, 6.0) - 3.0) < 0.5))
        colour *=
          1.0 -
          0.5 *
            smoothstep(
              0.36,
              0.06,
              length(vec2((fract((hit.x + 10.2) / 0.82) - 0.5) * 0.82 + (chanceBelow - 0.5) * 0.2, hit.z - rowZ))
            );
    }
    if (toRow > 0.0 && toRow < reach && isTaken > 0.5 && height > 0.0 && height < 1.72) {
      vec3 shirt =
          chance > 0.9
            ? vec3(0.3, 0.05, 0.1)
            : chance > 0.82
              ? vec3(0.34, 0.26, 0.1)
              : chance > 0.72
                ? vec3(0.06, 0.2, 0.21)
                : chance > 0.6
                  ? vec3(0.44, 0.43, 0.4)
                  : vec3(0.1, 0.16, 0.3),
        trousers = fract(chance * 37.0) > 0.5 ? vec3(0.055, 0.06, 0.085) : vec3(0.16, 0.13, 0.1),
        skin = vec3(0.23, 0.13, 0.08);
      if (height < 0.86) {
        if (abs(aside - 0.082) < 0.052 + 0.026 * height + blur) {
          colour = height < 0.07 ? vec3(0.03) : trousers * (0.7 + 0.3 * height);
          reach = toRow;
        }
      } else if (height < 1.44 && aside < mix(0.15, 0.19, smoothstep(0.95, 1.3, height)) * smoothstep(1.5, 1.39, height) + blur) {
        colour = shirt * (0.72 + 0.28 * height);
        reach = toRow;
      } else if (length(vec2(across, height - 1.57) * vec2(1.2, 1.0)) < 0.115 + blur) {
        colour = height > 1.62 ? vec3(0.02) : skin;
        reach = toRow;
      }
      if (height > 0.8 && height < 1.38 && abs(aside - 0.225) < 0.036 + blur) {
        colour = height < 1.1 ? skin : shirt * 0.9;
        reach = toRow;
      }
    }
    if (i == 1 && toRow > 0.0 && toRow <= reach + 0.001) {
      float poleWidth = 0.02,
        fromPole = abs(mod(at.x + 0.41, 1.64) - 0.82);
      colour = mix(
        colour,
        vec3(0.52, 0.53, 0.55),
        smoothstep(poleWidth + blur, max(poleWidth - blur, 0.0), fromPole) * min(1.0, poleWidth / blur)
      );
    }
  }
  return colour * vec3(1.0, 0.975, 0.93);
}
// the painted picture, see textures/train.js
vec3 skinAt(vec2 uv) {
  vec2 place = clamp(uv, vec2(0.001, 0.006), vec2(0.999, 0.994));
  if (vPart == PLAIN || vPart == RUBBER) return vec3(uv.x, 0.0, 0.0);
  vec2 corner = vPart == NOSE ? vec2(vLook * 0.25, 0.0) : vec2(0.0, vPart == ROOF ? 0.4 : vLook < 0.5 ? 0.8 : 0.6),
    size = vPart == NOSE ? vec2(0.25, 0.4) : vec2(1.0, 0.2);
  return textureGrad(uSkin, corner + place * size, dFdx(vUv) * size * CRISP, dFdy(vUv) * size * CRISP).rgb; // the doors move the picture, not its size
}

void main() {
  float rests = vDoor > 0.01 || uUnderground > 0.5 ? 1.0 : 0.0; // a train with closed doors moves, see gather.frag.glsl
  vec3 n = normalize(vNormal),
    v = normalize(vWorld - uCamera);
  vec2 uv = vUv;
  float away = distance(vWorld, uCamera);
  if (vPart == SIDE && abs(vDoor) > 0.004 && vPoint.z * vDoor > 0.0 && vPoint.y > 0.46 && vPoint.y < 2.74 && vPoint.x < 8.19) {
    float fromDoor = mod(vPoint.x + 9.79, 4.92) - 2.46,
      opening = LEAF * abs(vDoor);
    if (abs(fromDoor) < opening) {
      vec3 colour = insideCar(vPoint, normalize(vSight), sign(vPoint.z));
      gl_FragColor = vec4(uUnderground > 0.5 ? toneMap(colour * 1.15) : finish(colour * (0.95 + 0.1 * uNight), vWorld), rests);
      return;
    }
    if (abs(fromDoor) < LEAF) uv.x -= sign(fromDoor) * opening / 20.9;
  }
  if (dot(n, v) > 0.0) n = -n;
  vec3 skin = skinAt(uv);
  float bright = skin.r * skin.r,
    lamp = step(0.88, skin.r) * step(0.88, skin.b),
    pane = skin.b * (1.0 - lamp),
    isWindow = step(0.8, pane) * step(vPart, 0.5),
    isCab = step(0.4, pane) * step(1.5, vPart),
    near = isWindow * (1.0 - smoothstep(55.0, 95.0, away)),
    isAmber = lamp * step(0.3, skin.g),
    isTail = IS_TAIL * lamp * (1.0 - isAmber);
  vec3 base = mix(vec3(bright) * vec3(0.98, 1.0, 1.03), vLineColour * (0.5 + 0.5 * bright), skin.g * (1.0 - lamp)),
    lampLook =
      isAmber > 0.5
        ? vec3(1.0, 0.42, 0.06) * 1.1
        : mix(vec3(1.0, 0.95, 0.86) * 2.2, vec3(1.0, 0.03, 0.015) * 1.2, isTail),
    ray = reflect(v, n),
    inside = near > 0.0 ? insideCar(vPoint, normalize(vSight), sign(vPoint.z)) : vec3(0.3, 0.28, 0.25);
  inside = mix(vec3(0.3, 0.28, 0.25), inside, near);
  float glancing = pow(1.0 - max(dot(-v, n), 0.0), 4.0);

  if (uUnderground > 0.5) {
    float inHall = fract(vTrack.y * 0.5) * 2.0,
      fromLamp = abs(mod(vTrack.x, 10.0) - 5.0),
      top = max(vPointNormal.y, 0.0),
      side = abs(vPointNormal.z);
    float lampLight = 1.0 / (1.0 + fromLamp * fromLamp * 0.22),
      tunnelLight = 0.1 + lampLight * (0.55 * side + 0.4 * top) + 0.05 * top,
      hallLight = 0.42 + 0.62 * top + 0.22 * side;
    vec3 lampColour = mix(vec3(1.0, 0.93, 0.8), vec3(1.0, 0.985, 0.95), inHall);
    float strip = mix(lampLight * 0.5, 0.55 + 0.45 * step(0.4, fract(vTrack.x / 10.0)), inHall);
    vec3 colour = base * lampColour * mix(tunnelLight, hallLight, inHall) * vLight * (1.0 - lamp);
    colour += lampColour * (0.02 + glancing) * strip * 0.35 * (0.4 + 0.6 * max(ray.y, 0.0));
    colour += inside * vec3(1.0, 0.97, 0.9) * isWindow;
    colour += isCab * lampColour * (0.03 + 0.12 * smoothstep(1.9, 3.3, vPoint.y) * mix(lampLight, 1.0, inHall));
    colour += lampLook * lamp;
    float haze = 1.0 - exp(-pow(away / 360.0, 1.5));
    colour = mix(colour, vec3(0.0042, 0.0046, 0.0058), haze * step(uCutaway.z, 0.5));
    gl_FragColor = vec4(fadeCut(toneMap(colour * 1.5), vWorld, 72.0, 100.0), 1.0);
    return;
  }

  // steel mirrors the sky softly, paint a little, glass clearly: above the horizon the sky, below it the city
  float shadow = sunOn(vWorld, n),
    isMetal = step(vPart, 1.5) * (1.0 - step(0.2, pane)) * (1.0 - skin.g) * step(0.3, bright),
    isShiny = vPart > 2.5 ? 0.0 : 1.0;
  if (vPart == ROOF) isMetal *= 0.3; // dusty
  vec3 sky = mirroredSky(vec3(ray.x, abs(ray.y) * 0.8 + 0.06, ray.z)) * uExposure,
    city = (uHazeColour * 0.34 + uSunColour * 0.05) * uExposure,
    mirrored = mix(city, sky, smoothstep(-0.12, 0.1, ray.y + 0.05 * (noise(vWorld.xz * 0.09) - 0.5)));
  vec3 colour = lit(base * (1.0 - 0.55 * isMetal), n, vLight, shadow);
  // at night the lamps of the street and of the city light it from below and from the side
  colour += base * vec3(1.0, 0.74, 0.46) * uNight * vLight * (0.16 + 0.16 * max(-n.y, 0.0) + 0.1 * abs(n.z));
  colour +=
    mirrored *
    vLight *
    isShiny *
    mix(0.03 + 0.35 * glancing, 0.3 + 0.5 * glancing, isMetal) *
    mix(vec3(1.0), vec3(bright) * 1.15, isMetal);
  float glassiness = smoothstep(0.1, 0.25, pane);
  vec3 through = inside * (isWindow * mix(0.2, 1.0, uNight) + isCab * 0.12) + base * 0.3;
  colour = mix(colour, mix(through, mirrored * vec3(0.86, 0.95, 1.0), clamp(0.2 + 0.7 * glancing, 0.0, 1.0)), glassiness);
  colour +=
    uSunColour *
    pow(max(dot(ray, uSunDirection), 0.0), glassiness > 0.5 ? 220.0 : 36.0) *
    mix(0.35, 2.4, glassiness) *
    shadow *
    isShiny;
  colour = mix(colour, lampLook * (isAmber > 0.5 ? 0.7 + uNight * 0.5 : 0.75 + uNight * 2.0), lamp);
  gl_FragColor = vec4(finish(colour, vWorld), rests);
}
