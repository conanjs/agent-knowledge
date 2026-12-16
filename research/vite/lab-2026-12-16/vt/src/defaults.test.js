import { test } from 'vitest'; import { configDefaults } from 'vitest/config'
test('defaults', () => { console.log('configDefaults.pool', configDefaults.pool, 'environment', configDefaults.environment, 'isolate', configDefaults.isolate) })
