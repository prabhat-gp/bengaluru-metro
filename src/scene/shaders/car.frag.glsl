varying vec3 vWorld, vNormal, vLineColour, vPoint, vPointNormal, vSight;
varying vec2 vUv, vTrack;
varying float vDoor;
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
  } else if (ray.y < 0.0) colour = vec3(0.33, 0.335, 0.34) * (0.9 + 0.2 * random(floor(hit.xz * 9.0)));
  else colour = vec3(0.62) + step(abs(abs(hit.z) - 0.6), 0.08) * 1.5;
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
void main() {
  if (uUnderground < 0.5 && vWorld.y - vPoint.y < -6.15) discard;
  vec3 n = normalize(vNormal),
    v = normalize(vWorld - uCamera);
  vec2 uv = vUv;
  if (
    abs(vDoor) > 0.004 &&
    vPoint.z * vDoor > 0.0 &&
    abs(vPointNormal.z) > 0.55 &&
    vPoint.y > 0.53 &&
    vPoint.y < 2.67 &&
    vPoint.x < 8.19
  ) {
    float fromDoor = mod(vPoint.x + 9.79, 4.92) - 2.46,
      opening = 1.23 * abs(vDoor);
    if (abs(fromDoor) < opening) {
      vec3 colour = insideCar(vPoint, normalize(vSight), sign(vPoint.z));
      gl_FragColor = vec4(uUnderground > 0.5 ? toneMap(colour * 1.15) : finish(colour * (0.95 + 0.1 * uNight), vWorld), 1.0);
      return;
    }
    if (abs(fromDoor) < 1.23) uv.x -= sign(fromDoor) * opening / 21.0;
  }
  if (dot(n, v) > 0.0) n = -n;
  vec3 skin = texture2D(uSkin, uv).rgb;
  float bright = skin.r * skin.r,
    pane = skin.b;
  vec3 base = mix(vec3(bright) * vec3(0.98, 1.0, 1.03), vLineColour * (0.5 + 0.5 * bright), skin.g);
  float near = step(0.7, abs(vPointNormal.z)) * step(0.5, pane) * (1.0 - smoothstep(45.0, 80.0, distance(vWorld, uCamera)));
  if (uUnderground > 0.5) {
    float inHall = fract(vTrack.y * 0.5) * 2.0,
      fromLamp = abs(mod(vTrack.x, 10.0) - 5.0),
      top = max(vPointNormal.y, 0.0),
      side = abs(vPointNormal.z);
    float lampLight = 1.0 / (1.0 + fromLamp * fromLamp * 0.22),
      tunnelLight = 0.1 + lampLight * (0.55 * side + 0.4 * top) + 0.05 * top,
      hallLight = 0.42 + 0.62 * top + 0.22 * side;
    float light = mix(tunnelLight, hallLight, inHall);
    vec3 lampColour = mix(vec3(1.0, 0.93, 0.8), vec3(1.0, 0.985, 0.95), inHall);
    vec3 mirror = reflect(v, n);
    float gloss = pow(1.0 - max(dot(-v, n), 0.0), 4.0),
      strip = mix(lampLight * 0.5, 0.55 + 0.45 * step(0.4, fract(vTrack.x / 10.0)), inHall),
      nose = step(0.35, abs(vPointNormal.x)) * step(0.0, vPoint.x);
    float lamp = step(0.9, skin.r) * step(0.9, pane),
      tailLamp = IS_TAIL * lamp * step(vPoint.y, 2.6);
    vec3 colour =
      base * lampColour * light * (1.0 - tailLamp) +
      lampColour * gloss * strip * 0.35 * (0.4 + 0.6 * max(mirror.y, 0.0)) +
      (near > 0.0
        ? mix(
          vec3(1.0, 0.9, 0.72) * 1.15,
          insideCar(vPoint, normalize(vSight), sign(vPoint.z)) * vec3(1.0, 0.97, 0.9) * 0.92,
          near
        )
        : vec3(1.0, 0.9, 0.72) * mix(1.15, 0.035, nose)) *
        pane *
        (1.0 - lamp) +
      nose * pane * (1.0 - lamp) * lampColour * (0.05 + 0.22 * smoothstep(1.9, 3.3, vPoint.y) * mix(lampLight, 1.0, inHall)) +
      mix(vec3(1.0, 0.97, 0.9) * 2.4, vec3(1.0, 0.02, 0.01) * 0.75, tailLamp) * lamp;
    float haze = 1.0 - exp(-pow(distance(vWorld, uCamera) / 360.0, 1.5));
    colour = mix(colour, vec3(0.0042, 0.0046, 0.0058), haze * step(uCutaway.z, 0.5));
    gl_FragColor = vec4(fadeCut(toneMap(colour * 1.5), vWorld, 72.0, 100.0), 1.0);
    return;
  }
  vec3 mirrored = reflect(v, n),
    light = skyAt(vec3(mirrored.x, abs(mirrored.y), mirrored.z));
  vec3 colour = lit(base, n, 0.95, 1.0);
  float shine = 0.05 + 0.42 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  colour = mix(colour, light, shine * (pane > 0.08 ? 1.25 : 0.62));
  colour += uSunColour * pow(max(dot(mirrored, uSunDirection), 0.0), 44.0) * (pane > 0.08 ? 1.2 : 0.3);
  float lamp = step(0.9, skin.r) * step(0.9, pane);
  colour +=
    (near * uNight > 0.01
      ? mix(vec3(1.0, 0.9, 0.7) * 0.95, insideCar(vPoint, normalize(vSight), sign(vPoint.z)) * 1.05, near) * uNight
      : vec3(1.0, 0.9, 0.7) * (0.018 + uNight * 0.95)) *
      step(0.5, pane) *
      (1.0 - lamp) +
    mix(vec3(1.0, 0.96, 0.86) * (0.9 + uNight * 3.0), vec3(1.0, 0.03, 0.015) * (0.6 + uNight), IS_TAIL * step(vPoint.y, 2.6)) *
      lamp;
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}
