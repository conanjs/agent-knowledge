import { defineConfig } from 'vitest/config';

// Unit tests: the *.spec.ts files beside the code they test, in every package. They need no database.
// A spec imports the other packages through their exports maps, so those packages must be built first.
export default defineConfig({
  test: { include: ['packages/*/src/**/*.spec.ts'] },
});
