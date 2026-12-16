// Option C (naming pattern), checked on the import graph by dependency-cruiser.
const suffixes = require('./public-suffixes.json');

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', comment: 'Two files may not import each other, directly or through others.', from: {}, to: { circular: true } },
    {
      name: 'area-not-to-other-area',
      severity: 'error',
      comment: 'A business area declares a port for what it needs; the program root binds it.',
      from: { path: '^src/areas/([^/]+)/' },
      to: { path: '^src/areas/[^/]+/', pathNot: '^src/areas/$1/' },
    },
    {
      name: 'area-only-its-public-files',
      severity: 'error',
      comment: 'Code outside an area imports only a file directly in the area folder whose name ends in a public suffix.',
      from: { pathNot: '^src/areas/' },
      to: { path: '^src/areas/[^/]+/', pathNot: `^src/areas/[^/]+/[^/]+\\.(${suffixes.join('|')})\\.ts$` },
    },
    { name: 'nothing-imports-a-root', severity: 'error', comment: 'Program roots are entry points.', from: { path: '^src/[^/]+/' }, to: { path: '^src/[^/]+\\.ts$' } },
    { name: 'kernel-imports-nothing', severity: 'error', comment: 'The shared kernel holds value types only.', from: { path: '^src/kernel/' }, to: { pathNot: '^src/kernel/' } },
    {
      name: 'platform-not-up',
      severity: 'error',
      comment: 'Technical folders know no business area and no read model.',
      from: { path: '^src/platform/' },
      to: { path: '^src/(areas|queries|migrations)/' },
    },
    { name: 'queries-import-no-area', severity: 'error', comment: 'A read model reads tables; it calls no area.', from: { path: '^src/queries/' }, to: { path: '^src/areas/' } },
  ],
  options: {
    tsPreCompilationDeps: true, // also follow type-only imports, which the compiler erases
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
  },
};
