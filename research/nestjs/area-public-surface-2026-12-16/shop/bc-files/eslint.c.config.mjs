// Option C (naming pattern), checked by ESLint (eslint-plugin-boundaries).
// A file directly in an area's folder is public when its name ends in one of the suffixes of public-suffixes.json.
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';
import { readFileSync } from 'node:fs';

const suffixes = JSON.parse(readFileSync(new URL('./public-suffixes.json', import.meta.url), 'utf8'));

const sameArea = { type: 'area', captured: { area: '{{ from.element.captured.area }}' } };
const outside = [{ file: { categories: 'root' } }, { element: { type: 'tests' } }];

export default [
  {
    files: ['src/**/*.ts', 'test/**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts'] } },
      'boundaries/elements': [
        { type: 'area', pattern: 'src/areas/*', capture: ['area'] },
        { type: 'kernel', pattern: 'src/kernel' },
        { type: 'platform', pattern: 'src/platform' },
        { type: 'queries', pattern: 'src/queries' },
        { type: 'migrations', pattern: 'src/migrations' },
        { type: 'tests', pattern: 'test' },
      ],
      // The files directly under src/ are the program roots (main.ts, api.module.ts, worker.ts ...).
      'boundaries/files': [{ pattern: 'src/*.ts', category: 'root' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            // An area may use itself, the kernel and the platform. It may not use another area or a program root.
            { from: { element: { type: 'area' } }, allow: { to: { element: [sameArea, { type: 'kernel' }, { type: 'platform' }] } } },
            { from: { element: { type: 'kernel' } }, allow: { to: { element: { type: 'kernel' } } } },
            { from: { element: { type: 'platform' } }, allow: { to: { element: { types: ['platform', 'kernel'] } } } },
            { from: { element: { type: 'queries' } }, allow: { to: { element: { types: ['queries', 'platform', 'kernel'] } } } },
            { from: { element: { type: 'migrations' } }, allow: { to: { element: { type: 'migrations' } } } },
            // The program roots and the end-to-end tests may use everything, but of an area only its public files.
            { from: outside, allow: { to: [{ file: { categories: 'root' } }, { element: { types: ['tests', 'area', 'kernel', 'platform', 'queries', 'migrations'] } }] } },
            { from: outside, disallow: { to: { element: { type: 'area' } } }, message: '{{ to.element.fileInternalPath }} of the {{ to.element.captured.area }} area is private: its name has no public suffix (public-suffixes.json)' },
            { from: outside, allow: { to: { element: { type: 'area', fileInternalPath: suffixes.map((s) => `*.${s}.ts`) } } } },
          ],
        },
      ],
    },
  },
];
