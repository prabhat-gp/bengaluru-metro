import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

const DATA = 'public/data',
  PORT = 5180;

const shortHash = (parts) => {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part);
  return hash.digest('hex').slice(0, 8);
};
const dataFiles = readdirSync(DATA, { recursive: true })
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => !/(^|\/)\./.test(name) && statSync(join(DATA, name)).isFile())
  .sort();

// The data files keep their names. Their version goes behind the name, so browsers may keep them for good (see core/data.js)
const dataVersion = shortHash(dataFiles.flatMap((name) => [name, readFileSync(join(DATA, name))]));
process.env.VITE_DATA = dataVersion;

/** Writes sw.js with the list of everything the site needs to open without network */
const offline = () => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const isNeeded = (name) => /\.(js|css)$/.test(name) || /anek-(latin-latin|kannada-kannada)-wght/.test(name); // the font for Hindi is large
    const files = [
      './', // not index.html: some hosts redirect that, and a redirected page can't be kept
      ...Object.keys(bundle).filter(isNeeded),
      ...dataFiles.filter((name) => !name.startsWith('bangalore/city/')).map((name) => `data/${name}?v=${dataVersion}`),
    ];
    const worker = readFileSync('src/sw.js', 'utf8'),
      page = bundle['index.html']?.source ?? readFileSync('index.html');
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: worker
        .replace("['__FILES__']", JSON.stringify(files))
        .replace('__VERSION__', shortHash([worker, page, ...files]))
        .replace('__DATA__', dataVersion),
    });
  },
});

/** The first data starts to load together with the script. The addresses are those of core/data.js */
const early = () => ({
  name: 'early',
  apply: 'build',
  transformIndexHtml: () =>
    ['bangalore/net.json', 'bangalore/buses.json'].map((name) => ({
      tag: 'link',
      attrs: { rel: 'preload', as: 'fetch', href: `./data/${name}?v=${dataVersion}`, crossorigin: true },
      injectTo: 'head',
    })),
});

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: PORT, strictPort: true },
  preview: { host: '127.0.0.1', port: PORT + 1, strictPort: true },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  plugins: [early(), offline()],
});
