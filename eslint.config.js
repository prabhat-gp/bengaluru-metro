import js from '@eslint/js';
import globals from 'globals';

// names every browser window has, easily mistaken for a variable of our own
const TRAPS =
  'blur close closed confirm event external find focus frameElement frames length name onblur onerror onfocus onload onresize open ' +
  'opener origin parent print prompt screenLeft screenTop screenX screenY scroll scrollbars scrollBy scrollTo scrollX scrollY self ' +
  'status stop top';

export default [
  { ignores: ['dist/', 'public/', 'tools/data/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.browser },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-restricted-globals': ['error', ...TRAPS.split(' ')],
    },
  },
  { files: ['tests/**', 'tools/**', '*.config.js'], languageOptions: { globals: globals.node } },
  { files: ['src/sw.js'], languageOptions: { globals: globals.serviceworker }, rules: { 'no-restricted-globals': 'off' } },
];
