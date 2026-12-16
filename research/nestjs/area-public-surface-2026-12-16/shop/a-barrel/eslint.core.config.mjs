// Option A with ESLint's built-in rule only (no plugin). The main lab's file plus one block for test/.
// The rule compares the text of the import path, so each pattern spells out how a forbidden path looks from that folder.
import tseslint from 'typescript-eslint';

const areas = 'orders|inventory|payments';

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
      'no-restricted-imports': ['error', { patterns: [{ regex: `^\\./areas/(${areas})/.+`, message: 'Import an area through its index.ts.' }] }],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+src/areas/(${areas})/.+`, message: 'Import an area through its index.ts.' }] }],
    },
  },
  {
    files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }] }],
    },
  },
];
