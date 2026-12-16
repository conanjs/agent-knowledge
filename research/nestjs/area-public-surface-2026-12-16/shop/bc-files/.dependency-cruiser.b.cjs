// Option B (explicit list), checked on the import graph by dependency-cruiser.
const publicFiles = require('./area-public-files.json');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const publicPaths = `^src/areas/(${Object.entries(publicFiles).map(([area, files]) => `${area}/(${files.map(esc).join('|')})`).join('|')})$`;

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
      comment: 'Code outside an area imports only the files area-public-files.json lists for it.',
      from: { pathNot: '^src/areas/' },
      to: { path: '^src/areas/[^/]+/', pathNot: publicPaths },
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
