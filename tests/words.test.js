import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'espree';
import { net } from './helpers.js';

const root = new URL('../', import.meta.url),
  texts = new Set(), // everything the app hands to t() and tn()
  unknown = []; // where the text can't be read from the code

const collectFrom = (file) => {
  const code = readFileSync(new URL(`src/${file}`, root), 'utf8'),
    { body } = parse(code, { ecmaVersion: 'latest', sourceType: 'module', loc: true }),
    tables = Object.fromEntries(
      body
        .flatMap((node) => (node.declaration || node).declarations || [])
        .filter(({ init }) => init?.type == 'ObjectExpression')
        .map(({ id, init }) => [id.name, init]),
    );
  const addTexts = (node) => {
    const table = node.type == 'MemberExpression' && (tables[node.object.name] || node.object);
    if (node.type == 'Literal') texts.add(node.value);
    else if (node.type == 'ConditionalExpression') [node.consequent, node.alternate].forEach(addTexts);
    else if (node.type == 'LogicalExpression') [node.left, node.right].forEach(addTexts);
    else if (table?.type == 'ObjectExpression')
      table.properties.forEach(({ value }) => addTexts(value)); // t(TABLE[key])
    else unknown.push(`${file}:${node.loc.start.line}`);
  };
  const visit = (node) => {
    if (!node || typeof node != 'object') return;
    const name = node.type == 'CallExpression' && node.callee.name;
    if (name == 't') addTexts(node.arguments[0]);
    if (name == 'tn') node.arguments.slice(0, 2).forEach(addTexts);
    Object.values(node).forEach(visit);
  };
  visit(body);
};
readdirSync(new URL('src', root), { recursive: true })
  .filter((file) => file.endsWith('.js') && !file.startsWith('i18n'))
  .forEach(collectFrom);
const html = readFileSync(new URL('index.html', root), 'utf8');
for (const [, text] of html.matchAll(/data-(?:text|label|hint|placeholder)="([^"]+)"/g)) texts.add(text);

const blanksOf = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
const futureNames = net.fut.flatMap(({ a, b, st }) => [a, b, ...st.map(([name]) => name)]),
  isStation = (name) => net.st.some(([, known]) => known.toLowerCase() == name.toLowerCase());

test('the texts can be read from the code', () => {
  // language.js translates index.html and the names on the map
  assert.deepEqual(
    unknown.filter((place) => !place.startsWith('ui/language.js')),
    [],
  );
  assert.ok(texts.size > 300);
});

for (const lang of ['kn', 'hi']) {
  const { words, stations, future } = (await import(`../src/i18n/${lang}.js`)).default;

  test(`${lang}: every text of the app is translated, and nothing else`, () => {
    assert.deepEqual(
      [...texts].filter((text) => !words[text]),
      [],
    );
    assert.deepEqual(
      Object.keys(words).filter((text) => !texts.has(text)),
      [],
    );
  });
  test(`${lang}: a translation has the same {blanks}`, () => {
    assert.deepEqual(
      Object.keys(words).filter((text) => blanksOf(text) != blanksOf(words[text])),
      [],
    );
  });
  test(`${lang}: every station has a name`, () => {
    assert.deepEqual(
      net.st.map(([id]) => id).filter((id) => !stations[id]),
      [],
    );
    assert.deepEqual(
      futureNames.filter((name) => !future[name] && !isStation(name)),
      [],
    );
  });
}
