// Option D (folder convention) with ESLint's built-in rule only (no plugin). The rule compares the text of the import path.
import tseslint from 'typescript-eslint';

const areas = 'orders|inventory|payments'; // only the rule 'an area does not import another area' needs the names
const privatePart = '[^/]+/internal(/|$)';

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
      'no-restricted-imports': ['error', { patterns: [{ regex: `^\\./areas/${privatePart}`, message: 'internal/ is private to its area: import a file outside it.' }] }],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+src/areas/${privatePart}`, message: 'internal/ is private to its area: import a file outside it.' }] }],
    },
  },
  {
    files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }] }],
    },
  },
];
