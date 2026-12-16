// Import-graph rules, checked over resolved file paths (ESLint above checks the import text).
const AREAS = '(orders|inventory|payments)';

module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'internal-is-private',
      comment: "a file under src/<x>/internal/ is imported only from inside src/<x>/",
      severity: 'error',
      from: { path: '(^|/)src/([^/]+)/' },
      to: { path: '(^|/)src/[^/]+/internal/', pathNot: '(^|/)src/$2/internal/' },
    },
    {
      name: 'internal-is-private-from-outside-src',
      severity: 'error',
      from: { pathNot: '(^|/)src/' },
      to: { path: '(^|/)src/[^/]+/internal/' },
    },
    {
      name: 'areas-do-not-import-each-other',
      severity: 'error',
      from: { path: `(^|/)src/${AREAS}/` },
      to: { path: `(^|/)src/${AREAS}/`, pathNot: '(^|/)src/$2/' },
    },
    {
      name: 'shared-code-imports-no-area',
      severity: 'error',
      from: { path: '(^|/)src/(kernel|platform|queries)/' },
      to: { path: `(^|/)src/${AREAS}/` },
    },
    {
      name: 'worker-reaches-no-http-library',
      comment: 'the worker program must not load Express or ws, directly or through anything it imports',
      severity: 'error',
      from: { path: '(^|/)src/programs/worker/main\\.ts$' },
      to: { path: 'node_modules/(express|ws)/', reachable: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true, // type-only imports count: they are still coupling
    doNotFollow: { path: 'node_modules' },
    // resolve like Node.js resolves an import: the package's "exports" with the import condition
    enhancedResolveOptions: {
      extensions: ['.ts', '.js', '.cjs', '.mjs', '.json'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default'],
      mainFields: ['module', 'main'],
    },
  },
};
