// Every material starts with this: light, haze, tone and cheap noise.

// what is painted on the ground is not to be seen from below it
#define hideFromBelow() if ( uCamera . y < 0.0 ) gl_Position = vec4 ( 2.0 , 2.0 , 2.0 , 1.0 )

uniform vec3 uSunDirection, uSunColour, uSkyColour, uHazeColour, uCamera;
uniform float uNight, uHazeDensity, uTime, uShadowStrength, uMap, uExposure, uRain;
uniform sampler2D uNoise;
uniform vec4 uCutaway; // x and z of the station that is shown cut open, 1 if there is one, height of the picture in pixels

uniform sampler2D uPlan; // how high the houses are, seen from above: see plan.js
uniform vec4 uPlanArea; // its west and north edge, its size in metres, how much it counts

float random(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  return texture2D(uNoise, p * 0.03125).r;
}
float fractalNoise(vec2 p) {
  return texture2D(uNoise, p * 0.125).g;
}

vec3 skyAt(vec3 direction) {
  float y = max(direction.y, 0.0);
  vec3 colour = mix(uHazeColour, uSkyColour, pow(min(y * 1.9, 1.0), 0.6));
  float toSun = max(dot(direction, uSunDirection), 0.0);
  return colour + uSunColour * (pow(toSun, 10.0) * 0.07 + pow(toSun, 90.0) * 0.22);
}

// the sky in glass and steel: paler than the sky itself, there is always a street and a wall in it too
vec3 mirroredSky(vec3 ray) {
  vec3 sky = skyAt(ray);
  return mix(sky, vec3(dot(sky, vec3(0.33, 0.42, 0.25))) * vec3(0.94, 1.0, 1.08), 0.62);
}

// open: how much of the sky the place sees. sun: 0 in the shade, 1 in the sun
vec3 lit(vec3 colour, vec3 n, float open, float sun) {
  float direct = max(dot(n, uSunDirection), 0.0) * sun;
  vec3 ambient = mix(
    vec3(0.25, 0.235, 0.21) * (uHazeColour * 1.05 + uSunColour * 0.05),
    mix(uSkyColour, vec3(dot(uSkyColour, vec3(0.33, 0.45, 0.22))), 0.62) * 0.62 + uHazeColour * 0.34,
    n.y * 0.5 + 0.5
  );
  return colour * (uSunColour * direct + ambient * open) * uExposure;
}

// Shadows on everything that is not flat ground (there they are painted, see building-shadow.vert.glsl), seen from the sun: shadows.js
uniform highp sampler2DShadow uShadows;
uniform mat4 uToShadows;
uniform vec3 uShadowLook; // how strong, metres to step off a surface, size of a pixel
float sunOn(vec3 place, vec3 n) {
  if (uShadowLook.x < 0.01) return 1.0;
  vec3 p = (uToShadows * vec4(place + n * uShadowLook.y, 1.0)).xyz;
  vec2 toEdge = 0.5 - abs(p.xy - 0.5);
  float inside = smoothstep(0.0, 0.06, min(toEdge.x, toEdge.y));
  if (inside <= 0.0 || p.z > 1.0) return 1.0;
  float s = uShadowLook.z,
    light =
      texture(uShadows, p + vec3(-0.4 * s, -1.1 * s, 0.0)) +
      texture(uShadows, p + vec3(1.1 * s, -0.4 * s, 0.0)) +
      texture(uShadows, p + vec3(0.4 * s, 1.1 * s, 0.0)) +
      texture(uShadows, p + vec3(-1.1 * s, 0.4 * s, 0.0));
  return mix(1.0, light * 0.25, inside * uShadowLook.x);
}

// How much of the sky a place sees between the houses around it, from 0 to 1
float openAt(vec3 place, vec3 n) {
  if (uPlanArea.w < 0.01) return 1.0;
  vec2 at = (place.xz + n.xz * 4.0 - uPlanArea.xy) / uPlanArea.z,
    toEdge = 0.5 - abs(at - 0.5);
  float inside = smoothstep(0.0, 0.08, min(toEdge.x, toEdge.y)) * uPlanArea.w;
  if (inside <= 0.0) return 1.0;
  float finest = log2(512.0 / uPlanArea.z),
    near = textureLod(uPlan, at, max(0.0, finest + 2.6)).r,
    far = textureLod(uPlan, at, max(0.0, finest + 4.4)).r,
    shut = 0.55 * clamp((near * 64.0 - place.y) / 8.0, 0.0, 1.0) + 0.45 * clamp((far * 64.0 - place.y) / 11.0, 0.0, 1.0);
  return 1.0 - 0.66 * shut * inside;
}

// the light that falls on flat ground
vec3 groundLight(vec3 place) {
  float open = openAt(place, vec3(0.0));
  vec3 sky = mix(uSkyColour, vec3(dot(uSkyColour, vec3(0.33, 0.45, 0.22))) * vec3(0.99, 1.02, 0.98), 0.72 - 0.14 * uNight);
  // at night the lamps of the city light the ground a little
  return (uSunColour * max(uSunDirection.y, 0.0) + (sky * 0.8 + uHazeColour * 0.22) * mix(0.3, 1.0, open)) * uExposure +
  vec3(0.2, 0.15, 0.1) * uNight;
}

// from light to colours on the screen, by day with a little more colour and contrast
vec3 toneMap(vec3 c) {
  c *= 0.8;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(0.4545));
  float day = 1.0 - uNight,
    grey = dot(c, vec3(0.3, 0.56, 0.14));
  c = max(mix(vec3(grey), c, 1.0 + 0.17 * day), 0.0);
  return mix(c, c * c * (3.0 - 2.0 * c), 0.22 * day);
}

// Wet ground is darker and mirrors the sky, most of all in puddles. puddles: 0 to 1
vec3 wet(vec3 colour, vec3 place, float puddles) {
  if (uRain < 0.01) return colour;
  vec3 sight = normalize(place - uCamera),
    sky = mirroredSky(vec3(sight.x, abs(sight.y), sight.z)) * uExposure;
  float glancing = 0.05 + 0.95 * pow(1.0 - abs(sight.y), 4.0),
    ripples = 0.8 + 0.4 * noise(place.xz * 3.0 + uTime * vec2(2.1, -1.7));
  return mix(colour * (1.0 - 0.42 * uRain), sky * ripples, uRain * glancing * mix(0.18, 0.75, puddles));
}

// the haze between the camera and a place, then the tone
vec3 finish(vec3 colour, vec3 place) {
  vec3 sight = place - uCamera;
  float away = length(sight);
  sight /= away;
  float haze = 1.0 - exp(-pow(away * uHazeDensity / mix(27000.0, 13000.0, uNight), 1.3));
  float toSun = max(dot(sight, uSunDirection), 0.0);
  colour = mix(
    colour,
    uHazeColour * mix(0.97, 1.0, haze) + uSunColour * pow(toSun, 8.0) * 0.08,
    haze * (0.94 + 0.06 * smoothstep(15000.0, 60000.0, away))
  );
  return toneMap(colour);
}

// From high up by day the city is a drawn map: ink is its colour on paper, real the finished colour of the 3D view.
// Towards the evening the paper gets warmer, then blue
vec3 onPaper(vec3 real, vec3 ink, vec3 place) {
  float away = distance(place, uCamera) * uHazeDensity;
  vec3 colour = mix(ink, vec3(0.835, 0.885, 0.925), (1.0 - exp(-pow(away / 15000.0, 1.6))) * 0.62);
  colour *=
    mix(vec3(1.0), vec3(0.95, 0.87, 0.81), smoothstep(0.0, 0.25, uNight)) *
    mix(vec3(1.0), vec3(0.5, 0.53, 0.68), smoothstep(0.12, 0.6, uNight));
  return mix(real, colour, uMap);
}

// what is behind a station cut open: light by day, dark at night. up: 0 to 1
vec3 behindCut(float up) {
  return mix(
    mix(vec3(0.74, 0.775, 0.81), vec3(0.885, 0.905, 0.925), up),
    mix(vec3(0.055, 0.06, 0.072), vec3(0.115, 0.125, 0.15), up),
    smoothstep(0.25, 0.6, uNight)
  );
}
// a station cut open fades into it, from near to far metres around its middle
vec3 fadeInto(vec3 behind, vec3 colour, vec3 place, float near, float far) {
  return mix(colour, behind, uCutaway.z * smoothstep(near, far, distance(place.xz, uCutaway.xy)));
}
// for fragment shaders only
#define fadeCut(colour, place, near, far) fadeInto(behindCut(gl_FragCoord.y / uCutaway.w), colour, place, near, far)
