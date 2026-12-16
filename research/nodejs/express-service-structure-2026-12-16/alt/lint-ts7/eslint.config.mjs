// The same parser setup as the lab root, in a package whose only TypeScript is 7.0.2.
import tseslint from 'typescript-eslint';

export default [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, rules: { 'no-restricted-imports': ['error', { patterns: [{ regex: '/internal/' }] }] } }];
