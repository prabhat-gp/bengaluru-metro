// Is every text of the app there in Kannada and Hindi, with the same {blanks}? node tests/words.mjs [list]
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'espree';

const root = new URL('..', import.meta.url).pathname,
  src = path.join(root, 'src'),
  files = fs.readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js') && !/i18n\/(kn|hi)\.js$/.test(f)),
  keys = new Map(), // text -> where it is used
  dyn = [];
const put = (s, f) => s && !keys.has(s) && keys.set(s, f);
const strings = (n, f, all) => {
  // the texts an expression can give
  if (!n) return;
  if (n.type == 'Literal' && typeof n.value == 'string') put(n.value, f);
  else if (n.type == 'TemplateLiteral' && !n.expressions.length) put(n.quasis[0].value.cooked, f);
  else if (n.type == 'ConditionalExpression') (strings(n.consequent, f, all), strings(n.alternate, f, all));
  else if (n.type == 'LogicalExpression') (strings(n.left, f, all), strings(n.right, f, all));
  else if (n.type == 'MemberExpression' && n.object.type == 'ObjectExpression')
    n.object.properties.forEach((p) => strings(p.value, f, all)); // { walk: 'Walk to {place}', ... }[mode]
  else all.push([f, n.loc.start.line]);
};
const walk = (n, f) => {
  if (!n || typeof n != 'object') return;
  if (Array.isArray(n)) return n.forEach((q) => walk(q, f));
  if (n.type == 'CallExpression' && n.callee.type == 'Identifier') {
    if (n.callee.name == 't') strings(n.arguments[0], f, dyn);
    if (n.callee.name == 'tn') (strings(n.arguments[0], f, dyn), strings(n.arguments[1], f, dyn));
  }
  for (const k in n) if (k != 'loc' && k != 'parent') walk(n[k], f);
};
for (const f of files) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  walk(parse(text, { ecmaVersion: 'latest', sourceType: 'module', loc: true }).body, f);
  // tables of texts that are translated later carry this mark: /* words */ { ... } or [ ... ]
  for (const m of text.matchAll(/\/\* words \*\/([\s\S]*?)\/\* end \*\//g))
    for (const q of m[1].matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)) {
      const s = (q[1] ?? q[2]).replace(/\\'/g, "'");
      if (/ |^[A-Z]/.test(s)) put(s, f);
    }
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const plain = (s) => s.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
for (const m of html.matchAll(/<(\w+)([^>]*\sdata-t[\s>=][^>]*|[^>]*\sdata-t)>([^<]*)</g)) put(plain(m[3]), 'index.html');
for (const m of html.matchAll(/data-[tlph]="([^"]+)"/g)) put(plain(m[1]), 'index.html');
for (const m of html.matchAll(/<[^>]*\sdata-l(?=[\s>])[^>]*>/g))
  put(plain(m[0].match(/aria-label="([^"]*)"/)?.[1] || ''), 'index.html');
for (const m of html.matchAll(/<[^>]*\sdata-p(?=[\s>])[^>]*>/g))
  put(plain(m[0].match(/placeholder="([^"]*)"/)?.[1] || ''), 'index.html');

if (process.argv[2] == 'list') {
  let last = '';
  for (const [k, f] of keys) {
    if (f != last) console.log('## ' + (last = f));
    console.log(k);
  }
  console.log('\n## not a plain text, look by hand');
  for (const [f, l] of dyn) console.log(f + ':' + l);
  process.exit();
}
let bad = 0;
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
for (const l of ['kn', 'hi']) {
  const d = (await import(`../src/i18n/${l}.js`)).default,
    miss = [...keys.keys()].filter((k) => !d.words[k]),
    old = Object.keys(d.words).filter((k) => !keys.has(k)),
    wrong = Object.keys(d.words).filter((k) => keys.has(k) && holes(k) != holes(d.words[k]));
  const net = JSON.parse(fs.readFileSync(path.join(root, 'public/data/net.json'), 'utf8')),
    st = net.st.map((s) => s[0]).filter((k) => !d.stations[k]),
    fut = [...new Set(net.fut.flatMap((f) => [f.a, f.b, ...f.st.map((s) => s[0])]))].filter(
      (n) => !d.future[n] && !net.st.some((s) => s[1].toLowerCase() == n.toLowerCase()),
    );
  console.log(
    l,
    keys.size,
    'texts,',
    miss.length,
    'missing,',
    wrong.length,
    'with other blanks,',
    old.length,
    'not used any more,',
    st.length,
    'stations and',
    fut.length,
    'future stations missing',
  );
  for (const [n, a] of [
    ['missing', miss],
    ['blanks', wrong],
    ['not used', old],
    ['stations', st],
    ['future', fut],
  ])
    if (a.length) console.log(' ', n + ':', a.slice(0, 400).join(' | '));
  bad += miss.length + wrong.length + st.length + fut.length;
}
process.exit(bad ? 1 : 0);
