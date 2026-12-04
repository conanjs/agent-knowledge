import { test, describe, it } from 'node:test';

test('plain pass', () => {});
test('skip option', { skip: 'not on this platform' }, () => { throw new Error('never runs'); });
test('t.skip() then throw', (t) => { t.skip('skipped at run time'); throw new Error('thrown after t.skip()'); });
test('todo option, body throws', { todo: 'fix later' }, () => { throw new Error('todo failure'); });
test('t.todo() then throw', (t) => { t.todo(); throw new Error('thrown after t.todo()'); });
test('skip and todo together', { skip: true, todo: true }, () => { throw new Error('never runs'); });
describe.skip('skipped suite', () => { it('inside skipped suite', () => { throw new Error('never runs'); }); });
it.todo('it.todo without body');
