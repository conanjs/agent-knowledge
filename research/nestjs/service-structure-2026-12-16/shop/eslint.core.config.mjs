// The same intent with ESLint's built-in rule only (no plugin). The rule compares the text of the
// import path, so each pattern has to spell out how a forbidden path looks from that folder.
import tseslint from 'typescript-eslint';

const areas = 'orders|inventory|payments';

export default [
  { files: ['src/**/*.ts'], languageOptions: { parser: tseslint.parser } },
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
    files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }] }],
    },
  },
];
