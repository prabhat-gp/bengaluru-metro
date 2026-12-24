import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'vite';

/* The data files keep their names, so their version goes behind the name (net.json?v=1a2b3c4d): browsers may keep a file for good
   and still get the new one after an update. */
const DATA = 'public/data';
const list = (dir) =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? list(join(dir, e.name)) : e.name.startsWith('.') ? [] : [join(dir, e.name)]))
    .sort();
const short = (parts) =>
  parts
    .reduce((h, p) => h.update(p), createHash('sha256'))
    .digest('hex')
    .slice(0, 8);
const version = short(list(DATA).flatMap((f) => [f, readFileSync(f)]));
process.env.VITE_DATA = version;

/* Writes sw.js: the list of everything that is needed to open the app without network. The city itself is kept as somebody sees it. */
const FONTS = /anek-(latin-latin|kannada-kannada)-wght/; // the one for Hindi is large: kept once somebody uses it
const offline = () => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = [
      './', // the page, under the address people open: some hosts send index.html on to it, and a page that was sent on cannot be kept
      ...Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || FONTS.test(f)),
      ...list(DATA)
        .map((f) => relative('public', f).replaceAll('\\', '/'))
        .filter((f) => !f.startsWith('data/city/'))
        .map((f) => `${f}?v=${version}`),
    ];
    const text = readFileSync('src/sw.js', 'utf8'),
      page = bundle['index.html']?.source ?? readFileSync('index.html');
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: text
        .replace("['__FILES__']", JSON.stringify(files))
        .replace('__VERSION__', short([text, page, ...files]))
        .replace('__DATA__', version),
    });
  },
});

export default defineConfig({
  base: './',
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5181, strictPort: true, host: '127.0.0.1' },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  plugins: [offline()],
});
