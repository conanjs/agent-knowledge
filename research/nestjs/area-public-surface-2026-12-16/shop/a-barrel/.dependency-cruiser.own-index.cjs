// Option A plus one rule: no file of an area imports its own area's index.ts.
const base = require('./.dependency-cruiser.cjs');

module.exports = {
  ...base,
  forbidden: [
    ...base.forbidden,
    {
      name: 'area-not-its-own-index',
      severity: 'error',
      comment: 'A file of an area imports the file that declares the name; index.ts is for code outside the area.',
      from: { path: '^src/areas/([^/]+)/' },
      to: { path: '^src/areas/$1/index\\.ts$' },
    },
  ],
};
