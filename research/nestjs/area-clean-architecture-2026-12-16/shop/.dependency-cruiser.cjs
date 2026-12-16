// The area boundary and the rings inside an area, checked on the import graph by dependency-cruiser.
// Public surface of an area, by place: the files directly in src/areas/<area>/ are public, every subfolder is private.
// Rings, by place: <area>/domain/, <area>/application/ plus <area>/*.ports.ts, and the rest (adapters/, the module, the config).
// An area without domain/ and application/ (inventory, payments) is not touched by the three ring rules.

const notSpec = '\\.spec\\.ts$'; // a unit test may import its test runner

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
      name: 'area-subfolders-are-private',
      severity: 'error',
      comment: 'Code outside an area imports only the files directly in its folder: no file of a subfolder (domain/, application/, adapters/, internal/).',
      from: { pathNot: '^src/areas/' },
      to: { path: '^src/areas/[^/]+/[^/]+/' },
    },
    {
      name: 'ring-domain-imports-domain-and-kernel-only',
      severity: 'error',
      comment: 'The entities ring: no outer ring, no platform/, no package, no Node.js module.',
      from: { path: '^src/areas/([^/]+)/domain/', pathNot: notSpec },
      to: { pathNot: '^src/areas/$1/domain/|^src/kernel/' },
    },
    {
      name: 'ring-application-imports-inward-only',
      severity: 'error',
      comment: 'The use cases ring (application/ and the *.ports.ts files): the domain, its own ports, the kernel. No adapter, no platform/, no package, no Node.js module.',
      from: { path: '^src/areas/([^/]+)/(application/|[^/]+\\.ports\\.ts$)', pathNot: notSpec },
      to: { pathNot: '^src/areas/$1/(domain|application)/|^src/areas/$1/[^/]+\\.ports\\.ts$|^src/kernel/' },
    },
    {
      name: 'ring-spec-of-inner-ring',
      severity: 'error',
      comment: 'A unit test of an inner ring imports what its ring may import, plus the test runner: no adapter, no platform/, no framework.',
      from: { path: '^src/areas/([^/]+)/(domain|application)/.+\\.spec\\.ts$' },
      to: { pathNot: '^src/areas/$1/(domain|application)/|^src/areas/$1/[^/]+\\.ports\\.ts$|^src/kernel/|node_modules/vitest/' },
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
