import js from '@eslint/js';
import globals from 'globals';

// names every browser window has, easily mistaken for a variable of our own
const TRAPS =
  'addEventListener blur close closed confirm event external find focus frameElement frames history innerHeight innerWidth length location name onblur onerror onfocus onload onresize open opener origin parent print prompt removeEventListener screen screenLeft screenTop screenX screenY scroll scrollbars scrollBy scrollTo scrollX scrollY self status stop top'
    .split(' ')
    .filter((n) => !['innerWidth', 'innerHeight', 'addEventListener', 'history', 'location', 'screen'].includes(n));

export default [
  { ignores: ['dist/', 'tools/', 'node_modules/', 'public/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-restricted-globals': ['error', ...TRAPS],
    },
  },
  { files: ['tests/*.mjs', '*.config.js'], languageOptions: { globals: { ...globals.node } } },
  { files: ['src/sw.js'], languageOptions: { globals: { ...globals.serviceworker } }, rules: { 'no-restricted-globals': 'off' } },
];
