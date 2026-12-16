// Boundary rules for the service (shop/) and for the unchecked tree (alt/convention/), which has
// the same folder shape. Only the parser comes from typescript-eslint; the rule is ESLint's own.
import tseslint from 'typescript-eslint';

const AREAS = ['orders', 'inventory', 'payments'];
const SHARED = ['kernel', 'platform', 'queries'];

const privateFolder = {
  regex: '\\.\\./.*/internal/',
  message: 'internal/ is private to its business area: import a public file of the area.',
};
const otherAreas = (own) => ({
  regex: `\\.\\./(${AREAS.filter((a) => a !== own).join('|')})/`,
  message: 'Business areas do not import each other: declare an interface and let the composition root wire it.',
});
const restricted = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/work/**'] },
  { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
  // everything: nobody reaches into another folder's internal/
  { files: ['**/*.ts'], rules: restricted(privateFolder) },
  // a business area: also no import of another area
  ...AREAS.map((area) => ({ files: [`**/src/${area}/**/*.ts`], rules: restricted(privateFolder, otherAreas(area)) })),
  // kernel, platform, queries: no import of any area
  ...SHARED.map((dir) => ({ files: [`**/src/${dir}/**/*.ts`], rules: restricted(privateFolder, otherAreas(undefined)) })),
];
