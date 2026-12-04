import { test } from 'node:test';
test('expectFailure option, body throws', { expectFailure: true }, () => { throw new Error('expected failure'); });
test('expectFailure option, body passes', { expectFailure: true }, () => {});
