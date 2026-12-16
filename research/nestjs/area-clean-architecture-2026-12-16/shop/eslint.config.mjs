// The area boundary and the rings inside an area, checked by ESLint (eslint-plugin-boundaries).
// Public surface, by place: the files directly in an area's folder are public; every subfolder is private.
// Rings, by place: domain/, application/ (with the area's *.ports.ts), and the rest of the area.
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

const sameArea = { type: 'area', captured: { area: '{{ from.element.captured.area }}' } };
const outside = [{ file: { categories: 'root' } }, { element: { type: 'tests' } }];
const anyPackage = { module: { origin: ['external', 'core'] } };
const inArea = (fileInternalPath) => ({ element: { type: 'area', fileInternalPath } });

// Files of the inner rings, as paths inside the area folder. A unit test (*.spec.ts) is listed apart: it may import vitest.
const domainCode = 'domain/**/!(*.spec).ts';
const applicationCode = ['application/**/!(*.spec).ts', '*.ports.ts'];
const innerSpecs = '{domain,application}/**/*.spec.ts';
const notDomain = ['!(domain)/**/*', '*'];
const notInner = ['!(domain|application)/**/*', '!(*.ports).ts'];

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
          checkInternals: true, // the ring policies are about imports inside one area
          checkAllOrigins: true, // ... and about packages and Node.js modules
          policies: [
            // Packages and Node.js modules are allowed everywhere; the ring policies at the end take them away again.
            { allow: { to: anyPackage } },
            // An area may use itself, the kernel and the platform. It may not use another area or a program root.
            { from: { element: { type: 'area' } }, allow: { to: { element: [sameArea, { type: 'kernel' }, { type: 'platform' }] } } },
            { from: { element: { type: 'kernel' } }, allow: { to: { element: { type: 'kernel' } } } },
            { from: { element: { type: 'platform' } }, allow: { to: { element: { types: ['platform', 'kernel'] } } } },
            { from: { element: { type: 'queries' } }, allow: { to: { element: { types: ['queries', 'platform', 'kernel'] } } } },
            { from: { element: { type: 'migrations' } }, allow: { to: { element: { type: 'migrations' } } } },
            // The program roots and the end-to-end tests may use everything, but of an area only the files directly in its folder.
            { from: outside, allow: { to: [{ file: { categories: 'root' } }, { element: { types: ['tests', 'area', 'kernel', 'platform', 'queries', 'migrations'] } }] } },
            { from: outside, disallow: { to: inArea('*/**') }, message: '{{ to.element.fileInternalPath }} is private to the {{ to.element.captured.area }} area: import a file that lies directly in the area folder' },
            // The rings. The last matching policy wins, so these come last.
            { from: inArea(domainCode), disallow: { to: [inArea(notDomain), { element: { type: 'platform' } }, anyPackage] }, message: 'domain/ imports its own files and kernel/ only' },
            { from: inArea(applicationCode), disallow: { to: [inArea(notInner), { element: { type: 'platform' } }, anyPackage] }, message: 'application/ and *.ports.ts import domain/, application/, *.ports.ts and kernel/ only' },
            { from: inArea(innerSpecs), disallow: { to: [inArea(notInner), { element: { type: 'platform' } }, { module: { origin: 'core' } }, { module: { origin: 'external', source: ['!(vitest)', '*/**'] } }] }, message: 'a unit test of an inner ring imports what its ring may import, and vitest' },
          ],
        },
      ],
    },
  },
];
