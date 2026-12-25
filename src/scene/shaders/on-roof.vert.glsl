// What stands on the roofs close by. Every building has all of it, and hides what it does not have

attribute float aThing;
varying vec3 vWorld, vNormal, vColour;
varying float vTiles; // metres up a tiled roof, below 0 on everything else

const float WATER_TANK = 1.0,
  SOLAR_PANELS = 2.0,
  MACHINES = 3.0,
  TILED_ROOF = 4.0;

void main() {
  readBuilding();
  float r = fract(chance.x * 19.0),
    narrow = min(width, depth);
  bool isStairRoom = aThing < 0.5,
    isTank = aThing == WATER_TANK,
    isPanel = aThing == SOLAR_PANELS,
    isMachine = aThing == MACHINES,
    isBare = narrow < 6.0 || isShed || r < 0.12;
  bool isTiles = aThing == TILED_ROOF;
  if (
    isTiles != isTiled ||
    isBare && !isTiles ||
    (isPanel || isMachine) && narrow < 13.0 ||
    isPanel && r > 0.62 ||
    isMachine && r < 0.4
  ) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vTiles = -1.0;
  if (isTiles) {
    // the ridge runs along the longer side
    vec3 size = vec3(max(width, depth) + 1.1, 0.8 + narrow * 0.27, narrow + 1.1),
      p = position * size,
      n = normalize(normal / size);
    bool isAcross = depth > width;
    vTiles = p.y * 1.9;
    vColour = mix(vec3(0.34, 0.1, 0.045), vec3(0.27, 0.115, 0.07), r);
    vWorld = vec3(aPlace.x, height - 0.12, aPlace.y) + turned(isAcross ? vec3(-p.z, p.y, p.x) : p);
    vNormal = turned(isAcross ? vec3(-n.z, n.y, n.x) : n);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    return;
  }
  float scale = height > 30.0 ? 2.1 : 1.0;
  vec2 corner = vec2(chance.x < 0.5 ? -1.0 : 1.0, chance.y < 0.5 ? -1.0 : 1.0);
  vec3 room = vec3(min(width * 0.42, 3.3), 2.5, min(depth * 0.42, 2.8)) * scale,
    roomAt = vec3(corner.x * (width * 0.5 - room.x * 0.5 - 0.3), height - 0.75, corner.y * (depth * 0.5 - room.z * 0.5 - 0.3)),
    p;
  if (isStairRoom) {
    p = position * room + roomAt;
    vColour = vec3(0.47, 0.44, 0.385) * (0.7 + 0.5 * chance.y);
  } else if (isTank) {
    bool isOnRoom = fract(chance.x * 7.0) < 0.5;
    p = isOnRoom
      ? position * scale + roomAt + vec3(0.0, room.y, 0.0)
      : position + vec3(-corner.x * (width * 0.5 - 1.5), height - 0.3, corner.y * (depth * 0.5 - 1.5));
    vColour = r < 0.8 ? vec3(0.018) : r < 0.92 ? vec3(0.62) : vec3(0.05, 0.13, 0.36);
  } else {
    vec2 aside = isMachine ? vec2(-0.252, 0.2) : vec2(0.12, -0.14);
    p = position + vec3(corner.x * width * aside.x, height - 0.75, corner.y * depth * aside.y);
    vColour = isMachine ? vec3(0.52, 0.53, 0.53) : vec3(0.018, 0.028, 0.062);
  }
  vWorld = vec3(aPlace.x, 0.0, aPlace.y) + turned(p);
  vNormal = turned(normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
