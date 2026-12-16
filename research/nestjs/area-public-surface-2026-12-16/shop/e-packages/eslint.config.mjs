// Option E (workspace packages). The compiler and Node.js keep the boundary between packages for
// imports by package name. This one rule of ESLint core closes what they leave open: a relative
// path that leaves the package and names a folder of a neighbour (../../inventory/dist/...).
import tseslint from 'typescript-eslint';

export default [
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/test/**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.{1,2}/(.*/)?(dist/|[^./][^/]*/src/)',
              message: 'Import another package by its name (@shop/<package>/<entry>), never by a path into its src/ or dist/ folder',
            },
          ],
        },
      ],
    },
  },
];
