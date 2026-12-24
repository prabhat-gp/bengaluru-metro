// A flat picture that always faces you, shaded as if it were round

varying vec2 vUv, vRound; // vRound: from -1 to 1 across the tree and up
varying vec3 vWorld, vRight, vUp, vFront;
varying float vHigh;
flat varying vec2 vTree; // kind and a random number

void main() {
  float kind = kindOfTree(),
    chance = aTree.z;
  vec3 foot = vec3(aPlace.x, 0.0, aPlace.y);
  float height = heightOfTree() * (1.08 + 0.5 * smoothstep(500.0, 2600.0, distance(uCamera, foot)));
  if ((kind == RED || kind == PINK) && chance > 0.42) kind = 0.0; // few of them are in flower
  vTree = vec2(kind, chance);

  // it leans back when you look down on it
  vec2 away = normalize(aPlace - uCamera.xz);
  float tilt = smoothstep(0.25, 2.2, uCamera.y / length(uCamera.xz - aPlace));
  vRight = vec3(-away.y, 0.0, away.x);
  vUp = normalize(vec3(0.0, 1.0, 0.0) + vec3(away.x, 0.0, away.y) * tilt * 1.1);
  vFront = normalize(cross(vRight, vUp));
  if (dot(vFront, uCamera - foot) < 0.0) vFront = -vFront;

  // eight pictures, in two rows of four
  bool isOther = kind == 0.0 && chance > 0.66;
  float column = mod(isOther ? 7.0 : kind, 4.0),
    row = kind > 3.5 || isOther ? 0.0 : 1.0,
    x = position.x * (chance > 0.5 ? -1.0 : 1.0);
  vUv = vec2((x + 0.5 + column) * 0.25, (position.y + row) * 0.5);
  vRound = vec2(position.x * 2.0, position.y * 2.0 - 1.0);
  vHigh = position.y;
  vWorld = foot - vec3(0.0, 0.2, 0.0) + (vRight * position.x * widthOfTree(kind) + vUp * position.y) * height;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
