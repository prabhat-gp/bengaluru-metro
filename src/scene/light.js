import * as THREE from 'three';
import { clamp, smooth } from './math.js';
import { linearColour } from './geometry.js';
import skyVertex from './shaders/sky.vert.glsl?raw';
import skyFragment from './shaders/sky.frag.glsl?raw';

const RADIANS = Math.PI / 180,
  LATITUDE = 12.97 * RADIANS,
  FULL_DAY = 5; // row of SKIES

// height of the sun in degrees, colour and strength of its light, sky, haze, how much it is night
const SKIES = [
  [-14, '#4a5f9c', 0.46, '#16244c', '#2b3557', 1],
  [-5, '#5f72a8', 0.46, '#2b4273', '#676c86', 0.92],
  [0, '#ff9f6e', 0.46, '#6c8bb2', '#d2b29c', 0.36],
  [7, '#ffb87c', 1.6, '#7397bf', '#dcc6ae', 0.03],
  [18, '#ffdfba', 2.35, '#6496cd', '#cbd0d2', 0],
  [45, '#fff3e2', 2.45, '#5690d0', '#c6d2dc', 0],
  [90, '#fff8ee', 2.5, '#528dd0', '#c6d4e0', 0],
];
// The eye opens when the sun is low, more so when it looks down and sees no bright sky: height of the sun, how much brighter things look
const EXPOSURES = [
  [-14, 1],
  [-6, 1.22],
  [0, 1.62],
  [6, 1.55],
  [14, 1.24],
  [26, 1],
];
// height in degrees and direction of the sun for a light that was picked by hand
const PICKED_SUN = { day: [30, 4.05], dusk: [5, 4.3], night: [-14, 4.4] };

// the two rows around a height of the sun, and how far it is from one to the other
const rowsAround = (rows, height) => {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < height) i++;
  const [below, above] = [rows[i], rows[i + 1]];
  return [below, above, clamp((height - below[0]) / (above[0] - below[0]))];
};
const between = (from, to, share) => from + (to - from) * share;

/** Height in degrees and direction of the sun over Bengaluru. seconds: after midnight */
const sunAt = (day, seconds) => {
  const date = new Date(day * 864e5),
    dayOfYear = Math.floor((day * 864e5 - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1,
    season = (((dayOfYear - 81) * 360) / 365) * RADIANS,
    minutesEarly = 9.87 * Math.sin(2 * season) - 7.53 * Math.cos(season) - 1.5 * Math.sin(season),
    hourAngle = (seconds / 3600 + minutesEarly / 60 - 0.327 - 12) * 15 * RADIANS,
    declination = -23.44 * Math.cos((((dayOfYear + 10) * 360) / 365) * RADIANS) * RADIANS;
  const sine = Math.sin(LATITUDE) * Math.sin(declination) + Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(hourAngle),
    height = Math.asin(sine),
    cosine = (Math.sin(declination) - sine * Math.sin(LATITUDE)) / (Math.cos(height) * Math.cos(LATITUDE)),
    fromNorth = Math.acos(clamp(cosine, -1, 1));
  return [height / RADIANS, hourAngle > 0 ? 2 * Math.PI - fromNorth : fromNorth];
};

/** Sun, sky and haze for a day and time */
export function makeLight({ uniforms, makeMaterial, addMesh, camera, viewProjection }) {
  const light = { mode: 'auto', shown: null }, // shown: the sun as it is drawn, which follows a change of the time softly
    looking = new THREE.Vector3(),
    moonlight = new THREE.Vector3(-0.35, 0.8, 0.5);
  const skies = SKIES.map(([height, sun, strength, sky, haze, night]) => [
    height,
    linearColour(sun).multiplyScalar(strength),
    linearColour(sky),
    linearColour(haze),
    night,
  ]);
  const mixSky = (from, to, share) => {
    uniforms.uSunColour.value.copy(from[1]).lerp(to[1], share);
    uniforms.uSkyColour.value.copy(from[2]).lerp(to[2], share);
    uniforms.uHazeColour.value.copy(from[3]).lerp(to[3], share);
  };

  const uInverseView = { value: new THREE.Matrix4() };
  addMesh(
    new THREE.PlaneGeometry(2, 2),
    makeMaterial(skyVertex, skyFragment, { depthTest: false, depthWrite: false }, { uInverseView }),
    -10,
  );
  light.drawSky = () => uInverseView.value.copy(viewProjection).invert();

  light.update = (dt, { day, t }) => {
    const [height, direction] = PICKED_SUN[light.mode] ?? sunAt(day, t),
      shown = (light.shown ??= [height, direction]),
      share = Math.min(1, dt * 2.2),
      turn = direction - shown[1];
    shown[0] += (height - shown[0]) * share;
    shown[1] += Math.atan2(Math.sin(turn), Math.cos(turn)) * share;

    const [from, to, step] = rowsAround(skies, shown[0]),
      night = between(from[4], to[4], step);
    mixSky(from, to, step);
    uniforms.uNight.value = night;
    uniforms.uShadowStrength.value = smooth(clamp(shown[0] / 14)) * (1 - night);

    const tilt = (Math.max(shown[0], 15) * Math.PI) / 180,
      sun = uniforms.uSunDirection.value;
    sun.set(Math.sin(shown[1]) * Math.cos(tilt), Math.sin(tilt), -Math.cos(shown[1]) * Math.cos(tilt));
    if (night > 0.6) sun.lerp(moonlight, (night - 0.6) / 0.4).normalize();

    camera.getWorldDirection(looking);
    const [dim, bright, position] = rowsAround(EXPOSURES, shown[0]),
      down = clamp((-looking.y - 0.2) / 0.45);
    uniforms.uExposure.value = 1 + (between(dim[1], bright[1], position) - 1) * (0.45 + 0.55 * down);

    // from high up it is a map: its colours stay plain, whatever the evening light does down below
    const plain = smooth(clamp((camera.position.y - 4000) / 12000)) * 0.85 * (1 - night);
    if (plain > 0) {
      uniforms.uSunColour.value.lerp(skies[FULL_DAY][1], plain);
      uniforms.uSkyColour.value.lerp(skies[FULL_DAY][2], plain);
      uniforms.uHazeColour.value.lerp(skies[FULL_DAY][3], plain);
    }
  };
  return light;
}
