// Frames captured by new Error() at call depth 200, under three Error.stackTraceLimit values.
const frames = (e) => e.stack.split('\n').filter((l) => l.trimStart().startsWith('at ')).length;
function deep(d) { return d === 0 ? new Error('x') : deep(d - 1); }
console.log('default limit:', Error.stackTraceLimit, '| frames captured:', frames(deep(200)));
Error.stackTraceLimit = Infinity; console.log('limit Infinity | frames captured:', frames(deep(200)));
Error.stackTraceLimit = 0; console.log('limit 0        | frames captured:', frames(deep(200)), '| stack:', JSON.stringify(deep(200).stack));
