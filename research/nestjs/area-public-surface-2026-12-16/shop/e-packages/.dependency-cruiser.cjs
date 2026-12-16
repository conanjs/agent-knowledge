// Option E (workspace packages), checked by dependency-cruiser: what the exports maps do not say.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', comment: 'Two files may not import each other, directly or through others.', from: {}, to: { circular: true } },
    {
      name: 'area-not-to-other-area',
      severity: 'error',
      comment: 'A business area declares a port for what it needs; the app package binds it. Declaring the other area in package.json does not make the import right.',
      from: { path: '^packages/(orders|inventory|payments)/' },
      to: { path: '^packages/(orders|inventory|payments)/', pathNot: '^packages/$1/' },
    },
    {
      name: 'not-into-a-neighbours-folder',
      severity: 'error',
      comment: 'A package is imported by its name; its src/ folder is reached only from inside it. (A relative path into a dist/ folder looks the same as an import by name here; eslint.config.mjs refuses that one.)',
      from: { path: '^packages/([^/]+)/' },
      to: { path: '^packages/[^/]+/src/', pathNot: '^packages/$1/' },
    },
  ],
  options: {
    tsPreCompilationDeps: true, // also follow type-only imports, which the compiler erases
    tsConfig: { fileName: 'tsconfig.base.json' },
    // An import by package name resolves through the exports map to the neighbour's dist/ folder: the edge is kept
    // (the second rule reads it) and not followed. dist/ must exist, so the packages are built before this runs.
    doNotFollow: { path: 'node_modules|/dist/' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['require', 'node', 'default'] },
  },
};
