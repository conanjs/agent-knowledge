import { test, expect } from 'vitest'; test('define from vite.config reaches tests', () => { expect(__FROM_VITE_CONFIG__).toBe('yes') })
