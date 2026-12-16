// Option A (ESLint core) plus one pattern: inside an area, no import path that ends at a folder or at its index.
import base from './eslint.core.config.mjs';

const ownIndex = { regex: '^\\.{1,2}(/\\.\\.)*(/index)?$', message: 'A file of an area imports the file that declares the name, not index.ts.' };
export default base.map((block) =>
  block.files?.[0] === 'src/areas/**/*.ts'
    ? { ...block, rules: { 'no-restricted-imports': ['error', { patterns: [...block.rules['no-restricted-imports'][1].patterns, ownIndex] }] } }
    : block,
);
