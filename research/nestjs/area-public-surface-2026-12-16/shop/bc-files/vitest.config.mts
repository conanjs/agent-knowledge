import { defineConfig } from 'vitest/config';

// Unit tests: the *.spec.ts files beside the code they test. They need no database.
export default defineConfig({
  test: { include: ['src/**/*.spec.ts'] },
});
