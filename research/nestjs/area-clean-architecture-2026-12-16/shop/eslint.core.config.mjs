// The area boundary and the rings inside an area with ESLint's built-in rule only (no plugin).
// no-restricted-imports compares the text of the import path, so every rule is a pattern on that text.
// A later block replaces the rule of an earlier one for the files both match: each ring block repeats what it needs.
import tseslint from 'typescript-eslint';

const areas = 'orders|inventory|payments'; // only the rule 'an area does not import another area' needs the names
const privatePart = '[^/]+/[^/]+/'; // <area>/<any subfolder>/...
const toKernel = '(\\.\\./)*kernel(/|$)';

const noPackage = { regex: '^[^.]', message: 'An inner ring imports no package and no Node.js module: declare a port.' };
const specPackage = { regex: '^(?!\\.|vitest$)', message: 'A unit test of an inner ring imports its test runner and no other package.' };
const domainOnly = { regex: `^(\\.\\./)+(?!${toKernel})`, message: 'domain/ imports its own files and kernel/ only.' };
const inwardOnly = { regex: `^(\\.\\./)+(?!${toKernel}|domain/|[^/]+\\.ports$)`, message: 'application/ imports domain/, its own files, the area\'s *.ports.ts and kernel/ only.' };
const portsInward = [
  { regex: `^(\\.\\./)+(?!${toKernel})`, message: 'A ports file imports kernel/ and the inner rings of its area only.' },
  { regex: '^\\./(?!domain/|application/)', message: 'A ports file imports kernel/ and the inner rings of its area only.' },
];
const restrict = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

export default [
  { files: ['src/**/*.ts', 'test/**/*.ts'], languageOptions: { parser: tseslint.parser } },
  { files: ['src/areas/**/*.ts'], rules: restrict({ regex: `^(\\.\\./)+(${areas})(/|$)`, message: 'An area does not import another area.' }) },
  { files: ['src/*.ts'], rules: restrict({ regex: `^\\./areas/${privatePart}`, message: 'A subfolder of an area is private: import a file that lies directly in the area folder.' }) },
  { files: ['test/**/*.ts'], rules: restrict({ regex: `^(\\.\\./)+src/areas/${privatePart}`, message: 'A subfolder of an area is private: import a file that lies directly in the area folder.' }) },
  { files: ['src/kernel/**/*.ts', 'src/platform/**/*.ts', 'src/queries/**/*.ts'], rules: restrict({ regex: `^(\\.\\./)+areas(/|$)`, message: 'This folder does not import a business area.' }) },
  // The rings. An area that has no domain/ or application/ folder matches none of these blocks.
  { files: ['src/areas/*/domain/**/*.ts'], ignores: ['**/*.spec.ts'], rules: restrict(noPackage, domainOnly) },
  { files: ['src/areas/*/domain/**/*.spec.ts'], rules: restrict(specPackage, domainOnly) },
  { files: ['src/areas/*/application/**/*.ts'], ignores: ['**/*.spec.ts'], rules: restrict(noPackage, inwardOnly) },
  { files: ['src/areas/*/application/**/*.spec.ts'], rules: restrict(specPackage, inwardOnly) },
  { files: ['src/areas/*/*.ports.ts'], rules: restrict(noPackage, ...portsInward) },
];
