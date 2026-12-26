import * as THREE from 'three';

// decodes a picture beside the page. As a texture it would be decoded in the middle of the first frame, and everything waits for that
const decode = async (url, isPremultiplied) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const known = new Set(), // older browsers don't know all options, and don't say so
    option = (name, value) => ({ enumerable: true, get: () => known.add(name) && value });
  const image = await createImageBitmap(
    await response.blob(),
    Object.defineProperties(
      {},
      {
        imageOrientation: option('orientation', 'flipY'),
        premultiplyAlpha: option('alpha', isPremultiplied ? 'premultiply' : 'none'),
        colorSpaceConversion: option('colours', 'none'),
      },
    ),
  );
  if (known.size < 3) throw new Error('options of createImageBitmap');
  return image;
};

/** Starts to load a picture before the city is built, which keeps the page busy for a second. Gives what loadPicture needs */
export const startPicture = (url, { isPremultiplied = false } = {}) => {
  const decoded = decode(url, isPremultiplied);
  decoded.catch(() => {});
  return { url, isPremultiplied, decoded };
};
/** Puts a better picture of the same thing in the place of a first, small one */
export const replacePicture = async (texture, url) => {
  const { decoded } = startPicture(url),
    image = await decoded.catch(() => null);
  if (!image) return; // the small one stays
  texture.dispose(); // another size needs new room on the graphics chip
  Object.assign(texture, { image, flipY: false, premultiplyAlpha: false, needsUpdate: true });
};
/** A picture from a file, as numbers and not as colours. onLoad is also called when it cannot be loaded */
export const loadPicture = ({ url, isPremultiplied, decoded }, onLoad) => {
  const texture = new THREE.Texture();
  Object.assign(texture, { colorSpace: THREE.NoColorSpace, premultiplyAlpha: isPremultiplied });
  const use = (image) => {
    Object.assign(texture, { image, needsUpdate: true });
    onLoad?.();
  };
  decoded.then(
    (image) => {
      Object.assign(texture, { flipY: false, premultiplyAlpha: false }); // done already
      use(image);
    },
    () => new THREE.ImageLoader().load(url, use, undefined, onLoad),
  );
  return texture;
};
