// Option C (naming pattern) with ESLint's built-in rule only (no plugin). The rule compares the text of the import path.
import { readFileSync } from 'node:fs';
import tseslint from 'typescript-eslint';

const suffixes = JSON.parse(readFileSync(new URL('./public-suffixes.json', import.meta.url), 'utf8'));
const areas = 'orders|inventory|payments'; // only the rule 'an area does not import another area' needs the names
// Everything after 'areas/' that is not '<any area>/<name>.<public suffix>'.
const privatePart = `(?![^/]+/[^/]+\\.(${suffixes.join('|')})$)`;

export default [
  { files: ['src/**/*.ts', 'test/**/*.ts'], languageOptions: { parser: tseslint.parser } },
  {
    files: ['src/areas/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+(${areas})(/|$)`, message: 'An area does not import another area.' }] }],
    },
  },
  {
    files: ['src/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^\\./areas/${privatePart}`, message: 'This file is private to its area: its name has no public suffix (public-suffixes.json).' }] }],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+src/areas/${privatePart}`, message: 'This file is private to its area: its name has no public suffix (public-suffixes.json).' }] }],
    },
  },
  {
    files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }] }],
    },
  },
];
