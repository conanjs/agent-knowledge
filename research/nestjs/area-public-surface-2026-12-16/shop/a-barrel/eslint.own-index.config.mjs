// Option A plus one policy: no file of an area imports an area's index.ts (its own included).
// checkInternals makes the plugin evaluate imports between files of one element, which it skips by default.
import base from './eslint.config.mjs';

const [block] = base;
const [severity, options] = block.rules['boundaries/dependencies'];
export default [
  {
    ...block,
    rules: {
      'boundaries/dependencies': [
        severity,
        {
          ...options,
          checkInternals: true,
          policies: [
            ...options.policies,
            {
              from: { element: { type: 'area' } },
              disallow: { to: { element: { type: 'area', fileInternalPath: 'index.ts' } } },
              message: 'A file of an area imports the file that declares the name, not index.ts',
            },
          ],
        },
      ],
    },
  },
];
