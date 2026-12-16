import { test } from 'vitest'; import { isMainThread } from 'node:worker_threads'; test('pool', () => { console.log('isMainThread', isMainThread, 'hasIPC', typeof process.send) })
