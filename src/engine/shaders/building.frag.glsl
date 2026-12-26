precision highp sampler2DArray;

uniform sampler2DArray uWalls;
varying vec3 vWorld, vNormal;
varying vec2 vUv;
flat varying vec3 vLook;
flat varying vec3 vTint;
flat varying vec4 vRoof;
flat varying float vFloors;

const float CRISP = -0.6, // takes a picture that is a bit larger than needed
  SHOP = 9.0,
  ROOF = 11.0,
  METAL_ROOF = 12.0;

vec3 roof(float detail) {
  bool isShed = vLook.x > 9.5;
  vec3 picture = texture(uWalls, vec3(vUv / 12.8 + vLook.yz * 5.0, isShed ? METAL_ROOF : ROOF), CRISP).rgb,
    colour = picture * picture * vTint * vTint * (0.72 + 0.5 * fractalNoise(vWorld.xz * 0.05));
  // a low wall around it, and its shadow
  vec2 toEdge = vRoof.xy - abs(vUv),
    toSunnyEdge = vRoof.xy - vUv * sign(vRoof.zw),
    reach = abs(vRoof.zw) * 0.95,
    shade = 1.0 - smoothstep(reach, reach + 0.3, toSunnyEdge);
  float rim = 1.0 - smoothstep(0.22, 0.32, min(toEdge.x, toEdge.y)),
    strength = isShed ? 0.0 : detail,
    shadow = max(shade.x, shade.y) * strength * (1.0 - rim);
  colour = mix(colour, vTint * vTint * 0.8, rim * strength * 0.6);
  return lit(colour, vNormal, (1.0 - 0.35 * shadow) * openAt(vWorld, vec3(0.0)), (1.0 - shadow * 0.9) * sunOn(vWorld, vNormal));
}

vec3 mirrored(vec3 behind, vec3 sight, float sun) {
  vec3 ray = reflect(sight, vNormal),
    sky = mirroredSky(vec3(ray.x, abs(ray.y) * 0.6 + 0.02, ray.z));
  float flatness = 0.1 + 0.75 * pow(1.0 - max(dot(-sight, vNormal), 0.0), 3.0),
    isGlassTower = step(6.5, vLook.x) * step(vLook.x, 8.5);
  return mix(behind * 0.55, sky * mix(0.55, 0.7, isGlassTower), clamp(flatness + isGlassTower * 0.2, 0.0, 1.0)) +
  uSunColour * pow(max(dot(ray, uSunDirection), 0.0), 60.0) * 0.8 * sun;
}
// how bright a window is at night, and in which light
vec3 lamplight(vec2 window) {
  bool isOffice = vLook.x > 5.5 && vLook.x < 8.5;
  vec2 room = isOffice ? vec2(floor(window.x / 7.0), window.y) : window;
  float r = random(room + vLook.yz * 37.0),
    isOn = step(0.56, r);
  if (isOffice) {
    vec3 light = mix(vec3(1.0, 0.8, 0.55), vec3(0.8, 0.9, 1.0), step(0.45, fract(vLook.y * 23.0)));
    return light * 0.8 * isOn * (0.75 + 0.35 * random(window));
  }
  return isOn * (r > 0.93 ? vec3(0.62, 0.78, 1.0) : r > 0.8 ? vec3(1.0, 0.92, 0.78) : vec3(1.0, 0.66, 0.33));
}
vec3 wall(vec3 sight) {
  #ifdef OUTLINED
  // the inside of the low wall around the roof
  if (!gl_FrontFacing) {
    vec3 plaster = vec3(0.6, 0.585, 0.55) * (0.7 + 0.4 * fractalNoise(vWorld.xz * 0.2 + vWorld.y));
    return lit(plaster, -vNormal, 0.85, sunOn(vWorld, -vNormal));
  }
  #endif
  float along = vUv.x,
    up = vUv.y,
    storey = min(up / 3.2, vFloors - 0.015);
  bool isShop = up < 3.2 && vLook.x < 6.5 && fract(vLook.z * 17.0) < 0.42;
  vec4 picture = isShop
    ? texture(uWalls, vec3(along * 0.25, (up / 3.2 + floor(vLook.y * 31.0)) * 0.25, SHOP), CRISP)
    : texture(uWalls, vec3(along * 0.25, (storey + floor(vLook.z * 13.0)) * 0.25, vLook.x), CRISP);
  // the alpha channel says what a point is: see textures/painter.js
  float glass = clamp(1.0 - picture.a * 2.4, 0.0, 1.0),
    paint = clamp(picture.a * 2.0 - 1.0, 0.0, 1.0);
  vec3 base = picture.rgb * picture.rgb,
    painted = base * mix(vec3(1.0), vTint * vTint, paint);
  painted *= 0.84 + 0.3 * fractalNoise(vec2(along * 0.6 + vLook.y * 9.0, up * 0.1));
  // far away no shadows are drawn: there the lower floors are simply darker
  float low = smoothstep(0.5, 8.5, up + fractalNoise(vWorld.xz * 0.02) * 5.0 - 1.0),
    sun = mix(mix(0.16, 1.0, low), 1.0, uShadowLook.x) * sunOn(vWorld, vNormal),
    open = mix(
      mix(0.42, 1.0, smoothstep(0.0, 11.0, up)),
      mix(0.72, 1.0, smoothstep(0.0, 3.0, up)) * openAt(vWorld, vNormal),
      uPlanArea.w
    );
  vec3 colour = lit(painted, vNormal, open, sun);
  if (glass > 0.01) colour = mix(colour, mirrored(colour, sight, sun), glass);
  if (uNight > 0.01) {
    if (isShop) colour += base * vec3(1.0, 0.86, 0.66) * uNight * (picture.a < 0.4 ? 1.25 : 0.12);
    else colour += lamplight(vec2(floor(along), floor(storey))) * glass * uNight * (0.42 + 0.4 * picture.r);
    colour += painted * vec3(1.0, 0.62, 0.32) * uNight * (0.44 * exp(-up * 0.13) + 0.05);
  }
  return colour;
}

void main() {
  float away = distance(vWorld, uCamera);
  vec3 sight = (vWorld - uCamera) / away;
  bool isRoof = vNormal.y > 0.5;
  vec3 colour = isRoof ? roof(1.0 - smoothstep(500.0, 1700.0, away)) : wall(sight),
    ink = isRoof ? vec3(0.905, 0.885, 0.845) : vec3(0.8, 0.78, 0.735);
  ink += 0.07 * max(dot(vNormal, uSunDirection), 0.0) * (isRoof ? 0.0 : 1.0);
  gl_FragColor = vec4(onPaper(finish(colour, vWorld), ink, vWorld), 1.0);
}
