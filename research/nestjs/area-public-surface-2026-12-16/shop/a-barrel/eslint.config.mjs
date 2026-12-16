// Boundaries of the service, checked by ESLint (eslint-plugin-boundaries).
// The plugin resolves each import to a file, so the rules are about folders, not about how a path is spelled.
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

const sameArea = { type: 'area', captured: { area: '{{ from.element.captured.area }}' } };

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
            // The program roots and the end-to-end tests may use everything, but an area only through its index.ts.
            { from: [{ file: { categories: 'root' } }, { element: { type: 'tests' } }], allow: { to: [{ file: { categories: 'root' } }, { element: { types: ['tests', 'area', 'kernel', 'platform', 'queries', 'migrations'] } }] } },
            {
              from: [{ file: { categories: 'root' } }, { element: { type: 'tests' } }],
              disallow: { to: { element: { type: 'area', fileInternalPath: '!index.ts' } } },
              message: 'Import the {{ to.element.captured.area }} area through its index.ts, not {{ to.element.fileInternalPath }}',
            },
          ],
        },
      ],
    },
  },
];
