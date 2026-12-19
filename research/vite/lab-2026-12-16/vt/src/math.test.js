import { expect, test, vi } from 'vitest'
import { roll } from './math.js'
import { random } from './rng.js'
vi.mock('./rng.js', () => ({ random: () => 0.99 }))
test('roll uses the mocked rng (vi.mock is hoisted above the import)', () => {
  expect(random()).toBe(0.99) // the real rng.js returns Math.random(), never exactly 0.99 in practice
  expect(roll()).toBe(6)
})
test('env', () => {
  console.log('MODE', import.meta.env.MODE, 'VITEST', import.meta.env.VITEST, 'window', typeof window)
})
