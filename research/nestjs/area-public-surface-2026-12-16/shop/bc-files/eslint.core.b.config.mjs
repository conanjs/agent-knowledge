// Option B (explicit list) with ESLint's built-in rule only (no plugin). The rule compares the text of the
// import path; the area names and the public files come from area-public-files.json.
import { readFileSync } from 'node:fs';
import tseslint from 'typescript-eslint';

const publicFiles = JSON.parse(readFileSync(new URL('./area-public-files.json', import.meta.url), 'utf8'));
const esc = (s) => s.replace(/\.ts$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const areas = Object.keys(publicFiles).join('|');
// Everything after 'areas/' that is not '<area>/<a public file of that area>'.
const privatePart = `(?!(${Object.entries(publicFiles).map(([area, files]) => `${area}/(${files.map(esc).join('|')})`).join('|')})$)`;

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
      'no-restricted-imports': ['error', { patterns: [{ regex: `^\\./areas/${privatePart}`, message: 'Import a public file of the area (area-public-files.json).' }] }],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+src/areas/${privatePart}`, message: 'Import a public file of the area (area-public-files.json).' }] }],
    },
  },
  {
    files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }] }],
    },
  },
];
