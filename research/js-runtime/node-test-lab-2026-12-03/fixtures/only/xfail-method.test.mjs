import { it } from 'node:test';
it.expectFailure('it.expectFailure, body throws', () => { throw new Error('expected failure'); });
