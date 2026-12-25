// Every material starts with this: light, haze, tone and cheap noise.

// what is painted on the ground is not to be seen from below it
#define hideFromBelow() if ( uCamera . y < 0.0 ) gl_Position = vec4 ( 2.0 , 2.0 , 2.0 , 1.0 )

uniform vec3 uSunDirection, uSunColour, uSkyColour, uHazeColour, uCamera;
uniform float uNight, uHazeDensity, uTime, uShadowStrength, uMap, uExposure;
uniform sampler2D uNoise;
uniform vec4 uCutaway; // x and z of the station that is shown cut open, 1 if there is one, height of the picture in pixels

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

// open: how much of the sky the place sees. sun: 0 in the shade, 1 in the sun
vec3 lit(vec3 colour, vec3 n, float open, float sun) {
  float direct = max(dot(n, uSunDirection), 0.0) * sun;
  vec3 ambient = mix(
    vec3(0.25, 0.235, 0.21) * (uHazeColour * 1.05 + uSunColour * 0.05),
    mix(uSkyColour, vec3(dot(uSkyColour, vec3(0.33, 0.45, 0.22))), 0.45) * 0.62 + uHazeColour * 0.34,
    n.y * 0.5 + 0.5
  );
  return colour * (uSunColour * direct + ambient * open) * uExposure;
}

// the light that falls on flat ground
vec3 groundLight() {
  return (uSunColour * max(uSunDirection.y, 0.0) + uSkyColour * 0.8 + uHazeColour * 0.25) * uExposure;
}

// from light to colours on the screen, by day with a little more colour and contrast
vec3 toneMap(vec3 c) {
  c *= 0.8;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(0.4545));
  float day = 1.0 - uNight,
    grey = dot(c, vec3(0.3, 0.56, 0.14));
  c = max(mix(vec3(grey), c, 1.0 + 0.26 * day), 0.0);
  return mix(c, c * c * (3.0 - 2.0 * c), 0.22 * day);
}

// the haze between the camera and a place, then the tone
vec3 finish(vec3 colour, vec3 place) {
  vec3 sight = place - uCamera;
  float away = length(sight);
  sight /= away;
  float haze = 1.0 - exp(-pow(away * uHazeDensity / mix(17000.0, 10500.0, uNight), 1.3));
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
