/* Lets Node read the code the way Vite does: city folders, shaders, JSON and styles. CITY=mumbai npm test looks at another city */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const city = process.env.CITY || 'bangalore',
  folder = new URL('../cities/', import.meta.url);

globalThis.location ??= new URL(`http://localhost/?city=${city}`);

const asModule = (source) => ({ format: 'module', shortCircuit: true, source });
registerHooks({
  resolve(name, context, next) {
    if (name.startsWith('@fontsource')) return { url: 'style:', shortCircuit: true };
    const [path, how] = name.split('?');
    const found = next(path, path.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context);
    return how ? { ...found, url: `${found.url}?${how}` } : found;
  },
  load(url, context, next) {
    if (url == 'style:' || url.endsWith('.css')) return asModule('');
    const isText = url.endsWith('?raw');
    if (isText || url.endsWith('.json')) {
      const text = readFileSync(fileURLToPath(url.split('?')[0]), 'utf8');
      return asModule(`export default ${isText ? JSON.stringify(text) : text}`);
    }
    if (url.endsWith('/src/core/city-scene.js'))
      return asModule(`export { default as CITY_SCENE } from '../../cities/${city}/scene.js';`);
    if (url.endsWith('/src/core/city.js')) {
      const cities = readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()),
        table = cities.map(({ name }) => `'../../cities/${name}/index.js': () => import('../../cities/${name}/index.js')`);
      return asModule(
        readFileSync(fileURLToPath(url), 'utf8')
          .replace("import.meta.glob('../../cities/*/index.js')", `{${table}}`)
          .replace(/import\.meta\.glob\('[^']*city\.json'.*\}\)/, '{}')
          .replace('import.meta.env.VITE_CITY', 'undefined'),
      );
    }
    return next(url, context);
  },
});
