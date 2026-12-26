// A house with an outline of its own. Decimetres in the square of 1 km

attribute vec4 aCorner; // x, height, z, and windows along the wall in hundredths
attribute vec4 aHouse; // two random numbers from 0 to 1, square metres, height in decimetres
varying vec3 vWorld, vNormal;
varying vec2 vUv;
flat varying vec3 vLook;
flat varying vec3 vTint;
flat varying vec4 vRoof;
flat varying float vFloors;

void main() {
  chance = aHouse.xy / 65535.0;
  roofChance = fract(chance.x * 57.0 + chance.y * 13.0);
  height = aHouse.w * 0.1;
  width = depth = sqrt(aHouse.z);
  isShed = aHouse.z > 650.0 && height < 12.0 && chance.y > 0.3;
  isTiled = false;
  vWorld = (modelMatrix * vec4(aCorner.xyz * 0.1, 1.0)).xyz;
  vNormal = normal;
  float picture = wallPicture(chance.x);
  vLook = vec3(picture, chance);
  vFloors = max(1.0, floor((height - 0.7) / 3.2 + 0.5));
  vRoof = vec4(1000.0, 1000.0, 0.0, 0.0);
  bool isRoof = normal.y > 0.5;
  vUv = isRoof ? vWorld.xz : vec2(aCorner.w * 0.01 + floor(chance.x * 61.0), vWorld.y);
  vTint = isRoof ? roofPaint() : paintOf(picture);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
