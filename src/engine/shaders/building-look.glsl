// Comes after building-size.glsl and the colours of the city (look.js): the paint, the roof and the kind of wall of a house

// the pictures in textures/facades.js: 0 to 3 are homes, 4 and 5 flats, 6 to 8 offices, 10 a shed
float wallPicture(float r) {
  if (isShed) return 10.0;
  if (width * depth > 1500.0 && height > 13.0) return largeWall(r);
  if (height < 15.0) return floor(r * 3.999);
  return height < 30.0
    ? middleWall(r)
    : highWall(r);
}

vec3 paintOf(float picture) {
  vec3 tint = wallColour(chance.y);
  if (picture > 4.5 && picture < 9.5) tint = mix(vec3(0.93, 0.93, 0.91), tint, 0.25);
  return tint * (0.76 + 0.24 * chance.x);
}
vec3 roofPaint() {
  bool isPlain = height > 16.0 || width * depth > 400.0;
  if (isShed) return shedRoofColour(roofChance);
  if (HAS_HUTS && width * depth < 85.0 && height < 7.5) return hutRoofColour(chance.y);
  return isTiled
    ? vec3(0.64, 0.36, 0.25)
    : roofColour(isPlain ? roofChance * 0.74 : roofChance);
}
