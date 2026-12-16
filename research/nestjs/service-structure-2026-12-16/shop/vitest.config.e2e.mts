import { defineConfig } from 'vitest/config';

// End-to-end tests: test/*.e2e-spec.ts. They need PostgreSQL; each file works in a schema of its own.
export default defineConfig({
  test: { include: ['test/**/*.e2e-spec.ts'], testTimeout: 20_000, hookTimeout: 20_000 },
});
